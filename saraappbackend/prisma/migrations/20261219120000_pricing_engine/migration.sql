-- Pricing engine: rate versions with approval, pricing rules, product price history, locked bill price details.
-- Only adds tables, columns and rows, except: when the same metal + purity is active more than once,
-- the older duplicates are switched off (the engine already used only the newest).

CREATE TYPE "ApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'APPLIED', 'REJECTED');
CREATE TYPE "PricingRuleType" AS ENUM ('MAKING', 'DISCOUNT', 'GST');
CREATE TYPE "PricingRuleMethod" AS ENUM ('PERCENT', 'PER_GRAM', 'FIXED');
CREATE TYPE "DiscountBase" AS ENUM ('MAKING', 'TOTAL');

ALTER TABLE "ProductComponent" ADD COLUMN "per_gram_charge" DOUBLE PRECISION;
ALTER TABLE "JewelleryInvoiceItem" ADD COLUMN "pricing_snapshot" JSONB;

CREATE TABLE "RateVersion" (
    "id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "rate_id" TEXT NOT NULL,
    "old_rate" DECIMAL(14,2) NOT NULL,
    "new_rate" DECIMAL(14,2) NOT NULL,
    "effective_from" TIMESTAMP(3) NOT NULL,
    "status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "needs_approval" BOOLEAN NOT NULL DEFAULT false,
    "reason" TEXT,
    "requested_by_id" TEXT NOT NULL,
    "decided_by_id" TEXT,
    "decided_at" TIMESTAMP(3),
    "decision_note" TEXT,
    "applied_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RateVersion_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RateVersion_new_rate_check" CHECK ("new_rate" >= 0)
);
CREATE INDEX "RateVersion_status_effective_from_idx" ON "RateVersion"("status", "effective_from");
CREATE INDEX "RateVersion_batch_id_idx" ON "RateVersion"("batch_id");
CREATE INDEX "RateVersion_rate_id_created_at_idx" ON "RateVersion"("rate_id", "created_at");
ALTER TABLE "RateVersion" ADD CONSTRAINT "RateVersion_rate_id_fkey" FOREIGN KEY ("rate_id") REFERENCES "MetalRate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RateVersion" ADD CONSTRAINT "RateVersion_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RateVersion" ADD CONSTRAINT "RateVersion_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "PricingRule" (
    "id" TEXT NOT NULL,
    "type" "PricingRuleType" NOT NULL,
    "method" "PricingRuleMethod" NOT NULL,
    "value" DECIMAL(14,4) NOT NULL,
    "discount_on" "DiscountBase",
    "product_id" TEXT,
    "category_id" TEXT,
    "material" TEXT,
    "purity" TEXT,
    "branch_id" TEXT,
    "starts_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ends_at" TIMESTAMP(3),
    "status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "reason" TEXT,
    "requested_by_id" TEXT NOT NULL,
    "decided_by_id" TEXT,
    "decided_at" TIMESTAMP(3),
    "decision_note" TEXT,
    "stop_requested_by_id" TEXT,
    "stop_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PricingRule_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PricingRule_value_check" CHECK ("value" >= 0 AND ("method" <> 'PERCENT' OR "value" <= 100)),
    CONSTRAINT "PricingRule_dates_check" CHECK ("ends_at" IS NULL OR "ends_at" >= "starts_at")
);
CREATE INDEX "PricingRule_status_type_idx" ON "PricingRule"("status", "type");
CREATE INDEX "PricingRule_product_id_idx" ON "PricingRule"("product_id");
CREATE INDEX "PricingRule_category_id_idx" ON "PricingRule"("category_id");
CREATE INDEX "PricingRule_branch_id_idx" ON "PricingRule"("branch_id");
ALTER TABLE "PricingRule" ADD CONSTRAINT "PricingRule_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PricingRule" ADD CONSTRAINT "PricingRule_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PricingRule" ADD CONSTRAINT "PricingRule_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PricingRule" ADD CONSTRAINT "PricingRule_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PricingRule" ADD CONSTRAINT "PricingRule_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PricingRule" ADD CONSTRAINT "PricingRule_stop_requested_by_id_fkey" FOREIGN KEY ("stop_requested_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "ProductPriceHistory" (
    "id" BIGSERIAL NOT NULL,
    "product_id" TEXT NOT NULL,
    "price" DECIMAL(14,2),
    "breakup" JSONB,
    "metal_rate" DECIMAL(14,2),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProductPriceHistory_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ProductPriceHistory_product_id_created_at_idx" ON "ProductPriceHistory"("product_id", "created_at" DESC);
ALTER TABLE "ProductPriceHistory" ADD CONSTRAINT "ProductPriceHistory_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Only the backend (the table owner) may use these; Supabase's public API must not see them.
ALTER TABLE "RateVersion" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PricingRule" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProductPriceHistory" ENABLE ROW LEVEL SECURITY;

-- One active rate for each metal + purity
UPDATE "MetalRate" m SET "is_active" = false, "effective_to" = CURRENT_TIMESTAMP
WHERE m."is_active" AND EXISTS (
  SELECT 1 FROM "MetalRate" n
  WHERE n."is_active" AND n."id" <> m."id"
    AND upper(trim(n."material")) = upper(trim(m."material")) AND upper(trim(n."purity")) = upper(trim(m."purity"))
    AND (n."effective_from", n."id") > (m."effective_from", m."id")
);
CREATE UNIQUE INDEX "MetalRate_one_active_per_purity" ON "MetalRate" (upper(trim("material")), upper(trim("purity"))) WHERE "is_active";

-- Diamond rates by quality. STANDARD takes over the rate used until now for every diamond without a quality;
-- the new qualities start at 0 (not set) until staff enter a rate in CMS > Live Rates.
INSERT INTO "MetalRate" ("id", "material", "purity", "rate", "unit", "currency", "is_active", "created_by", "effective_from")
SELECT gen_random_uuid()::text, 'DIAMOND', q.purity, CASE WHEN q.purity = 'STANDARD' THEN d."rate" ELSE 0 END, 'CT', 'INR', true, d."created_by", CURRENT_TIMESTAMP
FROM (VALUES ('STANDARD'), ('VVS-EF'), ('VS-GH'), ('SI-IJ')) AS q(purity)
CROSS JOIN (SELECT "rate", "created_by" FROM "MetalRate" WHERE "is_active" AND upper(trim("material")) = 'DIAMOND' ORDER BY "effective_from" DESC LIMIT 1) d
WHERE NOT EXISTS (SELECT 1 FROM "MetalRate" e WHERE e."is_active" AND upper(trim(e."material")) = 'DIAMOND' AND upper(trim(e."purity")) = q.purity);

INSERT INTO "PurityMaster" ("id", "material", "purity", "fineness_pct", "display_order", "status", "updated_at")
VALUES (gen_random_uuid()::text, 'DIAMOND', 'VVS-EF', 100, 10, 'ACTIVE', CURRENT_TIMESTAMP),
       (gen_random_uuid()::text, 'DIAMOND', 'VS-GH', 100, 11, 'ACTIVE', CURRENT_TIMESTAMP),
       (gen_random_uuid()::text, 'DIAMOND', 'SI-IJ', 100, 12, 'ACTIVE', CURRENT_TIMESTAMP),
       (gen_random_uuid()::text, 'DIAMOND', 'STANDARD', 100, 13, 'ACTIVE', CURRENT_TIMESTAMP)
ON CONFLICT ("material", "purity") DO NOTHING;

-- Barcoded stock was saved with the quality "VVS", which never had a rate of its own: it used the standard diamond rate.
UPDATE "ProductComponent" c SET "purity" = NULL
WHERE c."component_type" = 'DIAMOND' AND upper(trim(c."purity")) = 'VVS'
  AND NOT EXISTS (SELECT 1 FROM "MetalRate" r WHERE r."is_active" AND upper(trim(r."material")) = 'DIAMOND' AND upper(trim(r."purity")) = 'VVS');

-- A finished bill keeps its price details for ever
CREATE OR REPLACE FUNCTION sara_lock_pricing_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."pricing_snapshot" IS DISTINCT FROM OLD."pricing_snapshot"
     AND EXISTS (SELECT 1 FROM "JewelleryInvoice" i WHERE i."id" = OLD."invoice_id" AND i."is_finalized") THEN
    RAISE EXCEPTION 'The price details of a finished bill cannot be changed';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER sara_lock_pricing_snapshot BEFORE UPDATE ON "JewelleryInvoiceItem"
  FOR EACH ROW EXECUTE FUNCTION sara_lock_pricing_snapshot();

-- A new or changed rule can change many prices: refresh search and the website
DROP TRIGGER IF EXISTS sara_search_pricing_rule ON "PricingRule";
CREATE TRIGGER sara_search_pricing_rule AFTER INSERT OR UPDATE OR DELETE ON "PricingRule"
  FOR EACH STATEMENT EXECUTE FUNCTION sara_search_queue_all();
