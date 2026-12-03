-- Add customer registration details: DOB, marital status, anniversary date, PAN, optional GSTIN, and completion flag

DO $$ BEGIN
  CREATE TYPE "MaritalStatus" AS ENUM ('MARRIED', 'UNMARRIED');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

ALTER TABLE "Customer"
  ADD COLUMN IF NOT EXISTS "date_of_birth" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "marital_status" "MaritalStatus",
  ADD COLUMN IF NOT EXISTS "anniversary_date" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "pan_number" TEXT,
  ADD COLUMN IF NOT EXISTS "has_gst" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "gst_number" TEXT,
  ADD COLUMN IF NOT EXISTS "registration_completed" BOOLEAN NOT NULL DEFAULT false;

-- Preserve onboarding state for any pre-existing customers that already have a PIN and real name
UPDATE "Customer"
SET "registration_completed" = true
WHERE "pin_hash" IS NOT NULL
  AND "full_name" IS NOT NULL
  AND btrim("full_name") <> ''
  AND "full_name" NOT IN ('SARA Royal Patron', 'Walk-in Patron');
