-- CreateEnum
CREATE TYPE "HealthCentreVerificationStatus" AS ENUM ('source_supplied', 'needs_review', 'verified');

-- CreateEnum
CREATE TYPE "HealthCentreImportStatus" AS ENUM ('previewed', 'imported', 'failed');

-- AlterTable
ALTER TABLE "HealthCentre" ADD COLUMN     "googleMapsUrl" TEXT,
ADD COLUMN     "latitude" DOUBLE PRECISION,
ADD COLUMN     "locationVerificationStatus" "VerificationStatus" NOT NULL DEFAULT 'needs_verification',
ADD COLUMN     "longitude" DOUBLE PRECISION,
ADD COLUMN     "nameTelugu" TEXT,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "sourceDescription" TEXT,
ADD COLUMN     "sourceSheet" TEXT,
ADD COLUMN     "sourceWorkbook" TEXT,
ADD COLUMN     "verificationStatus" "HealthCentreVerificationStatus" NOT NULL DEFAULT 'needs_review',
ADD COLUMN     "villageId" TEXT,
ADD COLUMN     "villageName" TEXT,
ADD COLUMN     "villageTelugu" TEXT;

-- CreateTable
CREATE TABLE "HealthCentreSchedule" (
    "id" TEXT NOT NULL,
    "healthCentreId" TEXT NOT NULL,
    "scheduleKey" TEXT NOT NULL,
    "serialNumber" INTEGER,
    "weekNumber" INTEGER NOT NULL,
    "weekdayNumber" INTEGER NOT NULL,
    "weekday" TEXT NOT NULL,
    "startMinuteOfDay" INTEGER NOT NULL,
    "endMinuteOfDay" INTEGER NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "originalWeekText" TEXT,
    "originalDayText" TEXT,
    "originalCentreName" TEXT NOT NULL,
    "originalMandal" TEXT,
    "originalTimeText" TEXT NOT NULL,
    "originalStartTime" TEXT,
    "originalEndTime" TEXT,
    "sourceWorkbook" TEXT,
    "sourceSheet" TEXT,
    "sourceRowNumber" INTEGER,
    "verificationStatus" "HealthCentreVerificationStatus" NOT NULL DEFAULT 'source_supplied',
    "notes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HealthCentreSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthCentreWorkbookImport" (
    "id" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "sha256" TEXT,
    "status" "HealthCentreImportStatus" NOT NULL DEFAULT 'previewed',
    "englishRowCount" INTEGER NOT NULL DEFAULT 0,
    "teluguRowCount" INTEGER NOT NULL DEFAULT 0,
    "differenceCount" INTEGER NOT NULL DEFAULT 0,
    "duplicateReviewCount" INTEGER NOT NULL DEFAULT 0,
    "importedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "HealthCentreWorkbookImport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthCentreSourceRow" (
    "id" TEXT NOT NULL,
    "importId" TEXT NOT NULL,
    "sheetName" TEXT NOT NULL,
    "rowNumber" INTEGER NOT NULL,
    "serialNumberText" TEXT,
    "weekText" TEXT,
    "centreName" TEXT,
    "mandal" TEXT,
    "dayText" TEXT,
    "startTimeText" TEXT,
    "endTimeText" TEXT,
    "fullTimeText" TEXT,
    "rawValues" JSONB NOT NULL,
    "differenceFlags" JSONB,
    "reviewStatus" TEXT NOT NULL DEFAULT 'pending',
    "resolvedCentreId" TEXT,
    "scheduleId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HealthCentreSourceRow_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HealthCentreSchedule_weekNumber_weekdayNumber_isActive_idx" ON "HealthCentreSchedule"("weekNumber", "weekdayNumber", "isActive");

-- CreateIndex
CREATE INDEX "HealthCentreSchedule_healthCentreId_isActive_idx" ON "HealthCentreSchedule"("healthCentreId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "HealthCentreSchedule_healthCentreId_scheduleKey_key" ON "HealthCentreSchedule"("healthCentreId", "scheduleKey");

-- CreateIndex
CREATE INDEX "HealthCentreWorkbookImport_status_createdAt_idx" ON "HealthCentreWorkbookImport"("status", "createdAt");

-- CreateIndex
CREATE INDEX "HealthCentreSourceRow_resolvedCentreId_reviewStatus_idx" ON "HealthCentreSourceRow"("resolvedCentreId", "reviewStatus");

-- CreateIndex
CREATE UNIQUE INDEX "HealthCentreSourceRow_importId_sheetName_rowNumber_key" ON "HealthCentreSourceRow"("importId", "sheetName", "rowNumber");

-- AddForeignKey
ALTER TABLE "HealthCentre" ADD CONSTRAINT "HealthCentre_villageId_fkey" FOREIGN KEY ("villageId") REFERENCES "Village"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthCentreSchedule" ADD CONSTRAINT "HealthCentreSchedule_healthCentreId_fkey" FOREIGN KEY ("healthCentreId") REFERENCES "HealthCentre"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthCentreWorkbookImport" ADD CONSTRAINT "HealthCentreWorkbookImport_importedById_fkey" FOREIGN KEY ("importedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthCentreSourceRow" ADD CONSTRAINT "HealthCentreSourceRow_importId_fkey" FOREIGN KEY ("importId") REFERENCES "HealthCentreWorkbookImport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthCentreSourceRow" ADD CONSTRAINT "HealthCentreSourceRow_resolvedCentreId_fkey" FOREIGN KEY ("resolvedCentreId") REFERENCES "HealthCentre"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthCentreSourceRow" ADD CONSTRAINT "HealthCentreSourceRow_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "HealthCentreSchedule"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Preserve nullable coordinates and enforce geographic/time ranges in PostgreSQL.
ALTER TABLE "HealthCentre" ADD CONSTRAINT "HealthCentre_coordinates_pair_check"
  CHECK (("latitude" IS NULL) = ("longitude" IS NULL));
ALTER TABLE "HealthCentre" ADD CONSTRAINT "HealthCentre_latitude_range_check"
  CHECK ("latitude" IS NULL OR "latitude" BETWEEN -90 AND 90);
ALTER TABLE "HealthCentre" ADD CONSTRAINT "HealthCentre_longitude_range_check"
  CHECK ("longitude" IS NULL OR "longitude" BETWEEN -180 AND 180);
ALTER TABLE "HealthCentre" ADD CONSTRAINT "HealthCentre_verified_coordinates_check"
  CHECK ("locationVerificationStatus" <> 'verified' OR ("latitude" IS NOT NULL AND "longitude" IS NOT NULL));
ALTER TABLE "HealthCentreSchedule" ADD CONSTRAINT "HealthCentreSchedule_weekday_range_check"
  CHECK ("weekNumber" BETWEEN 1 AND 4 AND "weekdayNumber" BETWEEN 0 AND 6);
ALTER TABLE "HealthCentreSchedule" ADD CONSTRAINT "HealthCentreSchedule_time_range_check"
  CHECK ("startMinuteOfDay" BETWEEN 0 AND 1439 AND "endMinuteOfDay" BETWEEN 0 AND 1439 AND "endMinuteOfDay" > "startMinuteOfDay");
