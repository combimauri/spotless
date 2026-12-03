-- CreateTable
CREATE TABLE "CountryChart" (
    "country" TEXT NOT NULL,
    "playlistId" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CountryChart_pkey" PRIMARY KEY ("country")
);
