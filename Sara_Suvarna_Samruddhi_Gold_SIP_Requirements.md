# Sara Suvarna Samruddhi -- Gold SIP

## Customer App Screen & Functional Requirements

**Purpose:** Replace the existing "FEATURE LAUNCHING SOON" placeholder
opened from the Gold SIP icon / "Suvarna Samruddhi & SIP Plans" entry on
the User Detail screen with a complete customer-facing Gold SIP
dashboard.

> This document is a product and development specification. Amounts and
> gold weights shown in examples are illustrative only. Final business
> rules, scheme terms, tax treatment and redemption rules must be
> confirmed by Sara Gandevikar Jewellers before implementation.

------------------------------------------------------------------------

# 1. Navigation Flow

1.  Customer opens the **User Detail** screen.
2.  Customer taps the **Gold SIP** icon in the centre or **Suvarna
    Samruddhi & SIP Plans**.
3.  Open the **Gold SIP Dashboard**.
4.  If the customer has not enrolled, show the scheme introduction and
    monthly amount selection.
5.  Once enrolled, show the customer's active scheme dashboard, payment
    history, gold accumulation, benefits and scheme management options.

Remove the existing "FEATURE LAUNCHING SOON" placeholder.

# 2. First-Time Enrollment and Monthly Amount Selection

## 2.1 Amount selection rules

-   Customer selects the monthly installment amount before starting the
    scheme.
-   The amount must be selected from predefined options only.
-   Amounts must be in multiples of ₹1,000 (for example ₹1,000, ₹2,000,
    ₹3,000, ₹4,000, ₹5,000, etc.).
-   Do not provide a free-text amount field or allow manual typing.
-   The selected amount applies to all 10 installments.
-   The customer pays 10 equal monthly installments.
-   Customer may change the selected amount before confirming/enrolling
    in the scheme.
-   Once the first installment is successfully paid and the scheme is
    activated, lock the monthly amount for the remaining 9 installments.
-   The customer must not be able to edit the locked amount from the
    app.

The amount options and maximum permitted amount should be configurable
by the admin. Confirm the allowed minimum and maximum before launch.

## 2.2 Enrollment confirmation

Before the customer confirms enrollment, clearly display:

-   Monthly installment amount.
-   Number of installments: 10.
-   Total amount payable by customer: monthly amount × 10.
-   Scheme duration and expected payment schedule.
-   Explanation of the 80% showroom-paid benefit.
-   Important scheme terms and cancellation conditions.
-   A checkbox to confirm that the customer has read and accepted the
    terms.

After successful first payment:

-   Generate a unique Scheme ID.
-   Set scheme status to **Active**.
-   Lock the monthly installment amount.
-   Save the enrollment date and first successful payment details.
-   Display the scheme dashboard.

If the first payment fails, do not activate the scheme or lock the
amount. Allow the customer to retry or select/change the amount, subject
to the confirmed enrollment rules.

# 3. Gold SIP Dashboard

The dashboard should contain the following sections.

## 3.1 Scheme Overview

Display:

-   Scheme name: Sara Suvarna Samruddhi -- Gold SIP.
-   Unique Scheme ID.
-   Scheme status (Active, Payment Pending, Completed, Matured,
    Cancelled, etc.).
-   Monthly installment amount.
-   Total number of installments: 10.
-   Number of successful installments.
-   Total amount paid by customer.
-   Remaining amount.
-   Scheme start date.
-   Next payment due date.
-   Payment progress indicator (for example, 4/10 and 40%).

All figures must be calculated from actual scheme and transaction
records. Do not use hardcoded sample values.

## 3.2 Gold Accumulation and Benefits

Show a clear summary of the customer's accumulated gold and scheme
benefits:

-   Total customer amount successfully paid.
-   Applicable 22K gold rate for each successful installment.
-   Gold weight credited for each installment.
-   Total accumulated 22K gold weight.
-   Current/illustrative value of accumulated gold, if the business
    rules permit showing it.
-   Gold value difference/benefit, if applicable and calculated
    according to the approved scheme formula.
-   80% showroom-paid benefit.
-   Total estimated scheme benefit, where appropriate.

### Gold weight calculation

Gold weight must be calculated separately for each successful
installment using the applicable 22K gold rate for that installment,
then added to calculate the total accumulated weight.

The exact rate convention and formula must be confirmed by the business.
For example, if the applicable rate is stored per 10 grams:

`Gold Weight (grams) = Eligible Amount / (22K Rate per 10 grams / 10)`

Use the approved eligible amount and rounding precision. Store the rate
and calculated weight used for each installment so historical values
never change when the gold rate is updated later.

Do not calculate gold weight for failed or pending payments.

### Illustrative benefit example

For a monthly installment of ₹5,000:

-   Customer installments: ₹5,000 × 10 = ₹50,000.
-   80% showroom-paid benefit: ₹5,000 × 80% = ₹4,000.
-   Total customer contribution remains ₹50,000.
-   The ₹4,000 benefit is funded by the showroom, subject to successful
    completion and the approved scheme terms.

If the scheme also displays a gold-value difference, calculate and label
it separately. Do not confuse gold-value appreciation with the 80%
showroom-paid benefit.

# 4. Payment History and Transaction Details

Provide a complete transaction history for all 10 installments,
including successful, failed, pending and refunded transactions where
applicable.

## 4.1 Payment history table

Recommended columns:

  Field                Description
  -------------------- ------------------------------------------
  Installment number   Month 1 to Month 10
  Payment date         Actual payment/transaction date
  Amount               Installment amount
  22K gold rate        Rate applied for that installment
  Gold weight          Weight credited for a successful payment
  Payment status       Success / Failed / Pending / Refunded
  Payment method       UPI / Card / Net Banking / other
  Transaction ID       Payment gateway transaction/reference ID
  Receipt              View/download receipt

Requirements:

-   Show every payment attempt, including failed attempts.
-   Failed and pending payments must not be counted as successful
    installments.
-   Only confirmed successful payments should generate gold weight.
-   Provide a way to retry a failed payment, where supported.
-   Clearly distinguish a failed attempt from an installment that is
    still due.
-   Avoid duplicate installment credit if payment gateway
    callbacks/webhooks are received more than once.
-   Provide a receipt for each successful payment.

## 4.2 Download complete statement

Add a **Download Complete Statement (PDF)** action.

The PDF should include:

-   Customer name and relevant customer identifier.
-   Scheme name and Scheme ID.
-   Scheme start date and current status.
-   Monthly installment amount and total duration.
-   All installment transactions and payment attempts.
-   Payment dates, amounts, statuses and transaction IDs.
-   Applicable 22K gold rate for each successful installment.
-   Gold weight credited for each successful installment.
-   Total successful amount paid.
-   Total accumulated 22K gold weight.
-   80% showroom-paid benefit status/amount, where applicable.
-   Statement generation date.

The statement must be generated from actual backend records, not from
values displayed only on the app screen.

# 5. Upcoming Payment and Notifications

Display the next installment due date and amount prominently.

Recommended notifications:

-   Upcoming installment reminder.
-   Payment successful confirmation.
-   Payment failed notification with retry action.
-   Payment pending notification, if gateway status is not yet
    confirmed.
-   Scheme completion notification.
-   Maturity/benefit credited notification.
-   Cancellation request and cancellation confirmation notifications.

Notifications may be sent through push notifications and/or WhatsApp,
subject to customer consent and available integrations.

# 6. Cancel / Stop Scheme

Provide a **Cancel / Stop Scheme** option in the Scheme Management
section.

Before cancellation, show a clear warning:

> If you discontinue the scheme before completing all required
> installments, you will receive only the accumulated gold weight as per
> the applicable scheme terms. You will not be eligible for the 80%
> benefit paid by the showroom on your first installment.

The exact wording must be approved as part of the final scheme terms.

## 6.1 Cancellation confirmation flow

1.  Customer taps **Cancel My Scheme**.
2.  Show the cancellation warning and applicable consequences.
3.  Ask the customer to acknowledge the terms using a required checkbox.
4.  Ask for final confirmation.
5.  Create a cancellation request and record the customer's
    acknowledgement, date and time.
6.  Stop future payment collection only after cancellation is
    successfully confirmed according to the approved process.
7.  Update the scheme status to **Cancelled**.
8.  Notify the customer and make the cancellation details available in
    the dashboard.

Do not silently cancel a scheme from a single tap. Use a confirmation
step.

The business must confirm whether cancellation is immediate or requires
admin approval, and define how accumulated gold is redeemed and whether
any deductions apply.

# 7. Scheme Completion and Maturity

When all 10 installments have been successfully paid:

-   Mark the installment schedule as complete.
-   Calculate the final accumulated 22K gold weight from the 10
    successful installments.
-   Calculate the 80% showroom-paid benefit according to the approved
    scheme formula.
-   Display the final maturity summary.
-   Notify the customer that the scheme has been completed.
-   Provide a downloadable final statement / completion certificate.
-   Update the scheme status to **Completed**, then **Matured** when the
    maturity benefit has been credited or processed.

The app must clearly distinguish between scheme completion and actual
maturity/benefit crediting.

# 8. Scheme Statuses

Use consistent scheme and payment statuses.

  -----------------------------------------------------------------------
  Status                              Meaning
  ----------------------------------- -----------------------------------
  Not Started                         Customer has not enrolled

  Active                              Scheme is active

  Payment Pending                     An installment payment is awaiting
                                      confirmation or payment

  Payment Failed                      A payment attempt failed

  Completed                           All 10 required installments have
                                      been successfully paid

  Matured                             Maturity calculation/benefit has
                                      been processed according to the
                                      scheme rules

  Cancellation Requested              Customer has submitted a
                                      cancellation request

  Cancelled                           Scheme cancellation has been
                                      confirmed
  -----------------------------------------------------------------------

Payment transaction status and overall scheme status should be stored
separately. For example, one failed payment attempt should not
automatically change the entire scheme to "Payment Failed" if the scheme
remains active.

# 9. Admin Panel and Backend Requirements

The customer app depends on accurate backend and admin functionality.

## 9.1 Scheme configuration

Admin should be able to configure:

-   Scheme name and description.
-   Scheme duration (10 installments).
-   Allowed installment amount options (multiples of ₹1,000).
-   Minimum and maximum installment amount.
-   Payment frequency and due-date rules.
-   80% showroom-paid benefit rule.
-   Scheme start/end and enrollment availability.
-   Scheme terms and cancellation policy.

Changes to scheme configuration must not silently alter existing
enrolled customers' agreed terms.

## 9.2 Customer and installment management

Admin should be able to:

-   View customer and Scheme ID.
-   View selected and locked monthly installment amount.
-   Track all 10 installments.
-   View successful, failed, pending and refunded transactions.
-   View payment gateway reference IDs.
-   View applicable historical 22K gold rate and credited weight.
-   View accumulated gold weight.
-   View cancellation requests and acknowledgements.
-   View maturity calculations and benefit payment/credit status.

## 9.3 Gold rate management

-   Admin should be able to enter/manage the applicable 22K gold rate.
-   Save the exact rate used for each successful installment.
-   Preserve historical rates and gold-weight calculations.
-   Do not recalculate old installments when a new gold rate is entered.
-   Maintain an audit trail for rate changes.

## 9.4 Payment reconciliation

-   Integrate with the payment gateway's server-side
    verification/webhooks.
-   Verify payment status on the backend; do not trust only the app's
    success screen.
-   Handle duplicate callbacks safely and prevent duplicate
    installment/gold credit.
-   Support failed, pending, successful and refunded transaction
    records.
-   Reconcile gateway transactions against internal installment records.

## 9.5 Reports

Admin reports should include:

-   Customer-wise scheme report.
-   Installment collection report.
-   Failed and pending payment report.
-   Total customer collection.
-   Total accumulated 22K gold weight.
-   80% showroom-paid benefit liability/credited report.
-   Cancelled scheme report.
-   Completed and matured scheme report.

Allow authorized staff to export reports where required.

# 10. Important Business Rules to Confirm Before Development

The following points must be finalized by Sara Gandevikar Jewellers. Do
not assume or invent these rules in the application.

1.  **Payment due date:** Is payment due on the same calendar date every
    month, or one month after the previous successful payment?
2.  **Missed installment:** Is there a grace period? Can a customer pay
    late? Does a missed payment affect eligibility for the 80% benefit?
3.  **Failed payment:** How many retries are allowed, and how is the due
    date handled?
4.  **Cancellation:** Is cancellation immediate or subject to admin
    approval? How is accumulated gold redeemed? Are any deductions
    applicable?
5.  **Maturity timing:** After the 10th successful installment, when is
    the 80% showroom-paid benefit credited?
6.  **Gold redemption:** Does the customer receive jewellery against
    accumulated gold weight, a coin, or another form? Is cash redemption
    permitted?
7.  **Additional charges:** How are making charges, GST and any other
    applicable charges handled at redemption?
8.  **Gold rate:** Which official/internal rate is used, at what time is
    it captured, and is it per gram or per 10 grams?
9.  **Rounding:** What decimal precision is used for gold weight?
10. **Refunds/reversals:** What happens if a successful payment is later
    refunded or reversed?
11. **Account closure / transfer:** Can a scheme be transferred to
    another customer or family member?
12. **Terms acceptance:** What version of the scheme terms did the
    customer accept, and how is that acceptance recorded?

# 11. UI / UX Guidelines

-   Follow Sara Gandevikar Jewellers' existing app branding and visual
    identity.
-   Use a premium, clean jewellery-oriented design.
-   Use the brand's purple and gold colour palette consistently.
-   Keep the dashboard easy to understand for non-technical customers.
-   Highlight accumulated gold weight clearly.
-   Clearly distinguish customer payments from the showroom-paid
    benefit.
-   Use clear status labels and progress indicators.
-   Make all important information readable on mobile screens.
-   Provide loading, empty, error and retry states.
-   Do not display illustrative sample figures as real customer data.

# 12. Suggested Final Screen Order

1.  Scheme Overview
2.  Gold Accumulation & Benefits
3.  Upcoming Payment
4.  Payment History
5.  Download Complete Statement
6.  Scheme Benefits & Terms
7.  Customer Support
8.  Cancel / Stop Scheme

# 13. Acceptance Criteria

The feature is ready for release only when:

-   Customer can select only an allowed predefined monthly amount.
-   Customer cannot type a custom amount.
-   Monthly amount is locked after the first successful installment.
-   Scheme has exactly 10 equal customer installments, according to the
    approved schedule.
-   Successful payments alone are credited as installments and generate
    gold weight.
-   Each installment retains its historical 22K rate and calculated gold
    weight.
-   Failed and pending payment attempts are visible and not incorrectly
    counted as successful.
-   Duplicate gateway callbacks cannot create duplicate payment or gold
    credits.
-   Customer can view the complete payment history.
-   Customer can download a complete PDF statement.
-   Customer can submit a cancellation request and acknowledge the
    consequences.
-   Cancellation follows the approved business workflow.
-   Completion and maturity are represented separately.
-   The 80% showroom-paid benefit is calculated only according to the
    approved scheme rules.
-   Admin can audit scheme, payment, rate and benefit records.
-   All customer-facing figures come from verified backend data.

------------------------------------------------------------------------

**Implementation note for the AI/development team:** First review the
existing React Native / Expo app structure, navigation, authentication,
API layer, database schema and current user-detail screen. Reuse the
existing architecture and components wherever practical. Before changing
code, identify the required backend/API/database changes and explain the
implementation plan. Do not replace existing app functionality or use
mock data in production.
