# SaraApp - Project Summary, Architecture & Future Roadmap

> **તારીખ:** ૨૨ નવેમ્બર, ૨૦૨૬  
> **પ્રોજેક્ટ:** SaraApp Ecosystem (Backend, CMS, Mobile App, Website & RBAC)

---

## ૧. સમગ્ર પ્રોજેક્ટની વિગતવાર Summary (Current Ecosystem)

SaraApp એક સંપૂર્ણ **Decoupled (Headless) Multi-Platform Architecture** પર આધારિત છે. તમામ ડેટા એક સેન્ટ્રલાઇઝ્ડ PostgreSQL ડેટાબેઝમાં સંગ્રહિત થાય છે અને NestJS Backend દ્વારા CMS, Mobile App તેમજ Website સાથે કનેક્ટ થાય છે.

```
                      ┌──────────────────────────────────────────────┐
                      │       PostgreSQL Database (Prisma ORM)       │
                      └──────────────────────┬───────────────────────┘
                                             │
                                             ▼
                      ┌──────────────────────────────────────────────┐
                      │          Backend (NestJS v12 + API)          │
                      │  - Dynamic Pricing Engine                    │
                      │  - Product & Inventory Management            │
                      │  - Bulk Excel/Zip Importer                   │
                      │  - Category Recommendation Engine            │
                      │  - Unified Auth & RBAC (Staff + Customer)    │
                      └──────┬────────────────┬───────────────┬──────┘
                             │                │               │
                             ▼                ▼               ▼
                       ┌───────────┐    ┌───────────┐   flex-1 px-4 py-6 space-y-1.5 overflow-y-auto
                       │ CMS Admin │    │ Mobile App│   │ Website (Web) │
                       │ (React 19)│    │(Expo / RN)│   │ (React / Vite)│
                       │ Port 5173 │    │ Port 8081 │   │  Port 5174    │
                       └───────────┘    └───────────┘   └───────────────┘
```

---

### A. Backend (`backend/`)
* **ટેકનોલોજી:** NestJS v12, TypeScript, Prisma ORM v5, PostgreSQL, Swagger Docs (`/api/docs`).
* **મુખ્ય મોડ્યુલ્સ:**
  1. **Dynamic Pricing Engine:** રોજેરોજના ગોલ્ડ, સિલ્વર અને ડાયમંડ રેટ મુજબ દરેક દાગીનાની લાઈવ કિંમત (Weight, Purity, Making Charges વગેરે ગણીને) રીયલ-ટાઇમમાં કેલ્ક્યુલેટ કરે છે.
  2. **Bulk Product Importer:** એક્સેલ શીટ (`.xlsx`, `.csv`) અને પ્રોડક્ટ ફોટાવાળી `.zip` ફાઇલ અપલોડ કરીને સેંકડો પ્રોડક્ટ્સ એકસાથે પ્રોસેસ કરે છે (`adm-zip`, `sharp`, `xlsx`).
  3. **Category Recommendation Engine:** એક કેટેગરી (દા.ત. Bangles) જોતી વખતે બીજી કઈ કેટેગરી (દા.ત. Rings) ના પ્રોડક્ટ્સ સજેસ્ટ કરવા તેના નિયમો અને ક્રમ નક્કી કરે છે.
  4. **Metal Rates Management:** ૨૪K, ૨૨K, ૧૮K સોનું અને ચાંદીના રેટ્સ સ્ટોર કરવા અને ઐતિહાસિક ફેરફાર (Price History) ટ્રેક કરવા.
  5. **Branch & Inventory Management:** કઈ બ્રાન્ચમાં કઈ પ્રોડક્ટ ઉપલબ્ધ છે તેનું સ્ટોક મેનેજમેન્ટ.
  6. **Unified RBAC:** `Role` enum (Super Admin, Admin, Manager, Sales Executive, Cashier, Customer) માટે ગાર્ડ્સ અને પરવાનગીઓ.

---

### B. CMS Admin Panel (`cms/`)
* **ટેકનોલોજી:** React 19, Vite, Tailwind CSS v4, TanStack Query v5, TanStack Table v8, Zustand.
* **લોકલ URL:** `http://localhost:5173/`
* **મુખ્ય ફીચર્સ:**
  1. **Live Metal Rates:** લાઈવ સોના અને ચાંદીના ભાવો અપડેટ કરવા.
  2. **Product Catalog Manager:** પ્રોડક્ટ લિસ્ટિંગ, સર્ચ, ફિલ્ટર, નવો દાગીનો ઉમેરવો/સુધારવો અને એક્સેલ દ્વારા બલ્ક અપલોડ.
  3. **Categories & Collections:** રોયલ કલેક્શન અને કેટેગરીનું સંચાલન.
  4. **Recommendations Configurator:** કઈ કેટેગરી સાથે કઈ બીજી કેટેગરી પ્રાથમિકતામાં દેખાવી જોઈએ તેની અગ્રતા સેટિંગ.
  5. **Store Branches:** સ્ટોર લોકેશન્સ અને સરનામાં મેનેજ કરવા.

---

### C. Website Project (`website/`) - *Next.js 15 App Router (SSR & Advanced SEO)*
* **ટેકનોલોજી:** **Next.js 15 (App Router)**, **React 19**, **Tailwind CSS v4 (PostCSS)**, **TypeScript**, **Lucide Icons**.
* **લોકલ URL:** `http://localhost:5174/`
* **સ્ટેટસ:** **Coming Soon Page (SSR + Static Optimization)**
* **મુખ્ય ફીચર્સ & SEO આર્કિટેક્ચર:**
  1. **Server-Side Rendering (SSR) & Static Generation (SSG):** સર્ચ એન્જિન ક્રોલર્સ (Googlebot) માટે સર્વર પરથી જ સંપૂર્ણ HTML રેન્ડર થાય છે.
  2. **Next.js Metadata API:** OpenGraph Cards, Twitter Summary Cards, Canonical URLs, અને Meta Robots કન્ફિગરેશન.
  3. **JSON-LD Schema Markup:** Google Rich Snippets માટે સ્થાનિક જ્વેલરી સ્ટોર (JewelryStore) સ્કીમા સ્ટ્રક્ચર્ડ ડેટા એમ્બેડ કરેલ છે.
  4. **Royal Heritage Branding:** SARA બ્રાન્ડિંગ, રોયલ ગોલ્ડ થીમ અને એમ્બિયન્ટ લાઇટિંગ સાથે પ્રીમિયમ લુક.
  5. **Live Bullion Rates Bar:** ૨૪K, ૨૨K, ૧૮K ગોલ્ડ અને ૯૯૯ સિલ્વરના આજના લાઈવ રેટ્સનું ડિસ્પ્લે.
  6. **Interactive Client Component (`NotifyForm`):** ક્લાયન્ટ-સાઇડ ઈન્ટરેક્ટિવ ફોર્મ જેથી યુઝર ઈમેઈલ/મોબાઈલ દ્વારા VIP Launch Invite મેળવી શકે.
  7. **Showroom Connect:** વડોદરા અલકાપુરી ફ્લેગશિપ શોરૂમ લોકેશન, ફોન, ઈમેઈલ અને કનેક્ટ લિંક્સ.

---

### D. Mobile App (`mobile/`)
* **ટેકનોલોજી:** React Native (v0.86), Expo (v57), Expo Router, TanStack Query, Zustand, Reanimated.
* **મુખ્ય ફીચર્સ:**
  1. **Royal Jewelry UI:** ગોલ્ડ અને રોયલ થીમ આધારિત હોમ સ્ક્રીન, પ્રમોશનલ બેનર્સ, કેટેગરી ગ્રીડ.
  2. **Live Rates Ticker Banner:** બેકએન્ડમાંથી આવતા લાઈવ સોના-ચાંદીના ભાવો હોમપેજ પર રનિંગ ટિકર સ્વરૂપે દર્શાવવા.
  3. **Smart Product Feed:** "You May Also Like" સ્માર્ટ રેકમેન્ડેશન અને ડીટેઇલ પ્રોડક્ટ પેજ.
  4. **Investment Schemes:** ડિજિ-ગોલ્ડ (Digi-Gold), ગોલ્ડ SIP, સુવર્ણ સમૃદ્ધિ, સુવર્ણ વૃદ્ધિ અને ગોલ્ડ રેટ બુકિંગ સ્કીમ્સ માટેના સ્ક્રીન્સ.
  5. **Role-Aware State:** `useAuthStore` માં `CUSTOMER`, `MANAGER`, `SALES_EXECUTIVE`, `CASHIER`, `ADMIN` ની ભૂમિકાઓ માટે સપોર્ટ.

---

## ૨. Mobile App: Role-Based Access Control (RBAC) & Customer Login

મોબાઈલ એપમાં ગ્રાહકો (Customers) અને સ્ટાફ સભ્યો (Managers, Sales Executives, Cashiers, Admins) બંને પોતાની જરૂરિયાત મુજબ અલગ અલગ ફીચર્સ અને ડેશબોર્ડ જોઈ શકે તે માટેનું આર્કિટેક્ચર નીચે મુજબ છે:

### A. રોલ આધારિત વપરાશકર્તા વિભાગો (User Roles & Permissions)

| Role | પ્રાથમિક યુઝર્સ | મુખ્ય કાર્યો અને પરવાનગીઓ (Permissions) |
| :--- | :--- | :--- |
| **`CUSTOMER`** | ગ્રાહકો / ક્લાયન્ટ્સ | કેટેલોગ જોવો, લાઈવ રેટ્સ, મનપસંદ દાગીના (Favourites), ગોલ્ડ સ્કીમ્સમાં રોકાણ, ડિજિટલ બિલ/પાસબુક અને ઓર્ડર હિસ્ટ્રી. |
| **`SALES_EXECUTIVE`** | સેલ્સ સ્ટાફ (Floor) | ગ્રાહકને ડિજિટલ કેટેલોગ બતાવવો, કસ્ટમ ક્વોટેશન બનાવવું (Live Gold Rate + Making Charges Calculation), ટેગ લૂઝ સ્ટોક ચેક કરવો. |
| **`CASHIER`** | બિલિંગ / કાઉન્ટર | ઇન્વોઇસ સર્ચ કરવું, પેમેન્ટ રસીદ (Receipts) બનાવવી, સ્કીમના હપ્તા કલેક્શન (EMI Collection), એડવાન્સ બુકિંગ કન્ફર્મેશન. |
| **`MANAGER`** | સ્ટોર / બ્રાન્ચ મેનેજર | સ્ટોરનું દૈનિક વેચાણ ડેશબોર્ડ, સ્ટાફની પ્રવૃત્તિઓ, સ્પેશિયલ ડિસ્કાઉન્ટ અપ્રૂવલ, બ્રાન્ચ સ્ટોક ટ્રાન્સફર અને ઓવરવ્યૂ. |
| **`ADMIN` / `SUPER_ADMIN`** | માલિકો / ટોપ મેનેજમેન્ટ | સમગ્ર સિસ્ટમનો ફૂલ એક્સેસ: તમામ બ્રાન્ચોનો રિપોર્ટ, લાઈવ રેટ્સ ચેન્જ, પ્રોડક્ટ્સ અપલોડ/એડિટ, સ્ટાફ એકાઉન્ટ મેનેજમેન્ટ. |

---

### B. ઓથેન્ટિકેશન ફ્લો (Dual Login Architecture)

મોબાઈલ એપમાં બે મુખ્ય લોગિન મોડ રહેશે:

```
                          ┌───────────────────────────┐
                          │    SARA Mobile Welcome    │
                          └─────────────┬─────────────┘
                                        │
                    ┌───────────────────┴───────────────────┐
                    ▼                                       ▼
        ┌───────────────────────┐               ┌───────────────────────┐
        │     Customer Mode     │               │   Staff / Team Mode   │
        └───────────┬───────────┘               └───────────┬───────────┘
                    │                                       │
     1. Mobile Number દાખલ કરો                1. Staff ID / Official Mobile
     2. 6-Digit SMS OTP Verify               2. Password અથવા Staff MPIN
     3. 4-Digit MPIN સેટ કરો                 3. Role Detection (RBAC Guard)
     4. Biometric (Fingerprint/FaceID)                      │
                    │                                       ▼
                    ▼                          ┌─────────────────────────┐
         ┌─────────────────────┐               │ • Manager View          │
         │ Customer Home UI    │               │ • Sales Executive View  │
         │ - Live Rates        │               │ • Cashier Billing View  │
         │ - Gold Schemes      │               │ • Admin Master View     │
         │ - Favourites        │               └─────────────────────────┘
         └─────────────────────┘
```

#### ૧. Customer Experience (ગ્રાહક વપરાશકર્તા):
* **First Time:** Mobile Number ➔ SMS OTP ➔ 4-Digit MPIN ➔ Biometric Enable.
* **Daily Use:** એપ ઓપન થતાં જ **Fingerprint / FaceID** પ્રોમ્પ્ટ ➔ જો ના હોય તો **4-Digit PIN** ➔ સીધા કેટેલોગમાં પ્રવેશ.

#### ૨. Staff Experience (સેલ્સ, કેશિયર, મેનેજર):
* લોગિન સ્ક્રીન પર નીચે *"Staff Login"* નો વિકલ્પ.
* સ્ટાફ મોબાઈલ નંબર / આઈડી અને સિક્યોર પાસવર્ડથી લોગિન થાય.
* સિસ્ટમ યુઝરનો `role` ડિટેક્ટ કરીને નીચે પ્રમાણે કસ્ટમ ટૂલબાર કે મોડ દર્શાવશે:
  * **Sales Executive:** "Customer Assisted Selling Mode" જેમાં કિંમતનું બ્રેકઅપ અને ઇન્સ્ટન્ટ ક્વોટેશન પીડીએફ બનાવી શકાય.
  * **Cashier:** "Quick Counter POS" જેમાં QR કોડ પેમેન્ટ અને હપ્તા સ્વીકારવાની સ્ક્રીન મળશે.
  * **Manager:** "Store Performance Dashboard" જેમાં આજના કુલ સેલ્સ, ફૂટફોલ અને રેટ બુકિંગનું લાઈવ સ્ટેટસ દેખાશે.

---

### C. ડેટાબેઝ સ્કીમા મોડેલિંગ (`backend/prisma/schema.prisma`)

```prisma
enum Role {
  SUPER_ADMIN
  ADMIN
  MANAGER
  SALES_EXECUTIVE
  CASHIER
  PRODUCT_MANAGER
  PRICE_MANAGER
  VIEWER
  CUSTOMER
}

model Customer {
  id                String        @id @default(uuid())
  phone             String        @unique
  full_name         String?
  email             String?
  pin_hash          String?       // bcrypt વડે હેશ કરેલો 4-digit MPIN
  is_phone_verified Boolean       @default(false)
  biometric_enabled Boolean       @default(false)
  membership_tier   String        @default("SARA Privilege Member")
  status            Status        @default(ACTIVE)
  created_at        DateTime      @default(now())
  updated_at        DateTime      @updatedAt

  otps              CustomerOtp[]
}

model CustomerOtp {
  id          String   @id @default(uuid())
  customer_id String
  customer    Customer @relation(fields: [customer_id], references: [id], onDelete: Cascade)
  otp_hash    String
  expires_at  DateTime
  is_used     Boolean  @default(false)
  attempts    Int      @default(0)
  created_at  DateTime @default(now())
}
```

---

## ૩. પ્રોજેક્ટ રન કરવાની ગાઇડ (How to Run Everything)

| Service | Folder | Command | Local URL |
| :--- | :--- | :--- | :--- |
| **Backend API** | `backend/` | `npm run start` | `http://localhost:3000/api/docs` |
| **Prisma Studio** | `backend/` | `npx prisma studio` | `http://localhost:5555/` |
| **CMS Panel** | `cms/` | `npm run dev` | `http://localhost:5173/` |
| **Website (Coming Soon)** | `website/` | `npm run dev` | `http://localhost:5174/` |
| **Mobile App** | `mobile/` | `npx expo start` | `exp://localhost:8081` |

---

## ૪. અમલીકરણ રોડમેપ (Step-by-Step Action Roadmap)

1. **Step 1: Website Project Setup (પૂર્ણ ✅)**
   * `website/` ફોલ્ડર તૈયાર કરીને લક્ઝરી રોયલ જ્વેલરી થીમ સાથેનું "Coming Soon" પેજ બનાવી દીધું છે.

2. **Step 2: RBAC Schema & Auth Store Setup (પૂર્ણ ✅)**
   * `schema.prisma` માં `Role` enum (Manager, Sales Executive, Cashier, Customer) તેમજ `Customer` અને `CustomerOtp` મોડેલ્સ ઉમેર્યા છે.
   * `mobile/src/store/useAuthStore.ts` માં RBAC ટાઇપ્સ, રોલ ચેકર્સ (`isStaff()`, `hasRole()`) ઉમેર્યા છે.

3. **Step 3: Backend Customer & Staff Auth APIs**
   * Customer OTP generation, PIN verification, અને Staff role-based JWT login endpoints ઉમેરવા.

4. **Step 4: Mobile App Onboarding & Staff Views**
   * Phone Login -> OTP Verify -> 4-Digit MPIN Pad -> Biometric Integration (`expo-local-authentication`, `expo-secure-store`).
   * Manager, Sales, Cashier સ્ટાફ માટે રોલ મુજબ ડેડિકેટેડ મોડ્સ.
