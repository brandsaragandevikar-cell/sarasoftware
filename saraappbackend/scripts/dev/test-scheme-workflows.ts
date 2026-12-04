const API_URL = 'http://localhost:3000/api';

async function req(method: string, path: string, body?: any, token?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/pdf')) {
    const buf = Buffer.from(await res.arrayBuffer());
    return { data: buf, status: res.status };
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err: any = new Error(data.message || `HTTP ${res.status}`);
    err.response = { status: res.status, data };
    throw err;
  }
  return { data, status: res.status };
}

const apiClient = {
  get: (url: string, cfg?: any) =>
    req('GET', url.replace(API_URL, ''), undefined, cfg?.headers?.Authorization?.replace('Bearer ', '')),
  post: (url: string, body?: any, cfg?: any) =>
    req('POST', url.replace(API_URL, ''), body, cfg?.headers?.Authorization?.replace('Bearer ', '')),
  patch: (url: string, body?: any, cfg?: any) =>
    req('PATCH', url.replace(API_URL, ''), body, cfg?.headers?.Authorization?.replace('Bearer ', '')),
};

async function runTests() {
  console.log('🚀 Starting Comprehensive Gold SIP Acceptance Testing...\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string) {
    if (condition) {
      console.log(`✅ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`❌ FAIL: ${testName}`);
      failed++;
    }
  }

  try {
    // 1. Staff Logins
    console.log('--- Step 1: Staff Authentication ---');
    const adminRes = await apiClient.post(`${API_URL}/auth/login`, {
      email: 'admin@sara.com',
      password: 'admin123',
    });
    const adminToken = adminRes.data.data?.access_token || adminRes.data.access_token;
    assert(!!adminToken, 'Super Admin logs in successfully');

    const salesRes = await apiClient.post(`${API_URL}/auth/login`, {
      email: 'sales@sara.com',
      password: 'admin123',
    });
    const salesToken = salesRes.data.data?.access_token || salesRes.data.access_token;
    assert(!!salesToken, 'Sales Executive logs in successfully');

    const cashierRes = await apiClient.post(`${API_URL}/auth/login`, {
      email: 'cashier@sara.com',
      password: 'admin123',
    });
    const cashierToken = cashierRes.data.data?.access_token || cashierRes.data.access_token;
    assert(!!cashierToken, 'Cashier logs in successfully');

    const managerRes = await apiClient.post(`${API_URL}/auth/login`, {
      email: 'manager@sara.com',
      password: 'admin123',
    });
    const managerToken = managerRes.data.data?.access_token || managerRes.data.access_token;
    assert(!!managerToken, 'Manager logs in successfully');

    // 2. Customer Auth & Scheme Config
    console.log('\n--- Step 2: Customer Auth & Scheme Config ---');
    const customerPhone = '+919876000001';
    await apiClient.post(`${API_URL}/customer/auth/send-otp`, { phone: customerPhone });
    const verifyRes = await apiClient.post(`${API_URL}/customer/auth/verify-otp`, {
      phone: customerPhone,
      otp: '123456',
    });
    const customerToken = verifyRes.data.access_token;
    const customerId = verifyRes.data.customer.id;
    assert(!!customerToken && !!customerId, 'Customer registers and receives authenticated token');

    const configRes = await apiClient.get(`${API_URL}/schemes/config`);
    const cfg = configRes.data.data;
    assert(
      cfg.minInstallment === 1000 &&
        cfg.maxInstallment === 20000 &&
        cfg.allowedAmounts.length === 20 &&
        cfg.dueDayEnd === 10 &&
        cfg.graceDayEnd === 15,
      'Public Gold SIP config enforces ₹1,000–₹20,000 predefined amounts & 1st–10th/15th grace rules',
    );

    const branchesRes = await apiClient.get(`${API_URL}/branches`);
    const branches = branchesRes.data.data || branchesRes.data;
    assert(branches.length >= 3, `System operates dynamically with ${branches.length} branches`);
    const branchWag = branches.find((b: any) => b.code === 'WAG') || branches[0];
    const branchDan = branches.find((b: any) => b.code === 'DAN') || branches[1];

    // 3. Pre-Enrollment Guards & Self Enrollment + Multiple SIPs
    console.log('\n--- Step 3: Self Enrollment, Pre-Lock Edit & Multiple SIPs ---');
    try {
      await apiClient.post(
        `${API_URL}/schemes/self-enroll`,
        { branch_id: branchWag.id, monthly_installment: 2000, terms_accepted: false },
        { headers: { Authorization: `Bearer ${customerToken}` } },
      );
      assert(false, 'Unaccepted terms should fail');
    } catch (err: any) {
      assert(err.response?.status === 400, 'Enrollment requires terms acceptance checkbox (400)');
    }

    try {
      await apiClient.post(
        `${API_URL}/schemes/self-enroll`,
        { branch_id: branchWag.id, monthly_installment: 25000, terms_accepted: true },
        { headers: { Authorization: `Bearer ${customerToken}` } },
      );
      assert(false, 'Amount > ₹20,000 should fail');
    } catch (err: any) {
      assert(err.response?.status === 400, 'Amount above ₹20,000 max rejected (400)');
    }

    const selfEnrollRes = await apiClient.post(
      `${API_URL}/schemes/self-enroll`,
      { branch_id: branchWag.id, monthly_installment: 2000, terms_accepted: true },
      { headers: { Authorization: `Bearer ${customerToken}` } },
    );
    const selfScheme = selfEnrollRes.data.data;
    assert(selfScheme.schemeNumber.startsWith('SSS-'), `Unique scheme number generated: ${selfScheme.schemeNumber}`);
    assert(selfScheme.status === 'PAYMENT_PENDING' && !selfScheme.isAmountLocked, 'Starts PAYMENT_PENDING & unlocked');

    // Customer updates amount before 1st payment
    const patchRes = await apiClient.patch(
      `${API_URL}/schemes/${selfScheme.id}/amount`,
      { monthly_installment: 3000 },
      { headers: { Authorization: `Bearer ${customerToken}` } },
    );
    assert(patchRes.data.data.monthlyInstallment === 3000, 'Customer can update amount before 1st payment');

    // Open a 2nd concurrent SIP to confirm multiple SIPs work
    const secondSipRes = await apiClient.post(
      `${API_URL}/schemes/self-enroll`,
      { branch_id: branchDan.id, monthly_installment: 5000, terms_accepted: true },
      { headers: { Authorization: `Bearer ${customerToken}` } },
    );
    assert(!!secondSipRes.data.data.id, 'Customer can open a second concurrent Gold SIP');

    // 4. Razorpay Order, Failure Logging, Retry, Locking & Webhook Idempotency
    console.log('\n--- Step 4: Razorpay Payment, Failure Retry, 10g Gold Math & Webhook Idempotency ---');
    const order1 = (
      await apiClient.post(
        `${API_URL}/scheme-payments/initiate`,
        { scheme_id: selfScheme.id, installment_number: 1, payment_mode: 'RAZORPAY' },
        { headers: { Authorization: `Bearer ${customerToken}` } },
      )
    ).data.data;
    assert(!!order1.orderId && order1.amount === 3000, `Razorpay order initiated: ${order1.orderId}`);

    // Record failure attempt
    await apiClient.post(
      `${API_URL}/scheme-payments/record-failure`,
      {
        scheme_id: selfScheme.id,
        installment_number: 1,
        gateway_order_id: order1.orderId,
        failure_reason: 'Simulated UPI timeout',
      },
      { headers: { Authorization: `Bearer ${customerToken}` } },
    );
    const stmtAfterFail = (
      await apiClient.get(`${API_URL}/schemes/${selfScheme.id}/statement`, {
        headers: { Authorization: `Bearer ${customerToken}` },
      })
    ).data.data;
    assert(
      stmtAfterFail.scheme.status === 'PAYMENT_PENDING' &&
        !stmtAfterFail.scheme.isAmountLocked &&
        stmtAfterFail.passbook.paymentAttempts.some((a: any) => a.status === 'FAILED'),
      'Failed attempt logged visibly without activating scheme or locking amount',
    );

    // Retry payment and verify
    const order2 = (
      await apiClient.post(
        `${API_URL}/scheme-payments/initiate`,
        { scheme_id: selfScheme.id, installment_number: 1, payment_mode: 'RAZORPAY' },
        { headers: { Authorization: `Bearer ${customerToken}` } },
      )
    ).data.data;
    const payId = `pay_rzp_${Date.now()}`;
    const verifyPayRes = await apiClient.post(
      `${API_URL}/scheme-payments/verify`,
      {
        scheme_id: selfScheme.id,
        installment_number: 1,
        razorpay_order_id: order2.orderId,
        razorpay_payment_id: payId,
        razorpay_signature: `sig_${order2.orderId}`,
        payment_mode: 'RAZORPAY',
      },
      { headers: { Authorization: `Bearer ${customerToken}` } },
    );
    const verifiedPay = verifyPayRes.data.data;
    assert(verifiedPay.schemeStatus === 'ACTIVE', 'Scheme activates after 1st successful Razorpay payment');
    assert(verifiedPay.goldWeightCreditedGm > 0.05, `22K per-10g weight credited: ${verifiedPay.goldWeightCreditedGm} gm`);

    // Confirm amount is now locked
    try {
      await apiClient.patch(
        `${API_URL}/schemes/${selfScheme.id}/amount`,
        { monthly_installment: 4000 },
        { headers: { Authorization: `Bearer ${customerToken}` } },
      );
      assert(false, 'Locked amount should not allow edits');
    } catch (err: any) {
      assert(err.response?.status === 400, 'Locked monthly amount rejected after 1st payment (400)');
    }

    // Confirm duplicate webhook callback is idempotent
    const webhookRes = await apiClient.post(`${API_URL}/scheme-payments/webhook`, {
      event: 'payment.captured',
      payload: { payment: { entity: { id: payId, order_id: order2.orderId } } },
    });
    assert(webhookRes.data.idempotent === true, 'Duplicate Razorpay webhook handled idempotently');

    // 5. Complete PDF Statement Download
    console.log('\n--- Step 5: PDF Statement Download ---');
    const pdfRes = await apiClient.get(`${API_URL}/schemes/${selfScheme.id}/statement/pdf`, {
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    assert(
      Buffer.isBuffer(pdfRes.data) && pdfRes.data.toString('utf8', 0, 8) === '%PDF-1.4',
      'Verified backend PDF statement generated (%PDF-1.4)',
    );

    // 6. Cancellation Request -> Admin Approval
    console.log('\n--- Step 6: Cancellation Request & Admin Approval ---');
    const cancelReqRes = await apiClient.post(
      `${API_URL}/schemes/${selfScheme.id}/cancel-request`,
      { acknowledged: true, reason: 'Testing cancellation flow' },
      { headers: { Authorization: `Bearer ${customerToken}` } },
    );
    assert(cancelReqRes.data.data.status === 'CANCELLATION_REQUESTED', 'Customer request moves status to CANCELLATION_REQUESTED');

    const approveCancelRes = await apiClient.post(
      `${API_URL}/schemes/${selfScheme.id}/cancel-approve`,
      { reason: 'Approved in E2E test' },
      { headers: { Authorization: `Bearer ${adminToken}` } },
    );
    assert(
      approveCancelRes.data.data.status === 'CANCELLED' &&
        approveCancelRes.data.data.refundEligibleAmount === 3000,
      'Admin approval moves status to CANCELLED with ₹3,000 principal-only refund (0% deductions)',
    );

    // 7. Sales Executive Assisted Opening + Cashier Collection + Duplicate & #11 Guard
    console.log('\n--- Step 7: Sales Assisted Opening & Cashier POS ---');
    const salesOpenRes = await apiClient.post(
      `${API_URL}/schemes/sales-open`,
      {
        branch_id: branchWag.id,
        monthly_installment: 1000,
        customer_phone: '+919876000002',
        customer_name: 'Jignesh Mewada',
      },
      { headers: { Authorization: `Bearer ${salesToken}` } },
    );
    const assistedScheme = salesOpenRes.data.data;
    assert(assistedScheme.attribution.openingSource === 'Sales Executive', 'Assisted opening source is Sales Executive');

    const payRes = await apiClient.post(
      `${API_URL}/scheme-payments`,
      {
        scheme_id: assistedScheme.id,
        installment_number: 1,
        amount: 1000,
        payment_mode: 'UPI',
        transaction_reference: 'UPI-REF-998877',
      },
      { headers: { Authorization: `Bearer ${cashierToken}` } },
    );
    assert(payRes.data.data.receiptNumber.startsWith('RCT-'), `Cashier receipt generated: ${payRes.data.data.receiptNumber}`);

    try {
      await apiClient.post(
        `${API_URL}/scheme-payments`,
        { scheme_id: assistedScheme.id, installment_number: 1, amount: 1000, payment_mode: 'CASH' },
        { headers: { Authorization: `Bearer ${cashierToken}` } },
      );
      assert(false, 'Duplicate installment should fail');
    } catch (err: any) {
      assert(err.response?.status === 409, 'Duplicate payment blocked with 409 Conflict');
    }

    try {
      await apiClient.post(
        `${API_URL}/scheme-payments`,
        { scheme_id: assistedScheme.id, installment_number: 11, amount: 1000, payment_mode: 'CASH' },
        { headers: { Authorization: `Bearer ${cashierToken}` } },
      );
      assert(false, 'Installment #11 should fail');
    } catch (err: any) {
      assert(err.response?.status === 400, 'Installment #11 rejected (customer pays 10 only)');
    }

    // 8. Admin Transfer & Manager Indian FY Reports
    console.log('\n--- Step 8: Employee Transfer & Manager FY Reports ---');
    const salesUser = (
      await apiClient.get(`${API_URL}/admin/branches/available-staff`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      })
    ).data.data.find((s: any) => s.role === 'SALES_EXECUTIVE');
    const targetBranch = salesUser.currentBranch?.id === branchDan.id ? branchWag : branchDan;
    const transferRes = await apiClient.post(
      `${API_URL}/admin/branches/transfer-employee`,
      { employee_id: salesUser.id, destination_branch_id: targetBranch.id, reason: 'E2E test' },
      { headers: { Authorization: `Bearer ${adminToken}` } },
    );
    assert(transferRes.data.success === true, `Employee transferred to ${targetBranch.name}`);

    const reports = (
      await apiClient.get(`${API_URL}/staff/manager/reports`, {
        headers: { Authorization: `Bearer ${managerToken}` },
      })
    ).data.data;
    assert(reports.financialYear.startsWith('FY 2026'), `Indian FY active: ${reports.financialYear}`);
    assert(typeof reports.summary.bonusLiabilityINR === 'number', '80% Benefit Liability tracked in summary');
  } catch (err: any) {
    console.error('Test execution failed with error:', err.response?.data || err.message);
    failed++;
  }

  console.log('\n=======================================');
  console.log(`TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('=======================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
