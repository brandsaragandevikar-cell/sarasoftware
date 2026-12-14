-- India-wide historical gold rates (All India Bullion) for the Suvarna Samruddhi illustrative table.
CREATE TABLE "GoldRateDaily" (
    "id" TEXT NOT NULL,
    "rate_date" DATE NOT NULL,
    "geographic_scope" TEXT NOT NULL DEFAULT 'India-wide',
    "region" TEXT NOT NULL DEFAULT 'India',
    "purity" TEXT NOT NULL DEFAULT '22K',
    "rate_per_10g" DECIMAL(14,2) NOT NULL,
    "source_name" TEXT NOT NULL,
    "source_scope" TEXT NOT NULL DEFAULT 'national',
    "source_purity" TEXT NOT NULL,
    "source_rate_per_10g" DECIMAL(14,4) NOT NULL,
    "gst_included" BOOLEAN NOT NULL DEFAULT false,
    "conversion_factor" DECIMAL(8,6),
    "source_url" TEXT,
    "source_timestamp" TIMESTAMP(3),
    "fetched_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "is_valid" BOOLEAN NOT NULL DEFAULT true,
    "raw_payload" JSONB,
    CONSTRAINT "GoldRateDaily_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "GoldRateDaily_rate_date_geographic_scope_purity_source_name_key"
    ON "GoldRateDaily"("rate_date", "geographic_scope", "purity", "source_name");
CREATE INDEX "GoldRateDaily_rate_date_idx" ON "GoldRateDaily"("rate_date");

CREATE TABLE "GoldRateSyncRun" (
    "id" TEXT NOT NULL,
    "source_name" TEXT NOT NULL,
    "months_requested" TEXT[],
    "records_upserted" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL,
    "error" TEXT,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMP(3),
    CONSTRAINT "GoldRateSyncRun_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "GoldRateSyncRun_started_at_idx" ON "GoldRateSyncRun"("started_at");
