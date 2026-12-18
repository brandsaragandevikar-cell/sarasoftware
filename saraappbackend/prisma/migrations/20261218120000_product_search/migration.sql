-- Product search: search attributes, import summaries and the queue that keeps the search index in step.
-- Purely additive: new columns have defaults or are nullable, and no existing value is changed.
-- Statements are idempotent, so a partially applied run can be retried safely.

ALTER TABLE "Category" ADD COLUMN IF NOT EXISTS "attribute_schema" JSONB;

ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "product_type" TEXT NOT NULL DEFAULT 'JEWELLERY',
ADD COLUMN IF NOT EXISTS "brand" TEXT,
ADD COLUMN IF NOT EXISTS "keywords" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN IF NOT EXISTS "attributes" JSONB;

ALTER TABLE "ProductImport" ADD COLUMN IF NOT EXISTS "skipped_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS "summary" JSONB;

CREATE TABLE IF NOT EXISTS "SearchOutbox" (
    "id" BIGSERIAL NOT NULL,
    "product_id" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SearchOutbox_pkey" PRIMARY KEY ("id")
);

-- Only the backend (the table owner) may use the queue; Supabase's public API must not see it.
ALTER TABLE "SearchOutbox" ENABLE ROW LEVEL SECURITY;

-- Insert-only, so a product save or a bill never waits for another transaction's queue entry.
CREATE OR REPLACE FUNCTION sara_search_queue_product() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  old_id TEXT;
  new_id TEXT;
BEGIN
  IF TG_TABLE_NAME = 'Product' THEN
    IF TG_OP <> 'INSERT' THEN old_id := OLD.id; END IF;
    IF TG_OP <> 'DELETE' THEN new_id := NEW.id; END IF;
  ELSE
    IF TG_OP <> 'INSERT' THEN old_id := OLD.product_id; END IF;
    IF TG_OP <> 'DELETE' THEN new_id := NEW.product_id; END IF;
  END IF;
  IF new_id IS NOT NULL THEN
    INSERT INTO "SearchOutbox" ("product_id") VALUES (new_id);
  END IF;
  IF old_id IS NOT NULL AND old_id IS DISTINCT FROM new_id THEN
    INSERT INTO "SearchOutbox" ("product_id") VALUES (old_id);
  END IF;
  RETURN NULL;
END $$;

-- Changes that touch many products at once: one entry that refreshes everything.
CREATE OR REPLACE FUNCTION sara_search_queue_all() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO "SearchOutbox" ("product_id") VALUES (NULL);
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS sara_search_product ON "Product";
CREATE TRIGGER sara_search_product AFTER INSERT OR UPDATE OR DELETE ON "Product"
  FOR EACH ROW EXECUTE FUNCTION sara_search_queue_product();

DROP TRIGGER IF EXISTS sara_search_component ON "ProductComponent";
CREATE TRIGGER sara_search_component AFTER INSERT OR UPDATE OR DELETE ON "ProductComponent"
  FOR EACH ROW EXECUTE FUNCTION sara_search_queue_product();

DROP TRIGGER IF EXISTS sara_search_image ON "ProductImage";
CREATE TRIGGER sara_search_image AFTER INSERT OR UPDATE OR DELETE ON "ProductImage"
  FOR EACH ROW EXECUTE FUNCTION sara_search_queue_product();

DROP TRIGGER IF EXISTS sara_search_branch ON "ProductBranch";
CREATE TRIGGER sara_search_branch AFTER INSERT OR UPDATE OR DELETE ON "ProductBranch"
  FOR EACH ROW EXECUTE FUNCTION sara_search_queue_product();

-- Only the piece details that customers can see or filter by
DROP TRIGGER IF EXISTS sara_search_piece ON "JewelleryPiece";
CREATE TRIGGER sara_search_piece
  AFTER INSERT OR DELETE OR UPDATE OF "product_id", "current_status", "material", "purity", "gross_weight_gm", "net_gold_weight_gm",
    "actual_gross_weight_gm", "actual_net_weight_gm", "stone_weight_gm", "actual_stone_weight_gm", "diamond_weight_ct", "huid"
  ON "JewelleryPiece" FOR EACH ROW EXECUTE FUNCTION sara_search_queue_product();

DROP TRIGGER IF EXISTS sara_search_category ON "Category";
CREATE TRIGGER sara_search_category AFTER INSERT OR UPDATE OR DELETE ON "Category"
  FOR EACH STATEMENT EXECUTE FUNCTION sara_search_queue_all();

DROP TRIGGER IF EXISTS sara_search_collection ON "Collection";
CREATE TRIGGER sara_search_collection AFTER INSERT OR UPDATE OR DELETE ON "Collection"
  FOR EACH STATEMENT EXECUTE FUNCTION sara_search_queue_all();

DROP TRIGGER IF EXISTS sara_search_rate ON "MetalRate";
CREATE TRIGGER sara_search_rate AFTER INSERT OR UPDATE OR DELETE ON "MetalRate"
  FOR EACH STATEMENT EXECUTE FUNCTION sara_search_queue_all();

DROP TRIGGER IF EXISTS sara_search_billing ON "BillingConfig";
CREATE TRIGGER sara_search_billing AFTER INSERT OR UPDATE OR DELETE ON "BillingConfig"
  FOR EACH STATEMENT EXECUTE FUNCTION sara_search_queue_all();

-- Ring size is the one attribute the imported catalogue already has. Other categories: CMS > Categories.
UPDATE "Category" SET "attribute_schema" = '[{"key": "ring_size", "label": "Ring size"}]'::jsonb
WHERE "slug" = 'rings' AND "attribute_schema" IS NULL;
