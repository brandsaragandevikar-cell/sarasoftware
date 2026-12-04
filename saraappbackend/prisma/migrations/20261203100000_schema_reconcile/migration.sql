-- Brings databases built from the migration history in line with prisma/schema.prisma.
-- Every statement is idempotent, so it is safe on databases that were created with `prisma db push`.

-- Columns that were added to the schema without a migration
ALTER TABLE "Branch" ADD COLUMN IF NOT EXISTS "code" TEXT NOT NULL DEFAULT 'MAIN';
ALTER TABLE "Category" ADD COLUMN IF NOT EXISTS "image_url" TEXT;
ALTER TABLE "Collection" ADD COLUMN IF NOT EXISTS "image_url" TEXT;
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "gross_weight" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "net_weight" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "metadata" JSONB;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "employee_code" TEXT;

-- Branch codes must be unique: give any duplicate (e.g. several rows defaulted to 'MAIN') a distinct code first
UPDATE "Branch" b SET "code" = b."code" || '-' || left(b."id", 8)
FROM (
  SELECT "id", row_number() OVER (PARTITION BY "code" ORDER BY "created_at", "id") AS rn FROM "Branch"
) d
WHERE b."id" = d."id" AND d.rn > 1;
CREATE UNIQUE INDEX IF NOT EXISTS "Branch_code_key" ON "Branch"("code");
CREATE UNIQUE INDEX IF NOT EXISTS "User_employee_code_key" ON "User"("employee_code");

-- @updatedAt columns are set by Prisma Client and have no database default
ALTER TABLE "BarcodeInwardVoucher" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "BarcodeOutwardVoucher" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "BillingConfig" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "CustomerDeletionRequest" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "Department" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "DocumentSeries" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "EmployeeTemporaryPermission" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "InvoiceReversal" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "JewelleryPiece" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "PurchaseInwardVoucher" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "PurityMaster" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "SellingCounter" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "SellingCounterInwardVoucher" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "SellingCounterOutwardVoucher" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "Supplier" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "WhatsAppDeliveryAttempt" ALTER COLUMN "updated_at" DROP DEFAULT;

-- Product children are deleted together with their product (onDelete: Cascade)
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ProductBranch_product_id_fkey' AND confdeltype <> 'c') THEN
    ALTER TABLE "ProductBranch" DROP CONSTRAINT "ProductBranch_product_id_fkey";
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ProductBranch_product_id_fkey') THEN
    ALTER TABLE "ProductBranch" ADD CONSTRAINT "ProductBranch_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ProductComponent_product_id_fkey' AND confdeltype <> 'c') THEN
    ALTER TABLE "ProductComponent" DROP CONSTRAINT "ProductComponent_product_id_fkey";
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ProductComponent_product_id_fkey') THEN
    ALTER TABLE "ProductComponent" ADD CONSTRAINT "ProductComponent_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ProductImage_product_id_fkey' AND confdeltype <> 'c') THEN
    ALTER TABLE "ProductImage" DROP CONSTRAINT "ProductImage_product_id_fkey";
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ProductImage_product_id_fkey') THEN
    ALTER TABLE "ProductImage" ADD CONSTRAINT "ProductImage_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- Foreign keys declared in the schema but missing from earlier migrations
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BarcodeInwardVoucher_created_by_id_fkey') THEN
    ALTER TABLE "BarcodeInwardVoucher" ADD CONSTRAINT "BarcodeInwardVoucher_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BarcodeInwardVoucher_department_id_fkey') THEN
    ALTER TABLE "BarcodeInwardVoucher" ADD CONSTRAINT "BarcodeInwardVoucher_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BarcodeInwardVoucher_posted_by_id_fkey') THEN
    ALTER TABLE "BarcodeInwardVoucher" ADD CONSTRAINT "BarcodeInwardVoucher_posted_by_id_fkey" FOREIGN KEY ("posted_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BarcodeOutwardVoucher_created_by_id_fkey') THEN
    ALTER TABLE "BarcodeOutwardVoucher" ADD CONSTRAINT "BarcodeOutwardVoucher_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BarcodeOutwardVoucher_from_department_id_fkey') THEN
    ALTER TABLE "BarcodeOutwardVoucher" ADD CONSTRAINT "BarcodeOutwardVoucher_from_department_id_fkey" FOREIGN KEY ("from_department_id") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BarcodeOutwardVoucher_posted_by_id_fkey') THEN
    ALTER TABLE "BarcodeOutwardVoucher" ADD CONSTRAINT "BarcodeOutwardVoucher_posted_by_id_fkey" FOREIGN KEY ("posted_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'InvoiceReversal_approved_by_id_fkey') THEN
    ALTER TABLE "InvoiceReversal" ADD CONSTRAINT "InvoiceReversal_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'InvoiceReversal_inspected_by_id_fkey') THEN
    ALTER TABLE "InvoiceReversal" ADD CONSTRAINT "InvoiceReversal_inspected_by_id_fkey" FOREIGN KEY ("inspected_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'JewelleryPiece_barcode_tagged_by_id_fkey') THEN
    ALTER TABLE "JewelleryPiece" ADD CONSTRAINT "JewelleryPiece_barcode_tagged_by_id_fkey" FOREIGN KEY ("barcode_tagged_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'JewelleryPiece_category_id_fkey') THEN
    ALTER TABLE "JewelleryPiece" ADD CONSTRAINT "JewelleryPiece_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'JewelleryPiece_current_custodian_id_fkey') THEN
    ALTER TABLE "JewelleryPiece" ADD CONSTRAINT "JewelleryPiece_current_custodian_id_fkey" FOREIGN KEY ("current_custodian_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'JewelleryPiece_product_id_fkey') THEN
    ALTER TABLE "JewelleryPiece" ADD CONSTRAINT "JewelleryPiece_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'JewelleryPiece_weight_corrected_by_id_fkey') THEN
    ALTER TABLE "JewelleryPiece" ADD CONSTRAINT "JewelleryPiece_weight_corrected_by_id_fkey" FOREIGN KEY ("weight_corrected_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SellingCounterInwardItem_resolved_by_id_fkey') THEN
    ALTER TABLE "SellingCounterInwardItem" ADD CONSTRAINT "SellingCounterInwardItem_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SellingCounterInwardItem_scanned_by_id_fkey') THEN
    ALTER TABLE "SellingCounterInwardItem" ADD CONSTRAINT "SellingCounterInwardItem_scanned_by_id_fkey" FOREIGN KEY ("scanned_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SellingCounterInwardVoucher_created_by_id_fkey') THEN
    ALTER TABLE "SellingCounterInwardVoucher" ADD CONSTRAINT "SellingCounterInwardVoucher_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SellingCounterInwardVoucher_posted_by_id_fkey') THEN
    ALTER TABLE "SellingCounterInwardVoucher" ADD CONSTRAINT "SellingCounterInwardVoucher_posted_by_id_fkey" FOREIGN KEY ("posted_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SellingCounterOutwardItem_cashier_received_by_id_fkey') THEN
    ALTER TABLE "SellingCounterOutwardItem" ADD CONSTRAINT "SellingCounterOutwardItem_cashier_received_by_id_fkey" FOREIGN KEY ("cashier_received_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SellingCounterOutwardItem_return_confirmed_by_id_fkey') THEN
    ALTER TABLE "SellingCounterOutwardItem" ADD CONSTRAINT "SellingCounterOutwardItem_return_confirmed_by_id_fkey" FOREIGN KEY ("return_confirmed_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SellingCounterOutwardItem_return_requested_by_id_fkey') THEN
    ALTER TABLE "SellingCounterOutwardItem" ADD CONSTRAINT "SellingCounterOutwardItem_return_requested_by_id_fkey" FOREIGN KEY ("return_requested_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SellingCounterOutwardVoucher_assigned_cashier_id_fkey') THEN
    ALTER TABLE "SellingCounterOutwardVoucher" ADD CONSTRAINT "SellingCounterOutwardVoucher_assigned_cashier_id_fkey" FOREIGN KEY ("assigned_cashier_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SellingCounterOutwardVoucher_customer_id_fkey') THEN
    ALTER TABLE "SellingCounterOutwardVoucher" ADD CONSTRAINT "SellingCounterOutwardVoucher_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SellingCounterOutwardVoucher_return_confirmed_by_id_fkey') THEN
    ALTER TABLE "SellingCounterOutwardVoucher" ADD CONSTRAINT "SellingCounterOutwardVoucher_return_confirmed_by_id_fkey" FOREIGN KEY ("return_confirmed_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SellingCounterOutwardVoucher_return_requested_by_id_fkey') THEN
    ALTER TABLE "SellingCounterOutwardVoucher" ADD CONSTRAINT "SellingCounterOutwardVoucher_return_requested_by_id_fkey" FOREIGN KEY ("return_requested_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SellingCounterOutwardVoucher_sales_executive_id_fkey') THEN
    ALTER TABLE "SellingCounterOutwardVoucher" ADD CONSTRAINT "SellingCounterOutwardVoucher_sales_executive_id_fkey" FOREIGN KEY ("sales_executive_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockLedgerEntry_from_branch_id_fkey') THEN
    ALTER TABLE "StockLedgerEntry" ADD CONSTRAINT "StockLedgerEntry_from_branch_id_fkey" FOREIGN KEY ("from_branch_id") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockLedgerEntry_from_counter_id_fkey') THEN
    ALTER TABLE "StockLedgerEntry" ADD CONSTRAINT "StockLedgerEntry_from_counter_id_fkey" FOREIGN KEY ("from_counter_id") REFERENCES "SellingCounter"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockLedgerEntry_from_department_id_fkey') THEN
    ALTER TABLE "StockLedgerEntry" ADD CONSTRAINT "StockLedgerEntry_from_department_id_fkey" FOREIGN KEY ("from_department_id") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockLedgerEntry_performed_by_id_fkey') THEN
    ALTER TABLE "StockLedgerEntry" ADD CONSTRAINT "StockLedgerEntry_performed_by_id_fkey" FOREIGN KEY ("performed_by_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockLedgerEntry_to_branch_id_fkey') THEN
    ALTER TABLE "StockLedgerEntry" ADD CONSTRAINT "StockLedgerEntry_to_branch_id_fkey" FOREIGN KEY ("to_branch_id") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockLedgerEntry_to_counter_id_fkey') THEN
    ALTER TABLE "StockLedgerEntry" ADD CONSTRAINT "StockLedgerEntry_to_counter_id_fkey" FOREIGN KEY ("to_counter_id") REFERENCES "SellingCounter"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockLedgerEntry_to_department_id_fkey') THEN
    ALTER TABLE "StockLedgerEntry" ADD CONSTRAINT "StockLedgerEntry_to_department_id_fkey" FOREIGN KEY ("to_department_id") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'WhatsAppDeliveryAttempt_customer_id_fkey') THEN
    ALTER TABLE "WhatsAppDeliveryAttempt" ADD CONSTRAINT "WhatsAppDeliveryAttempt_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'WhatsAppDeliveryAttempt_requested_by_id_fkey') THEN
    ALTER TABLE "WhatsAppDeliveryAttempt" ADD CONSTRAINT "WhatsAppDeliveryAttempt_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
