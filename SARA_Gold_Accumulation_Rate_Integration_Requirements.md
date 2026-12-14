# SARA Website – Dynamic 22K Gold Accumulation Rate (Latest 10 Months)

## 1. Objective

Update the **Illustrative Gold Accumulation Example** table on the SARA Gandevikar Jewellers website so that the `22K Rate / 10 gm` column is calculated from reliable, automatically fetched historical gold-rate data.

The website must always use **All India Bullion's India-wide historical gold-rate data** for the 10-month monthly-average table. Do not search for, fetch, or use Vadodara live rates or Vadodara-specific rates for this table. Never invent, interpolate, or silently reuse a rate.

## 2. Confirmed business rules

- Geographic basis: **India-wide historical reference only**. The table is not Vadodara-specific.
- Purity: **22K / 916**.
- Unit: **INR per 10 grams**.
- Rate type: **monthly average**, calculated from the daily rates available for that month.
- Period: latest 10 months, with the special first-day rule below.
- Source: All India Bullion (AIB) India-wide historical archive.
- Do not request or use Vadodara live rates, city-specific rates, or any city-wise provider for this table.
- If no valid source data exists for a month, do not show a fabricated value. Mark the month unavailable and explain it appropriately.
- Do not add jewellery making charges, wastage, or GST to the displayed metal rate. The rate must be a comparable base metal rate, not a jewellery invoice amount.

## 3. Date-window logic (Asia/Kolkata)

Use the current date in the `Asia/Kolkata` timezone, not the server's UTC date.

### Rule A – Today is the 1st day of a month

Show the **previous 10 completed calendar months**. Exclude the current month because it has only just started.

Example: if today is 1 December 2026, show February 2026 through November 2026.

### Rule B – Today is the 2nd day or later

Show the **current month plus the previous 9 calendar months**.

Example: if today is 14 December 2026, show March 2026 through December 2026. December's average is based only on valid daily records available up to the latest completed rate update.

### Implementation notes

- Calculate the window dynamically; do not hardcode month names or dates.
- Return exactly 10 calendar-month rows in chronological order, oldest to newest.
- A month with no valid rate must still occupy its correct row, with an unavailable state rather than a made-up number.
- Use IST date boundaries consistently for all provider requests and stored records.

## 4. Data-source rules (final approved requirement)

### Only source – All India Bullion India-wide historical data

- History page: https://allindiabullion.com/gold-rate-history
- Today's rate page: https://allindiabullion.com/gold-rate-today
- Methodology: https://allindiabullion.com/rate-methodology

**Always fetch the India-wide historical series from the Gold Rate History page for all 10 months.**

Strict requirements:
- Do not visit, request, or fetch the Vadodara city-rate page.
- Do not try to find a Vadodara live 22K rate.
- Do not use Vadodara live rates as a replacement for historical data.
- Do not use a city-specific historical provider.
- The source data is India-wide and must be labelled as such in the UI.
- AIB's historical archive provides 24K/999 historical rates per 10g. Derive 22K/916 using `22K = 24K × 0.916`.
- AIB's published methodology describes one national reference reading per trading day at 03:00 IST, with no Saturday/Sunday entries because the bullion market is closed. Follow the actual dates and values returned by the source; do not manufacture weekend or holiday records.
- Before production, confirm AIB's current page structure, access method, data freshness, terms of use, and permission for automated retrieval and public display. Prefer an authorised API/feed if AIB provides one; do not assume webpage visibility grants scraping or redistribution rights.

### Historical-data interpretation

The `22K Rate / 10 gm` column must represent the monthly average of the actual India-wide daily historical observations for that month.

For each available daily 24K/999 rate:
`daily_22k_rate_per_10g = daily_24k_rate_per_10g × 0.916`

Then calculate the arithmetic mean of the converted daily 22K values for that calendar month.

Do not use today's live rate, a current snapshot, or a rate from a different month to fill historical records. If the AIB history archive has no valid observations for a month, mark that month unavailable.

## 5. Final source-selection algorithm

There is **one approved source path** for this table:

1. Fetch the requested dates from All India Bullion's India-wide Gold Rate History archive (or its authorised API/feed, if available).
2. Validate each daily record and confirm that it is an India-wide 24K/999 rate per 10g in INR.
3. Convert each valid daily 24K value to 22K using the factor `0.916`.
4. Calculate the monthly arithmetic average from those converted daily observations.
5. Store the source name, source scope (`national`), source purity, original value, conversion factor, record count, and source timestamps for audit.
6. If a month has no valid historical observations, return that month as unavailable.

Do not implement any Vadodara live-rate lookup, city-rate fallback, alternative city API, or location-based source switching. Do not mix data from another provider into the AIB monthly average. Never interpolate, estimate, backfill, or copy rates from neighbouring months.

## 6. Monthly average calculation

### AIB India-wide historical data

For each recorded date:

`daily_22k = daily_24k × 0.916`

Then:

`monthly_average_22k = sum(daily_22k_values) / count(valid_daily_records)`

### Calculation requirements

- Use only valid, positive numeric rates in INR per 10g.
- Exclude weekends/market holidays only when the provider has no published record for those days; do not manufacture a record.
- Exclude null, malformed, zero, negative, stale, or clearly invalid values.
- Do not treat a missing trading-day record as a zero.
- Preserve raw provider values and calculation precision in the database.
- Round only for presentation; use a consistent rounding method.
- Store `record_count` and the period's first/last observed dates for auditability.
- If the month has zero valid records, its average is `null` and status is `unavailable`.

## 7. Gold accumulation table integration

The existing table contains these columns:

| Column | Required behaviour |
|---|---|
| Month | Month number 1–10, in chronological order |
| Savings | Existing monthly savings amount; retain current scheme rules |
| 22K Rate / 10 gm | Monthly average rate fetched/calculated by the backend |
| 22K Gold | Calculate gold quantity from the monthly contribution and that month's rate |

For each month:

`gold_grams = monthly_savings / monthly_average_22k_per_10g × 10`

Example only: if monthly savings are ₹5,000 and the monthly average 22K rate is ₹1,00,000 per 10g:

`gold_grams = 5000 / 100000 × 10 = 0.500 gm`

Do not use the 24K price directly in this formula when the table is showing 22K gold.

### Totals and benefit

- `total_savings = sum(monthly_savings)`
- `total_gold_grams = sum(monthly_gold_grams)`
- Keep the existing showroom-paid benefit calculation and scheme rules unchanged unless separately approved.
- Do not add the benefit to gold grams unless the existing scheme terms explicitly define it as gold credit.
- If a month's rate is unavailable, do not calculate that month's grams. Show an unavailable marker and make the total-gold state clearly indicate that it is partial/incomplete; do not silently present it as a complete total.
- Consider disabling/qualifying the final accumulation total until all required monthly rates are available.

## 8. Backend and Supabase architecture

All external rate fetching must happen on the server. Do not call rate providers directly from browser React components.

Recommended flow:

1. Next.js server route, server action, or scheduled backend job requests the rate service.
2. Backend fetches the approved provider data using secret API credentials.
3. Backend normalises each record to a common schema.
4. Backend validates and stores raw and normalised data in Supabase.
5. Backend calculates monthly averages for the requested 10-month window.
6. Website requests the prepared monthly result from the backend.
7. Frontend renders the table and loading/error/unavailable states.

### Suggested Supabase tables

#### `gold_rate_daily`

| Field | Type | Description |
|---|---|---|
| `id` | uuid | Primary key |
| `rate_date` | date | Trading/record date in IST |
| `geographic_scope` | text | Always `India-wide` |
| `region` | text | `India` |
| `purity` | text | `22K` |
| `rate_per_10g` | numeric(14,2) | Normalised base rate, INR per 10g |
| `source_name` | text | AIB, Nebula, Bhavflow, etc. |
| `source_scope` | text | Always `national` |
| `source_purity` | text | Original provider purity, e.g. 22K or 24K |
| `source_rate_per_10g` | numeric(14,4) | Original unrounded rate |
| `gst_included` | boolean | Whether provider value includes GST |
| `conversion_factor` | numeric(8,6) | `0.916` for national 24K-to-22K fallback; otherwise null/appropriate |
| `source_timestamp` | timestamptz | Provider's recorded/update timestamp |
| `fetched_at` | timestamptz | Time SARA fetched the record |
| `is_valid` | boolean | Validation result |
| `raw_payload` | jsonb | Original response/record for audit |

Add a unique constraint suitable for the provider's record identity, for example `(rate_date, geographic_scope, purity, source_name)`, so repeat syncs update rather than duplicate records.

#### `gold_rate_monthly`

| Field | Type | Description |
|---|---|---|
| `id` | uuid | Primary key |
| `month_start` | date | First date of month |
| `geographic_scope` | text | Always `India-wide` |
| `purity` | text | `22K` |
| `average_rate_per_10g` | numeric(14,2) | Monthly average |
| `record_count` | integer | Number of daily observations |
| `first_observed_date` | date | First included record |
| `last_observed_date` | date | Last included record |
| `source_name` | text | Source used |
| `source_scope` | text | Always `national` |
| `status` | text | `available`, `partial`, or `unavailable` |
| `calculated_at` | timestamptz | Calculation time |
| `selection_reason` | text | Why this source was selected |

The monthly table may be a materialised result/cache; daily records remain the audit source of truth.

## 9. API contract for the website

Create a backend endpoint such as:

`GET /api/gold-accumulation-rates?months=10`

Return a predictable response, for example:

```json
{
  "geographic_scope": "India-wide",
  "currency": "INR",
  "purity": "22K",
  "unit": "10g",
  "timezone": "Asia/Kolkata",
  "window_start": "2026-03-01",
  "window_end": "2026-12-14",
  "months": [
    {
      "month": "2026-03",
      "average_rate_per_10g": 92500.00,
      "record_count": 22,
      "source_name": "AIB",
      "source_scope": "national",
      "status": "available"
    }
  ],
  "generated_at": "2026-12-14T12:00:00+05:30"
}
```

The example values above are illustrative only, not actual fetched rates. The API must return all 10 month entries, including unavailable months.

## 10. Fetching, caching, and scheduled updates

- Fetch daily rates on a scheduled backend job, preferably after the selected provider's daily rate publication/update time.
- For an intraday/current-month view, refresh according to the provider's documented update frequency and rate limits.
- Cache the prepared monthly result; do not scrape the external provider on every page view.
- Re-fetch/reconcile the current month so the average includes newly published daily records.
- Make sync jobs idempotent.
- Use bounded retries with exponential backoff for temporary provider errors.
- Add request timeouts and provider rate-limit handling.
- Record last successful sync time and last provider error.
- Never replace a valid stored record with an empty, null, or invalid response.
- A stale cached record may be shown only with a clear last-updated timestamp and must not be represented as a fresh live quote.

## 11. Security and compliance

- Keep all provider API keys in server-side environment variables or Supabase secrets.
- Never expose API keys in frontend JavaScript, network responses, source maps, or public repositories.
- Use Supabase Row Level Security. Public website users should have read-only access only to the prepared public rate data; they must not be able to insert/update/delete rates.
- Restrict write operations to trusted backend/service-role code.
- Check each provider's terms for commercial display, caching, historical storage, attribution, and redistribution before launch.
- Do not assume that a publicly viewable webpage grants permission to scrape or republish its data.
- Retain source attribution where required.
- Keep source timestamps and source scope visible/available for support and audit.

## 12. Validation and error handling

Validate each response before storing:

- Correct city and country where city-specific data is expected.
- Correct purity (22K/916) or explicitly supported 24K-to-22K conversion.
- Correct unit (per 10g); convert per-gram values by multiplying by 10.
- Correct currency (INR).
- Explicit GST inclusion/exclusion and normalisation to the chosen base-rate convention.
- Valid source date and timestamp.
- Positive numeric rate within a configurable sanity range.
- No duplicate records for the same provider/date/city/purity.
- No unexpected large day-to-day jump without a warning/review rule.

When a provider fails:
1. Try the next approved source according to the source priority.
2. Record the failure in logs.
3. If all approved sources fail, serve the last valid cached result only if it is clearly labelled with its original date and is acceptable under the freshness policy.
4. If no acceptable record exists, show `Rate unavailable` for that month.
5. Never display `₹0`, a guessed amount, or a copied rate from another month.

## 13. Frontend display requirements

- Preserve the current SARA page design, table layout, colours, typography, and responsive behaviour.
- Replace only the static/hardcoded `22K Rate / 10 gm` values with backend-driven values.
- Keep the rate formatted as Indian currency, e.g. `₹1,20,327`.
- Show the month label clearly.
- Add a small source note below the table, for example:
  - `Vadodara historical rate` when the month uses verified city data.
  - `India-wide historical reference (22K derived at 91.6%)` when fallback is used.
- Provide a small `Last updated` timestamp or source-details tooltip.
- Do not label national fallback values as Vadodara rates.
- For unavailable months, show `Rate unavailable` rather than a number.
- On mobile, preserve readable table scrolling/stacking without hiding the source qualification.

## 14. Acceptance criteria / test cases

- [ ] On the 1st of a month, API returns the previous 10 completed months.
- [ ] On the 2nd or later, API returns current month plus previous 9 months.
- [ ] Date-window calculations use Asia/Kolkata, including around UTC midnight.
- [ ] Monthly average uses all and only valid daily records from the selected source and month.
- [ ] Verified Vadodara daily historical records are used when available for a month.
- [ ] Otherwise, AIB India-wide daily historical records are used and labelled as national fallback.
- [ ] A current Vadodara live quote is never used to fabricate a historical monthly average.
- [ ] National fallback converts 24K to 22K using 0.916.
- [ ] Per-gram source values are correctly converted to per-10g.
- [ ] GST-inclusive source values are normalised only after the provider's tax basis is verified.
- [ ] No city-specific or third-party provider records are mixed into the AIB monthly average.
- [ ] Missing months are displayed as unavailable; no interpolation or invented rate.
- [ ] Gold grams use the 22K monthly average and the existing monthly savings amount.
- [ ] Total gold is marked incomplete if one or more monthly rates are unavailable.
- [ ] API credentials are not exposed to the browser.
- [ ] Repeated scheduled jobs do not create duplicate daily records.
- [ ] The existing SARA scheme benefit calculation remains unchanged.
- [ ] Source, rate timestamp, observed-day count, and calculation details can be audited.

## 15. Final approved implementation decision

For the SARA **Illustrative Gold Accumulation Example**, always use All India Bullion's **India-wide historical data** for the latest 10-month period.

- Do not search for or fetch Vadodara's live 22K rate.
- Do not call the Vadodara city-rate page.
- Do not integrate a separate Vadodara live-rate or city-history API.
- Fetch AIB's daily India-wide historical 24K/999 rates.
- Convert each daily 24K rate to 22K using `0.916`.
- Calculate the monthly average from the actual daily historical observations.
- Label the table/source note as **India-wide historical reference**.
- If AIB has no valid historical records for a month, show `Rate unavailable`; never guess or fabricate a rate.

This decision applies specifically to the 10-month accumulation example table. The objective is a consistent, transparent India-wide historical reference series for all 10 months, without any Vadodara live-rate lookup.
