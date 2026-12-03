# Jewellery Scheme Management -- App Feature Specification

## 1. Project Overview

Add a **Jewellery Savings Scheme Management** module to the existing
mobile application for the company's **currently 3 branches**, with the ability to add more branches as the business expands. The system must not have a hard-coded 3-branch or 6-branch limit.

The module must support four user roles:

1.  **Customer**
2.  **Sales Executive**
3.  **Cashier**
4.  **Manager**

Every scheme account must be linked to the correct branch and customer.
The system must record who opened the scheme, who entered/recorded
payments, and provide managers with branch-wise and consolidated
collection reports.

## 2. User Roles and Permissions

### 2.1 Customer

Customers can:

-   Register and log in to the app.
-   Open a new jewellery scheme for themselves.
-   View their active and completed schemes.
-   View their own payment history, including payment date, amount,
    payment mode and receipt/reference number.
-   View total amount paid and scheme progress.
-   See the scheme-opening source:
    -   **Self Enrollment** -- when the customer opens the scheme
        independently through their own app login.
    -   **Sales Executive's name** -- when a sales executive assists the
        customer in opening the scheme.

Customers must only be able to view their own profile, schemes and
payments.

### 2.2 Sales Executive

Sales executives can:

-   Log in using their employee account.
-   Open a scheme on behalf of a customer, subject to the required
    customer verification/consent.
-   Select or register the customer and enter the required scheme
    details.
-   Have their employee name and employee ID automatically recorded as
    the scheme-opening sales executive.
-   View the schemes opened by them, subject to the business's access
    policy.

**Important attribution rule:** When a sales executive opens a scheme
for a customer, the system must automatically save that sales
executive's identity. The name must not be editable by the customer or
cashier.

### 2.3 Cashier

Cashiers can:

-   Log in using their cashier account.
-   Search for a customer using customer ID, registered mobile number or
    scheme ID.
-   View scheme and customer details required to accept/record a
    payment.
-   Enter a payment against the correct scheme.
-   Record payment amount, date/time, payment mode,
    transaction/reference number and remarks where applicable.
-   Generate or view a payment receipt.
-   View payment entries recorded by that cashier.

**Important cashier permission:** A cashier must be able to see the
payment details of customers/schemes for which they are authorised to
handle or have recorded entries. Cashiers must not be able to change the
scheme-opening sales executive, delete payment history, or access
manager-only reports.

### 2.4 Manager

Managers can view and monitor scheme activity for their authorised
branch or branches.

Manager dashboard and reports must show:

-   Which sales executive opened each scheme.
-   Which cashier recorded each payment.
-   Customer and scheme details.
-   Total schemes opened during a selected period.
-   Total amount collected during a selected period.
-   Monthly and yearly collection totals.
-   Branch-wise performance.
-   Sales-executive-wise scheme-opening performance.
-   Cashier-wise payment collection/entry performance.

If a manager is assigned to one branch, access should be restricted to
that branch. An authorised owner/super-admin may view all branches
together.

### 2.5 Admin / Super Admin

Admin/Super Admin can:

- Create and manage branches dynamically.
- Select a branch and view its Sales Executives, Cashiers and Managers.
- Create staff accounts or assign existing employees to branches.
- Assign or update employee roles and branch access.
- Transfer Sales Executives, Cashiers and Managers between branches.
- Set an effective date and reason for each transfer.
- View employee assignment and transfer history.
- View consolidated reports across all branches, subject to permission level.

Admin actions must be protected by backend permissions and recorded in the audit log.

## 3. Scheme Opening Workflow

### A. Customer opens a scheme independently

1.  Customer logs in to their own account.
2.  Customer selects **Open Scheme**.
3.  Customer completes the required scheme and personal details.
4.  System creates the scheme.
5.  The scheme-opening source is automatically saved as **Direct
    Visit**.
6.  Sales Executive field is saved as **Self Enrolled**
    (not left ambiguous or attributed to an employee).
7.  The scheme is linked to the selected/assigned branch according to
    the app's branch-selection rules.

### B. Sales executive opens a scheme for a customer

1.  Sales executive logs in to the employee account.
2.  Sales executive selects **Open Scheme for Customer**.
3.  Sales executive searches for an existing customer or registers a new
    customer.
4.  Sales executive enters the required scheme details and submits the
    form.
5.  System creates the scheme and automatically records:
    -   Opening source: **Sales Executive**
    -   Sales executive name
    -   Sales executive employee ID
    -   Branch
    -   Scheme opening date and time
6.  The customer can see the sales executive's name in their scheme
    details.

The system must use the logged-in employee identity. It must not rely on
a manually typed name.

## 3.1 Exact Self Enrollment Field Mapping

When a customer opens a scheme independently from their own customer login, use these exact values in the app and reports:

| Field | Required value |
|---|---|
| Opening Source / Sales Channel | `Self Enrollment` |
| Sales Executive Name | `Self Enrolled` |
| Employee Code | `SELF / ONLINE` |
| Actual sales executive employee ID | `NULL` (no employee attribution) |

Do not display `Direct Visit` anywhere for this flow. Do not assign the scheme to a real sales executive. These values must be set by the backend based on the authenticated customer flow, not entered manually by the customer.

## 4. Payment Entry Workflow

1.  Cashier logs in.
2.  Cashier searches for the customer or scheme.
3.  System displays the relevant customer and scheme details.
4.  Cashier enters the payment.
5.  System records the payment with:
    -   Customer ID and name
    -   Scheme ID
    -   Branch
    -   Amount received
    -   Payment date and time
    -   Payment mode (cash, UPI, card, bank transfer or other configured
        modes)
    -   Transaction/reference number, if applicable
    -   Cashier name and employee ID
    -   Remarks, if any
6.  System updates the scheme's total paid amount and payment history.
7.  A receipt/reference number is generated and made available to the
    customer and authorised staff.

**Payment safety requirements:**

-   Do not allow duplicate payment submissions.
-   Do not allow a payment to be silently edited or deleted.
-   Corrections, reversals or refunds must be recorded as separate,
    permission-controlled transactions with user, date, time and reason.
-   Store timestamps consistently and display them in India Standard
    Time (IST).
-   Validate payment amount and scheme status before saving.

## 5. Manager Dashboard and Reports

### 5.1 Dashboard summary

Show these key figures for the selected date range and branch:

-   Total schemes opened
-   Total amount received
-   Number of customers who opened schemes
-   Total payments recorded
-   Average collection per scheme (optional)
-   Monthly collection
-   Yearly collection

### 5.2 Scheme opening report

Provide filters for:

-   Date range
-   Month and year
-   Branch (all branches, where authorised)
-   Sales executive
-   Opening source (Sales Executive / Self Enrollment)
-   Scheme status

Suggested columns:

  Field             Description
  ----------------- --------------------------------------------
  Scheme ID         Unique scheme number
  Customer name     Scheme holder
  Customer mobile   Registered mobile number
  Branch            Branch where scheme was opened
  Opening date      Date and time of scheme creation
  Opening source    Sales Executive / Self Enrollment
  Sales executive   Employee name, or Self Enrollment
  Scheme type       Selected scheme
  Scheme status     Active / Completed / Closed, as applicable

### 5.3 Payment collection report

Provide filters for:

-   Date range
-   Month and year
-   Branch
-   Cashier
-   Payment mode
-   Scheme ID / Customer

Suggested columns:

  Field                   Description
  ----------------------- -------------------------------------------
  Payment/Receipt ID      Unique payment reference
  Date and time           Payment entry timestamp
  Customer name           Customer who paid
  Scheme ID               Related scheme
  Branch                  Branch receiving payment
  Amount received         Payment amount
  Payment mode            Cash / UPI / Card / Bank transfer / Other
  Transaction reference   Bank/UPI reference, if applicable
  Cashier name            Employee who recorded the payment

### 5.4 Monthly and yearly collection

Managers must be able to see:

-   Total amount collected in each month.
-   Total amount collected in each financial/calendar year, as
    configured.
-   Month-wise collection comparison.
-   Branch-wise monthly and yearly collection.
-   Cashier-wise collection.
-   Scheme-opening count by sales executive.
-   Self Enrollment scheme-opening count.
-   Total collection across all branches for authorised users.

**Reporting rule:** Collection totals must be calculated from
successfully recorded payment transactions, not from scheme opening
counts or expected instalments. Reversed/refunded transactions must be
accounted for separately so totals remain accurate.

## 6. Dynamic Branch and Employee Management

The company currently operates **3 branches** and plans to open more branches in the future. The app must support a dynamic number of branches. Admin must be able to add, edit, activate, deactivate and manage branches without requiring an app update or database redesign.

### 6.1 Branch Selection

- Show a branch selector in the admin panel.
- Admin can select any existing branch to view and manage its employees, schemes, payments and reports.
- When creating a staff account or assigning staff, admin must first select the branch.
- After selecting a branch, show the employees assigned to that branch, grouped by role:
  - Sales Executive
  - Cashier
  - Manager
- The branch selector must support all current and future branches.
- Users who are assigned to only one branch should default to that branch. Users assigned to multiple branches may select from their authorised branches.
- The selected branch must be validated by the backend; changing a branch selector in the app must never grant unauthorised access.

### 6.2 Admin Employee Assignment

Admin must be able to assign employees to branches and manage their roles.

Admin workflow:

1. Admin opens **Branch Management**.
2. Admin selects a branch.
3. Admin selects **Assign Employee** or **Add Employee**.
4. Admin selects an existing employee or creates a new employee account.
5. Admin assigns the employee role: Sales Executive, Cashier or Manager.
6. Admin saves the assignment.
7. The employee becomes available under that branch according to their role and permissions.

Admin must be able to:
- Assign a Sales Executive, Cashier or Manager to a branch.
- Assign one employee to one or more branches, if the business permits multi-branch working.
- Change an employee's role, subject to permission controls.
- Remove an employee's active assignment from a branch without deleting their historical records.
- View the current branch and role of every employee.

### 6.3 Employee Transfer Between Branches

Admin must be able to move a Sales Executive, Cashier or Manager from one branch to another.

Transfer workflow:

1. Admin opens the employee profile or the source branch's employee list.
2. Admin selects the employee.
3. Admin selects **Transfer Branch**.
4. Admin selects the destination branch.
5. Admin enters the transfer effective date and optional reason.
6. Admin confirms the transfer.
7. The system updates the employee's active branch assignment and permissions from the effective date.

Transfer rules:

- Only authorised Admin/Super Admin users can transfer employees.
- A transfer must not delete the employee's previous branch assignment or historical activity.
- Schemes opened before the transfer must continue to show the original sales executive and the branch where the scheme was opened.
- Payments entered before the transfer must continue to show the original cashier and the branch where the payment was recorded.
- New scheme openings and payment entries after the transfer must use the employee's currently authorised branch.
- Managers must only see data for their currently authorised branch(es), according to the company's access policy.
- If a transfer is scheduled for a future date, the old assignment remains active until that date.
- The system must prevent conflicting active assignments unless multi-branch assignment is explicitly enabled.
- Every transfer must be recorded in an audit history with employee, old branch, new branch, role, effective date, admin who performed the transfer, timestamp and reason.

### 6.4 Branch-Based Access and Reporting

- Every branch must have a unique branch ID/code.
- Every scheme and payment must retain the branch ID applicable when that record was created.
- Employees must have explicit branch assignments.
- A branch manager can access only the branch(es) assigned to them.
- Cashiers and sales executives can operate only in their authorised branch(es).
- Admin/Super Admin can view and manage all branches, subject to permissions.
- Customer scheme history must remain available across branches according to the company's customer access policy.
- Branch-wise and consolidated reports must automatically include newly created branches.
- Branch deactivation must not delete schemes, payments, employees or reports belonging to that branch.

## 7. Suggested Data Structure

The following is a suggested database structure. Adapt names to the
existing Supabase schema rather than creating duplicate tables.

### `branches`

-   `id`
-   `branch_name`
-   `branch_code`
-   `address`
-   `is_active`
-   `created_at`

### `profiles` / `employees`

-   `id` (linked to authentication user ID)
-   `full_name`
-   `mobile`
-   `role` (customer / sales_executive / cashier / manager /
    super_admin)
-   `employee_code` (for staff)
-   `is_active`
-   `created_at`

### `employee_branches`

- `id`
- `employee_id`
- `branch_id`
- `role` (sales_executive / cashier / manager)
- `is_primary`
- `effective_from`
- `effective_to` (nullable while active)
- `status` (active / scheduled / ended)
- `assigned_by_admin_id`
- `created_at`

This supports one or more branch assignments and preserves historical assignments. Enforce the company's policy on whether an employee may have multiple active branch assignments.

### `employee_branch_transfer_history`

- `id`
- `employee_id`
- `from_branch_id`
- `to_branch_id`
- `role_at_transfer`
- `effective_at`
- `reason`
- `transferred_by_admin_id`
- `created_at`

Keep a permanent transfer history. Do not overwrite or delete previous branch assignment records.

### `schemes`

-   `id`
-   `scheme_number`
-   `customer_id`
-   `branch_id`
-   `scheme_type_id`
-   `opening_source` (sales_executive / self_enrollment)
-   `opened_by_employee_id` (nullable for Self Enrollment)
-   `opened_by_role`
-   `status`
-   `opened_at`
-   `created_at`
-   `updated_at`

For a Self Enrollment scheme, the display values must be Sales Executive Name = **Self Enrolled** and Employee Code = **SELF / ONLINE**.  `opening_source = self_enrollment` and
`opened_by_employee_id = NULL`. The interface should display **Direct
Visit**.

### `scheme_payments`

-   `id`
-   `receipt_number`
-   `scheme_id`
-   `customer_id`
-   `branch_id`
-   `amount`
-   `payment_mode`
-   `transaction_reference`
-   `payment_status` (successful / pending / failed / reversed /
    refunded)
-   `recorded_by_employee_id`
-   `paid_at`
-   `remarks`
-   `created_at`

### `audit_logs`

-   `id`
-   `user_id`
-   `action`
-   `record_type`
-   `record_id`
-   `old_values` (where appropriate)
-   `new_values` (where appropriate)
-   `reason`
-   `created_at`

Use foreign keys and indexes for customer, scheme, branch, employee,
date and payment status fields.

## 8. Security and Access Control

Implement permissions in the backend/database, not only by hiding
buttons in the app.

If using Supabase:

-   Enable Row Level Security (RLS) on all customer, employee, scheme
    and payment tables.
-   Customers can read only their own profile, schemes and payment
    records.
-   Sales executives can create schemes with their own authenticated
    employee ID and authorised branch ID.
-   Cashiers can read the scheme information needed for payment
    processing and create payment entries only for authorised branches.
-   Managers can read reports only for their assigned branches.
-   Super-admin/authorised senior management can access all branches.
-   Prevent client-side users from changing `opened_by_employee_id`,
    `recorded_by_employee_id`, role or branch permissions.
-   Use secure database functions or server-side validation for
    sensitive payment operations.
-   Never store passwords in application tables; use Supabase
    Authentication.

## 9. Important Business Rules

1.  Every scheme must have one unique scheme ID/number.
2.  Every scheme must belong to one customer and one branch.
3.  Scheme opening source must be either **Sales Executive** or **Direct
    Visit**.
4.  A Self Enrollment scheme must not be credited to a sales executive.
5.  A sales-assisted scheme must retain the identity of the employee who
    opened it, even if that employee later leaves or changes branches.
6.  Every payment must be linked to one scheme, one branch and the
    cashier who recorded it.
7.  Payment records must maintain a reliable audit trail.
8.  Reports must use actual successful transactions and clearly account
    for reversals/refunds.
9.  All reports must support date filters and relevant branch/employee
    filters.
10. Access to customer personal and payment information must be
    role-based.

## 10. Acceptance Testing

The feature is ready for release only when all the following tests pass:

-   [ ] A customer can open a scheme from their own login and it
    displays **Self Enrollment**.
-   [ ] A sales executive can open a scheme for a customer.
-   [ ] The sales executive's correct name is automatically displayed
    against that scheme.
-   [ ] A customer cannot change the sales executive attribution.
-   [ ] A cashier can find an authorised scheme and record a payment.
-   [ ] The payment record displays the correct cashier name.
-   [ ] The customer can see their own payment history and receipt
    details.
-   [ ] A cashier cannot access manager-only reports or alter
    scheme-opening attribution.
-   [ ] A manager can see scheme-opening details, including sales
    executive or Self Enrollment.
-   [ ] A manager can see the cashier who recorded each payment.
-   [ ] Monthly collection totals match the underlying successful
    payment entries.
-   [ ] Yearly collection totals match the underlying successful payment
    entries.
-   [ ] Branch-wise reports show the correct branch data.
-   [ ] An authorised senior manager can see consolidated data for all
    branches.
-   [ ] Admin can add a new branch without changing application code.
-   [ ] Admin can select a branch and view its Sales Executives, Cashiers and Managers.
-   [ ] Admin can assign an employee to a branch and role.
-   [ ] Admin can transfer a Sales Executive, Cashier or Manager to another branch.
-   [ ] Employee transfer history shows old branch, new branch, effective date, admin and reason.
-   [ ] Historical schemes and payments retain the branch and employee attribution that applied when created.
-   [ ] After the transfer effective date, the employee can access only their newly authorised branch(es).
-   [ ] Newly added branches automatically appear in branch selectors and branch-wise reports.
-   [ ] Users cannot access another role's or branch's restricted data
    by changing app/API requests.
-   [ ] Reversed/refunded payments are reflected correctly in reports
    and audit history.

## 11. Items to Confirm Before Development

The developer should confirm these points with the business before
implementation:

1.  **Scheme types:** Are there multiple jewellery schemes with
    different instalment rules?
2.  **Branch selection:** For a customer opening a scheme independently,
    should the customer select one of the available branches, or should the app
    assign a default branch?
3.  **Cashier visibility:** Should a cashier see only payments entered
    by that cashier, all payments for their branch, or both with
    separate filters?
4.  **Manager access:** Does each manager manage one branch, multiple
    branches, or all branches?
5.  **Financial year:** Should yearly reports follow India's financial
    year (1 April--31 March) or the calendar year (1 January--31
    December)?
6.  **Payment collection:** Will payments be entered manually by the
    cashier, collected online in the app, or both?

## 12. Expected Outcome

A centralised scheme management system for the current 3 branches and any future branches where:

-   Customer-originated schemes are clearly labelled **Self Enrollment**.
-   Sales-assisted schemes are attributed to the correct sales
    executive.
-   Every payment is traceable to the cashier who recorded it.
-   Managers can monitor scheme openings and collections by branch,
    employee, month and year.
-   Senior management can review the complete business performance
    across all branches.
