# Additional Requirements: Cash Sale Reporting & Special-Day Billing Permissions

## 1. Cash Sale 80% / 20% Reporting Exclusion

Bills involving a combination of cash and non-cash payment methods must
be excluded from the configurable 80% / 20% Cash Sale Lifecycle
Reporting.

### Requirements

-   A bill paid partly in cash and partly through Card, UPI, or another
    online payment method must **not** be included in the 80% / 20%
    cash-sale bifurcation.
-   Such mixed-payment bills must remain available in the regular sales
    reports, invoice history, and payment reports.
-   Do not calculate or apply the 80% / 20% reporting split to
    mixed-payment bills.
-   Apply the 80% / 20% reporting only to bills that satisfy the
    configured cash-sale eligibility criteria.
-   Keep the reporting rules configurable for the final reporting phase.
    Do not introduce assumptions about other eligibility rules without
    confirmation.

## 2. Special-Day Temporary Billing Permissions for Selected Sales Executives

### 2.1 Purpose

During festivals, promotional events, and other peak-crowd days, the
showroom may experience heavy customer traffic. Cashiers may not be able
to prepare every bill themselves.

To reduce waiting time, Super Admin must be able to temporarily grant
selected Sales Executives additional permissions to create customers and
prepare invoices. The Cashier remains responsible for reviewing the
invoice, applying any discount, collecting payment, and finalizing the
bill.

This is a temporary permission. It must not permanently change the
employee's default role or permissions.

### 2.2 Permission Management by Super Admin

-   Only Super Admin can grant or revoke this special billing
    permission.
-   Show an individual **ON/OFF toggle** for each Sales Executive in the
    appropriate user/employee management screen.
-   **ON:** Grant that Sales Executive the special-day billing
    permissions described in this document.
-   **OFF:** Revoke those additional permissions immediately.
-   Super Admin must be able to enable the permission for selected Sales
    Executives only. It must not automatically apply to every Sales
    Executive.
-   Super Admin can enable or disable the permission at any time,
    including at the end of the special day.
-   Display the current permission state clearly.
-   Record who enabled or disabled the permission and the date/time of
    each change.

### 2.3 Permissions When the Toggle Is ON

The selected Sales Executive receives the following additional
permissions.

#### A. Customer Management

The Sales Executive can:

-   Create new customer records.
-   Edit existing customer details.

The Sales Executive cannot:

-   Delete customers.
-   Permanently remove customer records.

If the Sales Executive creates an incorrect or duplicate customer
record, they must be able to notify the Cashier or submit a deletion
request. An authorized Cashier can review the request and delete the
incorrect customer when operationally possible, subject to existing
deletion restrictions and audit logging.

#### B. Invoice Preparation

The Sales Executive can create and prepare a sales invoice and enter all
required information, including (where applicable):

-   Customer details.
-   Jewellery piece/product selection.
-   Gross weight.
-   Net weight.
-   Stone weight.
-   Gold rate and item price.
-   Making charges.
-   Other applicable charges.
-   Other mandatory invoice details.

The Sales Executive can save and submit the prepared invoice.

**Every invoice submitted by a Sales Executive under this temporary
permission must automatically receive `PENDING` status.**

The Sales Executive must not be able to:

-   Apply, enter, or modify a discount.
-   Collect or record customer payments.
-   Mark the invoice as paid or completed.
-   Finalize the invoice.
-   Bypass the pending-invoice workflow through a direct API request.

The discount controls and payment/finalization actions must be
unavailable to the Sales Executive in the UI and blocked by backend
authorization.

### 2.4 Cashier Workflow for Pending Invoices

Authorized Cashiers must be able to view and process pending invoices
created by Sales Executives.

The Cashier can:

1.  View the list of pending invoices.
2.  Open and review a pending invoice.
3.  Edit invoice details when necessary.
4.  Apply or modify the discount percentage according to the Cashier's
    existing permissions and business rules.
5.  Verify the final invoice amount.
6.  Collect and record customer payment using supported payment methods,
    such as Cash, Card, UPI, or other configured methods.
7.  Finalize the invoice.
8.  Move the invoice from `PENDING` to the appropriate final status.

The system must retain the identity of the Sales Executive who
originally prepared the invoice and the Cashier who reviewed, edited,
discounted, and finalized it.

### 2.5 Behaviour When Super Admin Turns the Permission OFF

-   The Sales Executive must immediately lose the additional special-day
    billing permissions.
-   The Sales Executive must not be able to create or submit new
    invoices using this temporary permission after it has been disabled.
-   Previously created pending invoices must not be deleted, cancelled,
    or lost merely because the permission is turned OFF.
-   Authorized Cashiers must continue to be able to view, edit, and
    finalize those existing pending invoices.
-   Turning the permission OFF must not change the Sales Executive's
    normal/default role permissions.
-   Enforce the permission state on the backend so that an already-open
    screen or direct API request cannot be used to continue an operation
    after revocation.

### 2.6 Pending Invoice, Stock, and Jewellery-Piece Integrity

Handle stock and jewellery-piece availability carefully throughout the
pending-to-finalized lifecycle.

-   Prevent the same jewellery piece from being assigned to multiple
    active invoices.
-   Decide and implement an appropriate temporary reservation/hold
    mechanism for pieces included in pending invoices.
-   Clearly define when a piece becomes unavailable to other billing
    users and how long the reservation remains active.
-   When a pending invoice is edited, released, cancelled, or finalized,
    update the reservation and stock state consistently.
-   Do not deduct or move stock twice when the Cashier finalizes a
    pending invoice.
-   Record the actual stock movement at the correct point in the
    lifecycle, according to the existing inventory rules.
-   Preserve links between the invoice, jewellery piece, voucher, stock
    movement, and payment records.
-   Use database transactions and appropriate concurrency controls so
    two users cannot sell or reserve the same piece at the same time.

Do not silently discard a pending invoice or its associated records. Any
cancellation or release process must follow the application's existing
authorization and audit requirements.

### 2.7 Audit Logs and Security

Maintain an auditable history of the workflow.

Record at least:

-   Which Super Admin enabled or disabled the temporary permission.
-   Which Sales Executive received the permission.
-   When the permission was enabled and disabled.
-   Which Sales Executive created each pending invoice.
-   Changes made to the invoice, including the user who made each change
    and the timestamp.
-   Which Cashier applied or changed the discount.
-   Which Cashier recorded each payment.
-   Which Cashier finalized the invoice and when.
-   Customer deletion requests and the authorized user who approved or
    performed the deletion.

Enforce all permissions in the NestJS backend. Frontend visibility
controls alone are not sufficient.

If PostgreSQL/Supabase Row Level Security (RLS) is part of the selected
security architecture, ensure its policies are consistent with the
backend authorization model and do not unintentionally block authorized
operations. Never expose privileged database credentials or service-role
keys in the client application.

## 3. Expected End-to-End Special-Day Workflow

1.  Super Admin opens user/employee management.
2.  Super Admin turns **ON** the special billing permission for selected
    Sales Executives.
3.  An enabled Sales Executive creates a customer or updates customer
    details.
4.  The Sales Executive prepares the invoice with all required
    jewellery, weight, rate, price, and other details.
5.  The Sales Executive submits the invoice. The system saves it with
    `PENDING` status.
6.  The Cashier opens the pending invoice and verifies the details.
7.  The Cashier edits the invoice if required and applies the permitted
    discount.
8.  The Cashier collects and records the customer's payment.
9.  The Cashier finalizes the invoice. The system updates the invoice,
    payment, jewellery-piece, and stock records consistently.
10. At the end of the day, Super Admin turns **OFF** the temporary
    permissions for the selected Sales Executives.
11. Any invoices still in `PENDING` status remain available for
    authorized Cashiers to process.

## 4. Acceptance Criteria

The implementation is complete only when all of the following are
verified:

-   [ ] A mixed cash + Card/UPI/online payment bill is excluded from 80%
    / 20% Cash Sale Lifecycle Reporting.
-   [ ] Mixed-payment bills remain visible in regular sales and payment
    reports.
-   [ ] Only Super Admin can enable or disable the special-day billing
    permission.
-   [ ] Super Admin can independently turn the permission ON or OFF for
    each selected Sales Executive.
-   [ ] A Sales Executive with the permission ON can create and edit
    customers but cannot delete them.
-   [ ] A Sales Executive with the permission ON can prepare and submit
    invoices.
-   [ ] Every invoice submitted through this workflow is saved with
    `PENDING` status.
-   [ ] The Sales Executive cannot apply or modify discounts.
-   [ ] The Sales Executive cannot record payments or finalize invoices.
-   [ ] An authorized Cashier can review and edit pending invoices,
    apply discounts, record payments, and finalize them.
-   [ ] Turning the permission OFF blocks new special-permission
    operations but does not remove existing pending invoices.
-   [ ] Authorized Cashiers can continue processing pending invoices
    after the permission is turned OFF.
-   [ ] The system prevents duplicate piece allocation, duplicate stock
    movements, and duplicate payment entries.
-   [ ] The invoice retains the identities of the Sales Executive and
    Cashier involved.
-   [ ] Permission changes and important invoice/customer actions are
    recorded in audit logs.
-   [ ] Backend authorization prevents users from bypassing restrictions
    through direct API requests.

## 5. Implementation Guidance

-   Treat this as a separate, temporary permission (for example,
    `SPECIAL_DAY_BILLING`) rather than changing the Sales Executive's
    permanent role.
-   Keep the permission checks centralized and enforce them in NestJS
    backend services/guards.
-   Ensure Prisma/database operations preserve transactional integrity
    for invoice submission and finalization.
-   Reuse the existing customer, invoice, inventory, payment, and
    audit-log structures wherever possible.
-   Before implementation, inspect the existing project architecture and
    `AGENTS.md`. Follow existing conventions and avoid creating
    duplicate modules, tables, or permission systems.
-   Do not implement the configurable 80% / 20% Cash Sale Lifecycle
    Reporting module in this pass if it has been explicitly deferred to
    the final phase. Preserve all required piece, voucher,
    stock-movement, and payment relationships now so the reporting can
    be added later.
-   Do not make assumptions that change existing billing, discount,
    payment, stock, or customer-deletion rules. Identify any ambiguity
    and ask for clarification before changing business logic.
