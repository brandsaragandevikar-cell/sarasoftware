-- Piece-wise Cashier custody confirmation, partial billing, and partial/full return receipts for Selling Counter Outward

ALTER TYPE "CounterOutwardStatus" ADD VALUE IF NOT EXISTS 'PARTIALLY_BILLED';
ALTER TYPE "CounterOutwardStatus" ADD VALUE IF NOT EXISTS 'PARTIALLY_RETURNED';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'CounterOutwardItemStatus') THEN
    CREATE TYPE "CounterOutwardItemStatus" AS ENUM (
      'AWAITING_CASHIER_RECEIPT',
      'WITH_CASHIER',
      'BILLED',
      'RETURN_REQUESTED',
      'RETURNED'
    );
  END IF;
END $$;

ALTER TABLE "SellingCounterOutwardVoucher"
  ADD COLUMN IF NOT EXISTS "assigned_cashier_id" TEXT,
  ADD COLUMN IF NOT EXISTS "immediate_handover" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "SellingCounterOutwardItem"
  ADD COLUMN IF NOT EXISTS "cashier_receipt_confirmed" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "cashier_received_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "cashier_received_by_id" TEXT,
  ADD COLUMN IF NOT EXISTS "return_requested_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "return_requested_by_id" TEXT,
  ADD COLUMN IF NOT EXISTS "return_reason" TEXT,
  ADD COLUMN IF NOT EXISTS "return_confirmed_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "return_confirmed_by_id" TEXT,
  ADD COLUMN IF NOT EXISTS "return_receipt_number" TEXT,
  ADD COLUMN IF NOT EXISTS "billed_invoice_id" TEXT,
  ADD COLUMN IF NOT EXISTS "billed_invoice_item_id" TEXT;

ALTER TABLE "SellingCounterOutwardItem"
  ALTER COLUMN "item_status" DROP DEFAULT;

ALTER TABLE "SellingCounterOutwardItem"
  ALTER COLUMN "item_status" TYPE "CounterOutwardItemStatus"
  USING (
    CASE
      WHEN "item_status" = 'BILLED' THEN 'BILLED'::"CounterOutwardItemStatus"
      WHEN "item_status" = 'RETURN_REQUESTED' THEN 'RETURN_REQUESTED'::"CounterOutwardItemStatus"
      WHEN "item_status" = 'RETURNED' THEN 'RETURNED'::"CounterOutwardItemStatus"
      WHEN "item_status" = 'AWAITING_CASHIER_RECEIPT' THEN 'AWAITING_CASHIER_RECEIPT'::"CounterOutwardItemStatus"
      ELSE 'WITH_CASHIER'::"CounterOutwardItemStatus"
    END
  );

ALTER TABLE "SellingCounterOutwardItem"
  ALTER COLUMN "item_status" SET DEFAULT 'WITH_CASHIER'::"CounterOutwardItemStatus";

CREATE INDEX IF NOT EXISTS "SellingCounterOutwardItem_item_status_idx" ON "SellingCounterOutwardItem"("item_status");
CREATE INDEX IF NOT EXISTS "SellingCounterOutwardItem_billed_invoice_id_idx" ON "SellingCounterOutwardItem"("billed_invoice_id");
