-- Photos for the CMS only (e.g. the piece with its tag). Photos for the website and app stay in "ProductImage".
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "system_photos" TEXT[] DEFAULT ARRAY[]::TEXT[];
