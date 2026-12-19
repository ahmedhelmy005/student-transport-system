-- AlterTable
ALTER TABLE "Setting" ADD COLUMN     "returnPrice" DECIMAL(10,2) NOT NULL DEFAULT 50;

-- CreateTable
CREATE TABLE "ReturnTrip" (
    "id" TEXT NOT NULL,
    "supervisorId" TEXT NOT NULL,
    "bus" TEXT NOT NULL,
    "paidPassengers" INTEGER NOT NULL,
    "returnPriceAtTime" DECIMAL(10,2) NOT NULL,
    "totalRevenue" DECIMAL(10,2) NOT NULL,
    "tripDate" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReturnTrip_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ReturnTrip_supervisorId_tripDate_idx" ON "ReturnTrip"("supervisorId", "tripDate");

-- CreateIndex
CREATE INDEX "ReturnTrip_tripDate_idx" ON "ReturnTrip"("tripDate");

-- AddForeignKey
ALTER TABLE "ReturnTrip" ADD CONSTRAINT "ReturnTrip_supervisorId_fkey" FOREIGN KEY ("supervisorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
