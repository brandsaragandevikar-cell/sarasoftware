-- Live Rates are entered in the CMS as: Gold and Platinum per 10 gm, Silver per 1 kg, Diamond per carat.
-- Older rows were saved with unit 'GM', so the price engine read e.g. Rs 1,19,350 as the price of 1 gram.
-- Only rows whose value is clearly a 10 gm / 1 kg price (above Rs 25,000) are changed, so any
-- genuine per-gram rows stay as they are. Safe to run more than once.

UPDATE "MetalRate"
SET unit = '10GM'
WHERE upper(material) IN ('GOLD', 'PLATINUM')
  AND upper(trim(unit)) IN ('GM', 'G', 'GRAM', '')
  AND rate > 25000;

UPDATE "MetalRate"
SET unit = 'KG'
WHERE upper(material) = 'SILVER'
  AND upper(trim(unit)) IN ('GM', 'G', 'GRAM', '')
  AND rate > 25000;
