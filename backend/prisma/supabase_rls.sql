-- PostgreSQL / Supabase Row-Level Security (RLS) Policy Script for SaraApp Backend
-- Covers ALL 48 Prisma backend models in the `public` schema so Supabase PostgREST (`anon` / `authenticated`)
-- cannot read or mutate unprotected tables.
-- Note: Direct NestJS / Prisma connections running as the table owner or `service_role` bypass RLS unless
-- FORCE ROW LEVEL SECURITY is set. Session-scoped or PostgREST connections use `app.current_user_id` or JWT `sub`.

-- ============================================================
-- HELPER FUNCTIONS
-- ============================================================

CREATE OR REPLACE FUNCTION sara_current_user_id() RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT COALESCE(
    NULLIF(current_setting('app.current_user_id', true), ''),
    NULLIF((NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'), ''),
    NULLIF(current_setting('request.jwt.claim.sub', true), '')
  );
$$;

CREATE OR REPLACE FUNCTION sara_current_role() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT u.role::text
  FROM "User" u
  WHERE u.id = sara_current_user_id()
    AND u.status = 'ACTIVE'
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION sara_is_global_admin() RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT COALESCE(sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'SUPERVISOR'), false);
$$;

CREATE OR REPLACE FUNCTION sara_has_branch_access(target_branch_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT sara_is_global_admin() OR EXISTS (
    SELECT 1
    FROM "EmployeeBranch" eb
    WHERE eb.employee_id = sara_current_user_id()
      AND eb.branch_id = target_branch_id
      AND eb.status = 'ACTIVE'
      AND eb.effective_from <= NOW()
      AND (eb.effective_to IS NULL OR eb.effective_to >= NOW())
  );
$$;

-- ============================================================
-- ENABLE RLS ON ALL 48 BACKEND TABLES
-- ============================================================

ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Category" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Collection" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Product" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProductRecommendation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProductComponent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MetalRate" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PriceHistory" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProductImage" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Branch" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProductBranch" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProductImport" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CategoryRecommendationRule" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CategoryRecommendationTarget" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Customer" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CustomerOtp" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SchemeType" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Scheme" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SchemePayment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SchemePaymentAttempt" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EmployeeBranch" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EmployeeBranchTransferHistory" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AuditLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "JewelleryInvoice" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "JewelleryInvoiceItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "InvoicePayment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Department" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SellingCounter" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Supplier" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PurityMaster" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DocumentSeries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BillingConfig" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PurchaseInwardVoucher" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PurchaseInwardLine" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "JewelleryPiece" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BarcodeInwardVoucher" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BarcodeInwardItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BarcodeOutwardVoucher" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BarcodeOutwardItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SellingCounterInwardVoucher" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SellingCounterInwardItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SellingCounterOutwardVoucher" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SellingCounterOutwardItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StockLedgerEntry" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "InvoiceReversal" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WhatsAppDeliveryAttempt" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EmployeeTemporaryPermission" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CustomerDeletionRequest" ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- STAFF, CUSTOMERS & OTP (Deny anon; strict role/self isolation)
-- ============================================================

DROP POLICY IF EXISTS user_self_or_admin_read ON "User";
CREATE POLICY user_self_or_admin_read ON "User"
  FOR SELECT USING (
    sara_current_role() IN ('SUPER_ADMIN', 'ADMIN')
    OR id = sara_current_user_id()
  );

DROP POLICY IF EXISTS user_admin_write ON "User";
CREATE POLICY user_admin_write ON "User"
  FOR ALL
  USING (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN'))
  WITH CHECK (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN'));

DROP POLICY IF EXISTS customer_read_access ON "Customer";
CREATE POLICY customer_read_access ON "Customer"
  FOR SELECT USING (
    sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'SUPERVISOR', 'MANAGER', 'CASHIER', 'SALES_EXECUTIVE')
    OR id = sara_current_user_id()
  );

DROP POLICY IF EXISTS customer_insert_access ON "Customer";
CREATE POLICY customer_insert_access ON "Customer"
  FOR INSERT WITH CHECK (
    sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'MANAGER', 'CASHIER', 'SALES_EXECUTIVE')
  );

DROP POLICY IF EXISTS customer_update_access ON "Customer";
CREATE POLICY customer_update_access ON "Customer"
  FOR UPDATE
  USING (
    sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'MANAGER', 'CASHIER', 'SALES_EXECUTIVE')
    OR id = sara_current_user_id()
  )
  WITH CHECK (
    sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'MANAGER', 'CASHIER', 'SALES_EXECUTIVE')
    OR id = sara_current_user_id()
  );

DROP POLICY IF EXISTS customer_delete_access ON "Customer";
CREATE POLICY customer_delete_access ON "Customer"
  FOR DELETE USING (
    sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'SUPERVISOR', 'MANAGER', 'CASHIER')
  );

-- CustomerOtp has RLS enabled with zero PostgREST policies (backend service_role/owner only).

-- ============================================================
-- EMPLOYEE ASSIGNMENTS, TRANSFERS, PERMISSIONS & AUDIT LOGS
-- ============================================================

DROP POLICY IF EXISTS employee_branch_read ON "EmployeeBranch";
CREATE POLICY employee_branch_read ON "EmployeeBranch"
  FOR SELECT USING (
    sara_is_global_admin()
    OR employee_id = sara_current_user_id()
    OR (sara_current_role() = 'MANAGER' AND sara_has_branch_access(branch_id))
  );

DROP POLICY IF EXISTS employee_branch_admin_write ON "EmployeeBranch";
CREATE POLICY employee_branch_admin_write ON "EmployeeBranch"
  FOR ALL
  USING (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN'))
  WITH CHECK (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN'));

DROP POLICY IF EXISTS employee_transfer_admin_read ON "EmployeeBranchTransferHistory";
CREATE POLICY employee_transfer_admin_read ON "EmployeeBranchTransferHistory"
  FOR SELECT USING (
    sara_current_role() IN ('SUPER_ADMIN', 'ADMIN')
    OR employee_id = sara_current_user_id()
  );

DROP POLICY IF EXISTS employee_transfer_admin_write ON "EmployeeBranchTransferHistory";
CREATE POLICY employee_transfer_admin_write ON "EmployeeBranchTransferHistory"
  FOR ALL
  USING (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN'))
  WITH CHECK (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN'));

DROP POLICY IF EXISTS audit_log_admin_read ON "AuditLog";
CREATE POLICY audit_log_admin_read ON "AuditLog"
  FOR SELECT USING (sara_is_global_admin());

DROP POLICY IF EXISTS employee_temp_permission_read ON "EmployeeTemporaryPermission";
CREATE POLICY employee_temp_permission_read ON "EmployeeTemporaryPermission"
  FOR SELECT USING (
    sara_current_role() IN ('SUPER_ADMIN', 'ADMIN')
    OR employee_id = sara_current_user_id()
  );

DROP POLICY IF EXISTS employee_temp_permission_manage ON "EmployeeTemporaryPermission";
CREATE POLICY employee_temp_permission_manage ON "EmployeeTemporaryPermission"
  FOR ALL
  USING (sara_current_role() = 'SUPER_ADMIN')
  WITH CHECK (sara_current_role() = 'SUPER_ADMIN');

DROP POLICY IF EXISTS customer_deletion_request_access ON "CustomerDeletionRequest";
DROP POLICY IF EXISTS customer_deletion_request_read ON "CustomerDeletionRequest";
CREATE POLICY customer_deletion_request_read ON "CustomerDeletionRequest"
  FOR SELECT USING (
    sara_is_global_admin()
    OR sara_current_role() IN ('MANAGER', 'CASHIER')
    OR requested_by_id = sara_current_user_id()
  );

DROP POLICY IF EXISTS customer_deletion_request_insert ON "CustomerDeletionRequest";
CREATE POLICY customer_deletion_request_insert ON "CustomerDeletionRequest"
  FOR INSERT WITH CHECK (
    sara_is_global_admin()
    OR (
      sara_current_role() IN ('MANAGER', 'CASHIER', 'SALES_EXECUTIVE')
      AND requested_by_id = sara_current_user_id()
    )
  );

DROP POLICY IF EXISTS customer_deletion_request_review ON "CustomerDeletionRequest";
CREATE POLICY customer_deletion_request_review ON "CustomerDeletionRequest"
  FOR UPDATE
  USING (sara_is_global_admin() OR sara_current_role() IN ('MANAGER', 'CASHIER'))
  WITH CHECK (sara_is_global_admin() OR sara_current_role() IN ('MANAGER', 'CASHIER'));

DROP POLICY IF EXISTS customer_deletion_request_delete ON "CustomerDeletionRequest";
CREATE POLICY customer_deletion_request_delete ON "CustomerDeletionRequest"
  FOR DELETE USING (sara_is_global_admin() OR sara_current_role() IN ('MANAGER', 'CASHIER'));

-- ============================================================
-- GOLD SIP SCHEMES & PAYMENTS
-- ============================================================

DROP POLICY IF EXISTS scheme_read_access ON "Scheme";
CREATE POLICY scheme_read_access ON "Scheme"
  FOR SELECT USING (
    sara_is_global_admin()
    OR (sara_current_role() IN ('MANAGER', 'CASHIER', 'SALES_EXECUTIVE') AND sara_has_branch_access(branch_id))
    OR customer_id = sara_current_user_id()
  );

DROP POLICY IF EXISTS scheme_write_access ON "Scheme";
CREATE POLICY scheme_write_access ON "Scheme"
  FOR ALL
  USING (
    sara_is_global_admin()
    OR (sara_current_role() IN ('MANAGER', 'CASHIER', 'SALES_EXECUTIVE') AND sara_has_branch_access(branch_id))
  )
  WITH CHECK (
    sara_is_global_admin()
    OR (sara_current_role() IN ('MANAGER', 'CASHIER', 'SALES_EXECUTIVE') AND sara_has_branch_access(branch_id))
  );

DROP POLICY IF EXISTS scheme_payment_read_access ON "SchemePayment";
CREATE POLICY scheme_payment_read_access ON "SchemePayment"
  FOR SELECT USING (
    sara_is_global_admin()
    OR (sara_current_role() IN ('MANAGER', 'CASHIER', 'SALES_EXECUTIVE') AND sara_has_branch_access(branch_id))
    OR customer_id = sara_current_user_id()
  );

DROP POLICY IF EXISTS scheme_payment_write_access ON "SchemePayment";
CREATE POLICY scheme_payment_write_access ON "SchemePayment"
  FOR ALL
  USING (
    sara_is_global_admin()
    OR (sara_current_role() IN ('MANAGER', 'CASHIER') AND sara_has_branch_access(branch_id))
  )
  WITH CHECK (
    sara_is_global_admin()
    OR (sara_current_role() IN ('MANAGER', 'CASHIER') AND sara_has_branch_access(branch_id))
  );

DROP POLICY IF EXISTS scheme_attempt_read_access ON "SchemePaymentAttempt";
CREATE POLICY scheme_attempt_read_access ON "SchemePaymentAttempt"
  FOR SELECT USING (
    sara_is_global_admin()
    OR customer_id = sara_current_user_id()
    OR EXISTS (
      SELECT 1 FROM "Scheme" s
      WHERE s.id = scheme_id
        AND sara_current_role() IN ('MANAGER', 'CASHIER', 'SALES_EXECUTIVE')
        AND sara_has_branch_access(s.branch_id)
    )
  );

-- ============================================================
-- CATALOG, RATES & MASTERS (Read authenticated/public catalog; staff-only writes)
-- ============================================================

DROP POLICY IF EXISTS catalog_branch_read ON "Branch";
CREATE POLICY catalog_branch_read ON "Branch"
  FOR SELECT USING (status = 'ACTIVE' OR sara_current_role() IS NOT NULL);
DROP POLICY IF EXISTS catalog_branch_write ON "Branch";
CREATE POLICY catalog_branch_write ON "Branch"
  FOR ALL
  USING (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN'))
  WITH CHECK (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN'));

DROP POLICY IF EXISTS catalog_category_read ON "Category";
CREATE POLICY catalog_category_read ON "Category"
  FOR SELECT USING (status = 'ACTIVE' OR sara_current_role() IS NOT NULL);
DROP POLICY IF EXISTS catalog_category_write ON "Category";
CREATE POLICY catalog_category_write ON "Category"
  FOR ALL
  USING (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'PRODUCT_MANAGER'))
  WITH CHECK (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'PRODUCT_MANAGER'));

DROP POLICY IF EXISTS catalog_collection_read ON "Collection";
CREATE POLICY catalog_collection_read ON "Collection"
  FOR SELECT USING (status = 'ACTIVE' OR sara_current_role() IS NOT NULL);
DROP POLICY IF EXISTS catalog_collection_write ON "Collection";
CREATE POLICY catalog_collection_write ON "Collection"
  FOR ALL
  USING (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'PRODUCT_MANAGER'))
  WITH CHECK (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'PRODUCT_MANAGER'));

DROP POLICY IF EXISTS catalog_product_read ON "Product";
CREATE POLICY catalog_product_read ON "Product"
  FOR SELECT USING ((status = 'ACTIVE' AND is_deleted = false) OR sara_current_role() IS NOT NULL);
DROP POLICY IF EXISTS catalog_product_write ON "Product";
CREATE POLICY catalog_product_write ON "Product"
  FOR ALL
  USING (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'PRODUCT_MANAGER', 'BARCODE_OPERATOR'))
  WITH CHECK (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'PRODUCT_MANAGER', 'BARCODE_OPERATOR'));

DROP POLICY IF EXISTS catalog_product_rec_read ON "ProductRecommendation";
CREATE POLICY catalog_product_rec_read ON "ProductRecommendation" FOR SELECT USING (true);
DROP POLICY IF EXISTS catalog_product_rec_write ON "ProductRecommendation";
CREATE POLICY catalog_product_rec_write ON "ProductRecommendation"
  FOR ALL
  USING (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'PRODUCT_MANAGER'))
  WITH CHECK (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'PRODUCT_MANAGER'));

DROP POLICY IF EXISTS catalog_component_read ON "ProductComponent";
CREATE POLICY catalog_component_read ON "ProductComponent" FOR SELECT USING (true);
DROP POLICY IF EXISTS catalog_component_write ON "ProductComponent";
CREATE POLICY catalog_component_write ON "ProductComponent"
  FOR ALL
  USING (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'PRODUCT_MANAGER'))
  WITH CHECK (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'PRODUCT_MANAGER'));

DROP POLICY IF EXISTS catalog_image_read ON "ProductImage";
CREATE POLICY catalog_image_read ON "ProductImage" FOR SELECT USING (true);
DROP POLICY IF EXISTS catalog_image_write ON "ProductImage";
CREATE POLICY catalog_image_write ON "ProductImage"
  FOR ALL
  USING (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'PRODUCT_MANAGER'))
  WITH CHECK (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'PRODUCT_MANAGER'));

DROP POLICY IF EXISTS catalog_product_branch_read ON "ProductBranch";
CREATE POLICY catalog_product_branch_read ON "ProductBranch" FOR SELECT USING (true);
DROP POLICY IF EXISTS catalog_product_branch_write ON "ProductBranch";
CREATE POLICY catalog_product_branch_write ON "ProductBranch"
  FOR ALL
  USING (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'PRODUCT_MANAGER', 'MANAGER'))
  WITH CHECK (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'PRODUCT_MANAGER', 'MANAGER'));

DROP POLICY IF EXISTS catalog_cat_rec_rule_read ON "CategoryRecommendationRule";
CREATE POLICY catalog_cat_rec_rule_read ON "CategoryRecommendationRule" FOR SELECT USING (true);
DROP POLICY IF EXISTS catalog_cat_rec_rule_write ON "CategoryRecommendationRule";
CREATE POLICY catalog_cat_rec_rule_write ON "CategoryRecommendationRule"
  FOR ALL
  USING (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'PRODUCT_MANAGER'))
  WITH CHECK (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'PRODUCT_MANAGER'));

DROP POLICY IF EXISTS catalog_cat_rec_target_read ON "CategoryRecommendationTarget";
CREATE POLICY catalog_cat_rec_target_read ON "CategoryRecommendationTarget" FOR SELECT USING (true);
DROP POLICY IF EXISTS catalog_cat_rec_target_write ON "CategoryRecommendationTarget";
CREATE POLICY catalog_cat_rec_target_write ON "CategoryRecommendationTarget"
  FOR ALL
  USING (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'PRODUCT_MANAGER'))
  WITH CHECK (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'PRODUCT_MANAGER'));

DROP POLICY IF EXISTS metal_rate_read ON "MetalRate";
CREATE POLICY metal_rate_read ON "MetalRate" FOR SELECT USING (true);
DROP POLICY IF EXISTS metal_rate_write ON "MetalRate";
CREATE POLICY metal_rate_write ON "MetalRate"
  FOR ALL
  USING (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'PRICE_MANAGER'))
  WITH CHECK (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'PRICE_MANAGER'));

DROP POLICY IF EXISTS price_history_staff_read ON "PriceHistory";
CREATE POLICY price_history_staff_read ON "PriceHistory"
  FOR SELECT USING (sara_current_role() IS NOT NULL);
DROP POLICY IF EXISTS price_history_write ON "PriceHistory";
CREATE POLICY price_history_write ON "PriceHistory"
  FOR ALL
  USING (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'PRICE_MANAGER'))
  WITH CHECK (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'PRICE_MANAGER'));

DROP POLICY IF EXISTS product_import_staff_access ON "ProductImport";
CREATE POLICY product_import_staff_access ON "ProductImport"
  FOR ALL
  USING (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'PRODUCT_MANAGER'))
  WITH CHECK (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'PRODUCT_MANAGER'));

DROP POLICY IF EXISTS scheme_type_read ON "SchemeType";
CREATE POLICY scheme_type_read ON "SchemeType" FOR SELECT USING (status = 'ACTIVE' OR sara_current_role() IS NOT NULL);
DROP POLICY IF EXISTS scheme_type_write ON "SchemeType";
CREATE POLICY scheme_type_write ON "SchemeType"
  FOR ALL
  USING (sara_current_role() = 'SUPER_ADMIN')
  WITH CHECK (sara_current_role() = 'SUPER_ADMIN');

DROP POLICY IF EXISTS masters_department_read ON "Department";
CREATE POLICY masters_department_read ON "Department" FOR SELECT USING (sara_current_role() IS NOT NULL);
DROP POLICY IF EXISTS masters_department_write ON "Department";
CREATE POLICY masters_department_write ON "Department"
  FOR ALL
  USING (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN'))
  WITH CHECK (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN'));

DROP POLICY IF EXISTS masters_counter_read ON "SellingCounter";
CREATE POLICY masters_counter_read ON "SellingCounter" FOR SELECT USING (sara_current_role() IS NOT NULL);
DROP POLICY IF EXISTS masters_counter_write ON "SellingCounter";
CREATE POLICY masters_counter_write ON "SellingCounter"
  FOR ALL
  USING (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN'))
  WITH CHECK (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN'));

DROP POLICY IF EXISTS masters_supplier_read ON "Supplier";
CREATE POLICY masters_supplier_read ON "Supplier" FOR SELECT USING (sara_current_role() IS NOT NULL);
DROP POLICY IF EXISTS masters_supplier_write ON "Supplier";
CREATE POLICY masters_supplier_write ON "Supplier"
  FOR ALL
  USING (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'PURCHASE_OPERATOR'))
  WITH CHECK (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN', 'PURCHASE_OPERATOR'));

DROP POLICY IF EXISTS masters_purity_read ON "PurityMaster";
CREATE POLICY masters_purity_read ON "PurityMaster" FOR SELECT USING (true);
DROP POLICY IF EXISTS masters_purity_write ON "PurityMaster";
CREATE POLICY masters_purity_write ON "PurityMaster"
  FOR ALL
  USING (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN'))
  WITH CHECK (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN'));

DROP POLICY IF EXISTS masters_series_read ON "DocumentSeries";
CREATE POLICY masters_series_read ON "DocumentSeries" FOR SELECT USING (sara_current_role() IS NOT NULL);
DROP POLICY IF EXISTS masters_series_write ON "DocumentSeries";
CREATE POLICY masters_series_write ON "DocumentSeries"
  FOR ALL
  USING (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN'))
  WITH CHECK (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN'));

DROP POLICY IF EXISTS masters_billing_config_read ON "BillingConfig";
CREATE POLICY masters_billing_config_read ON "BillingConfig" FOR SELECT USING (sara_current_role() IS NOT NULL);
DROP POLICY IF EXISTS masters_billing_config_write ON "BillingConfig";
CREATE POLICY masters_billing_config_write ON "BillingConfig"
  FOR ALL
  USING (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN'))
  WITH CHECK (sara_current_role() IN ('SUPER_ADMIN', 'ADMIN'));

-- ============================================================
-- LIFECYCLE VOUCHERS, PIECES, LEDGER & BILLING
-- ============================================================

-- Purchase Inward: Barcode Op can read; only Purchase Op / Global Admin can write
DROP POLICY IF EXISTS purchase_inward_access ON "PurchaseInwardVoucher";
DROP POLICY IF EXISTS purchase_inward_read ON "PurchaseInwardVoucher";
CREATE POLICY purchase_inward_read ON "PurchaseInwardVoucher"
  FOR SELECT USING (
    sara_is_global_admin()
    OR (sara_current_role() IN ('PURCHASE_OPERATOR', 'BARCODE_OPERATOR') AND sara_has_branch_access(branch_id))
  );
DROP POLICY IF EXISTS purchase_inward_write ON "PurchaseInwardVoucher";
CREATE POLICY purchase_inward_write ON "PurchaseInwardVoucher"
  FOR ALL
  USING (
    sara_is_global_admin()
    OR (sara_current_role() = 'PURCHASE_OPERATOR' AND sara_has_branch_access(branch_id))
  )
  WITH CHECK (
    sara_is_global_admin()
    OR (sara_current_role() = 'PURCHASE_OPERATOR' AND sara_has_branch_access(branch_id))
  );

DROP POLICY IF EXISTS purchase_inward_line_access ON "PurchaseInwardLine";
DROP POLICY IF EXISTS purchase_inward_line_read ON "PurchaseInwardLine";
CREATE POLICY purchase_inward_line_read ON "PurchaseInwardLine"
  FOR SELECT USING (
    sara_is_global_admin()
    OR EXISTS (
      SELECT 1 FROM "PurchaseInwardVoucher" pv
      WHERE pv.id = purchase_inward_id
        AND sara_current_role() IN ('PURCHASE_OPERATOR', 'BARCODE_OPERATOR')
        AND sara_has_branch_access(pv.branch_id)
    )
  );
DROP POLICY IF EXISTS purchase_inward_line_write ON "PurchaseInwardLine";
CREATE POLICY purchase_inward_line_write ON "PurchaseInwardLine"
  FOR ALL
  USING (
    sara_is_global_admin()
    OR EXISTS (
      SELECT 1 FROM "PurchaseInwardVoucher" pv
      WHERE pv.id = purchase_inward_id
        AND sara_current_role() = 'PURCHASE_OPERATOR'
        AND sara_has_branch_access(pv.branch_id)
    )
  )
  WITH CHECK (
    sara_is_global_admin()
    OR EXISTS (
      SELECT 1 FROM "PurchaseInwardVoucher" pv
      WHERE pv.id = purchase_inward_id
        AND sara_current_role() = 'PURCHASE_OPERATOR'
        AND sara_has_branch_access(pv.branch_id)
    )
  );

-- Jewellery Pieces
DROP POLICY IF EXISTS piece_location_access ON "JewelleryPiece";
DROP POLICY IF EXISTS piece_location_read ON "JewelleryPiece";
CREATE POLICY piece_location_read ON "JewelleryPiece"
  FOR SELECT USING (
    sara_is_global_admin()
    OR sara_has_branch_access(current_branch_id)
  );
DROP POLICY IF EXISTS piece_location_write ON "JewelleryPiece";
CREATE POLICY piece_location_write ON "JewelleryPiece"
  FOR ALL
  USING (
    sara_is_global_admin()
    OR (
      sara_current_role() IN ('PURCHASE_OPERATOR', 'BARCODE_OPERATOR', 'MANAGER', 'SALES_EXECUTIVE', 'CASHIER')
      AND sara_has_branch_access(current_branch_id)
    )
  )
  WITH CHECK (
    sara_is_global_admin()
    OR (
      sara_current_role() IN ('PURCHASE_OPERATOR', 'BARCODE_OPERATOR', 'MANAGER', 'SALES_EXECUTIVE', 'CASHIER')
      AND sara_has_branch_access(current_branch_id)
    )
  );

-- Barcode Department vouchers & items
DROP POLICY IF EXISTS barcode_inward_access ON "BarcodeInwardVoucher";
CREATE POLICY barcode_inward_access ON "BarcodeInwardVoucher"
  FOR ALL
  USING (
    sara_is_global_admin()
    OR (sara_current_role() = 'BARCODE_OPERATOR' AND sara_has_branch_access(branch_id))
  )
  WITH CHECK (
    sara_is_global_admin()
    OR (sara_current_role() = 'BARCODE_OPERATOR' AND sara_has_branch_access(branch_id))
  );

DROP POLICY IF EXISTS barcode_inward_item_access ON "BarcodeInwardItem";
CREATE POLICY barcode_inward_item_access ON "BarcodeInwardItem"
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM "BarcodeInwardVoucher" bi
      WHERE bi.id = barcode_inward_id
        AND (sara_is_global_admin() OR (sara_current_role() = 'BARCODE_OPERATOR' AND sara_has_branch_access(bi.branch_id)))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM "BarcodeInwardVoucher" bi
      WHERE bi.id = barcode_inward_id
        AND (sara_is_global_admin() OR (sara_current_role() = 'BARCODE_OPERATOR' AND sara_has_branch_access(bi.branch_id)))
    )
  );

DROP POLICY IF EXISTS barcode_outward_access ON "BarcodeOutwardVoucher";
DROP POLICY IF EXISTS barcode_outward_read ON "BarcodeOutwardVoucher";
CREATE POLICY barcode_outward_read ON "BarcodeOutwardVoucher"
  FOR SELECT USING (
    sara_is_global_admin()
    OR sara_has_branch_access(from_branch_id)
    OR sara_has_branch_access(to_branch_id)
  );
DROP POLICY IF EXISTS barcode_outward_write ON "BarcodeOutwardVoucher";
CREATE POLICY barcode_outward_write ON "BarcodeOutwardVoucher"
  FOR ALL
  USING (
    sara_is_global_admin()
    OR (sara_current_role() = 'BARCODE_OPERATOR' AND sara_has_branch_access(from_branch_id))
  )
  WITH CHECK (
    sara_is_global_admin()
    OR (sara_current_role() = 'BARCODE_OPERATOR' AND sara_has_branch_access(from_branch_id))
  );

DROP POLICY IF EXISTS barcode_outward_item_read ON "BarcodeOutwardItem";
CREATE POLICY barcode_outward_item_read ON "BarcodeOutwardItem"
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM "BarcodeOutwardVoucher" bo
      WHERE bo.id = barcode_outward_id
        AND (sara_is_global_admin() OR sara_has_branch_access(bo.from_branch_id) OR sara_has_branch_access(bo.to_branch_id))
    )
  );
DROP POLICY IF EXISTS barcode_outward_item_write ON "BarcodeOutwardItem";
CREATE POLICY barcode_outward_item_write ON "BarcodeOutwardItem"
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM "BarcodeOutwardVoucher" bo
      WHERE bo.id = barcode_outward_id
        AND (sara_is_global_admin() OR (sara_current_role() = 'BARCODE_OPERATOR' AND sara_has_branch_access(bo.from_branch_id)))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM "BarcodeOutwardVoucher" bo
      WHERE bo.id = barcode_outward_id
        AND (sara_is_global_admin() OR (sara_current_role() = 'BARCODE_OPERATOR' AND sara_has_branch_access(bo.from_branch_id)))
    )
  );

-- Branch Selling Counter vouchers & items
DROP POLICY IF EXISTS counter_inward_access ON "SellingCounterInwardVoucher";
DROP POLICY IF EXISTS counter_inward_read ON "SellingCounterInwardVoucher";
CREATE POLICY counter_inward_read ON "SellingCounterInwardVoucher"
  FOR SELECT USING (sara_has_branch_access(branch_id));
DROP POLICY IF EXISTS counter_inward_write ON "SellingCounterInwardVoucher";
CREATE POLICY counter_inward_write ON "SellingCounterInwardVoucher"
  FOR ALL
  USING (
    sara_is_global_admin()
    OR (sara_current_role() IN ('MANAGER', 'SALES_EXECUTIVE', 'CASHIER') AND sara_has_branch_access(branch_id))
  )
  WITH CHECK (
    sara_is_global_admin()
    OR (sara_current_role() IN ('MANAGER', 'SALES_EXECUTIVE', 'CASHIER') AND sara_has_branch_access(branch_id))
  );

DROP POLICY IF EXISTS counter_inward_item_read ON "SellingCounterInwardItem";
CREATE POLICY counter_inward_item_read ON "SellingCounterInwardItem"
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM "SellingCounterInwardVoucher" ci
      WHERE ci.id = counter_inward_id AND sara_has_branch_access(ci.branch_id)
    )
  );
DROP POLICY IF EXISTS counter_inward_item_write ON "SellingCounterInwardItem";
CREATE POLICY counter_inward_item_write ON "SellingCounterInwardItem"
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM "SellingCounterInwardVoucher" ci
      WHERE ci.id = counter_inward_id
        AND (sara_is_global_admin() OR (sara_current_role() IN ('MANAGER', 'SALES_EXECUTIVE', 'CASHIER') AND sara_has_branch_access(ci.branch_id)))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM "SellingCounterInwardVoucher" ci
      WHERE ci.id = counter_inward_id
        AND (sara_is_global_admin() OR (sara_current_role() IN ('MANAGER', 'SALES_EXECUTIVE', 'CASHIER') AND sara_has_branch_access(ci.branch_id)))
    )
  );

DROP POLICY IF EXISTS counter_outward_access ON "SellingCounterOutwardVoucher";
DROP POLICY IF EXISTS counter_outward_read ON "SellingCounterOutwardVoucher";
CREATE POLICY counter_outward_read ON "SellingCounterOutwardVoucher"
  FOR SELECT USING (sara_has_branch_access(branch_id));
DROP POLICY IF EXISTS counter_outward_write ON "SellingCounterOutwardVoucher";
CREATE POLICY counter_outward_write ON "SellingCounterOutwardVoucher"
  FOR ALL
  USING (
    sara_is_global_admin()
    OR (sara_current_role() IN ('MANAGER', 'SALES_EXECUTIVE', 'CASHIER') AND sara_has_branch_access(branch_id))
  )
  WITH CHECK (
    sara_is_global_admin()
    OR (sara_current_role() IN ('MANAGER', 'SALES_EXECUTIVE', 'CASHIER') AND sara_has_branch_access(branch_id))
  );

DROP POLICY IF EXISTS counter_outward_item_read ON "SellingCounterOutwardItem";
CREATE POLICY counter_outward_item_read ON "SellingCounterOutwardItem"
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM "SellingCounterOutwardVoucher" co
      WHERE co.id = counter_outward_id AND sara_has_branch_access(co.branch_id)
    )
  );
DROP POLICY IF EXISTS counter_outward_item_write ON "SellingCounterOutwardItem";
CREATE POLICY counter_outward_item_write ON "SellingCounterOutwardItem"
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM "SellingCounterOutwardVoucher" co
      WHERE co.id = counter_outward_id
        AND (sara_is_global_admin() OR (sara_current_role() IN ('MANAGER', 'SALES_EXECUTIVE', 'CASHIER') AND sara_has_branch_access(co.branch_id)))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM "SellingCounterOutwardVoucher" co
      WHERE co.id = counter_outward_id
        AND (sara_is_global_admin() OR (sara_current_role() IN ('MANAGER', 'SALES_EXECUTIVE', 'CASHIER') AND sara_has_branch_access(co.branch_id)))
    )
  );

-- Stock ledger: viewable if user has access to source or destination branch
DROP POLICY IF EXISTS stock_ledger_access ON "StockLedgerEntry";
CREATE POLICY stock_ledger_access ON "StockLedgerEntry"
  FOR SELECT USING (
    sara_is_global_admin()
    OR (from_branch_id IS NOT NULL AND sara_has_branch_access(from_branch_id))
    OR (to_branch_id IS NOT NULL AND sara_has_branch_access(to_branch_id))
  );

-- Invoices, Items, Payments, Reversals & WhatsApp attempts: Customers have SELECT-only; billing staff can write
DROP POLICY IF EXISTS jewellery_invoice_access ON "JewelleryInvoice";
DROP POLICY IF EXISTS jewellery_invoice_read ON "JewelleryInvoice";
CREATE POLICY jewellery_invoice_read ON "JewelleryInvoice"
  FOR SELECT USING (
    sara_has_branch_access(branch_id)
    OR customer_id = sara_current_user_id()
  );
DROP POLICY IF EXISTS jewellery_invoice_write ON "JewelleryInvoice";
CREATE POLICY jewellery_invoice_write ON "JewelleryInvoice"
  FOR ALL
  USING (
    sara_is_global_admin()
    OR (sara_current_role() IN ('MANAGER', 'CASHIER', 'SALES_EXECUTIVE') AND sara_has_branch_access(branch_id))
  )
  WITH CHECK (
    sara_is_global_admin()
    OR (sara_current_role() IN ('MANAGER', 'CASHIER', 'SALES_EXECUTIVE') AND sara_has_branch_access(branch_id))
  );

DROP POLICY IF EXISTS jewellery_invoice_item_access ON "JewelleryInvoiceItem";
DROP POLICY IF EXISTS jewellery_invoice_item_read ON "JewelleryInvoiceItem";
CREATE POLICY jewellery_invoice_item_read ON "JewelleryInvoiceItem"
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM "JewelleryInvoice" inv
      WHERE inv.id = invoice_id
        AND (sara_has_branch_access(inv.branch_id) OR inv.customer_id = sara_current_user_id())
    )
  );
DROP POLICY IF EXISTS jewellery_invoice_item_write ON "JewelleryInvoiceItem";
CREATE POLICY jewellery_invoice_item_write ON "JewelleryInvoiceItem"
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM "JewelleryInvoice" inv
      WHERE inv.id = invoice_id
        AND (sara_is_global_admin() OR (sara_current_role() IN ('MANAGER', 'CASHIER', 'SALES_EXECUTIVE') AND sara_has_branch_access(inv.branch_id)))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM "JewelleryInvoice" inv
      WHERE inv.id = invoice_id
        AND (sara_is_global_admin() OR (sara_current_role() IN ('MANAGER', 'CASHIER', 'SALES_EXECUTIVE') AND sara_has_branch_access(inv.branch_id)))
    )
  );

DROP POLICY IF EXISTS invoice_payment_access ON "InvoicePayment";
DROP POLICY IF EXISTS invoice_payment_read ON "InvoicePayment";
CREATE POLICY invoice_payment_read ON "InvoicePayment"
  FOR SELECT USING (
    sara_has_branch_access(branch_id)
    OR customer_id = sara_current_user_id()
  );
DROP POLICY IF EXISTS invoice_payment_write ON "InvoicePayment";
CREATE POLICY invoice_payment_write ON "InvoicePayment"
  FOR ALL
  USING (
    sara_is_global_admin()
    OR (sara_current_role() IN ('MANAGER', 'CASHIER') AND sara_has_branch_access(branch_id))
  )
  WITH CHECK (
    sara_is_global_admin()
    OR (sara_current_role() IN ('MANAGER', 'CASHIER') AND sara_has_branch_access(branch_id))
  );

DROP POLICY IF EXISTS invoice_reversal_access ON "InvoiceReversal";
DROP POLICY IF EXISTS invoice_reversal_read ON "InvoiceReversal";
CREATE POLICY invoice_reversal_read ON "InvoiceReversal"
  FOR SELECT USING (sara_has_branch_access(branch_id));
DROP POLICY IF EXISTS invoice_reversal_write ON "InvoiceReversal";
CREATE POLICY invoice_reversal_write ON "InvoiceReversal"
  FOR ALL
  USING (
    sara_is_global_admin()
    OR (sara_current_role() IN ('MANAGER', 'CASHIER') AND sara_has_branch_access(branch_id))
  )
  WITH CHECK (
    sara_is_global_admin()
    OR (sara_current_role() IN ('MANAGER', 'CASHIER') AND sara_has_branch_access(branch_id))
  );

DROP POLICY IF EXISTS whatsapp_delivery_access ON "WhatsAppDeliveryAttempt";
DROP POLICY IF EXISTS whatsapp_delivery_read ON "WhatsAppDeliveryAttempt";
CREATE POLICY whatsapp_delivery_read ON "WhatsAppDeliveryAttempt"
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM "JewelleryInvoice" inv
      WHERE inv.id = invoice_id AND sara_has_branch_access(inv.branch_id)
    )
  );
DROP POLICY IF EXISTS whatsapp_delivery_write ON "WhatsAppDeliveryAttempt";
CREATE POLICY whatsapp_delivery_write ON "WhatsAppDeliveryAttempt"
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM "JewelleryInvoice" inv
      WHERE inv.id = invoice_id
        AND (sara_is_global_admin() OR (sara_current_role() IN ('MANAGER', 'CASHIER') AND sara_has_branch_access(inv.branch_id)))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM "JewelleryInvoice" inv
      WHERE inv.id = invoice_id
        AND (sara_is_global_admin() OR (sara_current_role() IN ('MANAGER', 'CASHIER') AND sara_has_branch_access(inv.branch_id)))
    )
  );
