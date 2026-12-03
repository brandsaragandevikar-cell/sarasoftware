-- Baseline for tables that were created with `prisma db push` and never captured in a migration.
-- Every statement is idempotent: on databases that already have these tables this migration is a no-op.

-- Role values that were added with `db push` before these tables existed.
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'MANAGER' BEFORE 'PRODUCT_MANAGER';
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'SALES_EXECUTIVE' BEFORE 'PRODUCT_MANAGER';
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'CASHIER' BEFORE 'PRODUCT_MANAGER';
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'CUSTOMER' AFTER 'VIEWER';

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'AssignmentStatus') THEN
    CREATE TYPE "AssignmentStatus" AS ENUM ('ACTIVE', 'SCHEDULED', 'ENDED');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'MaritalStatus') THEN
    CREATE TYPE "MaritalStatus" AS ENUM ('MARRIED', 'UNMARRIED');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'PaymentMode') THEN
    CREATE TYPE "PaymentMode" AS ENUM ('CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'NET_BANKING', 'RAZORPAY', 'OTHER');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'PaymentStatus') THEN
    CREATE TYPE "PaymentStatus" AS ENUM ('SUCCESSFUL', 'PENDING', 'FAILED', 'REVERSED', 'REFUNDED');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'RegistrationSource') THEN
    CREATE TYPE "RegistrationSource" AS ENUM ('SELF_APP', 'STAFF_ASSISTED', 'ADMIN_PANEL');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'Role') THEN
    CREATE TYPE "Role" AS ENUM ('SUPER_ADMIN', 'ADMIN', 'SUPERVISOR', 'MANAGER', 'PURCHASE_OPERATOR', 'BARCODE_OPERATOR', 'SALES_EXECUTIVE', 'CASHIER', 'PRODUCT_MANAGER', 'PRICE_MANAGER', 'VIEWER', 'CUSTOMER');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'SchemeOpeningSource') THEN
    CREATE TYPE "SchemeOpeningSource" AS ENUM ('SALES_EXECUTIVE', 'SELF_ENROLLMENT');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'SchemeStatus') THEN
    CREATE TYPE "SchemeStatus" AS ENUM ('PAYMENT_PENDING', 'ACTIVE', 'COMPLETED', 'MATURED', 'CLOSED', 'CANCELLATION_REQUESTED', 'CANCELLED');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'Status') THEN
    CREATE TYPE "Status" AS ENUM ('ACTIVE', 'INACTIVE', 'DRAFT');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "CategoryRecommendationRule" (
    "id" TEXT NOT NULL,
    "category_id" TEXT NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "max_products" INTEGER NOT NULL DEFAULT 8,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CategoryRecommendationRule_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CategoryRecommendationTarget" (
    "id" TEXT NOT NULL,
    "rule_id" TEXT NOT NULL,
    "target_category_id" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "CategoryRecommendationTarget_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "Customer" (
    "id" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "full_name" TEXT,
    "email" TEXT,
    "city" TEXT,
    "address" TEXT,
    "pincode" TEXT,
    "date_of_birth" TIMESTAMP(3),
    "marital_status" "MaritalStatus",
    "anniversary_date" TIMESTAMP(3),
    "pan_number" TEXT,
    "has_gst" BOOLEAN NOT NULL DEFAULT false,
    "gst_number" TEXT,
    "registration_completed" BOOLEAN NOT NULL DEFAULT false,
    "pin_hash" TEXT,
    "is_phone_verified" BOOLEAN NOT NULL DEFAULT false,
    "biometric_enabled" BOOLEAN NOT NULL DEFAULT false,
    "membership_tier" TEXT NOT NULL DEFAULT 'SARA Privilege Member',
    "registration_source" "RegistrationSource" NOT NULL DEFAULT 'SELF_APP',
    "preferred_branch_id" TEXT,
    "created_by_employee_id" TEXT,
    "status" "Status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CustomerOtp" (
    "id" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "otp_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "is_used" BOOLEAN NOT NULL DEFAULT false,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerOtp_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SchemeType" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "duration_months" INTEGER NOT NULL DEFAULT 10,
    "min_installment" DOUBLE PRECISION NOT NULL DEFAULT 1000,
    "max_installment" DOUBLE PRECISION NOT NULL DEFAULT 20000,
    "installment_step" DOUBLE PRECISION NOT NULL DEFAULT 1000,
    "maturity_bonus_percentage" DOUBLE PRECISION NOT NULL DEFAULT 80,
    "metal_purity" TEXT NOT NULL DEFAULT '22K',
    "due_day_start" INTEGER NOT NULL DEFAULT 1,
    "due_day_end" INTEGER NOT NULL DEFAULT 10,
    "grace_day_end" INTEGER NOT NULL DEFAULT 15,
    "terms_version" TEXT NOT NULL DEFAULT 'v1.0',
    "terms_text" TEXT,
    "cancellation_policy" TEXT,
    "status" "Status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SchemeType_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "Scheme" (
    "id" TEXT NOT NULL,
    "scheme_number" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "scheme_type_id" TEXT NOT NULL,
    "monthly_installment" DOUBLE PRECISION NOT NULL,
    "is_amount_locked" BOOLEAN NOT NULL DEFAULT false,
    "total_installments_paid" INTEGER NOT NULL DEFAULT 0,
    "total_amount_paid" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total_gold_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "opening_source" "SchemeOpeningSource" NOT NULL,
    "opened_by_employee_id" TEXT,
    "opened_by_role" TEXT,
    "status" "SchemeStatus" NOT NULL DEFAULT 'ACTIVE',
    "terms_accepted_at" TIMESTAMP(3),
    "terms_version" TEXT,
    "start_date" TIMESTAMP(3),
    "next_due_date" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "maturity_date" TIMESTAMP(3),
    "matured_at" TIMESTAMP(3),
    "bonus_credited_at" TIMESTAMP(3),
    "bonus_credited_amount" DOUBLE PRECISION,
    "cancellation_requested_at" TIMESTAMP(3),
    "cancellation_acknowledged_at" TIMESTAMP(3),
    "cancellation_reason" TEXT,
    "cancelled_at" TIMESTAMP(3),
    "refund_eligible_amount" DOUBLE PRECISION,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Scheme_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SchemePayment" (
    "id" TEXT NOT NULL,
    "receipt_number" TEXT NOT NULL,
    "scheme_id" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "installment_number" INTEGER NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "gold_rate_per_gm" DOUBLE PRECISION NOT NULL,
    "gold_weight_credited_gm" DOUBLE PRECISION NOT NULL,
    "payment_mode" "PaymentMode" NOT NULL,
    "transaction_reference" TEXT,
    "gateway_order_id" TEXT,
    "gateway_payment_id" TEXT,
    "payment_status" "PaymentStatus" NOT NULL DEFAULT 'SUCCESSFUL',
    "recorded_by_employee_id" TEXT,
    "paid_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "remarks" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SchemePayment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SchemePaymentAttempt" (
    "id" TEXT NOT NULL,
    "scheme_id" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "installment_number" INTEGER NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "payment_mode" "PaymentMode" NOT NULL DEFAULT 'RAZORPAY',
    "gateway_order_id" TEXT NOT NULL,
    "gateway_payment_id" TEXT,
    "gateway_signature" TEXT,
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "failure_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SchemePaymentAttempt_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "EmployeeBranch" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "department_id" TEXT,
    "selling_counter_id" TEXT,
    "role" "Role" NOT NULL,
    "is_primary" BOOLEAN NOT NULL DEFAULT true,
    "effective_from" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effective_to" TIMESTAMP(3),
    "status" "AssignmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "assigned_by_admin_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeBranch_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "EmployeeBranchTransferHistory" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "from_branch_id" TEXT NOT NULL,
    "to_branch_id" TEXT NOT NULL,
    "role_at_transfer" "Role" NOT NULL,
    "effective_at" TIMESTAMP(3) NOT NULL,
    "reason" TEXT,
    "transferred_by_admin_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeBranchTransferHistory_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "AuditLog" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "action" TEXT NOT NULL,
    "record_type" TEXT NOT NULL,
    "record_id" TEXT NOT NULL,
    "old_values" JSONB,
    "new_values" JSONB,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CategoryRecommendationRule_category_id_key" ON "CategoryRecommendationRule"("category_id");

CREATE UNIQUE INDEX IF NOT EXISTS "CategoryRecommendationTarget_rule_id_target_category_id_key" ON "CategoryRecommendationTarget"("rule_id", "target_category_id");

CREATE UNIQUE INDEX IF NOT EXISTS "Customer_phone_key" ON "Customer"("phone");

CREATE INDEX IF NOT EXISTS "Customer_preferred_branch_id_idx" ON "Customer"("preferred_branch_id");

CREATE INDEX IF NOT EXISTS "Customer_created_by_employee_id_idx" ON "Customer"("created_by_employee_id");

CREATE UNIQUE INDEX IF NOT EXISTS "SchemeType_code_key" ON "SchemeType"("code");

CREATE UNIQUE INDEX IF NOT EXISTS "Scheme_scheme_number_key" ON "Scheme"("scheme_number");

CREATE INDEX IF NOT EXISTS "Scheme_customer_id_idx" ON "Scheme"("customer_id");

CREATE INDEX IF NOT EXISTS "Scheme_branch_id_idx" ON "Scheme"("branch_id");

CREATE INDEX IF NOT EXISTS "Scheme_opened_by_employee_id_idx" ON "Scheme"("opened_by_employee_id");

CREATE INDEX IF NOT EXISTS "Scheme_status_idx" ON "Scheme"("status");

CREATE UNIQUE INDEX IF NOT EXISTS "SchemePayment_receipt_number_key" ON "SchemePayment"("receipt_number");

CREATE UNIQUE INDEX IF NOT EXISTS "SchemePayment_gateway_payment_id_key" ON "SchemePayment"("gateway_payment_id");

CREATE INDEX IF NOT EXISTS "SchemePayment_scheme_id_idx" ON "SchemePayment"("scheme_id");

CREATE INDEX IF NOT EXISTS "SchemePayment_customer_id_idx" ON "SchemePayment"("customer_id");

CREATE INDEX IF NOT EXISTS "SchemePayment_branch_id_idx" ON "SchemePayment"("branch_id");

CREATE INDEX IF NOT EXISTS "SchemePayment_recorded_by_employee_id_idx" ON "SchemePayment"("recorded_by_employee_id");

CREATE INDEX IF NOT EXISTS "SchemePayment_paid_at_idx" ON "SchemePayment"("paid_at");

CREATE UNIQUE INDEX IF NOT EXISTS "SchemePayment_scheme_id_installment_number_payment_status_key" ON "SchemePayment"("scheme_id", "installment_number", "payment_status");

CREATE UNIQUE INDEX IF NOT EXISTS "SchemePaymentAttempt_gateway_order_id_key" ON "SchemePaymentAttempt"("gateway_order_id");

CREATE INDEX IF NOT EXISTS "SchemePaymentAttempt_scheme_id_idx" ON "SchemePaymentAttempt"("scheme_id");

CREATE INDEX IF NOT EXISTS "SchemePaymentAttempt_customer_id_idx" ON "SchemePaymentAttempt"("customer_id");

CREATE INDEX IF NOT EXISTS "SchemePaymentAttempt_status_idx" ON "SchemePaymentAttempt"("status");

CREATE INDEX IF NOT EXISTS "EmployeeBranch_employee_id_idx" ON "EmployeeBranch"("employee_id");

CREATE INDEX IF NOT EXISTS "EmployeeBranch_branch_id_idx" ON "EmployeeBranch"("branch_id");

CREATE INDEX IF NOT EXISTS "EmployeeBranch_department_id_idx" ON "EmployeeBranch"("department_id");

CREATE INDEX IF NOT EXISTS "EmployeeBranch_selling_counter_id_idx" ON "EmployeeBranch"("selling_counter_id");

CREATE INDEX IF NOT EXISTS "EmployeeBranch_status_idx" ON "EmployeeBranch"("status");

CREATE INDEX IF NOT EXISTS "EmployeeBranchTransferHistory_employee_id_idx" ON "EmployeeBranchTransferHistory"("employee_id");

CREATE INDEX IF NOT EXISTS "EmployeeBranchTransferHistory_from_branch_id_idx" ON "EmployeeBranchTransferHistory"("from_branch_id");

CREATE INDEX IF NOT EXISTS "EmployeeBranchTransferHistory_to_branch_id_idx" ON "EmployeeBranchTransferHistory"("to_branch_id");

CREATE INDEX IF NOT EXISTS "AuditLog_record_type_record_id_idx" ON "AuditLog"("record_type", "record_id");

CREATE INDEX IF NOT EXISTS "AuditLog_user_id_idx" ON "AuditLog"("user_id");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CategoryRecommendationRule_category_id_fkey') THEN
    ALTER TABLE "CategoryRecommendationRule" ADD CONSTRAINT "CategoryRecommendationRule_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CategoryRecommendationTarget_rule_id_fkey') THEN
    ALTER TABLE "CategoryRecommendationTarget" ADD CONSTRAINT "CategoryRecommendationTarget_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "CategoryRecommendationRule"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CategoryRecommendationTarget_target_category_id_fkey') THEN
    ALTER TABLE "CategoryRecommendationTarget" ADD CONSTRAINT "CategoryRecommendationTarget_target_category_id_fkey" FOREIGN KEY ("target_category_id") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Customer_preferred_branch_id_fkey') THEN
    ALTER TABLE "Customer" ADD CONSTRAINT "Customer_preferred_branch_id_fkey" FOREIGN KEY ("preferred_branch_id") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Customer_created_by_employee_id_fkey') THEN
    ALTER TABLE "Customer" ADD CONSTRAINT "Customer_created_by_employee_id_fkey" FOREIGN KEY ("created_by_employee_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CustomerOtp_customer_id_fkey') THEN
    ALTER TABLE "CustomerOtp" ADD CONSTRAINT "CustomerOtp_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Scheme_customer_id_fkey') THEN
    ALTER TABLE "Scheme" ADD CONSTRAINT "Scheme_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Scheme_branch_id_fkey') THEN
    ALTER TABLE "Scheme" ADD CONSTRAINT "Scheme_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Scheme_scheme_type_id_fkey') THEN
    ALTER TABLE "Scheme" ADD CONSTRAINT "Scheme_scheme_type_id_fkey" FOREIGN KEY ("scheme_type_id") REFERENCES "SchemeType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Scheme_opened_by_employee_id_fkey') THEN
    ALTER TABLE "Scheme" ADD CONSTRAINT "Scheme_opened_by_employee_id_fkey" FOREIGN KEY ("opened_by_employee_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SchemePayment_scheme_id_fkey') THEN
    ALTER TABLE "SchemePayment" ADD CONSTRAINT "SchemePayment_scheme_id_fkey" FOREIGN KEY ("scheme_id") REFERENCES "Scheme"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SchemePayment_customer_id_fkey') THEN
    ALTER TABLE "SchemePayment" ADD CONSTRAINT "SchemePayment_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SchemePayment_branch_id_fkey') THEN
    ALTER TABLE "SchemePayment" ADD CONSTRAINT "SchemePayment_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SchemePayment_recorded_by_employee_id_fkey') THEN
    ALTER TABLE "SchemePayment" ADD CONSTRAINT "SchemePayment_recorded_by_employee_id_fkey" FOREIGN KEY ("recorded_by_employee_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SchemePaymentAttempt_scheme_id_fkey') THEN
    ALTER TABLE "SchemePaymentAttempt" ADD CONSTRAINT "SchemePaymentAttempt_scheme_id_fkey" FOREIGN KEY ("scheme_id") REFERENCES "Scheme"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'EmployeeBranch_employee_id_fkey') THEN
    ALTER TABLE "EmployeeBranch" ADD CONSTRAINT "EmployeeBranch_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'EmployeeBranch_branch_id_fkey') THEN
    ALTER TABLE "EmployeeBranch" ADD CONSTRAINT "EmployeeBranch_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'EmployeeBranch_assigned_by_admin_id_fkey') THEN
    ALTER TABLE "EmployeeBranch" ADD CONSTRAINT "EmployeeBranch_assigned_by_admin_id_fkey" FOREIGN KEY ("assigned_by_admin_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'EmployeeBranchTransferHistory_employee_id_fkey') THEN
    ALTER TABLE "EmployeeBranchTransferHistory" ADD CONSTRAINT "EmployeeBranchTransferHistory_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'EmployeeBranchTransferHistory_from_branch_id_fkey') THEN
    ALTER TABLE "EmployeeBranchTransferHistory" ADD CONSTRAINT "EmployeeBranchTransferHistory_from_branch_id_fkey" FOREIGN KEY ("from_branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'EmployeeBranchTransferHistory_to_branch_id_fkey') THEN
    ALTER TABLE "EmployeeBranchTransferHistory" ADD CONSTRAINT "EmployeeBranchTransferHistory_to_branch_id_fkey" FOREIGN KEY ("to_branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'EmployeeBranchTransferHistory_transferred_by_admin_id_fkey') THEN
    ALTER TABLE "EmployeeBranchTransferHistory" ADD CONSTRAINT "EmployeeBranchTransferHistory_transferred_by_admin_id_fkey" FOREIGN KEY ("transferred_by_admin_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AuditLog_user_id_fkey') THEN
    ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
