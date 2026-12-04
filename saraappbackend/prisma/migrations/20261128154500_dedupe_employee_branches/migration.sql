-- Clean up any duplicate ACTIVE EmployeeBranch assignments (including manually inserted DB rows)
-- 1. For any (employee_id, branch_id) with multiple ACTIVE rows, keep the earliest primary/created row and end duplicates
WITH ranked_same_branch AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY employee_id, branch_id
      ORDER BY is_primary DESC, created_at ASC, id ASC
    ) AS rn
  FROM "EmployeeBranch"
  WHERE status = 'ACTIVE'
)
UPDATE "EmployeeBranch" eb
SET
  status = 'ENDED',
  effective_to = COALESCE(eb.effective_to, NOW()),
  is_primary = false
FROM ranked_same_branch r
WHERE eb.id = r.id AND r.rn > 1;

-- 2. Single-branch roles (SALES_EXECUTIVE, CASHIER) should only hold one ACTIVE branch at a time
WITH ranked_single_role AS (
  SELECT
    eb.id,
    ROW_NUMBER() OVER (
      PARTITION BY eb.employee_id
      ORDER BY eb.is_primary DESC, eb.created_at ASC, eb.id ASC
    ) AS rn
  FROM "EmployeeBranch" eb
  JOIN "User" u ON u.id = eb.employee_id
  WHERE eb.status = 'ACTIVE'
    AND u.role IN ('SALES_EXECUTIVE', 'CASHIER')
)
UPDATE "EmployeeBranch" eb
SET
  status = 'ENDED',
  effective_to = COALESCE(eb.effective_to, NOW()),
  is_primary = false
FROM ranked_single_role r
WHERE eb.id = r.id AND r.rn > 1;

-- 3. Ensure at most one primary ACTIVE branch per employee
WITH ranked_primary AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY employee_id
      ORDER BY created_at ASC, id ASC
    ) AS rn
  FROM "EmployeeBranch"
  WHERE status = 'ACTIVE' AND is_primary = true
)
UPDATE "EmployeeBranch" eb
SET is_primary = false
FROM ranked_primary r
WHERE eb.id = r.id AND r.rn > 1;

-- 4. Prevent duplicate ACTIVE assignments for the same employee and branch even on manual SQL inserts
CREATE UNIQUE INDEX IF NOT EXISTS "EmployeeBranch_active_employee_branch_key"
ON "EmployeeBranch"("employee_id", "branch_id")
WHERE "status" = 'ACTIVE';
