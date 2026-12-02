/*
  Warnings:

  - You are about to drop the column `userId` on the `Wrap` table. All the data in the column will be lost.
  - You are about to drop the `User` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "Wrap" DROP CONSTRAINT "Wrap_userId_fkey";

-- DropIndex
DROP INDEX "Wrap_userId_idx";

-- AlterTable
ALTER TABLE "Wrap" DROP COLUMN "userId",
ADD COLUMN     "deviceIdHash" TEXT;

-- DropTable
DROP TABLE "User";

-- CreateIndex
CREATE INDEX "Wrap_deviceIdHash_year_idx" ON "Wrap"("deviceIdHash", "year");
