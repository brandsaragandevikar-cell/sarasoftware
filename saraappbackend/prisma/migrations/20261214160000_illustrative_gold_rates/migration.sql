-- The All India Bullion fetch was removed: the Illustrative Gold Accumulation table now uses
-- rates entered in CMS > Website > Gold Rate Table.
DROP TABLE IF EXISTS "GoldRateDaily";
DROP TABLE IF EXISTS "GoldRateSyncRun";

CREATE TABLE "IllustrativeGoldRate" (
    "month" INTEGER NOT NULL,
    "rate_per_gram" DECIMAL(12,2) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IllustrativeGoldRate_pkey" PRIMARY KEY ("month")
);

-- Starting values: 22K rate per gram for scheme months 1-10.
INSERT INTO "IllustrativeGoldRate" ("month", "rate_per_gram", "updated_at") VALUES
    (1, 13835, CURRENT_TIMESTAMP),
    (2, 14005, CURRENT_TIMESTAMP),
    (3, 14990, CURRENT_TIMESTAMP),
    (4, 13200, CURRENT_TIMESTAMP),
    (5, 13460, CURRENT_TIMESTAMP),
    (6, 14685, CURRENT_TIMESTAMP),
    (7, 13905, CURRENT_TIMESTAMP),
    (8, 12790, CURRENT_TIMESTAMP),
    (9, 11810, CURRENT_TIMESTAMP),
    (10, 11870, CURRENT_TIMESTAMP)
ON CONFLICT ("month") DO NOTHING;
