-- How labour is taken on a product row: PERCENT of the row amount, or FIXED Rs amount.
-- Rows that have no value keep the old rule (metal = percentage, diamond/stone/other = labour_amount).
CREATE TYPE "LabourType" AS ENUM ('PERCENT', 'FIXED');

ALTER TABLE "ProductComponent" ADD COLUMN "labour_type" "LabourType";
