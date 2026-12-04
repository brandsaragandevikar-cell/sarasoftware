-- Live Rates: add Gold 20K/9K + Silver 999 purities, set the display sequence,
-- and create missing active rates (Gold 20K/14K/9K from 24K, Silver 999 from 92.5).
-- Idempotent: safe on databases that already have some of these rows.

-- 1. Purity Master rows (fineness % = BIS hallmark)
INSERT INTO "PurityMaster" (id, material, purity, fineness_pct, display_order, status, created_at, updated_at)
SELECT gen_random_uuid()::text, v.material, v.purity, v.fineness, v.ord, 'ACTIVE', now(), now()
FROM (VALUES
  ('GOLD', '24K', 99.9, 1),
  ('GOLD', '22K', 91.6, 2),
  ('GOLD', '20K', 83.3, 3),
  ('GOLD', '18K', 75.0, 4),
  ('GOLD', '14K', 58.5, 5),
  ('GOLD', '9K', 37.5, 6),
  ('SILVER', '999', 99.9, 7),
  ('SILVER', '92.5', 92.5, 8),
  ('PLATINUM', '950', 95.0, 9),
  ('DIAMOND', 'VVS-EF', 100, 10)
) AS v(material, purity, fineness, ord)
ON CONFLICT (material, purity) DO UPDATE SET display_order = EXCLUDED.display_order, updated_at = now();

-- 2. Missing active rates, derived with the Live Rates rounding rule
--    (nearest Rs 10; last digit 0-2 rounds down, 3-9 rounds up).
WITH creator AS (
  SELECT id FROM "User" ORDER BY (role = 'SUPER_ADMIN') DESC, created_at ASC LIMIT 1
), base AS (
  SELECT material, purity, rate, unit FROM "MetalRate"
  WHERE is_active = true AND ((material = 'GOLD' AND purity = '24K') OR (material = 'SILVER' AND purity = '92.5'))
), wanted AS (
  -- The stored 24K rate includes 3% GST; other purities are excl. GST, so derive from
  -- 24K / 1.03 rounded with the gold rule, then apply fineness.
  SELECT 'GOLD' AS material, v.purity, b.unit,
         (CASE WHEN floor(b.rate / 1.03 + 0.000001)::bigint % 10 <= 2
               THEN floor(b.rate / 1.03 + 0.000001) - floor(b.rate / 1.03 + 0.000001)::bigint % 10
               ELSE floor(b.rate / 1.03 + 0.000001) - floor(b.rate / 1.03 + 0.000001)::bigint % 10 + 10 END) * v.factor AS raw
  FROM base b JOIN (VALUES ('20K', 0.833), ('14K', 0.585), ('9K', 0.375)) AS v(purity, factor) ON true
  WHERE b.material = 'GOLD'
  UNION ALL
  SELECT 'SILVER', '999', b.unit, b.rate * 99.9 / 92.5 FROM base b WHERE b.material = 'SILVER'
)
INSERT INTO "MetalRate" (id, material, purity, rate, unit, currency, effective_from, is_active, created_by, created_at)
SELECT gen_random_uuid()::text, w.material, w.purity,
       CASE WHEN floor(w.raw + 0.000001)::bigint % 10 <= 2 THEN floor(w.raw + 0.000001) - floor(w.raw + 0.000001)::bigint % 10
            ELSE floor(w.raw + 0.000001) - floor(w.raw + 0.000001)::bigint % 10 + 10 END,
       w.unit, 'INR', now(), true, c.id, now()
FROM wanted w CROSS JOIN creator c
WHERE NOT EXISTS (
  SELECT 1 FROM "MetalRate" m WHERE m.material = w.material AND m.purity = w.purity AND m.is_active = true
);
