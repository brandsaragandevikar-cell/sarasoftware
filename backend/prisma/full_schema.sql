-- CreateEnum
CREATE TYPE "Role" AS ENUM ('SUPER_ADMIN', 'ADMIN', 'SUPERVISOR', 'MANAGER', 'PURCHASE_OPERATOR', 'BARCODE_OPERATOR', 'SALES_EXECUTIVE', 'CASHIER', 'PRODUCT_MANAGER', 'PRICE_MANAGER', 'VIEWER', 'CUSTOMER');

-- CreateEnum
CREATE TYPE "DepartmentType" AS ENUM ('PURCHASE', 'BARCODE', 'SELLING_COUNTER', 'BILLING', 'AUDIT');

-- CreateEnum
CREATE TYPE "VoucherStatus" AS ENUM ('DRAFT', 'POSTED', 'PARTIALLY_RECEIVED', 'COMPLETED', 'REVERSED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PieceStatus" AS ENUM ('MAIN_PURCHASE', 'MAIN_BARCODE', 'IN_TRANSIT', 'COUNTER_AVAILABLE', 'PENDING_BILLING', 'DISCREPANCY_HOLD', 'SOLD');

-- CreateEnum
CREATE TYPE "DiscrepancyType" AS ENUM ('NONE', 'WEIGHT_MISMATCH', 'MISSING', 'DAMAGED');

-- CreateEnum
CREATE TYPE "CounterInwardItemStatus" AS ENUM ('PENDING', 'ACCEPTED', 'MISSING', 'DAMAGED', 'WEIGHT_MISMATCH');

-- CreateEnum
CREATE TYPE "CounterOutwardStatus" AS ENUM ('DRAFT', 'HANDED_OVER', 'PARTIALLY_BILLED', 'RETURN_REQUESTED', 'PARTIALLY_RETURNED', 'RETURNED', 'BILLED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CounterOutwardItemStatus" AS ENUM ('AWAITING_CASHIER_RECEIPT', 'WITH_CASHIER', 'BILLED', 'RETURN_REQUESTED', 'RETURNED');

-- CreateEnum
CREATE TYPE "WhatsAppDeliveryStatus" AS ENUM ('QUEUED', 'SENT', 'DELIVERED', 'FAILED');

-- CreateEnum
CREATE TYPE "RoundingMode" AS ENUM ('NEAREST_RUPEE', 'ROUND_UP', 'ROUND_DOWN', 'NONE');

-- CreateEnum
CREATE TYPE "DocumentSeriesType" AS ENUM ('PURCHASE_INWARD', 'BARCODE_INWARD', 'BARCODE_OUTWARD', 'COUNTER_INWARD', 'COUNTER_OUTWARD', 'SALES_INVOICE', 'INVOICE_REVERSAL');

-- CreateEnum
CREATE TYPE "RestockDecision" AS ENUM ('PENDING_INSPECTION', 'RESTOCK_TO_COUNTER', 'HOLD_DISCREPANCY', 'SCRAP_OR_WRITE_OFF');

-- CreateEnum
CREATE TYPE "Status" AS ENUM ('ACTIVE', 'INACTIVE', 'DRAFT');

-- CreateEnum
CREATE TYPE "ImportStatus" AS ENUM ('PROCESSING', 'COMPLETED', 'COMPLETED_WITH_ERRORS', 'FAILED');

-- CreateEnum
CREATE TYPE "ComponentType" AS ENUM ('METAL', 'DIAMOND', 'STONE', 'MAKING', 'OTHER');

-- CreateEnum
CREATE TYPE "SchemeOpeningSource" AS ENUM ('SALES_EXECUTIVE', 'SELF_ENROLLMENT');

-- CreateEnum
CREATE TYPE "SchemeStatus" AS ENUM ('PAYMENT_PENDING', 'ACTIVE', 'COMPLETED', 'MATURED', 'CLOSED', 'CANCELLATION_REQUESTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PaymentMode" AS ENUM ('CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'NET_BANKING', 'RAZORPAY', 'OTHER');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('SUCCESSFUL', 'PENDING', 'FAILED', 'REVERSED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "AssignmentStatus" AS ENUM ('ACTIVE', 'SCHEDULED', 'ENDED');

-- CreateEnum
CREATE TYPE "RegistrationSource" AS ENUM ('SELF_APP', 'STAFF_ASSISTED', 'ADMIN_PANEL');

-- CreateEnum
CREATE TYPE "MaritalStatus" AS ENUM ('MARRIED', 'UNMARRIED');

-- CreateEnum
CREATE TYPE "SpecialPermissionType" AS ENUM ('SPECIAL_DAY_BILLING');

-- CreateEnum
CREATE TYPE "DeletionRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('PENDING', 'PAID', 'PARTIALLY_PAID', 'CANCELLED', 'REFUNDED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "mobile" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'VIEWER',
    "employee_code" TEXT,
    "status" "Status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Category" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "image_url" TEXT,
    "status" "Status" NOT NULL DEFAULT 'ACTIVE',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Collection" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "image_url" TEXT,
    "status" "Status" NOT NULL DEFAULT 'ACTIVE',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Collection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Product" (
    "id" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "short_description" TEXT,
    "category_id" TEXT,
    "collection_id" TEXT,
    "status" "Status" NOT NULL DEFAULT 'ACTIVE',
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "gross_weight" DOUBLE PRECISION,
    "net_weight" DOUBLE PRECISION,
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductRecommendation" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "recommended_product_id" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductRecommendation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductComponent" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "component_type" "ComponentType" NOT NULL,
    "material" TEXT,
    "purity" TEXT,
    "weight" DOUBLE PRECISION,
    "weight_unit" TEXT,
    "rate_source" TEXT,
    "fixed_charge" DOUBLE PRECISION DEFAULT 0,
    "percentage_charge" DOUBLE PRECISION DEFAULT 0,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductComponent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MetalRate" (
    "id" TEXT NOT NULL,
    "material" TEXT NOT NULL,
    "purity" TEXT NOT NULL,
    "rate" DOUBLE PRECISION NOT NULL,
    "unit" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "effective_from" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effective_to" TIMESTAMP(3),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MetalRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PriceHistory" (
    "id" TEXT NOT NULL,
    "rate_id" TEXT NOT NULL,
    "old_rate" DOUBLE PRECISION NOT NULL,
    "new_rate" DOUBLE PRECISION NOT NULL,
    "reason" TEXT,
    "effective_from" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "changed_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PriceHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductImage" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "image_url" TEXT NOT NULL,
    "thumbnail_url" TEXT,
    "alt_text" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductImage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Branch" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL DEFAULT 'MAIN',
    "name" TEXT NOT NULL,
    "address" TEXT,
    "city" TEXT,
    "phone" TEXT,
    "is_main_hub" BOOLEAN NOT NULL DEFAULT false,
    "status" "Status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Branch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductBranch" (
    "product_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "availability_status" "Status" NOT NULL DEFAULT 'ACTIVE',
    "stock_quantity" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ProductBranch_pkey" PRIMARY KEY ("product_id","branch_id")
);

-- CreateTable
CREATE TABLE "ProductImport" (
    "id" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "file_type" TEXT NOT NULL,
    "total_records" INTEGER NOT NULL DEFAULT 0,
    "success_count" INTEGER NOT NULL DEFAULT 0,
    "warning_count" INTEGER NOT NULL DEFAULT 0,
    "error_count" INTEGER NOT NULL DEFAULT 0,
    "uploaded_by" TEXT NOT NULL,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),
    "status" "ImportStatus" NOT NULL DEFAULT 'PROCESSING',

    CONSTRAINT "ProductImport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CategoryRecommendationRule" (
    "id" TEXT NOT NULL,
    "category_id" TEXT NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "max_products" INTEGER NOT NULL DEFAULT 8,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CategoryRecommendationRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CategoryRecommendationTarget" (
    "id" TEXT NOT NULL,
    "rule_id" TEXT NOT NULL,
    "target_category_id" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "CategoryRecommendationTarget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Customer" (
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

-- CreateTable
CREATE TABLE "CustomerOtp" (
    "id" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "otp_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "is_used" BOOLEAN NOT NULL DEFAULT false,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerOtp_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SchemeType" (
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

-- CreateTable
CREATE TABLE "Scheme" (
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

-- CreateTable
CREATE TABLE "SchemePayment" (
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

-- CreateTable
CREATE TABLE "SchemePaymentAttempt" (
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

-- CreateTable
CREATE TABLE "EmployeeBranch" (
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

-- CreateTable
CREATE TABLE "EmployeeBranchTransferHistory" (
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

-- CreateTable
CREATE TABLE "AuditLog" (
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

-- CreateTable
CREATE TABLE "JewelleryInvoice" (
    "id" TEXT NOT NULL,
    "invoice_number" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "selling_counter_id" TEXT,
    "selling_counter_outward_id" TEXT,
    "sales_executive_id" TEXT,
    "prepared_by_id" TEXT,
    "prepared_at" TIMESTAMP(3),
    "cashier_id" TEXT,
    "discount_applied_by_id" TEXT,
    "discount_applied_at" TIMESTAMP(3),
    "cancelled_by_id" TEXT,
    "cancelled_at" TIMESTAMP(3),
    "cancel_reason" TEXT,
    "subtotal" DOUBLE PRECISION NOT NULL,
    "making_charges_total" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "stone_charges_total" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "discount_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "gst_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "rounding_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "scheme_id" TEXT,
    "scheme_redeemed_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total_amount" DOUBLE PRECISION NOT NULL,
    "amount_paid" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "balance_due" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total_gold_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'PAID',
    "is_finalized" BOOLEAN NOT NULL DEFAULT true,
    "finalized_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "request_key" TEXT,
    "print_count" INTEGER NOT NULL DEFAULT 0,
    "last_printed_at" TIMESTAMP(3),
    "remarks" TEXT,
    "purchased_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JewelleryInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JewelleryInvoiceItem" (
    "id" TEXT NOT NULL,
    "invoice_id" TEXT NOT NULL,
    "product_id" TEXT,
    "piece_id" TEXT,
    "barcode" TEXT,
    "purchase_inward_line_id" TEXT,
    "selling_counter_outward_id" TEXT,
    "sku" TEXT,
    "item_name" TEXT NOT NULL,
    "category_name" TEXT,
    "material" TEXT NOT NULL DEFAULT 'GOLD',
    "purity" TEXT NOT NULL DEFAULT '22K',
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "gross_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "net_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "stone_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "diamond_weight_ct" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "rate_per_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "metal_value" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "making_charge" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "stone_charge" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "discount_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "gst_rate" DOUBLE PRECISION NOT NULL DEFAULT 3,
    "gst_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "line_total" DOUBLE PRECISION NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JewelleryInvoiceItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InvoicePayment" (
    "id" TEXT NOT NULL,
    "receipt_number" TEXT NOT NULL,
    "invoice_id" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "payment_mode" "PaymentMode" NOT NULL,
    "transaction_reference" TEXT,
    "payment_status" "PaymentStatus" NOT NULL DEFAULT 'SUCCESSFUL',
    "recorded_by_employee_id" TEXT,
    "paid_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "remarks" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InvoicePayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Department" (
    "id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "DepartmentType" NOT NULL,
    "status" "Status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Department_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SellingCounter" (
    "id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "department_id" TEXT,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" "Status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SellingCounter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Supplier" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "contact_person" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "gstin" TEXT,
    "address" TEXT,
    "city" TEXT,
    "status" "Status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurityMaster" (
    "id" TEXT NOT NULL,
    "material" TEXT NOT NULL,
    "purity" TEXT NOT NULL,
    "fineness_pct" DOUBLE PRECISION NOT NULL DEFAULT 91.6,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "status" "Status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PurityMaster_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentSeries" (
    "id" TEXT NOT NULL,
    "branch_id" TEXT,
    "doc_type" "DocumentSeriesType" NOT NULL,
    "prefix" TEXT NOT NULL,
    "fiscal_year" TEXT NOT NULL DEFAULT '2026-27',
    "next_seq" INTEGER NOT NULL DEFAULT 1,
    "padding" INTEGER NOT NULL DEFAULT 5,
    "status" "Status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DocumentSeries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingConfig" (
    "id" TEXT NOT NULL,
    "branch_id" TEXT,
    "default_gst_rate" DOUBLE PRECISION NOT NULL DEFAULT 3,
    "rounding_mode" "RoundingMode" NOT NULL DEFAULT 'NEAREST_RUPEE',
    "default_making_charge_pct" DOUBLE PRECISION NOT NULL DEFAULT 12,
    "cashier_max_discount_pct" DOUBLE PRECISION NOT NULL DEFAULT 5,
    "allow_manual_rate_override" BOOLEAN NOT NULL DEFAULT true,
    "require_customer_phone" BOOLEAN NOT NULL DEFAULT true,
    "require_supervisor_for_reversal" BOOLEAN NOT NULL DEFAULT true,
    "reversal_window_days" INTEGER NOT NULL DEFAULT 30,
    "whatsapp_enabled" BOOLEAN NOT NULL DEFAULT true,
    "updated_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillingConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseInwardVoucher" (
    "id" TEXT NOT NULL,
    "voucher_number" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "department_id" TEXT,
    "supplier_id" TEXT NOT NULL,
    "supplier_bill_number" TEXT NOT NULL,
    "supplier_bill_date" TIMESTAMP(3) NOT NULL,
    "status" "VoucherStatus" NOT NULL DEFAULT 'DRAFT',
    "total_pieces" INTEGER NOT NULL DEFAULT 0,
    "total_gross_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total_net_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total_stone_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total_purchase_value" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "request_key" TEXT,
    "remarks" TEXT,
    "correction_reason" TEXT,
    "reversed_voucher_id" TEXT,
    "created_by_id" TEXT NOT NULL,
    "posted_by_id" TEXT,
    "posted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PurchaseInwardVoucher_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseInwardLine" (
    "id" TEXT NOT NULL,
    "purchase_inward_id" TEXT NOT NULL,
    "line_no" INTEGER NOT NULL,
    "product_id" TEXT,
    "category_id" TEXT,
    "item_name" TEXT NOT NULL,
    "design_code" TEXT,
    "material" TEXT NOT NULL DEFAULT 'GOLD',
    "purity" TEXT NOT NULL DEFAULT '22K',
    "pieces_count" INTEGER NOT NULL DEFAULT 1,
    "gross_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "net_gold_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "stone_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "diamond_weight_ct" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "huid" TEXT,
    "purchase_value" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PurchaseInwardLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JewelleryPiece" (
    "id" TEXT NOT NULL,
    "piece_code" TEXT NOT NULL,
    "barcode" TEXT,
    "barcode_tagged_at" TIMESTAMP(3),
    "barcode_tagged_by_id" TEXT,
    "label_print_count" INTEGER NOT NULL DEFAULT 0,
    "purchase_inward_id" TEXT NOT NULL,
    "purchase_inward_line_id" TEXT NOT NULL,
    "product_id" TEXT,
    "category_id" TEXT,
    "item_name" TEXT NOT NULL,
    "design_code" TEXT,
    "material" TEXT NOT NULL DEFAULT 'GOLD',
    "purity" TEXT NOT NULL DEFAULT '22K',
    "huid" TEXT,
    "gross_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "net_gold_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "stone_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "diamond_weight_ct" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "actual_gross_weight_gm" DOUBLE PRECISION,
    "actual_net_weight_gm" DOUBLE PRECISION,
    "actual_stone_weight_gm" DOUBLE PRECISION,
    "purchase_cost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "current_status" "PieceStatus" NOT NULL DEFAULT 'MAIN_PURCHASE',
    "current_branch_id" TEXT NOT NULL,
    "current_department_id" TEXT,
    "current_counter_id" TEXT,
    "current_custodian_id" TEXT,
    "is_blocked_for_dispatch" BOOLEAN NOT NULL DEFAULT false,
    "is_blocked_for_billing" BOOLEAN NOT NULL DEFAULT false,
    "is_catalog_ready" BOOLEAN NOT NULL DEFAULT false,
    "catalog_ready_at" TIMESTAMP(3),
    "catalog_ready_by_id" TEXT,
    "making_charge_pct" DOUBLE PRECISION,
    "making_charge_fixed" DOUBLE PRECISION,
    "stone_charge" DOUBLE PRECISION,
    "discrepancy_type" "DiscrepancyType" NOT NULL DEFAULT 'NONE',
    "block_reason" TEXT,
    "weight_corrected_by_id" TEXT,
    "weight_corrected_at" TIMESTAMP(3),
    "weight_correction_reason" TEXT,
    "current_counter_outward_id" TEXT,
    "pending_invoice_id" TEXT,
    "sold_invoice_id" TEXT,
    "sold_invoice_item_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JewelleryPiece_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BarcodeInwardVoucher" (
    "id" TEXT NOT NULL,
    "voucher_number" TEXT NOT NULL,
    "purchase_inward_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "department_id" TEXT,
    "status" "VoucherStatus" NOT NULL DEFAULT 'DRAFT',
    "total_pieces" INTEGER NOT NULL DEFAULT 0,
    "total_gross_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total_net_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "request_key" TEXT,
    "remarks" TEXT,
    "correction_reason" TEXT,
    "reversed_voucher_id" TEXT,
    "created_by_id" TEXT NOT NULL,
    "posted_by_id" TEXT,
    "posted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BarcodeInwardVoucher_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BarcodeInwardItem" (
    "id" TEXT NOT NULL,
    "barcode_inward_id" TEXT NOT NULL,
    "piece_id" TEXT NOT NULL,
    "received_gross_weight_gm" DOUBLE PRECISION NOT NULL,
    "received_net_weight_gm" DOUBLE PRECISION NOT NULL,
    "received_stone_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "has_weight_mismatch" BOOLEAN NOT NULL DEFAULT false,
    "mismatch_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BarcodeInwardItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BarcodeOutwardVoucher" (
    "id" TEXT NOT NULL,
    "voucher_number" TEXT NOT NULL,
    "from_branch_id" TEXT NOT NULL,
    "from_department_id" TEXT,
    "to_branch_id" TEXT NOT NULL,
    "to_counter_id" TEXT NOT NULL,
    "status" "VoucherStatus" NOT NULL DEFAULT 'DRAFT',
    "total_pieces" INTEGER NOT NULL DEFAULT 0,
    "total_gross_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total_net_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "request_key" TEXT,
    "remarks" TEXT,
    "correction_reason" TEXT,
    "reversed_voucher_id" TEXT,
    "created_by_id" TEXT NOT NULL,
    "posted_by_id" TEXT,
    "posted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BarcodeOutwardVoucher_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BarcodeOutwardItem" (
    "id" TEXT NOT NULL,
    "barcode_outward_id" TEXT NOT NULL,
    "piece_id" TEXT NOT NULL,
    "barcode_snapshot" TEXT NOT NULL,
    "gross_weight_gm" DOUBLE PRECISION NOT NULL,
    "net_gold_weight_gm" DOUBLE PRECISION NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BarcodeOutwardItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SellingCounterInwardVoucher" (
    "id" TEXT NOT NULL,
    "voucher_number" TEXT NOT NULL,
    "barcode_outward_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "counter_id" TEXT NOT NULL,
    "status" "VoucherStatus" NOT NULL DEFAULT 'DRAFT',
    "expected_pieces" INTEGER NOT NULL DEFAULT 0,
    "accepted_pieces" INTEGER NOT NULL DEFAULT 0,
    "pending_pieces" INTEGER NOT NULL DEFAULT 0,
    "discrepancy_pieces" INTEGER NOT NULL DEFAULT 0,
    "request_key" TEXT,
    "remarks" TEXT,
    "correction_reason" TEXT,
    "created_by_id" TEXT NOT NULL,
    "posted_by_id" TEXT,
    "posted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SellingCounterInwardVoucher_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SellingCounterInwardItem" (
    "id" TEXT NOT NULL,
    "counter_inward_id" TEXT NOT NULL,
    "piece_id" TEXT NOT NULL,
    "barcode_snapshot" TEXT NOT NULL,
    "receipt_status" "CounterInwardItemStatus" NOT NULL DEFAULT 'PENDING',
    "received_gross_weight_gm" DOUBLE PRECISION,
    "received_net_weight_gm" DOUBLE PRECISION,
    "discrepancy_type" "DiscrepancyType" NOT NULL DEFAULT 'NONE',
    "discrepancy_note" TEXT,
    "resolved_by_id" TEXT,
    "resolved_at" TIMESTAMP(3),
    "resolution_note" TEXT,
    "scanned_at" TIMESTAMP(3),
    "scanned_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SellingCounterInwardItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SellingCounterOutwardVoucher" (
    "id" TEXT NOT NULL,
    "voucher_number" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "counter_id" TEXT NOT NULL,
    "sales_executive_id" TEXT NOT NULL,
    "assigned_cashier_id" TEXT,
    "customer_id" TEXT,
    "customer_name" TEXT,
    "customer_phone" TEXT,
    "purpose" TEXT NOT NULL DEFAULT 'CASHIER_HANDOVER',
    "immediate_handover" BOOLEAN NOT NULL DEFAULT true,
    "status" "CounterOutwardStatus" NOT NULL DEFAULT 'HANDED_OVER',
    "total_pieces" INTEGER NOT NULL DEFAULT 0,
    "total_net_weight_gm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "request_key" TEXT,
    "remarks" TEXT,
    "handed_over_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "return_requested_at" TIMESTAMP(3),
    "return_requested_by_id" TEXT,
    "return_reason" TEXT,
    "return_confirmed_at" TIMESTAMP(3),
    "return_confirmed_by_id" TEXT,
    "billed_invoice_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SellingCounterOutwardVoucher_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SellingCounterOutwardItem" (
    "id" TEXT NOT NULL,
    "counter_outward_id" TEXT NOT NULL,
    "piece_id" TEXT NOT NULL,
    "source_counter_inward_id" TEXT,
    "barcode_snapshot" TEXT NOT NULL,
    "item_status" "CounterOutwardItemStatus" NOT NULL DEFAULT 'WITH_CASHIER',
    "cashier_receipt_confirmed" BOOLEAN NOT NULL DEFAULT false,
    "cashier_received_at" TIMESTAMP(3),
    "cashier_received_by_id" TEXT,
    "return_requested_at" TIMESTAMP(3),
    "return_requested_by_id" TEXT,
    "return_reason" TEXT,
    "return_confirmed_at" TIMESTAMP(3),
    "return_confirmed_by_id" TEXT,
    "return_receipt_number" TEXT,
    "billed_invoice_id" TEXT,
    "billed_invoice_item_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SellingCounterOutwardItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockLedgerEntry" (
    "id" TEXT NOT NULL,
    "piece_id" TEXT NOT NULL,
    "from_status" "PieceStatus",
    "to_status" "PieceStatus" NOT NULL,
    "from_branch_id" TEXT,
    "to_branch_id" TEXT,
    "from_department_id" TEXT,
    "to_department_id" TEXT,
    "from_counter_id" TEXT,
    "to_counter_id" TEXT,
    "voucher_type" TEXT NOT NULL,
    "voucher_id" TEXT NOT NULL,
    "voucher_number" TEXT NOT NULL,
    "performed_by_id" TEXT NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockLedgerEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InvoiceReversal" (
    "id" TEXT NOT NULL,
    "reversal_number" TEXT NOT NULL,
    "invoice_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "reversal_type" TEXT NOT NULL DEFAULT 'RETURN',
    "reason" TEXT NOT NULL,
    "refund_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "approved_by_id" TEXT NOT NULL,
    "restock_decision" "RestockDecision" NOT NULL DEFAULT 'PENDING_INSPECTION',
    "inspected_by_id" TEXT,
    "inspected_at" TIMESTAMP(3),
    "inspection_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InvoiceReversal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhatsAppDeliveryAttempt" (
    "id" TEXT NOT NULL,
    "invoice_id" TEXT NOT NULL,
    "customer_id" TEXT,
    "recipient_phone" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'SARACRM',
    "status" "WhatsAppDeliveryStatus" NOT NULL DEFAULT 'QUEUED',
    "attempt_number" INTEGER NOT NULL DEFAULT 1,
    "provider_message_id" TEXT,
    "provider_conversation_id" TEXT,
    "provider_contact_id" TEXT,
    "media_token" TEXT NOT NULL,
    "failure_reason" TEXT,
    "provider_response" JSONB,
    "requested_by_id" TEXT,
    "sent_at" TIMESTAMP(3),
    "delivered_at" TIMESTAMP(3),
    "failed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsAppDeliveryAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeTemporaryPermission" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "permission_type" "SpecialPermissionType" NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT false,
    "enabled_by_id" TEXT,
    "enabled_at" TIMESTAMP(3),
    "disabled_by_id" TEXT,
    "disabled_at" TIMESTAMP(3),
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeTemporaryPermission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerDeletionRequest" (
    "id" TEXT NOT NULL,
    "customer_id" TEXT,
    "customer_phone" TEXT NOT NULL,
    "customer_name" TEXT,
    "requested_by_id" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "DeletionRequestStatus" NOT NULL DEFAULT 'PENDING',
    "reviewed_by_id" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "review_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomerDeletionRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_mobile_key" ON "User"("mobile");

-- CreateIndex
CREATE UNIQUE INDEX "User_employee_code_key" ON "User"("employee_code");

-- CreateIndex
CREATE UNIQUE INDEX "Category_slug_key" ON "Category"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Collection_slug_key" ON "Collection"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Product_sku_key" ON "Product"("sku");

-- CreateIndex
CREATE UNIQUE INDEX "Product_slug_key" ON "Product"("slug");

-- CreateIndex
CREATE INDEX "ProductRecommendation_product_id_idx" ON "ProductRecommendation"("product_id");

-- CreateIndex
CREATE INDEX "ProductRecommendation_recommended_product_id_idx" ON "ProductRecommendation"("recommended_product_id");

-- CreateIndex
CREATE UNIQUE INDEX "ProductRecommendation_product_id_recommended_product_id_key" ON "ProductRecommendation"("product_id", "recommended_product_id");

-- CreateIndex
CREATE UNIQUE INDEX "Branch_code_key" ON "Branch"("code");

-- CreateIndex
CREATE UNIQUE INDEX "CategoryRecommendationRule_category_id_key" ON "CategoryRecommendationRule"("category_id");

-- CreateIndex
CREATE UNIQUE INDEX "CategoryRecommendationTarget_rule_id_target_category_id_key" ON "CategoryRecommendationTarget"("rule_id", "target_category_id");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_phone_key" ON "Customer"("phone");

-- CreateIndex
CREATE INDEX "Customer_preferred_branch_id_idx" ON "Customer"("preferred_branch_id");

-- CreateIndex
CREATE INDEX "Customer_created_by_employee_id_idx" ON "Customer"("created_by_employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "SchemeType_code_key" ON "SchemeType"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Scheme_scheme_number_key" ON "Scheme"("scheme_number");

-- CreateIndex
CREATE INDEX "Scheme_customer_id_idx" ON "Scheme"("customer_id");

-- CreateIndex
CREATE INDEX "Scheme_branch_id_idx" ON "Scheme"("branch_id");

-- CreateIndex
CREATE INDEX "Scheme_opened_by_employee_id_idx" ON "Scheme"("opened_by_employee_id");

-- CreateIndex
CREATE INDEX "Scheme_status_idx" ON "Scheme"("status");

-- CreateIndex
CREATE UNIQUE INDEX "SchemePayment_receipt_number_key" ON "SchemePayment"("receipt_number");

-- CreateIndex
CREATE UNIQUE INDEX "SchemePayment_gateway_payment_id_key" ON "SchemePayment"("gateway_payment_id");

-- CreateIndex
CREATE INDEX "SchemePayment_scheme_id_idx" ON "SchemePayment"("scheme_id");

-- CreateIndex
CREATE INDEX "SchemePayment_customer_id_idx" ON "SchemePayment"("customer_id");

-- CreateIndex
CREATE INDEX "SchemePayment_branch_id_idx" ON "SchemePayment"("branch_id");

-- CreateIndex
CREATE INDEX "SchemePayment_recorded_by_employee_id_idx" ON "SchemePayment"("recorded_by_employee_id");

-- CreateIndex
CREATE INDEX "SchemePayment_paid_at_idx" ON "SchemePayment"("paid_at");

-- CreateIndex
CREATE UNIQUE INDEX "SchemePayment_scheme_id_installment_number_payment_status_key" ON "SchemePayment"("scheme_id", "installment_number", "payment_status");

-- CreateIndex
CREATE UNIQUE INDEX "SchemePaymentAttempt_gateway_order_id_key" ON "SchemePaymentAttempt"("gateway_order_id");

-- CreateIndex
CREATE INDEX "SchemePaymentAttempt_scheme_id_idx" ON "SchemePaymentAttempt"("scheme_id");

-- CreateIndex
CREATE INDEX "SchemePaymentAttempt_customer_id_idx" ON "SchemePaymentAttempt"("customer_id");

-- CreateIndex
CREATE INDEX "SchemePaymentAttempt_status_idx" ON "SchemePaymentAttempt"("status");

-- CreateIndex
CREATE INDEX "EmployeeBranch_employee_id_idx" ON "EmployeeBranch"("employee_id");

-- CreateIndex
CREATE INDEX "EmployeeBranch_branch_id_idx" ON "EmployeeBranch"("branch_id");

-- CreateIndex
CREATE INDEX "EmployeeBranch_department_id_idx" ON "EmployeeBranch"("department_id");

-- CreateIndex
CREATE INDEX "EmployeeBranch_selling_counter_id_idx" ON "EmployeeBranch"("selling_counter_id");

-- CreateIndex
CREATE INDEX "EmployeeBranch_status_idx" ON "EmployeeBranch"("status");

-- CreateIndex
CREATE INDEX "EmployeeBranchTransferHistory_employee_id_idx" ON "EmployeeBranchTransferHistory"("employee_id");

-- CreateIndex
CREATE INDEX "EmployeeBranchTransferHistory_from_branch_id_idx" ON "EmployeeBranchTransferHistory"("from_branch_id");

-- CreateIndex
CREATE INDEX "EmployeeBranchTransferHistory_to_branch_id_idx" ON "EmployeeBranchTransferHistory"("to_branch_id");

-- CreateIndex
CREATE INDEX "AuditLog_record_type_record_id_idx" ON "AuditLog"("record_type", "record_id");

-- CreateIndex
CREATE INDEX "AuditLog_user_id_idx" ON "AuditLog"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "JewelleryInvoice_invoice_number_key" ON "JewelleryInvoice"("invoice_number");

-- CreateIndex
CREATE UNIQUE INDEX "JewelleryInvoice_request_key_key" ON "JewelleryInvoice"("request_key");

-- CreateIndex
CREATE INDEX "JewelleryInvoice_customer_id_idx" ON "JewelleryInvoice"("customer_id");

-- CreateIndex
CREATE INDEX "JewelleryInvoice_branch_id_idx" ON "JewelleryInvoice"("branch_id");

-- CreateIndex
CREATE INDEX "JewelleryInvoice_selling_counter_outward_id_idx" ON "JewelleryInvoice"("selling_counter_outward_id");

-- CreateIndex
CREATE INDEX "JewelleryInvoice_sales_executive_id_idx" ON "JewelleryInvoice"("sales_executive_id");

-- CreateIndex
CREATE INDEX "JewelleryInvoice_prepared_by_id_idx" ON "JewelleryInvoice"("prepared_by_id");

-- CreateIndex
CREATE INDEX "JewelleryInvoice_cashier_id_idx" ON "JewelleryInvoice"("cashier_id");

-- CreateIndex
CREATE INDEX "JewelleryInvoice_status_idx" ON "JewelleryInvoice"("status");

-- CreateIndex
CREATE INDEX "JewelleryInvoice_purchased_at_idx" ON "JewelleryInvoice"("purchased_at");

-- CreateIndex
CREATE INDEX "JewelleryInvoiceItem_invoice_id_idx" ON "JewelleryInvoiceItem"("invoice_id");

-- CreateIndex
CREATE INDEX "JewelleryInvoiceItem_product_id_idx" ON "JewelleryInvoiceItem"("product_id");

-- CreateIndex
CREATE INDEX "JewelleryInvoiceItem_piece_id_idx" ON "JewelleryInvoiceItem"("piece_id");

-- CreateIndex
CREATE INDEX "JewelleryInvoiceItem_barcode_idx" ON "JewelleryInvoiceItem"("barcode");

-- CreateIndex
CREATE INDEX "JewelleryInvoiceItem_purchase_inward_line_id_idx" ON "JewelleryInvoiceItem"("purchase_inward_line_id");

-- CreateIndex
CREATE UNIQUE INDEX "InvoicePayment_receipt_number_key" ON "InvoicePayment"("receipt_number");

-- CreateIndex
CREATE INDEX "InvoicePayment_invoice_id_idx" ON "InvoicePayment"("invoice_id");

-- CreateIndex
CREATE INDEX "InvoicePayment_customer_id_idx" ON "InvoicePayment"("customer_id");

-- CreateIndex
CREATE INDEX "InvoicePayment_branch_id_idx" ON "InvoicePayment"("branch_id");

-- CreateIndex
CREATE INDEX "InvoicePayment_paid_at_idx" ON "InvoicePayment"("paid_at");

-- CreateIndex
CREATE INDEX "Department_branch_id_idx" ON "Department"("branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "Department_branch_id_code_key" ON "Department"("branch_id", "code");

-- CreateIndex
CREATE INDEX "SellingCounter_branch_id_idx" ON "SellingCounter"("branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "SellingCounter_branch_id_code_key" ON "SellingCounter"("branch_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "Supplier_code_key" ON "Supplier"("code");

-- CreateIndex
CREATE UNIQUE INDEX "PurityMaster_material_purity_key" ON "PurityMaster"("material", "purity");

-- CreateIndex
CREATE INDEX "DocumentSeries_doc_type_idx" ON "DocumentSeries"("doc_type");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentSeries_branch_id_doc_type_fiscal_year_key" ON "DocumentSeries"("branch_id", "doc_type", "fiscal_year");

-- CreateIndex
CREATE UNIQUE INDEX "BillingConfig_branch_id_key" ON "BillingConfig"("branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseInwardVoucher_voucher_number_key" ON "PurchaseInwardVoucher"("voucher_number");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseInwardVoucher_request_key_key" ON "PurchaseInwardVoucher"("request_key");

-- CreateIndex
CREATE INDEX "PurchaseInwardVoucher_branch_id_idx" ON "PurchaseInwardVoucher"("branch_id");

-- CreateIndex
CREATE INDEX "PurchaseInwardVoucher_supplier_id_idx" ON "PurchaseInwardVoucher"("supplier_id");

-- CreateIndex
CREATE INDEX "PurchaseInwardVoucher_status_idx" ON "PurchaseInwardVoucher"("status");

-- CreateIndex
CREATE INDEX "PurchaseInwardLine_purchase_inward_id_idx" ON "PurchaseInwardLine"("purchase_inward_id");

-- CreateIndex
CREATE INDEX "PurchaseInwardLine_product_id_idx" ON "PurchaseInwardLine"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "JewelleryPiece_piece_code_key" ON "JewelleryPiece"("piece_code");

-- CreateIndex
CREATE UNIQUE INDEX "JewelleryPiece_barcode_key" ON "JewelleryPiece"("barcode");

-- CreateIndex
CREATE INDEX "JewelleryPiece_purchase_inward_id_idx" ON "JewelleryPiece"("purchase_inward_id");

-- CreateIndex
CREATE INDEX "JewelleryPiece_purchase_inward_line_id_idx" ON "JewelleryPiece"("purchase_inward_line_id");

-- CreateIndex
CREATE INDEX "JewelleryPiece_product_id_idx" ON "JewelleryPiece"("product_id");

-- CreateIndex
CREATE INDEX "JewelleryPiece_is_catalog_ready_idx" ON "JewelleryPiece"("is_catalog_ready");

-- CreateIndex
CREATE INDEX "JewelleryPiece_current_status_idx" ON "JewelleryPiece"("current_status");

-- CreateIndex
CREATE INDEX "JewelleryPiece_current_branch_id_idx" ON "JewelleryPiece"("current_branch_id");

-- CreateIndex
CREATE INDEX "JewelleryPiece_current_counter_id_idx" ON "JewelleryPiece"("current_counter_id");

-- CreateIndex
CREATE INDEX "JewelleryPiece_current_counter_outward_id_idx" ON "JewelleryPiece"("current_counter_outward_id");

-- CreateIndex
CREATE INDEX "JewelleryPiece_pending_invoice_id_idx" ON "JewelleryPiece"("pending_invoice_id");

-- CreateIndex
CREATE INDEX "JewelleryPiece_sold_invoice_id_idx" ON "JewelleryPiece"("sold_invoice_id");

-- CreateIndex
CREATE UNIQUE INDEX "BarcodeInwardVoucher_voucher_number_key" ON "BarcodeInwardVoucher"("voucher_number");

-- CreateIndex
CREATE UNIQUE INDEX "BarcodeInwardVoucher_request_key_key" ON "BarcodeInwardVoucher"("request_key");

-- CreateIndex
CREATE INDEX "BarcodeInwardVoucher_purchase_inward_id_idx" ON "BarcodeInwardVoucher"("purchase_inward_id");

-- CreateIndex
CREATE INDEX "BarcodeInwardVoucher_branch_id_idx" ON "BarcodeInwardVoucher"("branch_id");

-- CreateIndex
CREATE INDEX "BarcodeInwardVoucher_status_idx" ON "BarcodeInwardVoucher"("status");

-- CreateIndex
CREATE INDEX "BarcodeInwardItem_piece_id_idx" ON "BarcodeInwardItem"("piece_id");

-- CreateIndex
CREATE UNIQUE INDEX "BarcodeInwardItem_barcode_inward_id_piece_id_key" ON "BarcodeInwardItem"("barcode_inward_id", "piece_id");

-- CreateIndex
CREATE UNIQUE INDEX "BarcodeOutwardVoucher_voucher_number_key" ON "BarcodeOutwardVoucher"("voucher_number");

-- CreateIndex
CREATE UNIQUE INDEX "BarcodeOutwardVoucher_request_key_key" ON "BarcodeOutwardVoucher"("request_key");

-- CreateIndex
CREATE INDEX "BarcodeOutwardVoucher_from_branch_id_idx" ON "BarcodeOutwardVoucher"("from_branch_id");

-- CreateIndex
CREATE INDEX "BarcodeOutwardVoucher_to_branch_id_idx" ON "BarcodeOutwardVoucher"("to_branch_id");

-- CreateIndex
CREATE INDEX "BarcodeOutwardVoucher_to_counter_id_idx" ON "BarcodeOutwardVoucher"("to_counter_id");

-- CreateIndex
CREATE INDEX "BarcodeOutwardVoucher_status_idx" ON "BarcodeOutwardVoucher"("status");

-- CreateIndex
CREATE INDEX "BarcodeOutwardItem_piece_id_idx" ON "BarcodeOutwardItem"("piece_id");

-- CreateIndex
CREATE UNIQUE INDEX "BarcodeOutwardItem_barcode_outward_id_piece_id_key" ON "BarcodeOutwardItem"("barcode_outward_id", "piece_id");

-- CreateIndex
CREATE UNIQUE INDEX "SellingCounterInwardVoucher_voucher_number_key" ON "SellingCounterInwardVoucher"("voucher_number");

-- CreateIndex
CREATE UNIQUE INDEX "SellingCounterInwardVoucher_request_key_key" ON "SellingCounterInwardVoucher"("request_key");

-- CreateIndex
CREATE INDEX "SellingCounterInwardVoucher_barcode_outward_id_idx" ON "SellingCounterInwardVoucher"("barcode_outward_id");

-- CreateIndex
CREATE INDEX "SellingCounterInwardVoucher_branch_id_idx" ON "SellingCounterInwardVoucher"("branch_id");

-- CreateIndex
CREATE INDEX "SellingCounterInwardVoucher_counter_id_idx" ON "SellingCounterInwardVoucher"("counter_id");

-- CreateIndex
CREATE INDEX "SellingCounterInwardVoucher_status_idx" ON "SellingCounterInwardVoucher"("status");

-- CreateIndex
CREATE INDEX "SellingCounterInwardItem_piece_id_idx" ON "SellingCounterInwardItem"("piece_id");

-- CreateIndex
CREATE UNIQUE INDEX "SellingCounterInwardItem_counter_inward_id_piece_id_key" ON "SellingCounterInwardItem"("counter_inward_id", "piece_id");

-- CreateIndex
CREATE UNIQUE INDEX "SellingCounterOutwardVoucher_voucher_number_key" ON "SellingCounterOutwardVoucher"("voucher_number");

-- CreateIndex
CREATE UNIQUE INDEX "SellingCounterOutwardVoucher_request_key_key" ON "SellingCounterOutwardVoucher"("request_key");

-- CreateIndex
CREATE INDEX "SellingCounterOutwardVoucher_branch_id_idx" ON "SellingCounterOutwardVoucher"("branch_id");

-- CreateIndex
CREATE INDEX "SellingCounterOutwardVoucher_counter_id_idx" ON "SellingCounterOutwardVoucher"("counter_id");

-- CreateIndex
CREATE INDEX "SellingCounterOutwardVoucher_sales_executive_id_idx" ON "SellingCounterOutwardVoucher"("sales_executive_id");

-- CreateIndex
CREATE INDEX "SellingCounterOutwardVoucher_status_idx" ON "SellingCounterOutwardVoucher"("status");

-- CreateIndex
CREATE INDEX "SellingCounterOutwardItem_piece_id_idx" ON "SellingCounterOutwardItem"("piece_id");

-- CreateIndex
CREATE INDEX "SellingCounterOutwardItem_item_status_idx" ON "SellingCounterOutwardItem"("item_status");

-- CreateIndex
CREATE INDEX "SellingCounterOutwardItem_billed_invoice_id_idx" ON "SellingCounterOutwardItem"("billed_invoice_id");

-- CreateIndex
CREATE UNIQUE INDEX "SellingCounterOutwardItem_counter_outward_id_piece_id_key" ON "SellingCounterOutwardItem"("counter_outward_id", "piece_id");

-- CreateIndex
CREATE INDEX "StockLedgerEntry_piece_id_idx" ON "StockLedgerEntry"("piece_id");

-- CreateIndex
CREATE INDEX "StockLedgerEntry_voucher_type_voucher_id_idx" ON "StockLedgerEntry"("voucher_type", "voucher_id");

-- CreateIndex
CREATE INDEX "StockLedgerEntry_to_branch_id_idx" ON "StockLedgerEntry"("to_branch_id");

-- CreateIndex
CREATE INDEX "StockLedgerEntry_created_at_idx" ON "StockLedgerEntry"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "InvoiceReversal_reversal_number_key" ON "InvoiceReversal"("reversal_number");

-- CreateIndex
CREATE INDEX "InvoiceReversal_invoice_id_idx" ON "InvoiceReversal"("invoice_id");

-- CreateIndex
CREATE INDEX "InvoiceReversal_branch_id_idx" ON "InvoiceReversal"("branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppDeliveryAttempt_provider_message_id_key" ON "WhatsAppDeliveryAttempt"("provider_message_id");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppDeliveryAttempt_media_token_key" ON "WhatsAppDeliveryAttempt"("media_token");

-- CreateIndex
CREATE INDEX "WhatsAppDeliveryAttempt_invoice_id_idx" ON "WhatsAppDeliveryAttempt"("invoice_id");

-- CreateIndex
CREATE INDEX "WhatsAppDeliveryAttempt_status_idx" ON "WhatsAppDeliveryAttempt"("status");

-- CreateIndex
CREATE INDEX "EmployeeTemporaryPermission_permission_type_is_enabled_idx" ON "EmployeeTemporaryPermission"("permission_type", "is_enabled");

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeTemporaryPermission_employee_id_permission_type_key" ON "EmployeeTemporaryPermission"("employee_id", "permission_type");

-- CreateIndex
CREATE INDEX "CustomerDeletionRequest_customer_id_idx" ON "CustomerDeletionRequest"("customer_id");

-- CreateIndex
CREATE INDEX "CustomerDeletionRequest_requested_by_id_idx" ON "CustomerDeletionRequest"("requested_by_id");

-- CreateIndex
CREATE INDEX "CustomerDeletionRequest_status_idx" ON "CustomerDeletionRequest"("status");

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_collection_id_fkey" FOREIGN KEY ("collection_id") REFERENCES "Collection"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductRecommendation" ADD CONSTRAINT "ProductRecommendation_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductRecommendation" ADD CONSTRAINT "ProductRecommendation_recommended_product_id_fkey" FOREIGN KEY ("recommended_product_id") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductComponent" ADD CONSTRAINT "ProductComponent_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MetalRate" ADD CONSTRAINT "MetalRate_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceHistory" ADD CONSTRAINT "PriceHistory_rate_id_fkey" FOREIGN KEY ("rate_id") REFERENCES "MetalRate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceHistory" ADD CONSTRAINT "PriceHistory_changed_by_fkey" FOREIGN KEY ("changed_by") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductImage" ADD CONSTRAINT "ProductImage_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductBranch" ADD CONSTRAINT "ProductBranch_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductBranch" ADD CONSTRAINT "ProductBranch_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductImport" ADD CONSTRAINT "ProductImport_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CategoryRecommendationRule" ADD CONSTRAINT "CategoryRecommendationRule_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CategoryRecommendationTarget" ADD CONSTRAINT "CategoryRecommendationTarget_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "CategoryRecommendationRule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CategoryRecommendationTarget" ADD CONSTRAINT "CategoryRecommendationTarget_target_category_id_fkey" FOREIGN KEY ("target_category_id") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_preferred_branch_id_fkey" FOREIGN KEY ("preferred_branch_id") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_created_by_employee_id_fkey" FOREIGN KEY ("created_by_employee_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerOtp" ADD CONSTRAINT "CustomerOtp_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Scheme" ADD CONSTRAINT "Scheme_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Scheme" ADD CONSTRAINT "Scheme_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Scheme" ADD CONSTRAINT "Scheme_scheme_type_id_fkey" FOREIGN KEY ("scheme_type_id") REFERENCES "SchemeType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Scheme" ADD CONSTRAINT "Scheme_opened_by_employee_id_fkey" FOREIGN KEY ("opened_by_employee_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchemePayment" ADD CONSTRAINT "SchemePayment_scheme_id_fkey" FOREIGN KEY ("scheme_id") REFERENCES "Scheme"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchemePayment" ADD CONSTRAINT "SchemePayment_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchemePayment" ADD CONSTRAINT "SchemePayment_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchemePayment" ADD CONSTRAINT "SchemePayment_recorded_by_employee_id_fkey" FOREIGN KEY ("recorded_by_employee_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchemePaymentAttempt" ADD CONSTRAINT "SchemePaymentAttempt_scheme_id_fkey" FOREIGN KEY ("scheme_id") REFERENCES "Scheme"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeBranch" ADD CONSTRAINT "EmployeeBranch_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeBranch" ADD CONSTRAINT "EmployeeBranch_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeBranch" ADD CONSTRAINT "EmployeeBranch_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeBranch" ADD CONSTRAINT "EmployeeBranch_selling_counter_id_fkey" FOREIGN KEY ("selling_counter_id") REFERENCES "SellingCounter"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeBranch" ADD CONSTRAINT "EmployeeBranch_assigned_by_admin_id_fkey" FOREIGN KEY ("assigned_by_admin_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeBranchTransferHistory" ADD CONSTRAINT "EmployeeBranchTransferHistory_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeBranchTransferHistory" ADD CONSTRAINT "EmployeeBranchTransferHistory_from_branch_id_fkey" FOREIGN KEY ("from_branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeBranchTransferHistory" ADD CONSTRAINT "EmployeeBranchTransferHistory_to_branch_id_fkey" FOREIGN KEY ("to_branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeBranchTransferHistory" ADD CONSTRAINT "EmployeeBranchTransferHistory_transferred_by_admin_id_fkey" FOREIGN KEY ("transferred_by_admin_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JewelleryInvoice" ADD CONSTRAINT "JewelleryInvoice_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JewelleryInvoice" ADD CONSTRAINT "JewelleryInvoice_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JewelleryInvoice" ADD CONSTRAINT "JewelleryInvoice_selling_counter_id_fkey" FOREIGN KEY ("selling_counter_id") REFERENCES "SellingCounter"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JewelleryInvoice" ADD CONSTRAINT "JewelleryInvoice_selling_counter_outward_id_fkey" FOREIGN KEY ("selling_counter_outward_id") REFERENCES "SellingCounterOutwardVoucher"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JewelleryInvoice" ADD CONSTRAINT "JewelleryInvoice_sales_executive_id_fkey" FOREIGN KEY ("sales_executive_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JewelleryInvoice" ADD CONSTRAINT "JewelleryInvoice_prepared_by_id_fkey" FOREIGN KEY ("prepared_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JewelleryInvoice" ADD CONSTRAINT "JewelleryInvoice_cashier_id_fkey" FOREIGN KEY ("cashier_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JewelleryInvoice" ADD CONSTRAINT "JewelleryInvoice_discount_applied_by_id_fkey" FOREIGN KEY ("discount_applied_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JewelleryInvoice" ADD CONSTRAINT "JewelleryInvoice_cancelled_by_id_fkey" FOREIGN KEY ("cancelled_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JewelleryInvoice" ADD CONSTRAINT "JewelleryInvoice_scheme_id_fkey" FOREIGN KEY ("scheme_id") REFERENCES "Scheme"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JewelleryInvoiceItem" ADD CONSTRAINT "JewelleryInvoiceItem_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "JewelleryInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JewelleryInvoiceItem" ADD CONSTRAINT "JewelleryInvoiceItem_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JewelleryInvoiceItem" ADD CONSTRAINT "JewelleryInvoiceItem_piece_id_fkey" FOREIGN KEY ("piece_id") REFERENCES "JewelleryPiece"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoicePayment" ADD CONSTRAINT "InvoicePayment_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "JewelleryInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoicePayment" ADD CONSTRAINT "InvoicePayment_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoicePayment" ADD CONSTRAINT "InvoicePayment_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoicePayment" ADD CONSTRAINT "InvoicePayment_recorded_by_employee_id_fkey" FOREIGN KEY ("recorded_by_employee_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Department" ADD CONSTRAINT "Department_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellingCounter" ADD CONSTRAINT "SellingCounter_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellingCounter" ADD CONSTRAINT "SellingCounter_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentSeries" ADD CONSTRAINT "DocumentSeries_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillingConfig" ADD CONSTRAINT "BillingConfig_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillingConfig" ADD CONSTRAINT "BillingConfig_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseInwardVoucher" ADD CONSTRAINT "PurchaseInwardVoucher_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseInwardVoucher" ADD CONSTRAINT "PurchaseInwardVoucher_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseInwardVoucher" ADD CONSTRAINT "PurchaseInwardVoucher_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseInwardVoucher" ADD CONSTRAINT "PurchaseInwardVoucher_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseInwardVoucher" ADD CONSTRAINT "PurchaseInwardVoucher_posted_by_id_fkey" FOREIGN KEY ("posted_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseInwardLine" ADD CONSTRAINT "PurchaseInwardLine_purchase_inward_id_fkey" FOREIGN KEY ("purchase_inward_id") REFERENCES "PurchaseInwardVoucher"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseInwardLine" ADD CONSTRAINT "PurchaseInwardLine_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseInwardLine" ADD CONSTRAINT "PurchaseInwardLine_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JewelleryPiece" ADD CONSTRAINT "JewelleryPiece_barcode_tagged_by_id_fkey" FOREIGN KEY ("barcode_tagged_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JewelleryPiece" ADD CONSTRAINT "JewelleryPiece_purchase_inward_id_fkey" FOREIGN KEY ("purchase_inward_id") REFERENCES "PurchaseInwardVoucher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JewelleryPiece" ADD CONSTRAINT "JewelleryPiece_purchase_inward_line_id_fkey" FOREIGN KEY ("purchase_inward_line_id") REFERENCES "PurchaseInwardLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JewelleryPiece" ADD CONSTRAINT "JewelleryPiece_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JewelleryPiece" ADD CONSTRAINT "JewelleryPiece_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JewelleryPiece" ADD CONSTRAINT "JewelleryPiece_current_branch_id_fkey" FOREIGN KEY ("current_branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JewelleryPiece" ADD CONSTRAINT "JewelleryPiece_current_department_id_fkey" FOREIGN KEY ("current_department_id") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JewelleryPiece" ADD CONSTRAINT "JewelleryPiece_current_counter_id_fkey" FOREIGN KEY ("current_counter_id") REFERENCES "SellingCounter"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JewelleryPiece" ADD CONSTRAINT "JewelleryPiece_current_custodian_id_fkey" FOREIGN KEY ("current_custodian_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JewelleryPiece" ADD CONSTRAINT "JewelleryPiece_catalog_ready_by_id_fkey" FOREIGN KEY ("catalog_ready_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JewelleryPiece" ADD CONSTRAINT "JewelleryPiece_weight_corrected_by_id_fkey" FOREIGN KEY ("weight_corrected_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BarcodeInwardVoucher" ADD CONSTRAINT "BarcodeInwardVoucher_purchase_inward_id_fkey" FOREIGN KEY ("purchase_inward_id") REFERENCES "PurchaseInwardVoucher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BarcodeInwardVoucher" ADD CONSTRAINT "BarcodeInwardVoucher_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BarcodeInwardVoucher" ADD CONSTRAINT "BarcodeInwardVoucher_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BarcodeInwardVoucher" ADD CONSTRAINT "BarcodeInwardVoucher_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BarcodeInwardVoucher" ADD CONSTRAINT "BarcodeInwardVoucher_posted_by_id_fkey" FOREIGN KEY ("posted_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BarcodeInwardItem" ADD CONSTRAINT "BarcodeInwardItem_barcode_inward_id_fkey" FOREIGN KEY ("barcode_inward_id") REFERENCES "BarcodeInwardVoucher"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BarcodeInwardItem" ADD CONSTRAINT "BarcodeInwardItem_piece_id_fkey" FOREIGN KEY ("piece_id") REFERENCES "JewelleryPiece"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BarcodeOutwardVoucher" ADD CONSTRAINT "BarcodeOutwardVoucher_from_branch_id_fkey" FOREIGN KEY ("from_branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BarcodeOutwardVoucher" ADD CONSTRAINT "BarcodeOutwardVoucher_from_department_id_fkey" FOREIGN KEY ("from_department_id") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BarcodeOutwardVoucher" ADD CONSTRAINT "BarcodeOutwardVoucher_to_branch_id_fkey" FOREIGN KEY ("to_branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BarcodeOutwardVoucher" ADD CONSTRAINT "BarcodeOutwardVoucher_to_counter_id_fkey" FOREIGN KEY ("to_counter_id") REFERENCES "SellingCounter"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BarcodeOutwardVoucher" ADD CONSTRAINT "BarcodeOutwardVoucher_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BarcodeOutwardVoucher" ADD CONSTRAINT "BarcodeOutwardVoucher_posted_by_id_fkey" FOREIGN KEY ("posted_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BarcodeOutwardItem" ADD CONSTRAINT "BarcodeOutwardItem_barcode_outward_id_fkey" FOREIGN KEY ("barcode_outward_id") REFERENCES "BarcodeOutwardVoucher"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BarcodeOutwardItem" ADD CONSTRAINT "BarcodeOutwardItem_piece_id_fkey" FOREIGN KEY ("piece_id") REFERENCES "JewelleryPiece"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellingCounterInwardVoucher" ADD CONSTRAINT "SellingCounterInwardVoucher_barcode_outward_id_fkey" FOREIGN KEY ("barcode_outward_id") REFERENCES "BarcodeOutwardVoucher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellingCounterInwardVoucher" ADD CONSTRAINT "SellingCounterInwardVoucher_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellingCounterInwardVoucher" ADD CONSTRAINT "SellingCounterInwardVoucher_counter_id_fkey" FOREIGN KEY ("counter_id") REFERENCES "SellingCounter"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellingCounterInwardVoucher" ADD CONSTRAINT "SellingCounterInwardVoucher_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellingCounterInwardVoucher" ADD CONSTRAINT "SellingCounterInwardVoucher_posted_by_id_fkey" FOREIGN KEY ("posted_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellingCounterInwardItem" ADD CONSTRAINT "SellingCounterInwardItem_counter_inward_id_fkey" FOREIGN KEY ("counter_inward_id") REFERENCES "SellingCounterInwardVoucher"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellingCounterInwardItem" ADD CONSTRAINT "SellingCounterInwardItem_piece_id_fkey" FOREIGN KEY ("piece_id") REFERENCES "JewelleryPiece"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellingCounterInwardItem" ADD CONSTRAINT "SellingCounterInwardItem_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellingCounterInwardItem" ADD CONSTRAINT "SellingCounterInwardItem_scanned_by_id_fkey" FOREIGN KEY ("scanned_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellingCounterOutwardVoucher" ADD CONSTRAINT "SellingCounterOutwardVoucher_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellingCounterOutwardVoucher" ADD CONSTRAINT "SellingCounterOutwardVoucher_counter_id_fkey" FOREIGN KEY ("counter_id") REFERENCES "SellingCounter"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellingCounterOutwardVoucher" ADD CONSTRAINT "SellingCounterOutwardVoucher_sales_executive_id_fkey" FOREIGN KEY ("sales_executive_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellingCounterOutwardVoucher" ADD CONSTRAINT "SellingCounterOutwardVoucher_assigned_cashier_id_fkey" FOREIGN KEY ("assigned_cashier_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellingCounterOutwardVoucher" ADD CONSTRAINT "SellingCounterOutwardVoucher_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellingCounterOutwardVoucher" ADD CONSTRAINT "SellingCounterOutwardVoucher_return_requested_by_id_fkey" FOREIGN KEY ("return_requested_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellingCounterOutwardVoucher" ADD CONSTRAINT "SellingCounterOutwardVoucher_return_confirmed_by_id_fkey" FOREIGN KEY ("return_confirmed_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellingCounterOutwardItem" ADD CONSTRAINT "SellingCounterOutwardItem_counter_outward_id_fkey" FOREIGN KEY ("counter_outward_id") REFERENCES "SellingCounterOutwardVoucher"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellingCounterOutwardItem" ADD CONSTRAINT "SellingCounterOutwardItem_piece_id_fkey" FOREIGN KEY ("piece_id") REFERENCES "JewelleryPiece"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellingCounterOutwardItem" ADD CONSTRAINT "SellingCounterOutwardItem_cashier_received_by_id_fkey" FOREIGN KEY ("cashier_received_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellingCounterOutwardItem" ADD CONSTRAINT "SellingCounterOutwardItem_return_requested_by_id_fkey" FOREIGN KEY ("return_requested_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellingCounterOutwardItem" ADD CONSTRAINT "SellingCounterOutwardItem_return_confirmed_by_id_fkey" FOREIGN KEY ("return_confirmed_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockLedgerEntry" ADD CONSTRAINT "StockLedgerEntry_piece_id_fkey" FOREIGN KEY ("piece_id") REFERENCES "JewelleryPiece"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockLedgerEntry" ADD CONSTRAINT "StockLedgerEntry_from_branch_id_fkey" FOREIGN KEY ("from_branch_id") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockLedgerEntry" ADD CONSTRAINT "StockLedgerEntry_to_branch_id_fkey" FOREIGN KEY ("to_branch_id") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockLedgerEntry" ADD CONSTRAINT "StockLedgerEntry_from_department_id_fkey" FOREIGN KEY ("from_department_id") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockLedgerEntry" ADD CONSTRAINT "StockLedgerEntry_to_department_id_fkey" FOREIGN KEY ("to_department_id") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockLedgerEntry" ADD CONSTRAINT "StockLedgerEntry_from_counter_id_fkey" FOREIGN KEY ("from_counter_id") REFERENCES "SellingCounter"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockLedgerEntry" ADD CONSTRAINT "StockLedgerEntry_to_counter_id_fkey" FOREIGN KEY ("to_counter_id") REFERENCES "SellingCounter"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockLedgerEntry" ADD CONSTRAINT "StockLedgerEntry_performed_by_id_fkey" FOREIGN KEY ("performed_by_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceReversal" ADD CONSTRAINT "InvoiceReversal_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "JewelleryInvoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceReversal" ADD CONSTRAINT "InvoiceReversal_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceReversal" ADD CONSTRAINT "InvoiceReversal_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceReversal" ADD CONSTRAINT "InvoiceReversal_inspected_by_id_fkey" FOREIGN KEY ("inspected_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppDeliveryAttempt" ADD CONSTRAINT "WhatsAppDeliveryAttempt_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "JewelleryInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppDeliveryAttempt" ADD CONSTRAINT "WhatsAppDeliveryAttempt_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppDeliveryAttempt" ADD CONSTRAINT "WhatsAppDeliveryAttempt_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeTemporaryPermission" ADD CONSTRAINT "EmployeeTemporaryPermission_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeTemporaryPermission" ADD CONSTRAINT "EmployeeTemporaryPermission_enabled_by_id_fkey" FOREIGN KEY ("enabled_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeTemporaryPermission" ADD CONSTRAINT "EmployeeTemporaryPermission_disabled_by_id_fkey" FOREIGN KEY ("disabled_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerDeletionRequest" ADD CONSTRAINT "CustomerDeletionRequest_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerDeletionRequest" ADD CONSTRAINT "CustomerDeletionRequest_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerDeletionRequest" ADD CONSTRAINT "CustomerDeletionRequest_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
