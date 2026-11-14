-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "idempotencyKey" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "bookings_clientId_idempotencyKey_key" ON "bookings"("clientId", "idempotencyKey");

