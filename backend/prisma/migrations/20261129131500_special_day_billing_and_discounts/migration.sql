-- Special-Day Temporary Billing Permissions, Customer Deletion Requests, Pending Invoices, & Cashier Discount Cap

DO $$ BEGIN
  CREATE TYPE "SpecialPermissionType" AS ENUM ('SPECIAL_DAY_BILLING');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "DeletionRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

ALTER TYPE "InvoiceStatus" ADD VALUE IF NOT EXISTS 'PENDING';

ALTER TABLE "BillingConfig"
  ADD COLUMN IF NOT EXISTS "cashier_max_discount_pct" DOUBLE PRECISION NOT NULL DEFAULT 5;

ALTER TABLE "JewelleryPiece"
  ADD COLUMN IF NOT EXISTS "pending_invoice_id" TEXT;

CREATE INDEX IF NOT EXISTS "JewelleryPiece_pending_invoice_id_idx"
  ON "JewelleryPiece"("pending_invoice_id");

ALTER TABLE "JewelleryInvoice"
  ADD COLUMN IF NOT EXISTS "prepared_by_id" TEXT,
  ADD COLUMN IF NOT EXISTS "prepared_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "discount_applied_by_id" TEXT,
  ADD COLUMN IF NOT EXISTS "discount_applied_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "cancelled_by_id" TEXT,
  ADD COLUMN IF NOT EXISTS "cancelled_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "cancel_reason" TEXT;

DO $$ BEGIN
  ALTER TABLE "JewelleryInvoice"
    ADD CONSTRAINT "JewelleryInvoice_prepared_by_id_fkey"
    FOREIGN KEY ("prepared_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "JewelleryInvoice"
    ADD CONSTRAINT "JewelleryInvoice_discount_applied_by_id_fkey"
    FOREIGN KEY ("discount_applied_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "JewelleryInvoice"
    ADD CONSTRAINT "JewelleryInvoice_cancelled_by_id_fkey"
    FOREIGN KEY ("cancelled_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

CREATE INDEX IF NOT EXISTS "JewelleryInvoice_prepared_by_id_idx"
  ON "JewelleryInvoice"("prepared_by_id");

CREATE INDEX IF NOT EXISTS "JewelleryInvoice_status_idx"
  ON "JewelleryInvoice"("status");

CREATE TABLE IF NOT EXISTS "EmployeeTemporaryPermission" (
  "id" TEXT NOT NULL,
  "employee_id" TEXT NOT NULL,
  "permission_type" "SpecialPermissionType" NOT NULL,
  "is_enabled" BOOLEAN NOT NULL DEFAULT false,
  "enabled_by_id" TEXT,
  "enabled_at" TIMESTAMP(3),
  "disabled_by_id" TEXT,
  "disabled_at" TIMESTAMP(3),
  "reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EmployeeTemporaryPermission_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EmployeeTemporaryPermission_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "EmployeeTemporaryPermission_enabled_by_id_fkey" FOREIGN KEY ("enabled_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "EmployeeTemporaryPermission_disabled_by_id_fkey" FOREIGN KEY ("disabled_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "EmployeeTemporaryPermission_employee_id_permission_type_key"
  ON "EmployeeTemporaryPermission"("employee_id", "permission_type");

CREATE INDEX IF NOT EXISTS "EmployeeTemporaryPermission_permission_type_is_enabled_idx"
  ON "EmployeeTemporaryPermission"("permission_type", "is_enabled");

CREATE TABLE IF NOT EXISTS "CustomerDeletionRequest" (
  "id" TEXT NOT NULL,
  "customer_id" TEXT,
  "customer_phone" TEXT NOT NULL,
  "customer_name" TEXT,
  "requested_by_id" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "status" "DeletionRequestStatus" NOT NULL DEFAULT 'PENDING',
  "reviewed_by_id" TEXT,
  "reviewed_at" TIMESTAMP(3),
  "review_note" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CustomerDeletionRequest_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CustomerDeletionRequest_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "CustomerDeletionRequest_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "CustomerDeletionRequest_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "CustomerDeletionRequest_customer_id_idx"
  ON "CustomerDeletionRequest"("customer_id");

CREATE INDEX IF NOT EXISTS "CustomerDeletionRequest_requested_by_id_idx"
  ON "CustomerDeletionRequest"("requested_by_id");

CREATE INDEX IF NOT EXISTS "CustomerDeletionRequest_status_idx"
  ON "CustomerDeletionRequest"("status");
