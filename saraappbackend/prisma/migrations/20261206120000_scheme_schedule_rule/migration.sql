-- Existing schemes keep the 1st-10th month-window rule; new schemes are created with PAYMENT_DATE by the app.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'SchemeScheduleRule') THEN
    CREATE TYPE "SchemeScheduleRule" AS ENUM ('MONTH_WINDOW', 'PAYMENT_DATE');
  END IF;
END $$;

ALTER TABLE "Scheme" ADD COLUMN IF NOT EXISTS "schedule_rule" "SchemeScheduleRule" NOT NULL DEFAULT 'MONTH_WINDOW';
