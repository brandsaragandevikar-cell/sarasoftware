-- Gold Jewellery Lifecycle Schema Migration
-- Preserves full links across Purchase Inward -> Piece/Barcode -> Stock Ledger -> Selling Counter -> Sales Invoice & Payment

ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'SUPERVISOR';
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'PURCHASE_OPERATOR';
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'BARCODE_OPERATOR';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'DepartmentType') THEN
    CREATE TYPE "DepartmentType" AS ENUM ('PURCHASE', 'BARCODE', 'SELLING_COUNTER', 'BILLING', 'AUDIT');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'VoucherStatus') THEN
    CREATE TYPE "VoucherStatus" AS ENUM ('DRAFT', 'POSTED', 'PARTIALLY_RECEIVED', 'COMPLETED', 'REVERSED', 'CANCELLED');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'PieceStatus') THEN
    CREATE TYPE "PieceStatus" AS ENUM ('MAIN_PURCHASE', 'MAIN_BARCODE', 'IN_TRANSIT', 'COUNTER_AVAILABLE', 'PENDING_BILLING', 'DISCREPANCY_HOLD', 'SOLD');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'DiscrepancyType') THEN
    CREATE TYPE "DiscrepancyType" AS ENUM ('NONE', 'WEIGHT_MISMATCH', 'MISSING', 'DAMAGED');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'CounterInwardItemStatus') THEN
    CREATE TYPE "CounterInwardItemStatus" AS ENUM ('PENDING', 'ACCEPTED', 'MISSING', 'DAMAGED', 'WEIGHT_MISMATCH');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'CounterOutwardStatus') THEN
    CREATE TYPE "CounterOutwardStatus" AS ENUM ('DRAFT', 'HANDED_OVER', 'RETURN_REQUESTED', 'RETURNED', 'BILLED', 'CANCELLED');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'WhatsAppDeliveryStatus') THEN
    CREATE TYPE "WhatsAppDeliveryStatus" AS ENUM ('QUEUED', 'SENT', 'DELIVERED', 'FAILED');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'RoundingMode') THEN
    CREATE TYPE "RoundingMode" AS ENUM ('NEAREST_RUPEE', 'ROUND_UP', 'ROUND_DOWN', 'NONE');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'DocumentSeriesType') THEN
    CREATE TYPE "DocumentSeriesType" AS ENUM ('PURCHASE_INWARD', 'BARCODE_INWARD', 'BARCODE_OUTWARD', 'COUNTER_INWARD', 'COUNTER_OUTWARD', 'SALES_INVOICE', 'INVOICE_REVERSAL');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'RestockDecision') THEN
    CREATE TYPE "RestockDecision" AS ENUM ('PENDING_INSPECTION', 'RESTOCK_TO_COUNTER', 'HOLD_DISCREPANCY', 'SCRAP_OR_WRITE_OFF');
  END IF;
END $$;

ALTER TABLE "Branch"
  ADD COLUMN IF NOT EXISTS "is_main_hub" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "EmployeeBranch"
  ADD COLUMN IF NOT EXISTS "department_id" TEXT,
  ADD COLUMN IF NOT EXISTS "selling_counter_id" TEXT;

CREATE INDEX IF NOT EXISTS "EmployeeBranch_department_id_idx" ON "EmployeeBranch"("department_id");
CREATE INDEX IF NOT EXISTS "EmployeeBranch_selling_counter_id_idx" ON "EmployeeBranch"("selling_counter_id");

CREATE TABLE IF NOT EXISTS "Department" (
  "id" TEXT NOT NULL,
  "branch_id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "type" "DepartmentType" NOT NULL,
  "status" "Status" NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Department_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "Department_branch_id_code_key" ON "Department"("branch_id", "code");
CREATE INDEX IF NOT EXISTS "Department_branch_id_idx" ON "Department"("branch_id");

CREATE TABLE IF NOT EXISTS "SellingCounter" (
  "id" TEXT NOT NULL,
  "branch_id" TEXT NOT NULL,
  "department_id" TEXT,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "status" "Status" NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SellingCounter_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "SellingCounter_branch_id_code_key" ON "SellingCounter"("branch_id", "code");
CREATE INDEX IF NOT EXISTS "SellingCounter_branch_id_idx" ON "SellingCounter"("branch_id");

CREATE TABLE IF NOT EXISTS "Supplier" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "contact_person" TEXT,
  "phone" TEXT,
  "email" TEXT,
  "gstin" TEXT,
  "address" TEXT,
  "city" TEXT,
  "status" "Status" NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "Supplier_code_key" ON "Supplier"("code");

CREATE TABLE IF NOT EXISTS "PurityMaster" (
  "id" TEXT NOT NULL,
  "material" TEXT NOT NULL,
  "purity" TEXT NOT NULL,
  "fineness_pct" DOUBLE PRECISION NOT NULL DEFAULT 91.6,
  "display_order" INTEGER NOT NULL DEFAULT 0,
  "status" "Status" NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PurityMaster_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "PurityMaster_material_purity_key" ON "PurityMaster"("material", "purity");

CREATE TABLE IF NOT EXISTS "DocumentSeries" (
  "id" TEXT NOT NULL,
  "branch_id" TEXT,
  "doc_type" "DocumentSeriesType" NOT NULL,
  "prefix" TEXT NOT NULL,
  "fiscal_year" TEXT NOT NULL DEFAULT '2026-27',
  "next_seq" INTEGER NOT NULL DEFAULT 1,
  "padding" INTEGER NOT NULL DEFAULT 5,
  "status" "Status" NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DocumentSeries_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "DocumentSeries_branch_id_doc_type_fiscal_year_key" ON "DocumentSeries"("branch_id", "doc_type", "fiscal_year");
CREATE INDEX IF NOT EXISTS "DocumentSeries_doc_type_idx" ON "DocumentSeries"("doc_type");

CREATE TABLE IF NOT EXISTS "BillingConfig" (
  "id" TEXT NOT NULL,
  "branch_id" TEXT,
  "default_gst_rate" DOUBLE PRECISION NOT NULL DEFAULT 3,
  "rounding_mode" "RoundingMode" NOT NULL DEFAULT 'NEAREST_RUPEE',
  "default_making_charge_pct" DOUBLE PRECISION NOT NULL DEFAULT 12,
  "allow_manual_rate_override" BOOLEAN NOT NULL DEFAULT true,
  "require_customer_phone" BOOLEAN NOT NULL DEFAULT true,
  "require_supervisor_for_reversal" BOOLEAN NOT NULL DEFAULT true,
  "reversal_window_days" INTEGER NOT NULL DEFAULT 30,
  "whatsapp_enabled" BOOLEAN NOT NULL DEFAULT true,
  "updated_by_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BillingConfig_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "BillingConfig_branch_id_key" ON "BillingConfig"("branch_id");

CREATE TABLE IF NOT EXISTS "PurchaseInwardVoucher" (
  "id" TEXT NOT NULL,
  "voucher_number" TEXT NOT NULL,
  "branch_id" TEXT NOT NULL,
  "department_id" TEXT,
  "supplier_id" TEXT NOT NULL,
  "supplier_bill_number" TEXT NOT NULL,
  "supplier_bill_date" TIMESTAMP(3) NOT NULL,
  "status" "VoucherStatus" NOT NULL DEFAULT 'DRAFT',
  "total_pieces" INTEGER NOT NULL DEFAULT 0,
  "total_gross_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "total_net_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "total_stone_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "total_purchase_value" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "request_key" TEXT,
  "remarks" TEXT,
  "correction_reason" TEXT,
  "reversed_voucher_id" TEXT,
  "created_by_id" TEXT NOT NULL,
  "posted_by_id" TEXT,
  "posted_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PurchaseInwardVoucher_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "PurchaseInwardVoucher_voucher_number_key" ON "PurchaseInwardVoucher"("voucher_number");
CREATE UNIQUE INDEX IF NOT EXISTS "PurchaseInwardVoucher_request_key_key" ON "PurchaseInwardVoucher"("request_key");
CREATE INDEX IF NOT EXISTS "PurchaseInwardVoucher_branch_id_idx" ON "PurchaseInwardVoucher"("branch_id");
CREATE INDEX IF NOT EXISTS "PurchaseInwardVoucher_supplier_id_idx" ON "PurchaseInwardVoucher"("supplier_id");
CREATE INDEX IF NOT EXISTS "PurchaseInwardVoucher_status_idx" ON "PurchaseInwardVoucher"("status");

CREATE TABLE IF NOT EXISTS "PurchaseInwardLine" (
  "id" TEXT NOT NULL,
  "purchase_inward_id" TEXT NOT NULL,
  "line_no" INTEGER NOT NULL,
  "product_id" TEXT,
  "category_id" TEXT,
  "item_name" TEXT NOT NULL,
  "design_code" TEXT,
  "material" TEXT NOT NULL DEFAULT 'GOLD',
  "purity" TEXT NOT NULL DEFAULT '22K',
  "pieces_count" INTEGER NOT NULL DEFAULT 1,
  "gross_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "net_gold_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "stone_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "diamond_weight_ct" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "huid" TEXT,
  "purchase_value" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PurchaseInwardLine_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "PurchaseInwardLine_purchase_inward_id_idx" ON "PurchaseInwardLine"("purchase_inward_id");
CREATE INDEX IF NOT EXISTS "PurchaseInwardLine_product_id_idx" ON "PurchaseInwardLine"("product_id");

CREATE TABLE IF NOT EXISTS "JewelleryPiece" (
  "id" TEXT NOT NULL,
  "piece_code" TEXT NOT NULL,
  "barcode" TEXT,
  "barcode_tagged_at" TIMESTAMP(3),
  "barcode_tagged_by_id" TEXT,
  "label_print_count" INTEGER NOT NULL DEFAULT 0,
  "purchase_inward_id" TEXT NOT NULL,
  "purchase_inward_line_id" TEXT NOT NULL,
  "product_id" TEXT,
  "category_id" TEXT,
  "item_name" TEXT NOT NULL,
  "design_code" TEXT,
  "material" TEXT NOT NULL DEFAULT 'GOLD',
  "purity" TEXT NOT NULL DEFAULT '22K',
  "huid" TEXT,
  "gross_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "net_gold_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "stone_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "diamond_weight_ct" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "actual_gross_weight_gm" DOUBLE PRECISION,
  "actual_net_weight_gm" DOUBLE PRECISION,
  "actual_stone_weight_gm" DOUBLE PRECISION,
  "purchase_cost" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "current_status" "PieceStatus" NOT NULL DEFAULT 'MAIN_PURCHASE',
  "current_branch_id" TEXT NOT NULL,
  "current_department_id" TEXT,
  "current_counter_id" TEXT,
  "current_custodian_id" TEXT,
  "is_blocked_for_dispatch" BOOLEAN NOT NULL DEFAULT false,
  "is_blocked_for_billing" BOOLEAN NOT NULL DEFAULT false,
  "discrepancy_type" "DiscrepancyType" NOT NULL DEFAULT 'NONE',
  "block_reason" TEXT,
  "weight_corrected_by_id" TEXT,
  "weight_corrected_at" TIMESTAMP(3),
  "weight_correction_reason" TEXT,
  "current_counter_outward_id" TEXT,
  "sold_invoice_id" TEXT,
  "sold_invoice_item_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "JewelleryPiece_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "JewelleryPiece_piece_code_key" ON "JewelleryPiece"("piece_code");
CREATE UNIQUE INDEX IF NOT EXISTS "JewelleryPiece_barcode_key" ON "JewelleryPiece"("barcode");
CREATE INDEX IF NOT EXISTS "JewelleryPiece_purchase_inward_id_idx" ON "JewelleryPiece"("purchase_inward_id");
CREATE INDEX IF NOT EXISTS "JewelleryPiece_purchase_inward_line_id_idx" ON "JewelleryPiece"("purchase_inward_line_id");
CREATE INDEX IF NOT EXISTS "JewelleryPiece_current_status_idx" ON "JewelleryPiece"("current_status");
CREATE INDEX IF NOT EXISTS "JewelleryPiece_current_branch_id_idx" ON "JewelleryPiece"("current_branch_id");
CREATE INDEX IF NOT EXISTS "JewelleryPiece_current_counter_id_idx" ON "JewelleryPiece"("current_counter_id");
CREATE INDEX IF NOT EXISTS "JewelleryPiece_current_counter_outward_id_idx" ON "JewelleryPiece"("current_counter_outward_id");
CREATE INDEX IF NOT EXISTS "JewelleryPiece_sold_invoice_id_idx" ON "JewelleryPiece"("sold_invoice_id");

CREATE TABLE IF NOT EXISTS "BarcodeInwardVoucher" (
  "id" TEXT NOT NULL,
  "voucher_number" TEXT NOT NULL,
  "purchase_inward_id" TEXT NOT NULL,
  "branch_id" TEXT NOT NULL,
  "department_id" TEXT,
  "status" "VoucherStatus" NOT NULL DEFAULT 'DRAFT',
  "total_pieces" INTEGER NOT NULL DEFAULT 0,
  "total_gross_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "total_net_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "request_key" TEXT,
  "remarks" TEXT,
  "correction_reason" TEXT,
  "reversed_voucher_id" TEXT,
  "created_by_id" TEXT NOT NULL,
  "posted_by_id" TEXT,
  "posted_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BarcodeInwardVoucher_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "BarcodeInwardVoucher_voucher_number_key" ON "BarcodeInwardVoucher"("voucher_number");
CREATE UNIQUE INDEX IF NOT EXISTS "BarcodeInwardVoucher_request_key_key" ON "BarcodeInwardVoucher"("request_key");
CREATE INDEX IF NOT EXISTS "BarcodeInwardVoucher_purchase_inward_id_idx" ON "BarcodeInwardVoucher"("purchase_inward_id");
CREATE INDEX IF NOT EXISTS "BarcodeInwardVoucher_branch_id_idx" ON "BarcodeInwardVoucher"("branch_id");
CREATE INDEX IF NOT EXISTS "BarcodeInwardVoucher_status_idx" ON "BarcodeInwardVoucher"("status");

CREATE TABLE IF NOT EXISTS "BarcodeInwardItem" (
  "id" TEXT NOT NULL,
  "barcode_inward_id" TEXT NOT NULL,
  "piece_id" TEXT NOT NULL,
  "received_gross_weight_gm" DOUBLE PRECISION NOT NULL,
  "received_net_weight_gm" DOUBLE PRECISION NOT NULL,
  "received_stone_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "has_weight_mismatch" BOOLEAN NOT NULL DEFAULT false,
  "mismatch_note" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BarcodeInwardItem_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "BarcodeInwardItem_barcode_inward_id_piece_id_key" ON "BarcodeInwardItem"("barcode_inward_id", "piece_id");
CREATE INDEX IF NOT EXISTS "BarcodeInwardItem_piece_id_idx" ON "BarcodeInwardItem"("piece_id");

CREATE TABLE IF NOT EXISTS "BarcodeOutwardVoucher" (
  "id" TEXT NOT NULL,
  "voucher_number" TEXT NOT NULL,
  "from_branch_id" TEXT NOT NULL,
  "from_department_id" TEXT,
  "to_branch_id" TEXT NOT NULL,
  "to_counter_id" TEXT NOT NULL,
  "status" "VoucherStatus" NOT NULL DEFAULT 'DRAFT',
  "total_pieces" INTEGER NOT NULL DEFAULT 0,
  "total_gross_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "total_net_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "request_key" TEXT,
  "remarks" TEXT,
  "correction_reason" TEXT,
  "reversed_voucher_id" TEXT,
  "created_by_id" TEXT NOT NULL,
  "posted_by_id" TEXT,
  "posted_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BarcodeOutwardVoucher_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "BarcodeOutwardVoucher_voucher_number_key" ON "BarcodeOutwardVoucher"("voucher_number");
CREATE UNIQUE INDEX IF NOT EXISTS "BarcodeOutwardVoucher_request_key_key" ON "BarcodeOutwardVoucher"("request_key");
CREATE INDEX IF NOT EXISTS "BarcodeOutwardVoucher_from_branch_id_idx" ON "BarcodeOutwardVoucher"("from_branch_id");
CREATE INDEX IF NOT EXISTS "BarcodeOutwardVoucher_to_branch_id_idx" ON "BarcodeOutwardVoucher"("to_branch_id");
CREATE INDEX IF NOT EXISTS "BarcodeOutwardVoucher_to_counter_id_idx" ON "BarcodeOutwardVoucher"("to_counter_id");
CREATE INDEX IF NOT EXISTS "BarcodeOutwardVoucher_status_idx" ON "BarcodeOutwardVoucher"("status");

CREATE TABLE IF NOT EXISTS "BarcodeOutwardItem" (
  "id" TEXT NOT NULL,
  "barcode_outward_id" TEXT NOT NULL,
  "piece_id" TEXT NOT NULL,
  "barcode_snapshot" TEXT NOT NULL,
  "gross_weight_gm" DOUBLE PRECISION NOT NULL,
  "net_gold_weight_gm" DOUBLE PRECISION NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BarcodeOutwardItem_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "BarcodeOutwardItem_barcode_outward_id_piece_id_key" ON "BarcodeOutwardItem"("barcode_outward_id", "piece_id");
CREATE INDEX IF NOT EXISTS "BarcodeOutwardItem_piece_id_idx" ON "BarcodeOutwardItem"("piece_id");

CREATE TABLE IF NOT EXISTS "SellingCounterInwardVoucher" (
  "id" TEXT NOT NULL,
  "voucher_number" TEXT NOT NULL,
  "barcode_outward_id" TEXT NOT NULL,
  "branch_id" TEXT NOT NULL,
  "counter_id" TEXT NOT NULL,
  "status" "VoucherStatus" NOT NULL DEFAULT 'DRAFT',
  "expected_pieces" INTEGER NOT NULL DEFAULT 0,
  "accepted_pieces" INTEGER NOT NULL DEFAULT 0,
  "pending_pieces" INTEGER NOT NULL DEFAULT 0,
  "discrepancy_pieces" INTEGER NOT NULL DEFAULT 0,
  "request_key" TEXT,
  "remarks" TEXT,
  "correction_reason" TEXT,
  "created_by_id" TEXT NOT NULL,
  "posted_by_id" TEXT,
  "posted_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SellingCounterInwardVoucher_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "SellingCounterInwardVoucher_voucher_number_key" ON "SellingCounterInwardVoucher"("voucher_number");
CREATE UNIQUE INDEX IF NOT EXISTS "SellingCounterInwardVoucher_request_key_key" ON "SellingCounterInwardVoucher"("request_key");
CREATE INDEX IF NOT EXISTS "SellingCounterInwardVoucher_barcode_outward_id_idx" ON "SellingCounterInwardVoucher"("barcode_outward_id");
CREATE INDEX IF NOT EXISTS "SellingCounterInwardVoucher_branch_id_idx" ON "SellingCounterInwardVoucher"("branch_id");
CREATE INDEX IF NOT EXISTS "SellingCounterInwardVoucher_counter_id_idx" ON "SellingCounterInwardVoucher"("counter_id");
CREATE INDEX IF NOT EXISTS "SellingCounterInwardVoucher_status_idx" ON "SellingCounterInwardVoucher"("status");

CREATE TABLE IF NOT EXISTS "SellingCounterInwardItem" (
  "id" TEXT NOT NULL,
  "counter_inward_id" TEXT NOT NULL,
  "piece_id" TEXT NOT NULL,
  "barcode_snapshot" TEXT NOT NULL,
  "receipt_status" "CounterInwardItemStatus" NOT NULL DEFAULT 'PENDING',
  "received_gross_weight_gm" DOUBLE PRECISION,
  "received_net_weight_gm" DOUBLE PRECISION,
  "discrepancy_type" "DiscrepancyType" NOT NULL DEFAULT 'NONE',
  "discrepancy_note" TEXT,
  "resolved_by_id" TEXT,
  "resolved_at" TIMESTAMP(3),
  "resolution_note" TEXT,
  "scanned_at" TIMESTAMP(3),
  "scanned_by_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SellingCounterInwardItem_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "SellingCounterInwardItem_counter_inward_id_piece_id_key" ON "SellingCounterInwardItem"("counter_inward_id", "piece_id");
CREATE INDEX IF NOT EXISTS "SellingCounterInwardItem_piece_id_idx" ON "SellingCounterInwardItem"("piece_id");

CREATE TABLE IF NOT EXISTS "SellingCounterOutwardVoucher" (
  "id" TEXT NOT NULL,
  "voucher_number" TEXT NOT NULL,
  "branch_id" TEXT NOT NULL,
  "counter_id" TEXT NOT NULL,
  "sales_executive_id" TEXT NOT NULL,
  "customer_id" TEXT,
  "customer_name" TEXT,
  "customer_phone" TEXT,
  "purpose" TEXT NOT NULL DEFAULT 'CASHIER_HANDOVER',
  "status" "CounterOutwardStatus" NOT NULL DEFAULT 'HANDED_OVER',
  "total_pieces" INTEGER NOT NULL DEFAULT 0,
  "total_net_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "request_key" TEXT,
  "remarks" TEXT,
  "handed_over_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "return_requested_at" TIMESTAMP(3),
  "return_requested_by_id" TEXT,
  "return_reason" TEXT,
  "return_confirmed_at" TIMESTAMP(3),
  "return_confirmed_by_id" TEXT,
  "billed_invoice_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SellingCounterOutwardVoucher_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "SellingCounterOutwardVoucher_voucher_number_key" ON "SellingCounterOutwardVoucher"("voucher_number");
CREATE UNIQUE INDEX IF NOT EXISTS "SellingCounterOutwardVoucher_request_key_key" ON "SellingCounterOutwardVoucher"("request_key");
CREATE INDEX IF NOT EXISTS "SellingCounterOutwardVoucher_branch_id_idx" ON "SellingCounterOutwardVoucher"("branch_id");
CREATE INDEX IF NOT EXISTS "SellingCounterOutwardVoucher_counter_id_idx" ON "SellingCounterOutwardVoucher"("counter_id");
CREATE INDEX IF NOT EXISTS "SellingCounterOutwardVoucher_sales_executive_id_idx" ON "SellingCounterOutwardVoucher"("sales_executive_id");
CREATE INDEX IF NOT EXISTS "SellingCounterOutwardVoucher_status_idx" ON "SellingCounterOutwardVoucher"("status");

CREATE TABLE IF NOT EXISTS "SellingCounterOutwardItem" (
  "id" TEXT NOT NULL,
  "counter_outward_id" TEXT NOT NULL,
  "piece_id" TEXT NOT NULL,
  "source_counter_inward_id" TEXT,
  "barcode_snapshot" TEXT NOT NULL,
  "item_status" TEXT NOT NULL DEFAULT 'HANDED_OVER',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SellingCounterOutwardItem_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "SellingCounterOutwardItem_counter_outward_id_piece_id_key" ON "SellingCounterOutwardItem"("counter_outward_id", "piece_id");
CREATE INDEX IF NOT EXISTS "SellingCounterOutwardItem_piece_id_idx" ON "SellingCounterOutwardItem"("piece_id");

CREATE TABLE IF NOT EXISTS "StockLedgerEntry" (
  "id" TEXT NOT NULL,
  "piece_id" TEXT NOT NULL,
  "from_status" "PieceStatus",
  "to_status" "PieceStatus" NOT NULL,
  "from_branch_id" TEXT,
  "to_branch_id" TEXT,
  "from_department_id" TEXT,
  "to_department_id" TEXT,
  "from_counter_id" TEXT,
  "to_counter_id" TEXT,
  "voucher_type" TEXT NOT NULL,
  "voucher_id" TEXT NOT NULL,
  "voucher_number" TEXT NOT NULL,
  "performed_by_id" TEXT NOT NULL,
  "notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StockLedgerEntry_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "StockLedgerEntry_piece_id_idx" ON "StockLedgerEntry"("piece_id");
CREATE INDEX IF NOT EXISTS "StockLedgerEntry_voucher_type_voucher_id_idx" ON "StockLedgerEntry"("voucher_type", "voucher_id");
CREATE INDEX IF NOT EXISTS "StockLedgerEntry_to_branch_id_idx" ON "StockLedgerEntry"("to_branch_id");
CREATE INDEX IF NOT EXISTS "StockLedgerEntry_created_at_idx" ON "StockLedgerEntry"("created_at");

ALTER TABLE "JewelleryInvoice"
  ADD COLUMN IF NOT EXISTS "selling_counter_id" TEXT,
  ADD COLUMN IF NOT EXISTS "selling_counter_outward_id" TEXT,
  ADD COLUMN IF NOT EXISTS "rounding_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "is_finalized" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "finalized_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN IF NOT EXISTS "request_key" TEXT,
  ADD COLUMN IF NOT EXISTS "print_count" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "last_printed_at" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "JewelleryInvoice_request_key_key" ON "JewelleryInvoice"("request_key");
CREATE INDEX IF NOT EXISTS "JewelleryInvoice_selling_counter_outward_id_idx" ON "JewelleryInvoice"("selling_counter_outward_id");

ALTER TABLE "JewelleryInvoiceItem"
  ADD COLUMN IF NOT EXISTS "piece_id" TEXT,
  ADD COLUMN IF NOT EXISTS "barcode" TEXT,
  ADD COLUMN IF NOT EXISTS "purchase_inward_line_id" TEXT,
  ADD COLUMN IF NOT EXISTS "selling_counter_outward_id" TEXT,
  ADD COLUMN IF NOT EXISTS "stone_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS "JewelleryInvoiceItem_piece_id_idx" ON "JewelleryInvoiceItem"("piece_id");
CREATE INDEX IF NOT EXISTS "JewelleryInvoiceItem_barcode_idx" ON "JewelleryInvoiceItem"("barcode");
CREATE INDEX IF NOT EXISTS "JewelleryInvoiceItem_purchase_inward_line_id_idx" ON "JewelleryInvoiceItem"("purchase_inward_line_id");

CREATE TABLE IF NOT EXISTS "InvoiceReversal" (
  "id" TEXT NOT NULL,
  "reversal_number" TEXT NOT NULL,
  "invoice_id" TEXT NOT NULL,
  "branch_id" TEXT NOT NULL,
  "reversal_type" TEXT NOT NULL DEFAULT 'RETURN',
  "reason" TEXT NOT NULL,
  "refund_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "approved_by_id" TEXT NOT NULL,
  "restock_decision" "RestockDecision" NOT NULL DEFAULT 'PENDING_INSPECTION',
  "inspected_by_id" TEXT,
  "inspected_at" TIMESTAMP(3),
  "inspection_note" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InvoiceReversal_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "InvoiceReversal_reversal_number_key" ON "InvoiceReversal"("reversal_number");
CREATE INDEX IF NOT EXISTS "InvoiceReversal_invoice_id_idx" ON "InvoiceReversal"("invoice_id");
CREATE INDEX IF NOT EXISTS "InvoiceReversal_branch_id_idx" ON "InvoiceReversal"("branch_id");

CREATE TABLE IF NOT EXISTS "WhatsAppDeliveryAttempt" (
  "id" TEXT NOT NULL,
  "invoice_id" TEXT NOT NULL,
  "customer_id" TEXT,
  "recipient_phone" TEXT NOT NULL,
  "provider" TEXT NOT NULL DEFAULT 'SARACRM',
  "status" "WhatsAppDeliveryStatus" NOT NULL DEFAULT 'QUEUED',
  "attempt_number" INTEGER NOT NULL DEFAULT 1,
  "provider_message_id" TEXT,
  "provider_conversation_id" TEXT,
  "provider_contact_id" TEXT,
  "media_token" TEXT NOT NULL,
  "failure_reason" TEXT,
  "provider_response" JSONB,
  "requested_by_id" TEXT,
  "sent_at" TIMESTAMP(3),
  "delivered_at" TIMESTAMP(3),
  "failed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WhatsAppDeliveryAttempt_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "WhatsAppDeliveryAttempt_provider_message_id_key" ON "WhatsAppDeliveryAttempt"("provider_message_id");
CREATE UNIQUE INDEX IF NOT EXISTS "WhatsAppDeliveryAttempt_media_token_key" ON "WhatsAppDeliveryAttempt"("media_token");
CREATE INDEX IF NOT EXISTS "WhatsAppDeliveryAttempt_invoice_id_idx" ON "WhatsAppDeliveryAttempt"("invoice_id");
CREATE INDEX IF NOT EXISTS "WhatsAppDeliveryAttempt_status_idx" ON "WhatsAppDeliveryAttempt"("status");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'EmployeeBranch_department_id_fkey') THEN
    ALTER TABLE "EmployeeBranch" ADD CONSTRAINT "EmployeeBranch_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'EmployeeBranch_selling_counter_id_fkey') THEN
    ALTER TABLE "EmployeeBranch" ADD CONSTRAINT "EmployeeBranch_selling_counter_id_fkey" FOREIGN KEY ("selling_counter_id") REFERENCES "SellingCounter"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Department_branch_id_fkey') THEN
    ALTER TABLE "Department" ADD CONSTRAINT "Department_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SellingCounter_branch_id_fkey') THEN
    ALTER TABLE "SellingCounter" ADD CONSTRAINT "SellingCounter_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SellingCounter_department_id_fkey') THEN
    ALTER TABLE "SellingCounter" ADD CONSTRAINT "SellingCounter_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'DocumentSeries_branch_id_fkey') THEN
    ALTER TABLE "DocumentSeries" ADD CONSTRAINT "DocumentSeries_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BillingConfig_branch_id_fkey') THEN
    ALTER TABLE "BillingConfig" ADD CONSTRAINT "BillingConfig_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BillingConfig_updated_by_id_fkey') THEN
    ALTER TABLE "BillingConfig" ADD CONSTRAINT "BillingConfig_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PurchaseInwardVoucher_branch_id_fkey') THEN
    ALTER TABLE "PurchaseInwardVoucher" ADD CONSTRAINT "PurchaseInwardVoucher_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PurchaseInwardVoucher_department_id_fkey') THEN
    ALTER TABLE "PurchaseInwardVoucher" ADD CONSTRAINT "PurchaseInwardVoucher_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PurchaseInwardVoucher_supplier_id_fkey') THEN
    ALTER TABLE "PurchaseInwardVoucher" ADD CONSTRAINT "PurchaseInwardVoucher_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PurchaseInwardVoucher_created_by_id_fkey') THEN
    ALTER TABLE "PurchaseInwardVoucher" ADD CONSTRAINT "PurchaseInwardVoucher_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PurchaseInwardVoucher_posted_by_id_fkey') THEN
    ALTER TABLE "PurchaseInwardVoucher" ADD CONSTRAINT "PurchaseInwardVoucher_posted_by_id_fkey" FOREIGN KEY ("posted_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PurchaseInwardLine_purchase_inward_id_fkey') THEN
    ALTER TABLE "PurchaseInwardLine" ADD CONSTRAINT "PurchaseInwardLine_purchase_inward_id_fkey" FOREIGN KEY ("purchase_inward_id") REFERENCES "PurchaseInwardVoucher"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PurchaseInwardLine_product_id_fkey') THEN
    ALTER TABLE "PurchaseInwardLine" ADD CONSTRAINT "PurchaseInwardLine_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PurchaseInwardLine_category_id_fkey') THEN
    ALTER TABLE "PurchaseInwardLine" ADD CONSTRAINT "PurchaseInwardLine_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'JewelleryPiece_purchase_inward_id_fkey') THEN
    ALTER TABLE "JewelleryPiece" ADD CONSTRAINT "JewelleryPiece_purchase_inward_id_fkey" FOREIGN KEY ("purchase_inward_id") REFERENCES "PurchaseInwardVoucher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'JewelleryPiece_purchase_inward_line_id_fkey') THEN
    ALTER TABLE "JewelleryPiece" ADD CONSTRAINT "JewelleryPiece_purchase_inward_line_id_fkey" FOREIGN KEY ("purchase_inward_line_id") REFERENCES "PurchaseInwardLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'JewelleryPiece_current_branch_id_fkey') THEN
    ALTER TABLE "JewelleryPiece" ADD CONSTRAINT "JewelleryPiece_current_branch_id_fkey" FOREIGN KEY ("current_branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'JewelleryPiece_current_department_id_fkey') THEN
    ALTER TABLE "JewelleryPiece" ADD CONSTRAINT "JewelleryPiece_current_department_id_fkey" FOREIGN KEY ("current_department_id") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'JewelleryPiece_current_counter_id_fkey') THEN
    ALTER TABLE "JewelleryPiece" ADD CONSTRAINT "JewelleryPiece_current_counter_id_fkey" FOREIGN KEY ("current_counter_id") REFERENCES "SellingCounter"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BarcodeInwardVoucher_purchase_inward_id_fkey') THEN
    ALTER TABLE "BarcodeInwardVoucher" ADD CONSTRAINT "BarcodeInwardVoucher_purchase_inward_id_fkey" FOREIGN KEY ("purchase_inward_id") REFERENCES "PurchaseInwardVoucher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BarcodeInwardVoucher_branch_id_fkey') THEN
    ALTER TABLE "BarcodeInwardVoucher" ADD CONSTRAINT "BarcodeInwardVoucher_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BarcodeInwardItem_barcode_inward_id_fkey') THEN
    ALTER TABLE "BarcodeInwardItem" ADD CONSTRAINT "BarcodeInwardItem_barcode_inward_id_fkey" FOREIGN KEY ("barcode_inward_id") REFERENCES "BarcodeInwardVoucher"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BarcodeInwardItem_piece_id_fkey') THEN
    ALTER TABLE "BarcodeInwardItem" ADD CONSTRAINT "BarcodeInwardItem_piece_id_fkey" FOREIGN KEY ("piece_id") REFERENCES "JewelleryPiece"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BarcodeOutwardVoucher_from_branch_id_fkey') THEN
    ALTER TABLE "BarcodeOutwardVoucher" ADD CONSTRAINT "BarcodeOutwardVoucher_from_branch_id_fkey" FOREIGN KEY ("from_branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BarcodeOutwardVoucher_to_branch_id_fkey') THEN
    ALTER TABLE "BarcodeOutwardVoucher" ADD CONSTRAINT "BarcodeOutwardVoucher_to_branch_id_fkey" FOREIGN KEY ("to_branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BarcodeOutwardVoucher_to_counter_id_fkey') THEN
    ALTER TABLE "BarcodeOutwardVoucher" ADD CONSTRAINT "BarcodeOutwardVoucher_to_counter_id_fkey" FOREIGN KEY ("to_counter_id") REFERENCES "SellingCounter"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BarcodeOutwardItem_barcode_outward_id_fkey') THEN
    ALTER TABLE "BarcodeOutwardItem" ADD CONSTRAINT "BarcodeOutwardItem_barcode_outward_id_fkey" FOREIGN KEY ("barcode_outward_id") REFERENCES "BarcodeOutwardVoucher"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BarcodeOutwardItem_piece_id_fkey') THEN
    ALTER TABLE "BarcodeOutwardItem" ADD CONSTRAINT "BarcodeOutwardItem_piece_id_fkey" FOREIGN KEY ("piece_id") REFERENCES "JewelleryPiece"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SellingCounterInwardVoucher_barcode_outward_id_fkey') THEN
    ALTER TABLE "SellingCounterInwardVoucher" ADD CONSTRAINT "SellingCounterInwardVoucher_barcode_outward_id_fkey" FOREIGN KEY ("barcode_outward_id") REFERENCES "BarcodeOutwardVoucher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SellingCounterInwardVoucher_branch_id_fkey') THEN
    ALTER TABLE "SellingCounterInwardVoucher" ADD CONSTRAINT "SellingCounterInwardVoucher_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SellingCounterInwardVoucher_counter_id_fkey') THEN
    ALTER TABLE "SellingCounterInwardVoucher" ADD CONSTRAINT "SellingCounterInwardVoucher_counter_id_fkey" FOREIGN KEY ("counter_id") REFERENCES "SellingCounter"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SellingCounterInwardItem_counter_inward_id_fkey') THEN
    ALTER TABLE "SellingCounterInwardItem" ADD CONSTRAINT "SellingCounterInwardItem_counter_inward_id_fkey" FOREIGN KEY ("counter_inward_id") REFERENCES "SellingCounterInwardVoucher"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SellingCounterInwardItem_piece_id_fkey') THEN
    ALTER TABLE "SellingCounterInwardItem" ADD CONSTRAINT "SellingCounterInwardItem_piece_id_fkey" FOREIGN KEY ("piece_id") REFERENCES "JewelleryPiece"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SellingCounterOutwardVoucher_branch_id_fkey') THEN
    ALTER TABLE "SellingCounterOutwardVoucher" ADD CONSTRAINT "SellingCounterOutwardVoucher_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SellingCounterOutwardVoucher_counter_id_fkey') THEN
    ALTER TABLE "SellingCounterOutwardVoucher" ADD CONSTRAINT "SellingCounterOutwardVoucher_counter_id_fkey" FOREIGN KEY ("counter_id") REFERENCES "SellingCounter"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SellingCounterOutwardItem_counter_outward_id_fkey') THEN
    ALTER TABLE "SellingCounterOutwardItem" ADD CONSTRAINT "SellingCounterOutwardItem_counter_outward_id_fkey" FOREIGN KEY ("counter_outward_id") REFERENCES "SellingCounterOutwardVoucher"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SellingCounterOutwardItem_piece_id_fkey') THEN
    ALTER TABLE "SellingCounterOutwardItem" ADD CONSTRAINT "SellingCounterOutwardItem_piece_id_fkey" FOREIGN KEY ("piece_id") REFERENCES "JewelleryPiece"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockLedgerEntry_piece_id_fkey') THEN
    ALTER TABLE "StockLedgerEntry" ADD CONSTRAINT "StockLedgerEntry_piece_id_fkey" FOREIGN KEY ("piece_id") REFERENCES "JewelleryPiece"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'JewelleryInvoice_selling_counter_id_fkey') THEN
    ALTER TABLE "JewelleryInvoice" ADD CONSTRAINT "JewelleryInvoice_selling_counter_id_fkey" FOREIGN KEY ("selling_counter_id") REFERENCES "SellingCounter"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'JewelleryInvoice_selling_counter_outward_id_fkey') THEN
    ALTER TABLE "JewelleryInvoice" ADD CONSTRAINT "JewelleryInvoice_selling_counter_outward_id_fkey" FOREIGN KEY ("selling_counter_outward_id") REFERENCES "SellingCounterOutwardVoucher"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'JewelleryInvoiceItem_piece_id_fkey') THEN
    ALTER TABLE "JewelleryInvoiceItem" ADD CONSTRAINT "JewelleryInvoiceItem_piece_id_fkey" FOREIGN KEY ("piece_id") REFERENCES "JewelleryPiece"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'InvoiceReversal_invoice_id_fkey') THEN
    ALTER TABLE "InvoiceReversal" ADD CONSTRAINT "InvoiceReversal_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "JewelleryInvoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'InvoiceReversal_branch_id_fkey') THEN
    ALTER TABLE "InvoiceReversal" ADD CONSTRAINT "InvoiceReversal_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'WhatsAppDeliveryAttempt_invoice_id_fkey') THEN
    ALTER TABLE "WhatsAppDeliveryAttempt" ADD CONSTRAINT "WhatsAppDeliveryAttempt_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "JewelleryInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
