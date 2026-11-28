-- AlterTable
ALTER TABLE "PricingRule" ADD COLUMN     "vehicleId" UUID;

-- CreateIndex
CREATE INDEX "PricingRule_vehicleId_type_isActive_idx" ON "PricingRule"("vehicleId", "type", "isActive");

-- AddForeignKey
ALTER TABLE "PricingRule" ADD CONSTRAINT "PricingRule_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
