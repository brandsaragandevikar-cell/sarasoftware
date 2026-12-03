# SARA Gold Jewellery Lifecycle

આ workflowમાં એક jewellery piece ખરીદીથી લઈને barcode, branch transfer, counter handover અને customer invoice સુધી trace થાય છે. Purchase Department અને Barcode Department બંને **MAIN – SARA GANDEVIKAR JEWELLERS – Gold Section** હેઠળ કામ કરે છે. ત્યાર પછી jewellery પસંદ કરેલી Branch Unitના Selling Counter પર જાય છે.

બધા મુખ્ય modules પૂર્ણ થયા પછી છેલ્લી phaseમાં **finalized cash sales** માટે 80% / 20%નું internal reporting view ઉમેરાશે. Eligibility Cashier પાસે નોંધાયેલી customer payment પરથી નક્કી થશે. Purchase અને stock movement હાલની રીતે પોસ્ટ થશે.

```text
MAIN – SARA GANDEVIKAR JEWELLERS – Gold Section
  Purchase Inward → Barcode Inward → Barcode Tagging → Barcode Outward
                                                              ↓
                                                         In Transit
                                                              ↓
Selected Branch Unit
  Selling Counter Inward → Selling Counter Outward → Cashier Invoice
                                                          ├─ Print / Reprint
                                                          └─ WhatsApp, ગ્રાહક માંગે ત્યારે
```

## 1. Purchase Department

- **Screen** `Purchase Inward`. Supplier, supplier bill number અને date, item/design, purity, pieces, gross weight, net gold weight અને લાગુ પડે ત્યાં stone weight, HUID અને purchase value દાખલ કરો. વજન gramમાં રાખો. Purchase cost ફક્ત અધિકૃત usersને દેખાય.
- **Post Purchase Inward**. System `Purchase Inward Voucher` નંબર આપે અને MAIN Purchase locationમાં stock ઉમેરે. દરેક piece માટે internal ID બનાવો અને purchase line સાથે link કરો. Barcode અને piece-level weights ઉપલબ્ધ થયા પછી એ જ recordમાં ઉમેરો.
- Voucherની detail screenમાંથી કેટલા pieces Barcode Departmentએ સ્વીકાર્યા અને કેટલા Purchaseમાં બાકી છે તે દેખાય. Barcode Inward એ જ purchase reference પરથી બનાવો જેથી stock બીજી વાર ઉમેરાય નહીં.

## 2. Barcode Department

| Screen / voucher | Staff શું કરે | Stock પર અસર |
| --- | --- | --- |
| **Barcode Inward** | Posted Purchase Inward પસંદ કરે, મળેલા pieces અને weight ચકાસે અને receipt પોસ્ટ કરે. | સ્વીકારેલા pieces MAIN Purchaseમાંથી MAIN Barcode locationમાં જાય. બાકીના Purchaseમાં રહે. |
| **Barcode Tagging** | દરેક physical pieceની વિગતો ચકાસે, unique barcode બનાવે અને label print કરે. | એ જ piece record સાથે barcode જોડાય. Tagging અને label reprintથી stock quantity બદલાતી નથી. |
| **Barcode Outward** | Destination Branch Unit અને Selling Counter પસંદ કરે, barcodes scan કરે અને dispatch પોસ્ટ કરે. Voucher/packing list print કરી શકાય. | Dispatch થયેલા pieces MAIN Barcodeમાંથી **In Transit** થાય. Transfer આપમેળે પસંદ કરેલી branchના Pending Inwardમાં દેખાય. |

એક purchaseમાંથી અલગ branch માટે અલગ Barcode Outward vouchers બની શકે. Barcode reprintમાં એ જ code વાપરો. Tagging વખતે receipt અને actual weight વચ્ચે mismatch મળે તો affected piece dispatch માટે block કરો અને કારણ નોંધો. Weight correction અધિકૃત user audit સાથે કરે. જો supplier line એકથી વધુ pieces માટે હોય, તો tagging પૂર્ણ કરતાં પહેલાં દરેક pieceનાં actual weights અને purchase lineના totalsનું reconciliation કરો.

## 3. Branch Selling Counter

Sales Executive login પછી પોતાની મંજૂર **Branch Unit** અને **Selling Counter** પસંદ કરે. ઉપલબ્ધ inward, stock અને billing handover એ selection પ્રમાણે દેખાય.

### Selling Counter Inward

1. Pending Inwardમાંથી MAINનો Barcode Outward voucher ખોલો.
2. મળેલા pieces scan કરો. Screen expected, received, pending અને mismatch lines બતાવે.
3. Inward પોસ્ટ થાય પછી સ્વીકારેલા pieces **Available at Counter** થાય. Voucher પર મૂળ transfer અને Barcode Outward નંબર દેખાય.
4. Partial receiptમાં accepted pieces જ counter stockમાં આવે. હજી ન મળેલા pieces **In Transit** રહે અને transfer pending દેખાય. Transferમાં સામેલ હોય તેવા barcodes જ સ્વીકારો અને દરેક barcode એક જ વાર ગણો. Missing, damaged અથવા weight mismatchવાળા pieces માટે discrepancy નોંધો અને supervisor resolution સુધી તેમને billing માટે block કરો. Damaged અથવા weight mismatchવાળો piece physically મળ્યો હોય તો તેને branch holdમાં record કરો, જેથી તેની location જાણી શકાય.

### Selling Counter Outward

1.	ગ્રાહક jewellery પસંદ કરે ત્યારે Sales Executive ઉપલબ્ધ pieces scan કરીને `Selling Counter Outward` પોસ્ટ કરે અને Cashier માટે billing reference બનાવે.
2.	Outward પોસ્ટ થતાં piecesનો status **Pending Billing** થાય અને તે બીજા billing referenceમાં પસંદ કરી શકાતા નથી. જો posting અને physical handover સાથે થાય, તો custody એ જ સમયે Cashier પાસે જાય. જો jewellery પછીથી મળે, તો Cashier મળેલા pieces scan કરીને receipt confirm કરે ત્યારે જ તેમની custody Cashier પાસે જાય. Cashier receipt confirm થયેલા piecesનું જ invoice બનાવી શકે.
3.	Partial cancellation થાય તો Cashier ગ્રાહક જે pieces ખરીદે છે એનું જ invoice બનાવે. બાકીના pieces માટે Cashier અથવા અધિકૃત staff return handover નોંધે. જો ગ્રાહક આખી ખરીદી રદ કરે, તો આ જ પ્રક્રિયા બધા pieces માટે લાગુ પડે.
4.	Counter પર physical return મળ્યા પછી Sales Executive receipt confirm કરે. ત્યાર પછી જ પાછા આવેલા pieces ફરી **Available at Counter** થાય. Invoice અને return receipt બંનેની piece-wise history મૂળ Outward Voucher સાથે જોડાયેલી રહે.


અહીં **Selling Counter Outward = Cashierને billing માટે handover** માન્યું છે. જો તમારી shopમાં એ જ voucher Branch Return કે Counter Transfer માટે પણ વપરાય છે, તો purpose પ્રમાણે destination અને receipt અલગ રાખો. Cashier handoverથી sale પૂર્ણ થતું નથી.

## 4. Cashier Sale અને Invoice

1. Cashier પોતાની Branch Unitની billing queueમાંથી Selling Counter Outward ખોલે. Items, rate, weight, making charges, discount, tax અને payment ચકાસે. Invoice screen પર configuration મુજબ જરૂરી customer details અને payment reference ભરે.
2. **Finalize Invoice** વખતે system ફરી item ownership અને status ચકાસે. Invoice number, invoice lines, દરેક paymentની method અને amount, અને piecesનો **Sold** status એક જ database transactionમાં save થાય. Invoiceમાં લાગુ કરેલા rate, charges, discount, tax અને weightsનો snapshot રાખો જેથી પછી rate master બદલાય તો જૂના invoice પર અસર ન પડે.
3. Finalized invoice પરથી **Print / Reprint** કરો. Printer failure થાય તો એ જ invoice ફરી print કરી શકાય.
4. ગ્રાહક WhatsApp માગે ત્યારે Cashier number confirm કરી **Send Invoice on WhatsApp** પસંદ કરે. Backend એ જ finalized invoiceની PDF existing WhatsApp API મારફતે મોકલે અને `Queued`, `Sent`, `Delivered` અથવા `Failed` status, provider reference અને failure reason record કરે. Confirmed failure પર એ જ invoice retry થાય. WhatsApp failureથી sale કે invoice બદલાતાં નથી.
5. Posted invoiceની correction અથવા sale return માટે supervisor-અધિકૃત reversal/return entryને મૂળ invoice સાથે link કરો. Physical item ચકાસીને stockમાં પાછું લેવાનો નિર્ણય અલગ record કરો. Billing configurationમાં invoice series, applicable tax, rounding અને reversal rules shopના approved setup પ્રમાણે રાખો.

## Voucher અને stockના નિયમો

| Record | From → To | અગાઉનો reference |
| --- | --- | --- |
| Purchase Inward | Supplier → MAIN Purchase | Supplier bill |
| Barcode Inward | MAIN Purchase → MAIN Barcode | Purchase Inward |
| Barcode Outward | MAIN Barcode → In Transit | Barcode item અને Purchase/Barcode Inward history |
| Selling Counter Inward | In Transit → Branch Selling Counter | Barcode Outward અને Transfer |
| Selling Counter Outward | Branch Selling Counter → Cashier Pending Billing | Selling Counter stock અને source Inward |
| Sales Invoice | Cashier Pending Billing → Sold | Selling Counter Outward |

- **એક piece, એક current location અને status.** Stock screenમાં MAIN Purchase, MAIN Barcode, In Transit, Counter Available, Pending Billing અને Discrepancy Hold અલગ દેખાય. Sold pieces live stockમાં ગણાતા નથી. Barcodeથી આખી movement અને voucher history ખોલી શકાય.
- Voucher `Draft` હોય ત્યારે stock બદલાતો નથી. `Posted` voucherના stock fields lock રાખો. Correction માટે original voucher સાથે linked reversal થાય. Downstream receipt, handover અથવા invoice હોય તો તે movement યોગ્ય ક્રમમાં reverse કરો.
- Transfer headerમાં source, destination અને status રાખો. Partial receiptની ગણતરી piece-wise receipt records પરથી કરો, જેથી દરેક barcode એક જ વાર સ્વીકારાય.
- Voucherમાં voucher number અને type, date/time, source/destination, linked reference, lines, pieces અને weight totals, created/posted by તથા correction reason રાખો. Stock ledgerમાં દરેક movement માટે piece, અગાઉની અને નવી location/status, voucher અને user રાખો.

## Project પ્રમાણે module ownership

| Project | જવાબદારી |
| --- | --- |
| **CMS** | Branch, counter, department, user access, supplier, item category/design, purity, voucher/invoice series, billing configuration અને stock/audit reports. |
| **Next.js Web** | Purchase Inward, Barcode Inward/Tagging/Outward, Branch Counter Inward/Outward, Cashier billing, print અને reprint. |
| **Mobile** | Assigned branch/counter માટે barcode scan, pending transfer receive અને counter handover. Webમાં વપરાતી એ જ backend operation વડે stock post કરો. |
| **Node.js Backend** | Role અને location checks, voucher posting, piece movement, invoice finalization, PDF access અને WhatsApp request handling. Web, CMS અને Mobile માટે સમાન business rules. |
| **Supabase** | Shared records for locations, user assignments, suppliers, purchase/voucher lines, jewellery pieces, transfers, stock movements, invoices/payments, audit events અને WhatsApp attempts. Exposed tables પર RLS વડે role અને location પ્રમાણે row access આપો. [Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security) |
| **WhatsApp API** | Customer-requested invoice delivery અને provider response/status callbacks. WhatsApp job ફક્ત finalized invoiceથી શરૂ થાય. |

Backend voucher post, transfer receipt, counter handover અને invoice finalize સમયે સંબંધિત piece recordsને database transactionમાં lock અને recheck કરે. Barcode પર uniqueness રાખો. Double-click અથવા network retry આવે ત્યારે request key વડે પહેલાનું પરિણામ આપો, જેથી બીજો voucher, invoice કે stock movement ન બને. Roles location assignmentથી લાગુ પડે. Purchase Operator અને Barcode Operator માટે MAINની સંબંધિત location, Sales Executive માટે assigned counter અને Cashier માટે પોતાની branchની billing queue. Supervisorને મંજૂર corrections અને reconciliation reports આપો.

## Development અને acceptance checks

1. **Masters અને stock ledger** → Branch, Department, Counter, role assignments અને piece history. Unauthorized Branch Unit select અથવા API access reject થાય.
2. **Purchase અને Barcode** → 10 piecesનો Purchase Inward પોસ્ટ કરો. Barcode Department 8 સ્વીકારે તો 2 Purchaseમાં અને 8 Barcode locationમાં દેખાય. એ જ label reprint કરતાં stock અને barcode સમાન રહે.
3. **Dispatch અને Branch Inward** → 5 pieces Branch A મોકલો. Branch A 4 સ્વીકારે તો 4 counter stock, 1 In Transit અને 3 MAIN Barcodeમાં રહે. Branch B receipt અને duplicate scan reject થાય.
4. **Counter અને Cashier** → એક piece Counter Outward પછી Pending Billing થાય. બે Cashier એક જ piece finalize કરવા પ્રયત્ન કરે તો એક જ invoice સફળ થાય. રદ થયેલા handoverમાં physical return confirm થયા પછી જ piece ઉપલબ્ધ થાય.
5. **Invoice અને WhatsApp** → Invoice finalize થયા પછી PDF અને reprintમાં એ જ number અને values આવે. ગ્રાહક WhatsApp ન માંગે તો send job ન બને. Failure અને retry પછી stock, invoice number અને payment record સમાન રહે.

## Future phase — Cash Sale Lifecycle Reporting

Purchase, Barcode, Branch Selling Counter, Cashier Invoice અને WhatsApp delivery modules પૂર્ણ થયા પછી આ module પર કામ શરૂ કરવું. Jewellery ખરીદતી કે dispatch કરતી વખતે customer આગળ જઈને કઈ રીતે ચૂકવશે એ ખબર હોતી નથી. તેથી report માટે classification **finalized sale અને સંપૂર્ણ ચુકવણી નોંધાયા પછી** કરવું.

| Customer Sale | Future reportમાં શું થશે |
| --- | --- |
| Finalized invoice અને customerની સંપૂર્ણ ચુકવણી **100% cash**માં (zero Gold SIP scheme redemption) | પસંદ કરેલા reporting periodની eligible cash salesમાં સામેલ થશે. Default ratio 80% / 20% રહેશે. |
| **Card**, **online**, **Gold SIP redemption (+ cash)** અથવા **mixed Cash + Card/UPI/online payment** | હાલની પ્રક્રિયા પ્રમાણે ચાલશે, regular sales/payment reportsમાં ઉપલબ્ધ રહેશે અને 80% / 20% cash sale classificationથી બહાર રહેશે. |
| Draft invoice અથવા ચુકવણી બાકી | Finalization અને સંપૂર્ણ ચુકવણી સુધી cash sale classification બાકી રહેશે. |

1. **એક વાર classification કરો.** Reportમાં 80% અને 20%ના બંને groups જુઓ. Future configurationમાં percentage બદલી શકાય અને જૂના reports માટે વપરાયેલ ratio સાચવો. Report ચલાવતાં પહેલાં percentage invoice count, sold net gold weight કે invoice valueમાંથી કયા આધાર પર ગણવી તે નક્કી કરો. Whole invoices કે piecesના કારણે ચોક્કસ ratio શક્ય ન હોય ત્યારે actual ratio દર્શાવો.
2. **Saleમાંથી purchase સુધી trace કરો.** Invoice line અને piece ID/barcode પરથી Selling Counter Outward, Counter Inward, Barcode Outward/Inward અને મૂળ Purchase Inwardની linked lines બતાવો. એક જ Purchase Voucherમાં cash sale અને card sale બંનેના pieces હોઈ શકે. Reportમાં સંબંધિત piece અથવા lineની history બતાવો અને shared voucherનું આખું record જાળવો.
3. **Internal reportમાં group filter આપો.** અગાઉના `Book Stock` અને `Stock Void` નામો ઉપયોગમાં લેવાય તો તે આ reportના group labels ગણાશે. Original purchase vouchers, barcode records, branch movements, invoices અને payment entries સંપૂર્ણ રીતે official stock, billing અને audit recordsમાં ઉપલબ્ધ રહેશે. Actual cancellation, return અથવા correction માટે મૂળ record સાથે linked reversal વાપરો.
4. **Acceptance checks.** એક જ Purchase Voucherના બે piecesમાંથી એક cashથી અને બીજું cardથી વેચાય ત્યારે cash sale reportમાં cashવાળા pieceની lifecycle જ આવે. સંપૂર્ણ reportમાં બંને ઉપલબ્ધ રહે. Ratio અથવા filter બદલવાથી stock balance, invoice, payment અને voucher totals સમાન રહે.

નવું module અથવા functionality બનાવતી વખતે આ section જુઓ. Purchase, Barcode, Branch અને Billing વચ્ચે piece ID અને source voucher references જાળવો. Customerની actual payment method Cashier invoiceના payment recordsમાં રાખો. આ માટે project-level reminder `AGENTS.md`માં છે.

## Shopની પુષ્ટિ માટેના મુદ્દા

- આ workflow purchaseમાં **તૈયાર jewellery** આવે છે એમ માને છે. જો raw gold ખરીદીને jewellery manufacture કરાવો છો, તો Barcode Inward પહેલાં manufacturing/job-work અને finished-goods receiptનો flow જોઈએ.
- Selling Counter Outwardનું default purpose cashier handover છે. જો shopમાં counter-to-counter transfer, branch return અથવા damaged stock return માટે પણ આ voucher વપરાય, તો actual destinations અને sign-off role નક્કી કરો.
- Billing માટે દરેક branchની invoice series અને approved rate, making charge, discount, rounding, tax, payment અને correction rules configurationમાં દાખલ કરો.
