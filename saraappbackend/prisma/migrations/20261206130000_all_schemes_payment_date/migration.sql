-- All schemes now follow the PAYMENT_DATE rule (business decision, 6 Dec 2026):
-- the first payment's date is the monthly due date, 5-day on-time window, payable from the 1st of the month,
-- late payment allowed, maturity the day after the 10th window, 80% benefit on the scheme date in month 11.
-- Dates are calendar days in India time; columns hold UTC.

ALTER TABLE "Scheme" ALTER COLUMN "schedule_rule" SET DEFAULT 'PAYMENT_DATE';
UPDATE "Scheme" SET "schedule_rule" = 'PAYMENT_DATE' WHERE "schedule_rule" <> 'PAYMENT_DATE';

-- Recompute next due date / maturity for schemes that are still running
WITH base AS (
  SELECT
    s.id,
    s.status,
    s.total_installments_paid AS paid,
    (s.start_date AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata') AS st_local,
    (s.completed_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata') AS done_local
  FROM "Scheme" s
  WHERE s.start_date IS NOT NULL
    AND s.status IN ('ACTIVE', 'COMPLETED')
),
calc AS (
  SELECT
    b.*,
    EXTRACT(DAY FROM b.st_local)::int AS anchor_day,
    -- month of the next installment (installment paid+1 is paid months after the first)
    date_trunc('month', b.st_local) + make_interval(months => b.paid) AS next_month,
    -- month of the 10th installment
    date_trunc('month', b.st_local) + make_interval(months => 9) AS tenth_month
  FROM base b
),
dates AS (
  SELECT
    c.id,
    c.status,
    c.paid,
    c.done_local,
    c.next_month + make_interval(days => LEAST(c.anchor_day,
      EXTRACT(DAY FROM (c.next_month + interval '1 month' - interval '1 day'))::int) - 1) AS next_due_local,
    -- maturity: the day after due10 + 5 days  =>  due10 + 6 days at 00:00
    c.tenth_month + make_interval(days => LEAST(c.anchor_day,
      EXTRACT(DAY FROM (c.tenth_month + interval '1 month' - interval '1 day'))::int) - 1 + 6) AS planned_maturity_local
  FROM calc c
)
UPDATE "Scheme" s
SET
  next_due_date = CASE
    WHEN d.status = 'ACTIVE' AND d.paid BETWEEN 1 AND 9
      THEN (d.next_due_local AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'UTC'
    ELSE s.next_due_date
  END,
  maturity_date = CASE
    WHEN d.status = 'ACTIVE'
      THEN (d.planned_maturity_local AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'UTC'
    WHEN d.status = 'COMPLETED'
      THEN (GREATEST(d.planned_maturity_local, date_trunc('day', COALESCE(d.done_local, d.planned_maturity_local)))
              AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'UTC'
    ELSE s.maturity_date
  END
FROM dates d
WHERE s.id = d.id;
