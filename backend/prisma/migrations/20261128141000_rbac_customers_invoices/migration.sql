-- Incremental migration for Customer attribution/branch tracking and Itemized Jewellery Invoices

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'RegistrationSource') THEN
    CREATE TYPE "RegistrationSource" AS ENUM ('SELF_APP', 'STAFF_ASSISTED', 'ADMIN_PANEL');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'InvoiceStatus') THEN
    CREATE TYPE "InvoiceStatus" AS ENUM ('PAID', 'PARTIALLY_PAID', 'CANCELLED', 'REFUNDED');
  END IF;
END $$;

ALTER TABLE "Customer"
  ADD COLUMN IF NOT EXISTS "city" TEXT,
  ADD COLUMN IF NOT EXISTS "address" TEXT,
  ADD COLUMN IF NOT EXISTS "pincode" TEXT,
  ADD COLUMN IF NOT EXISTS "registration_source" "RegistrationSource" NOT NULL DEFAULT 'SELF_APP',
  ADD COLUMN IF NOT EXISTS "preferred_branch_id" TEXT,
  ADD COLUMN IF NOT EXISTS "created_by_employee_id" TEXT;

CREATE INDEX IF NOT EXISTS "Customer_preferred_branch_id_idx" ON "Customer"("preferred_branch_id");
CREATE INDEX IF NOT EXISTS "Customer_created_by_employee_id_idx" ON "Customer"("created_by_employee_id");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Customer_preferred_branch_id_fkey') THEN
    ALTER TABLE "Customer"
      ADD CONSTRAINT "Customer_preferred_branch_id_fkey"
      FOREIGN KEY ("preferred_branch_id") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Customer_created_by_employee_id_fkey') THEN
    ALTER TABLE "Customer"
      ADD CONSTRAINT "Customer_created_by_employee_id_fkey"
      FOREIGN KEY ("created_by_employee_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "JewelleryInvoice" (
  "id" TEXT NOT NULL,
  "invoice_number" TEXT NOT NULL,
  "customer_id" TEXT NOT NULL,
  "branch_id" TEXT NOT NULL,
  "sales_executive_id" TEXT,
  "cashier_id" TEXT,
  "subtotal" DOUBLE PRECISION NOT NULL,
  "making_charges_total" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "stone_charges_total" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "discount_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "gst_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "scheme_id" TEXT,
  "scheme_redeemed_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "total_amount" DOUBLE PRECISION NOT NULL,
  "amount_paid" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "balance_due" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "total_gold_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "status" "InvoiceStatus" NOT NULL DEFAULT 'PAID',
  "remarks" TEXT,
  "purchased_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "JewelleryInvoice_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "JewelleryInvoice_invoice_number_key" ON "JewelleryInvoice"("invoice_number");
CREATE INDEX IF NOT EXISTS "JewelleryInvoice_customer_id_idx" ON "JewelleryInvoice"("customer_id");
CREATE INDEX IF NOT EXISTS "JewelleryInvoice_branch_id_idx" ON "JewelleryInvoice"("branch_id");
CREATE INDEX IF NOT EXISTS "JewelleryInvoice_sales_executive_id_idx" ON "JewelleryInvoice"("sales_executive_id");
CREATE INDEX IF NOT EXISTS "JewelleryInvoice_cashier_id_idx" ON "JewelleryInvoice"("cashier_id");
CREATE INDEX IF NOT EXISTS "JewelleryInvoice_purchased_at_idx" ON "JewelleryInvoice"("purchased_at");

CREATE TABLE IF NOT EXISTS "JewelleryInvoiceItem" (
  "id" TEXT NOT NULL,
  "invoice_id" TEXT NOT NULL,
  "product_id" TEXT,
  "sku" TEXT,
  "item_name" TEXT NOT NULL,
  "category_name" TEXT,
  "material" TEXT NOT NULL DEFAULT 'GOLD',
  "purity" TEXT NOT NULL DEFAULT '22K',
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "gross_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "net_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "diamond_weight_ct" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "rate_per_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "metal_value" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "making_charge" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "stone_charge" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "discount_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "gst_rate" DOUBLE PRECISION NOT NULL DEFAULT 3,
  "gst_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "line_total" DOUBLE PRECISION NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "JewelleryInvoiceItem_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "JewelleryInvoiceItem_invoice_id_idx" ON "JewelleryInvoiceItem"("invoice_id");
CREATE INDEX IF NOT EXISTS "JewelleryInvoiceItem_product_id_idx" ON "JewelleryInvoiceItem"("product_id");

CREATE TABLE IF NOT EXISTS "InvoicePayment" (
  "id" TEXT NOT NULL,
  "receipt_number" TEXT NOT NULL,
  "invoice_id" TEXT NOT NULL,
  "customer_id" TEXT NOT NULL,
  "branch_id" TEXT NOT NULL,
  "amount" DOUBLE PRECISION NOT NULL,
  "payment_mode" "PaymentMode" NOT NULL,
  "transaction_reference" TEXT,
  "payment_status" "PaymentStatus" NOT NULL DEFAULT 'SUCCESSFUL',
  "recorded_by_employee_id" TEXT,
  "paid_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "remarks" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InvoicePayment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "InvoicePayment_receipt_number_key" ON "InvoicePayment"("receipt_number");
CREATE INDEX IF NOT EXISTS "InvoicePayment_invoice_id_idx" ON "InvoicePayment"("invoice_id");
CREATE INDEX IF NOT EXISTS "InvoicePayment_customer_id_idx" ON "InvoicePayment"("customer_id");
CREATE INDEX IF NOT EXISTS "InvoicePayment_branch_id_idx" ON "InvoicePayment"("branch_id");
CREATE INDEX IF NOT EXISTS "InvoicePayment_paid_at_idx" ON "InvoicePayment"("paid_at");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'JewelleryInvoice_customer_id_fkey') THEN
    ALTER TABLE "JewelleryInvoice" ADD CONSTRAINT "JewelleryInvoice_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'JewelleryInvoice_branch_id_fkey') THEN
    ALTER TABLE "JewelleryInvoice" ADD CONSTRAINT "JewelleryInvoice_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'JewelleryInvoice_sales_executive_id_fkey') THEN
    ALTER TABLE "JewelleryInvoice" ADD CONSTRAINT "JewelleryInvoice_sales_executive_id_fkey" FOREIGN KEY ("sales_executive_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'JewelleryInvoice_cashier_id_fkey') THEN
    ALTER TABLE "JewelleryInvoice" ADD CONSTRAINT "JewelleryInvoice_cashier_id_fkey" FOREIGN KEY ("cashier_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'JewelleryInvoice_scheme_id_fkey') THEN
    ALTER TABLE "JewelleryInvoice" ADD CONSTRAINT "JewelleryInvoice_scheme_id_fkey" FOREIGN KEY ("scheme_id") REFERENCES "Scheme"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'JewelleryInvoiceItem_invoice_id_fkey') THEN
    ALTER TABLE "JewelleryInvoiceItem" ADD CONSTRAINT "JewelleryInvoiceItem_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "JewelleryInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'JewelleryInvoiceItem_product_id_fkey') THEN
    ALTER TABLE "JewelleryInvoiceItem" ADD CONSTRAINT "JewelleryInvoiceItem_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'InvoicePayment_invoice_id_fkey') THEN
    ALTER TABLE "InvoicePayment" ADD CONSTRAINT "InvoicePayment_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "JewelleryInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'InvoicePayment_customer_id_fkey') THEN
    ALTER TABLE "InvoicePayment" ADD CONSTRAINT "InvoicePayment_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'InvoicePayment_branch_id_fkey') THEN
    ALTER TABLE "InvoicePayment" ADD CONSTRAINT "InvoicePayment_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'InvoicePayment_recorded_by_employee_id_fkey') THEN
    ALTER TABLE "InvoicePayment" ADD CONSTRAINT "InvoicePayment_recorded_by_employee_id_fkey" FOREIGN KEY ("recorded_by_employee_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- Allow staff accounts to be created with mobile number only (no email required)
ALTER TABLE "User" ALTER COLUMN "email" DROP NOT NULL;
