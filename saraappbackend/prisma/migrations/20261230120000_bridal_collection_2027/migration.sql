-- The collection "Bridal 2026" becomes "Bridal 2027", with an address without a year (/collections/bridal).
-- The website forwards the old address. A name that staff changed in the CMS stays, and nothing happens when "bridal" is taken.
UPDATE "Collection"
SET "name" = CASE WHEN "name" = 'Bridal 2026' THEN 'Bridal 2027' ELSE "name" END,
    "slug" = 'bridal',
    "updated_at" = CURRENT_TIMESTAMP
WHERE "slug" = 'bridal-2026'
  AND NOT EXISTS (SELECT 1 FROM "Collection" WHERE "slug" = 'bridal');
