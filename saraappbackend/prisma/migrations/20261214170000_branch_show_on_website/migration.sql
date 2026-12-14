-- Branches can be hidden from customers (website Contact/Our Stores, app Menu, Gold SIP branch list)
-- while staying in use for CMS, billing and staff. The MAIN (staff/backend) branch starts hidden.
ALTER TABLE "Branch" ADD COLUMN IF NOT EXISTS "show_on_website" BOOLEAN NOT NULL DEFAULT true;

UPDATE "Branch" SET "show_on_website" = false WHERE "code" = 'MAIN';
