-- CreateEnum
CREATE TYPE "ServiceCategory" AS ENUM ('HOME', 'BEAUTY', 'TECHNOLOGY', 'EDUCATION', 'HEALTH', 'EVENTS', 'AUTOMOTIVE', 'OTHER');

-- AlterTable
ALTER TABLE "services" ADD COLUMN     "category" "ServiceCategory" NOT NULL DEFAULT 'OTHER';

