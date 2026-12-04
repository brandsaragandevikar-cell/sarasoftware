-- Bridge Barcode Tagging -> Pricing Engine -> Draft Catalog Product -> Product Manager Enrichment Gate -> Outward Dispatch
-- Adds catalog readiness gate, piece-level default charge snapshots, and per-product recommendations

ALTER TABLE "JewelleryPiece"
  ADD COLUMN IF NOT EXISTS "is_catalog_ready" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "catalog_ready_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "catalog_ready_by_id" TEXT,
  ADD COLUMN IF NOT EXISTS "making_charge_pct" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "making_charge_fixed" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "stone_charge" DOUBLE PRECISION;

DO $$ BEGIN
  ALTER TABLE "JewelleryPiece"
    ADD CONSTRAINT "JewelleryPiece_catalog_ready_by_id_fkey"
    FOREIGN KEY ("catalog_ready_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

CREATE INDEX IF NOT EXISTS "JewelleryPiece_product_id_idx"
  ON "JewelleryPiece"("product_id");

CREATE INDEX IF NOT EXISTS "JewelleryPiece_is_catalog_ready_idx"
  ON "JewelleryPiece"("is_catalog_ready");

-- Backfill legacy pieces already past MAIN_BARCODE so historical stock movements remain consistent
UPDATE "JewelleryPiece"
SET "is_catalog_ready" = true
WHERE "current_status" IN ('IN_TRANSIT', 'COUNTER_AVAILABLE', 'PENDING_BILLING', 'SOLD')
  AND "is_catalog_ready" = false;

CREATE TABLE IF NOT EXISTS "ProductRecommendation" (
  "id" TEXT NOT NULL,
  "product_id" TEXT NOT NULL,
  "recommended_product_id" TEXT NOT NULL,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProductRecommendation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ProductRecommendation_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ProductRecommendation_recommended_product_id_fkey" FOREIGN KEY ("recommended_product_id") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "ProductRecommendation_product_id_recommended_product_id_key"
  ON "ProductRecommendation"("product_id", "recommended_product_id");

CREATE INDEX IF NOT EXISTS "ProductRecommendation_product_id_idx"
  ON "ProductRecommendation"("product_id");

CREATE INDEX IF NOT EXISTS "ProductRecommendation_recommended_product_id_idx"
  ON "ProductRecommendation"("recommended_product_id");
