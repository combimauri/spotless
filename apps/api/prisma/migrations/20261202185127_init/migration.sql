-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "googleId" TEXT NOT NULL,
    "email" TEXT,
    "name" TEXT,
    "avatarUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Wrap" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "data" JSONB NOT NULL,
    "minutes" INTEGER NOT NULL,
    "dataKind" TEXT NOT NULL,
    "artistVector" JSONB NOT NULL,
    "country" TEXT,
    "twinOptIn" BOOLEAN NOT NULL DEFAULT false,
    "userId" TEXT,
    "deleteTokenHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Wrap_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrackMetaCache" (
    "id" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TrackMetaCache_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ArtistMetaCache" (
    "id" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ArtistMetaCache_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeezerAlbumCache" (
    "id" INTEGER NOT NULL,
    "releaseYear" INTEGER,
    "genres" TEXT[],
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeezerAlbumCache_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_googleId_key" ON "User"("googleId");

-- CreateIndex
CREATE UNIQUE INDEX "Wrap_slug_key" ON "Wrap"("slug");

-- CreateIndex
CREATE INDEX "Wrap_year_idx" ON "Wrap"("year");

-- CreateIndex
CREATE INDEX "Wrap_year_dataKind_minutes_idx" ON "Wrap"("year", "dataKind", "minutes");

-- CreateIndex
CREATE INDEX "Wrap_userId_idx" ON "Wrap"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "TrackMetaCache_key_key" ON "TrackMetaCache"("key");

-- CreateIndex
CREATE UNIQUE INDEX "ArtistMetaCache_key_key" ON "ArtistMetaCache"("key");

-- AddForeignKey
ALTER TABLE "Wrap" ADD CONSTRAINT "Wrap_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
