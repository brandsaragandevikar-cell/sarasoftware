-- Admin chooses which products are on the website and app (on_website_app).
-- Sold-out tagged products show "unavailable" or are hidden, per product or website-wide.

CREATE TYPE "SoldOutDisplay" AS ENUM ('SHOW_UNAVAILABLE', 'HIDE');

ALTER TABLE "Product"
  ADD COLUMN "on_website_app" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "sold_out_display" "SoldOutDisplay";

-- Keep today's website unchanged: every active product is listed at the moment of this migration.
UPDATE "Product" SET "on_website_app" = true WHERE "status" = 'ACTIVE' AND "is_deleted" = false;

ALTER TABLE "WebsiteSettings"
  ADD COLUMN "sold_out_display" "SoldOutDisplay" NOT NULL DEFAULT 'SHOW_UNAVAILABLE';

CREATE INDEX "Product_on_website_app_status_is_deleted_idx" ON "Product" ("on_website_app", "status", "is_deleted");

-- Rebuild the search index so every document carries the sold_out flag
INSERT INTO "SearchOutbox" ("product_id") VALUES (NULL);
