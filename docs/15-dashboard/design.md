# Dashboard: the business at one look

Date: 31 December 2026. Status: **approved on 31 December 2026 and built.** Not live. What was built and checked: `result.md`.

A picture with sample numbers: `dashboard-light.png` in this folder.

## 1. What you asked for

1. The Dashboard of the CMS looks like the picture you sent.
2. The cards "Gold rate trend" and "Products by category" stay exactly as they are.
3. Colours and fonts are those of our own theme, and the parts fit how the CMS works today.
4. Gold Booking is shown as "Coming soon", without numbers, because bookings are not saved anywhere yet.

**It has failed if** a number on the Dashboard is made up or cannot be explained from the bills, if somebody sees sales of
a branch that is not theirs, or if one of the two kept charts looks different.

## 2. The page, from top to bottom

| Row | Parts |
|---|---|
| Top | "Sara Gandevikar Jewellery Overview", who is signed in, period, the button of the role as today (for Super Admin "Manage Users & Staff"), Switch Role |
| 1 | Total Sales, Total Orders, Total Customers, Avg. Order Value |
| 2 | Sales Overview (1M, 3M, 6M, 1Y), Product Category Sales, Recent Customers |
| 3 | Gold rate trend, Products by category: **not changed** |
| 4 | Inventory Status, Top Selling Products, Gold Booking (Coming soon), Gold SIP Scheme |
| 5 | Quick Actions, Business Insights, Alerts & Notifications |
| 6 | Products in the business, and the box with the role and its access: as today |

On a tablet the cards stand in two columns, on a phone in one. Light and dark mode both work.

## 3. Who sees what

| Role | Sees |
|---|---|
| Super Admin, Admin | Everything, all branches |
| Supervisor | All branches, without Gold SIP: the server refuses those figures to a Supervisor today |
| Branch Manager | Only the assigned branches |
| All other roles | The Dashboard of today with the new title and the quick actions they may use. No sales figures |

- The server decides this, not only the screen.
- For the first four roles the new cards of row 1 take the place of Active Products, Live Bullion Rates and Store Branches.
- "View All" and the quick actions appear only when the person can open that page.
- The two kept charts appear for the same roles as today.

## 4. What each number means

**Period:** last 7, 30 or 90 days, or 12 months; 30 at the start. It includes today and uses Indian time. It counts for row 1,
Product Category Sales, Top Selling Products and Business Insights. Sales Overview has its own buttons. Stock, Gold SIP and
the kept charts do not follow the period.

| Part | Rule |
|---|---|
| A sale | A finished bill, by the bill date. Pending, cancelled and returned bills do not count |
| Total Sales | Value of the jewellery with GST, **including the part paid with Gold SIP**. The bill saves only what is left to pay, so that part is added back |
| Total Orders | Number of sales |
| Avg. Order Value | Total Sales divided by Total Orders |
| Total Customers | All registered customers. For a Branch Manager: those with a bill, a scheme or their preferred branch there |
| Change in % | Against the same number of days just before. For customers: the growth in the period. No sales before: "No earlier sales" and no % |
| Sales Overview | 1M by day, 3M by week, 6M and 1Y by month. A day without a sale is 0 |
| Product Category Sales | By item on the bill. Diamond: the item has diamond weight. Otherwise Gold, Silver or Other by its metal |
| Recent Customers | The last 4 customers with a sale: name, amount of that bill, when. Initials in a circle; no phone numbers |
| Top Selling Products | The 3 products with the highest sales, with photo and change in % |
| Inventory Status | Products with a barcoded piece. 2 or more pieces unsold: in stock. 1: low. 0: out of stock. Products without a barcoded piece are not counted, and the card says so |
| Gold SIP Scheme | Active SIPs, and what their customers have paid in so far |
| Business Insights | Up to 3 facts: sales up or down, the type with the largest share, the category that grew most. A fact without data is left out. No forecasts |
| Alerts & Notifications | Last 7 days, newest first: last piece of a product left, new customer, payment received, bill waiting for the cashier, new website enquiry. 5 are shown; "View All" opens up to 20 in the same card. A click opens the page it is about |

The total on the Bills page also counts pending and returned bills and leaves out the Gold SIP part, so it can differ.

## 5. Quick actions

New Sale opens the window for a new bill, Add Customer the window for a new customer, Add Product the page for new products.

## 6. Colours and fonts

- Font: Inter, in the sizes of the other CMS pages. Every colour is a name of `saraappcms/src/index.css`.
- Row 1: gold, blue, purple and green, very light, as in your picture.
- Product Category Sales needs two new chart colours: `#0891b2` and `#be185d` in light mode, `#0891a2` and `#db2777` in dark mode.
  Checked for contrast and for colour-blind people. Gold is always gold, also when the period changes.
- Signs instead of the pictures of gold bars and the piggy bank; they work in light and dark mode.
- Every chart has its numbers written beside it and can be read by a screen reader.

## 7. When something goes wrong

- While loading, grey boxes stand in the places of the cards.
- If the sales figures do not load, one message with "Try again" stands in their place. The kept charts still work.
- No bills yet: the cards show 0 and the charts say "No sales in this period".

## 8. Approaches

- **One new read-only request on the server that adds everything up (chosen).** Quick with many bills, the branch limits are in
  one place, and no customer details beyond the 4 names reach the browser.
- Adding up in the browser from the lists that exist: no work on the server, but it downloads every bill each time.
- Extending the store dashboard of the mobile app: it is used by the app today, and a change could break it.

## 9. What does not change

Prices, bills, stock, the database, the website, the mobile app and the WhatsApp app. The new request only reads.

**Not in this work:** saving gold bookings, setting a low-stock limit for each product, forecasts, a page for alerts.

## 10. How it is checked

- Server: tests for each rule of section 4 and for the branch limits of each role.
- CMS: the browser tests of the two kept charts must pass without a change to those tests, plus new tests for the Dashboard of
  a Super Admin, a Branch Manager and a Cashier, in light and dark mode, wide and on a phone.
- The server goes live before the CMS, because the new Dashboard needs the new request.
