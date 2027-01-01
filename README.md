# FASTFAST

Same-day delivery marketplace for food, appliances, furniture, market goods and courier jobs in Nigeria. The customer site and the vendor, rider and admin tools run on one Node.js server with a SQLite database.

## What is real now

- **Vendor accounts:** sign up, claim a store from the catalog, wait for admin approval, log in, see paid orders for the store, mark orders preparing and ready for pickup, and see a ledger of the 82% item share.
- **Rider accounts:** sign up with a city, bike number and payout bank account, log in, see ready jobs in their city, accept a job, mark pickup, start delivery, and complete it with the customer's 4-digit delivery code. They see the 85% delivery share.
- **Admin console:** approve or reject pending vendors, see orders, revenue and the share ledger, and send Paystack payouts for available vendor and rider shares.
- **Customer orders:** saved on the server, not in the browser. Customers get an order link, a live status timeline and a delivery code. Payment is either Paystack online payment or cash on delivery.
- **Money rules:** item sales split 82% producer / 4% creator / 14% FASTFAST; delivery fees split 85% transporter / 15% FASTFAST. The server recalculates every price and share when an order is created.
- **Soap section:** DSV Soap (`08146213519`) is open now. DSV liquid soap comes in 1 L, 5 L and 10 L sizes, and customers set how many they need in the basket. The store also sells the Krispy Creamy Seasoned Sharwama for ₦3,500.
- **Customer accounts:** customers can sign up, log in, see their orders and log out. Password reset sends a one-time link by email when `RESEND_API_KEY` is set.
- **Live rider map:** a rider can share their live location from an active job. The customer sees the rider on an OpenStreetMap map on the order page.
- **DP Accessories:** a store with perfumes, bras, pillow sheets, boxers, suitcases, towels, clothing, football boots and creams.
- **Services:** customers send requests for barber shops, ladies hair salons, nail salons, car wash, mechanics and grocery errands. Barbers, salons, car wash vendors and mechanics create a provider account, log in and accept requests. Riders see grocery errand requests in their city. Customers can also call listed providers directly. FASTFAST does not take payment for service requests.
- **Young clothing brands:** young brand owners apply for a spot, create a brand account, upload clothing and accessories with clear pictures, and wait for admin review before items go live. Buyers send an order request, the brand accepts and calls the buyer, and the buyer pays the brand directly. The brand keeps 90% of every sale and FASTFAST takes a 10% service fee when the order is completed. Admin marks the fee paid.
- **Party venues:** building owners create an account, upload government ID, proof of ownership or lease, and business proof. Admin verifies the owner before venue listings go live. Users search halls, gardens and rooftops, then write what they want to use the venue for, the date and the guest count. The owner accepts or declines in their dashboard. Users pay owners directly.
- **Baby toys and essentials:** a dedicated `/baby` shop section with baby toys, clothes, feeding items, diapers, bath care and bedding. Items use the normal FASTFAST basket, delivery and payment flow.
- **Real estate:** real estate agents create an account and advertise houses and land. Each listing costs a ₦150,000 service fee. After admin confirms the fee, the agent is taken to a secure upload page to add pictures, proof of ownership, a government ID and proof of real estate business. FASTFAST admin reviews the files before the listing goes live. When a property sells, FASTFAST takes a 1% success fee from the sale price. Buyers must log in and verify their identity with a government ID before they can see agent contact details. FASTFAST does not take payment for property sales.
- **Paystack:** checkout initialization, callbacks, signed webhooks, bank list, transfer recipients, payouts and payout status refresh. Online payments and payouts stay off until `PAYSTACK_SECRET_KEY` is set.

## What is not included yet

- Vendors cannot add, edit or delete products from the dashboard yet. Vendor accounts claim a store in the catalog (`src/data.ts` → `server/catalog.json`), and orders use the catalog price. Product management is the next feature to add.
- Refunds and dispute handling are not built.
- Personal shopper requests still save on the customer's device only.
- Paystack online payments and payouts must be tested with your own Paystack test keys, then live keys. The code passed a full local mock Paystack test, but no real Paystack account was connected in this environment.

## Run locally

Needs Node.js 22.5 or newer. Node 24 is fine.

```bash
npm install
npm run api     # API on http://localhost:8787
npm run dev     # Website on http://localhost:3000, proxies /api to the API
```

Open http://localhost:3000. The API and website must run in two terminals for local development. The database file is created at `data/fastfast.db`.

For a single production-style server:

```bash
npm run build
NODE_ENV=production SERVE_STATIC=1 APP_URL=http://localhost:3000 npm start
```

This serves the built site and the API on port 3000 (or `PORT`).

### Local test accounts

Created only when the database is empty and `SEED_DEMO_ACCOUNTS` is not `false`.

| Role | Email | Password |
| --- | --- | --- |
| Vendor (Mama Cass) | vendor@fastfast.ng | FastFastVendor2026! |
| Rider (Lagos) | rider@fastfast.ng | FastFastRider2026! |
| Admin | admin@fastfast.ng | FastFastAdmin2026! (or `ADMIN_PASSWORD`) |

Change these or set `SEED_DEMO_ACCOUNTS=false` before going live. On a live server without `ADMIN_PASSWORD`, the server prints a generated admin password to the log once.

## Environment variables

Copy `.env.example` to `.env` for local runs. Never commit `.env`.

| Variable | What it does |
| --- | --- |
| `PAYSTACK_SECRET_KEY` | Paystack secret key (`sk_test_...` or `sk_live_...`). Needed for online payments and payouts. |
| `APP_URL` | Public URL of the site, e.g. `https://fastfast.onrender.com`. Paystack callbacks and redirects use it. On Render, the server uses `RENDER_EXTERNAL_URL` automatically. Set `APP_URL` only for a custom domain. |
| `PORT` | API or site port. Default `8787` for the API, or `3000` when serving the built site. |
| `DATA_DIR` | Folder for the SQLite database. Default `./data`. |
| `NODE_ENV` | Set `production` on a live server. |
| `SERVE_STATIC` | Set `1` to serve `dist/` from the API server. |
| `ADMIN_EMAIL` | Admin login email. Default `admin@fastfast.ng`. |
| `ADMIN_PASSWORD` | Admin password. Set this on a live server. |
| `SEED_DEMO_ACCOUNTS` | Set `false` on a live server to skip demo vendor and rider accounts. |
| `DEMO_VENDOR_PASSWORD`, `DEMO_RIDER_PASSWORD` | Change the demo account passwords when testing. |
| `COOKIE_SECURE` | Set `true` when HTTPS ends before your proxy. |
| `RESEND_API_KEY` | Resend API key for password reset emails. Without it, password reset is off. |
| `EMAIL_FROM` | Sender for reset emails. Default `FASTFAST <onboarding@resend.dev>`. Use a verified domain address for real users. |

## Deploy a server you can keep using

Use a Node host with a persistent disk, because the SQLite database is a file. A Render Blueprint is included in `render.yaml`.

1. Push this project to a Git repository.
2. In Render, choose **New → Blueprint** and select the repository.
3. When Render asks, enter a strong `ADMIN_PASSWORD`. You can leave `PAYSTACK_SECRET_KEY` out for the first deploy; add it in the Render dashboard when you are ready to take online payments.
4. Apply the Blueprint. Render runs `npm ci && npm run build`, then `npm start` in the Frankfurt region. The disk mounts at `/var/data` and holds `fastfast.db`. The Starter plan and disk are paid; Render shows the exact price at checkout.
5. Open the site at the `https://...onrender.com` URL Render gives you. The server reads `RENDER_EXTERNAL_URL`, so you do not need to set `APP_URL` first. Log in as admin. To take online payments, add `PAYSTACK_SECRET_KEY` and set the Paystack webhook to the same Render URL.

The Blueprint turns off demo accounts for production (`SEED_DEMO_ACCOUNTS=false`). Register your real vendor and rider accounts from the sign-up pages. Approve the vendor from the admin console.

If you use another host, it must run Node 22.5 or newer, provide a persistent folder for `DATA_DIR`, and run:

- Build: `npm ci && npm run build`
- Start: `NODE_ENV=production SERVE_STATIC=1 npm start`

Do not use a host with an ephemeral filesystem for production, or your data will disappear on restart.

## Paystack go-live checklist

1. Create a Paystack business account and complete KYC with your correct business name and documents.
2. In Paystack, add the OPAY account `7048114243` as your settlement bank account. The account name must match your verified business name. FASTFAST's 14% item share and 15% delivery share stay in your Paystack balance; Paystack settles the platform share to this account. The app does not send a separate transfer for the platform share.
3. Start with a **test secret key**. Add it as `PAYSTACK_SECRET_KEY` on the server, set `APP_URL`, and restart. `GET /api/config` should show `paystackConfigured: true`.
4. In the Paystack dashboard, set the webhook URL to:
   `https://YOUR-DOMAIN/api/payments/paystack/webhook`
   The server checks the Paystack signature and confirms the amount and currency before it marks an order paid.
5. In the admin console, open **Paystack payouts**. Transfers need enough Paystack balance and valid bank details. If Paystack requires a transfer OTP (one-time code), the first payout pauses under **Paystack is waiting for a one-time code**. Enter the code Paystack sends to the phone number or email on your Paystack account. Use **Resend code** if it does not arrive. After Paystack accepts the code, the payout moves to Processing; click **Check processing** to confirm it is paid. To make payouts automatic, turn off transfer OTP in your Paystack settings. While a payout waits for a code, **Send payouts** stays locked so the app does not start more codes.
6. Test the full flow with test keys: create a vendor and rider, log in as a customer, pay online, let the vendor mark the order ready, let the rider complete it, then send payouts from admin and use **Check processing** to confirm. For Paystack test transfers, use the test bank details Paystack provides.
7. When the test flow is clean, replace the key with your live secret key and do one small live order and payout check.

Payments are shown as off on checkout when `PAYSTACK_SECRET_KEY` is missing. Customers can still use pay on delivery. Cash orders stay in the **Manual / cash** ledger bucket and are not sent through Paystack, because the rider collected the cash.

## How an order moves

1. Customer pays with Paystack or picks cash on delivery.
2. Paid online orders and cash orders appear for the vendor. The vendor marks **preparing**, then **ready for pickup**.
3. A rider in the order's city accepts the job, marks **picked up**, starts delivery, and completes it with the customer's 4-digit delivery code.
4. On delivery, the server records ledger entries: 82% producer share, 4% creator pool, 85% rider share and the FASTFAST platform share.
5. Online paid orders become **available**. Admin sends Paystack payouts to vendors and riders. Cash orders stay manual. Creator pool entries stay held until you decide how creators are paid.

## Source map

- `server/index.js` — API, database, auth, orders, ledger, payouts.
- `server/paystack.js` — Paystack API and webhook signature checks.
- `server/catalog.json` — server-side store and price catalog, generated from `src/data.ts`.
- `src/context/AuthContext.tsx` — login state for vendor, rider and admin.
- `src/context/StoreContext.tsx` — basket, city, speed and order creation.
- `src/pages/Login.tsx`, `RegisterVendor.tsx`, `RegisterRider.tsx`, `RegisterCustomer.tsx`, `RegisterProvider.tsx` — account pages.
- `src/pages/VendorDashboard.tsx`, `RiderDashboard.tsx`, `AdminDashboard.tsx` — role dashboards.
- `src/pages/Checkout.tsx`, `OrderTracking.tsx`, `Orders.tsx` — real customer ordering.
- `src/pages/Services.tsx`, `RequestTracking.tsx`, `ProviderDashboard.tsx` — service requests, provider accounts and grocery errands.
- `src/pages/YoungBrands.tsx`, `RegisterBrand.tsx`, `BrandDashboard.tsx`, `PartyVenues.tsx`, `VenueDetail.tsx`, `RegisterVenue.tsx`, `VenueDashboard.tsx`, `Baby.tsx` — young clothing brands, party venues with owner verification, and the baby shop.
- `src/pages/RealEstate.tsx`, `PropertyDetail.tsx`, `RegisterAgent.tsx`, `AgentDashboard.tsx`, `AgentPropertyUpload.tsx`, `VerifyIdentity.tsx` — real estate listings, agent accounts, secure document upload, buyer identity checks, listing fee and success fee.
- `render.yaml` — Render Blueprint with a persistent disk.

## Backups

The database is one file: `fastfast.db` in `DATA_DIR` (plus `-wal` and `-shm` files while the server runs). Back it up regularly from the host, or copy it before upgrades. There is no automatic backup in this version.
