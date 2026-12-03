# Hyperlocal Multi-Vendor Grocery Marketplace

A MERN modular-monolith marketplace connecting customers with independent nearby grocery shops.

## Approved business rules

- Shop registration fee: ₹2,000 (configurable).
- Initial per-shop order quota: ₹10,000 (configurable).
- Quota reset fee: 2% of eligible delivered sales (configurable).
- Initial shop discovery radius: 5 KM (configurable).
- Customer grocery orders use Cash on Delivery (COD).
- Razorpay is reserved for shop registration and quota-reset payments.
- Shops are independently operated and require administrator approval before public activation.

See cmd.txt for the complete approved product requirements and ARCHITECTURE.md for the delivery architecture.

## Current delivery status

- Phases 1–5 — implemented and locally verified by the user (backend startup/tests, frontend build/lint and product/inventory workflows).
- Phase 6 — geolocation marketplace implemented; a dedicated standalone rerun after the early validator/lint fixes is not recorded.
- Phase 7 — customer authentication and guest/server cart implemented and locally verified (35 backend tests, frontend lint/build).
- Phase 8 — multi-shop COD checkout implemented and locally verified (40 backend tests, frontend lint/build and manual multi-shop order).
- Phase 9 — COD and independent shop order management implemented and locally verified (48 backend tests, frontend lint/build, audit and manual order/product workflows).
- Phase 10 — quota and financial management implemented; user confirmed successful Razorpay test-mode quota reset. Reset eligibility is 40% quota usage, subject to eligible delivered sales and verified payment.
- Phase 11 — ratings and reviews implemented and user-confirmed backend/frontend tests and review workflows; review modal scrolling improvements included in Phase 12 branch.
- Phase 12 — customer dashboard implemented and user-confirmed as done. Includes customer profile/security, addresses, order history/cancellation and review history.
- Phase 13 — shop owner dashboard implemented; user confirmed frontend/backend checks and owner workflows. Draft PR #10 remains stacked on PR #9.
- Phase 14 — administrator dashboard implemented; user confirmed frontend lint/build, backend tests 69/69 and npm audit 0. Draft PR #11 remains stacked on prior phases.
- Phase 15 — notifications and owner analytics implemented; user confirmed frontend lint/build, backend tests 73/73, npm audit 0 and browser workflows. Draft PR #12 remains stacked on Phase 14.
- Phase 16 — final testing, security and deployment; in progress on `phase-16-final-hardening-deployment`.
- Phase 17 — delivery partner dashboard and OTP-verified fulfillment implemented on `feature/delivery-boy-otp`; automated/local verification is pending user execution.

## Local setup

1. Pull the feature branch you are actively testing; do not merge into main without explicit approval.
2. From backend/, run npm install.
3. Copy backend/.env.example to backend/.env. Configure MongoDB, a unique random JWT secret (at least 32 characters), SMTP credentials and Razorpay test credentials.
4. Start the API from backend/ with npm run dev.
5. From frontend/, run npm install and npm run dev.

Never commit real .env files or expose server credentials through Vite environment variables.

## Customer authentication API

All endpoints are prefixed with /api/auth:

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | /register/request-otp | Request a customer signup email OTP |
| POST | /register/verify-otp | Verify OTP, create the customer account and return a bearer token |
| POST | /login | Authenticate customer accounts only |
| POST | /staff/login | Authenticate admin, shop-owner and delivery-partner accounts only |
| GET | /me | Return the authenticated account |
| POST | /logout | Invalidate existing access tokens |
| POST | /forgot-password | Send a time-limited six-digit OTP by email |
| POST | /reset-password | Verify the OTP and update the password |

Public customer signup cannot create shop-owner, delivery-partner or administrator accounts. Customer and staff login audiences are enforced by the backend: /login accepts only customer accounts, while /staff/login accepts only admin, shop_owner and delivery_boy roles. Both use the same password verification, active-account checks, rate limiting and JWT session format. The frontend exposes /staff-login as a separate staff portal; there is no public staff signup.

## Shop registration API

All endpoints are prefixed with /api/shops/registration:

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | /register | Validate details, store a pending registration and email an OTP |
| POST | /verify-email | Verify OTP and issue a short-lived registration session |
| POST | /payment/order | Create or reuse a Razorpay registration order |
| POST | /payment/verify | Verify checkout signature and captured payment server-side |
| POST | /payment/webhook | Verify Razorpay webhook signature and process payment.captured |

Required shop fields: shop name, full address, latitude, longitude, owner name, owner email, owner phone and password. GST number is optional. The owner email must be verified before payment. Successful payment creates a shop-owner account and a shop with pending_approval status; payment alone never activates or publishes the shop.

Registration OTPs are hashed and expire after ten minutes. Registration sessions expire after twenty-four hours. Razorpay amount and payment status are checked by the backend; the frontend cannot set the fee or mark a payment successful.

## Admin shop approval API

All endpoints are prefixed with /api/admin and require a valid bearer token for a user with the admin role:

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | /shops/summary | Counts shops by registration status |
| GET | /shops?status=pending_approval&page=1&limit=20 | Paginated shop review queue |
| PATCH | /shops/:shopId/approve | Approve and activate a pending shop |
| PATCH | /shops/:shopId/reject | Reject a pending shop with a required reason |

Approval/rejection only applies to shops still in pending_approval, preventing repeat or conflicting decisions. Approved shops become active and accepting orders. Rejected shops remain inactive and not accepting orders. Each decision writes an administrative audit record (actor, action, shop resource, timestamp, details and request IP). Owner notification email is sent asynchronously; email failure does not undo the recorded decision.

### Create the first administrator

Public registration cannot create administrator accounts. Configure ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD in backend/.env (use a dedicated email and a unique password of at least 12 characters), then run from backend/:

```bash
npm run admin:create
```

The script creates a new admin account only. It refuses to promote or overwrite an existing account. Do not expose or commit the configured credentials.

## Razorpay webhook setup

Configure a Razorpay webhook for payment.captured pointing to:

https://YOUR_PUBLIC_API_HOST/api/shops/registration/payment/webhook

Use a secure public HTTPS endpoint (or a temporary HTTPS tunnel for local testing). Copy the webhook signing secret into backend/.env as RAZORPAY_WEBHOOK_SECRET. Never put Razorpay secret credentials in frontend environment variables.

## Verification status

For the latest changes, run npm test in backend/, npm run build and npm run lint in frontend/. Test OTP and admin decision emails using configured SMTP, and test registration checkout using Razorpay test mode. Do not use live payment credentials for development testing.

## Product and inventory API (Phase 5)

Public catalog endpoints use `/api/products`:
- `GET /categories` — active product categories.
- `GET /?search=apple&category=<categoryId>&shop=<shopId>&sort=price_asc&page=1&limit=20` — paginated products from active, approved, accepting shops only.
- `GET /:productId` — an eligible product detail.

Shop-owner endpoints use `/api/owner/products` and require a shop-owner bearer token:
- `GET /` — only the authenticated owner's shop products.
- `POST /` — create a product using multipart form data and a required image.
- `PATCH /:productId` — update details and optionally replace the image.
- `POST /:productId/inventory` — apply a stock adjustment with a reason.
- `GET /:productId/inventory` — latest inventory movement history.
- `DELETE /:productId` — soft-deactivate a product; product and image references are retained for historical records.

Administrator category endpoints use `/api/admin/product-categories`:
- `GET /` — all categories, including inactive categories.
- `POST /` — create a category.
- `PATCH /:categoryId` — rename, edit or deactivate/reactivate a category.

Product prices are stored as integer paise. Inventory quantities support decimals. Image uploads use Cloudinary and require the server-side Cloudinary credentials in `backend/.env`. Stock adjustments are atomic conditional updates and create inventory movement records. This phase does not yet decrement stock during order checkout; checkout integration is in the later order phase.

## Public geolocation marketplace (Phase 6)

Public marketplace discovery endpoints are available without authentication:
- `GET /api/shops/nearby?lat=28.6139&lng=77.2090` — returns approved, active shops within the configured radius, nearest first, with distance in kilometres and current order-acceptance status.
- `GET /api/shops/:shopId` — returns a public profile for an approved, active shop.
- `GET /api/products?lat=28.6139&lng=77.2090` — returns only available products from approved, active shops accepting orders within the configured radius. Search, category, shop and sorting filters remain supported.

The server uses the existing MongoDB 2dsphere index and `SHOP_SEARCH_RADIUS_KM` (default 5 km). The radius is controlled by server configuration and cannot be overridden by a client query. The public frontend requests browser geolocation or accepts manually entered latitude/longitude. Location permission denial is handled with a manual-coordinate fallback. This phase provides discovery and product detail views; guest cart and checkout are later phases.

### Phase 6 local branch setup

Run these commands from the project root. First inspect and preserve any local changes (especially backend/package-lock.json); do not discard them.

```bash
git status --short
git fetch origin
git switch -c phase-6-geolocation-marketplace --track origin/phase-6-geolocation-marketplace
git merge origin/main
```

If the local Phase 6 branch already exists, use `git switch phase-6-geolocation-marketplace` instead of creating it. The merge brings the latest Phase 5 merge commit on main into the feature branch before local verification.

## Faridabad Sector 89 development seed

A development-only seed script creates five fictional, approved demo shops around the Sector 89, Faridabad 121002 locality reference and 30 grocery products with public Unsplash image URLs, INR sample prices, stock quantities and opening inventory movement records.

Run from `backend/`:

```bash
npm run seed:faridabad
```

Configure `SEED_OWNER_PASSWORD` in `backend/.env` to set the shared demo-owner password (minimum 12 characters). The default is intended only for local development. Demo owner emails are `shop1@freshlocal.test` through `shop5@freshlocal.test`. This seed refuses to run in production, is idempotent for its named demo records, and does not delete unrelated database data. Seed shops are fictional test fixtures; coordinates are approximate offsets around the Sector 89 locality centroid, and product prices are indicative test prices rather than verified live quotations. The seed creates clearly marked fixture registration-payment records only to satisfy the existing shop model relationship; no payment is made.

## Customer cart (Phase 7)

Customer cart API (all endpoints require a customer Bearer access token):
- `GET /api/cart` — retrieve the customer's persistent cart with current product prices, stock and availability.
- `POST /api/cart/items` — add a product using `productId`, `shopId`, and `quantity`.
- `PATCH /api/cart/items/:productId` — update quantity.
- `DELETE /api/cart/items/:productId` — remove one item.
- `DELETE /api/cart` — clear the cart.
- `POST /api/cart/merge` — merge guest items after authentication.

Guest carts are stored in browser LocalStorage with identifiers and quantities only (never prices). After successful customer login or signup, the frontend merges guest items into the customer's MongoDB cart. The backend checks product/shop ownership, shop approval/active/order-acceptance state, product availability and current stock. Duplicate products merge, quantities are capped to stock, and skipped/adjusted items are reported. Cart reads re-fetch current product prices and flag unavailable products.


## Multi-shop checkout (Phase 8)

Customer address endpoints (customer Bearer token required):
- `GET /api/addresses` — list the customer's saved delivery addresses.
- `POST /api/addresses` — create an address; the first address becomes default unless otherwise specified.
- `PATCH /api/addresses/:addressId` — update an owned address.
- `DELETE /api/addresses/:addressId` — delete an owned address and select a replacement default when needed.

Customer order endpoints (customer Bearer token required):
- `POST /api/orders/checkout` — place a COD order using `addressId`, a unique `idempotencyKey` (16–100 safe characters), and `paymentMethod: "cod"`.
- `GET /api/orders` — list the authenticated customer's recent orders.
- `GET /api/orders/:orderId` — retrieve one of the authenticated customer's orders.

A unified cart is split into one parent Order and one ShopOrder per vendor. Each ShopOrder snapshots its product names, images, units, quantities, prices and delivery address. Checkout revalidates customer-owned address, shop approval/active/order-acceptance state, product ownership/availability, current price and stock. It conditionally decrements inventory, writes InventoryMovement records, updates the shop's independent order quota, creates COD-pending order records and clears the cart in one MongoDB transaction. Each shop independently fulfils its own sub-order. The complete final order may take a shop beyond its quota; subsequent orders are blocked when its quota is exhausted.

**MongoDB deployment requirement:** checkout uses multi-document transactions. MongoDB transactions require a replica set or sharded cluster; MongoDB Atlas satisfies this. A local standalone MongoDB server must be configured as a single-node replica set before end-to-end checkout can work. No Razorpay customer payment is introduced; grocery orders remain COD only.


## Shop quota and financial management (Phase 10)

Shop owners can view quota limit, consumption, remaining quota, eligible delivered sales for the current quota period, reset fee, quota ledger and reset payment history. Quota reset becomes available once at least 40% of the current quota is consumed and requires eligible delivered sales.

The reset fee is calculated server-side in integer paise using SHOP_QUOTA_RESET_PERCENT (default 2%) against successfully delivered shop orders placed since the previous successful quota reset. A reset payment order is created through Razorpay; quota is reset only after server-side signature verification and Razorpay captured-payment verification. The existing signed payment.captured webhook also handles quota reset payments idempotently. Failed, pending, duplicate or mismatched payments do not reset quota. Admins can inspect quota state and financial summaries for all shops.

API:
- GET /api/owner/quota
- POST /api/owner/quota/reset/order
- POST /api/owner/quota/reset/verify
- GET /api/admin/quotas?status=all|exhausted|available&page=1&limit=25

Quota consumption and cancellation reversals are recorded in the QuotaTransaction ledger inside the same MongoDB transaction as order/inventory changes. ShopOrder deliveredAt is recorded on delivery and used for eligible sales calculations. Existing commercial and Razorpay environment variables are reused; no new environment variables or npm dependencies are required.
\n## Phase 11 — Ratings and reviews\n\n- Customers can publish product and shop ratings (1–5 stars) only against their own delivered ShopOrders. Product reviews additionally require that the product is present in the delivered shop order.\n- One review per customer, delivered shop order and target is enforced by MongoDB unique indexes. Customers can edit or remove their reviews.\n- Public product/shop review lists expose visible reviews and server-calculated average/count summaries. Marketplace product cards show both product and shop ratings.\n- Administrators can list, hide, restore or remove reviews; moderation actions are written to AuditLog.\n- API: GET /api/reviews/products/:productId, GET /api/reviews/shops/:shopId, GET /api/reviews/mine, POST /api/reviews, PATCH /api/reviews/:reviewId, DELETE /api/reviews/:reviewId, GET /api/admin/reviews, PATCH /api/admin/reviews/:reviewId/moderation.\n- No new npm dependencies or environment variables. Admin moderation uses MongoDB transactions (replica set or sharded cluster required).\n\n## Phase 12 — Customer dashboard\n\n- Customer-only account panel from the marketplace header: overview metrics, active/recent orders, order details and status tracking, COD collection state, saved address management, personal review history, profile and password security.\n- Customer profile updates are restricted to name/phone; email is read-only. Password changes verify the current password and increment tokenVersion to invalidate active sessions.\n- Customer cancellation is limited to a pending individual ShopOrder before shop confirmation. The existing transactional cancellation path restores inventory, reverses quota consumption and recalculates the parent order.\n- APIs added: PATCH /api/customer/profile, PATCH /api/customer/password, PATCH /api/orders/:orderId/shops/:shopOrderId/cancel. Existing address/order/review APIs are reused.\n- No new dependencies or environment variables.\n

## Phase 13 — Shop owner dashboard

- Owner workspace overview reports active/low/out-of-stock products, total and pending shop orders, delivered sales and delivered COD still awaiting collection.
- Shop owners can view and update their own shop name, address, owner contact, optional GST number and map coordinates, and upload a shop image to Cloudinary.
- Owners can temporarily stop or resume order acceptance. Reopening is blocked when the shop is not admin-approved/active or quota-blocked; an admin-disabled shop cannot be reactivated by its owner.
- Public nearby-shop and shop-detail responses include the optional shop image.
- APIs: GET/PATCH /api/owner/shop; PATCH /api/owner/shop/order-acceptance.
- Uses existing Cloudinary credentials and image-upload limits; no new dependencies or environment variables.
- Phase 13 automated verification is pending user execution. Cloudinary image upload requires the existing configured Cloudinary account.


## Phase 14 — Administrator dashboard

The administrator workspace now has section navigation for platform overview, shop approvals, shop management, customers, owners, products, orders/COD, captured payments, quotas, review moderation, reports, platform settings and audit logs. Existing approval, category, order, quota and review workflows are reused rather than duplicated.

New admin APIs (all require an administrator Bearer token):
- GET /api/admin/overview — platform counts and captured registration/quota-reset revenue (COD order value is not platform revenue).
- GET /api/admin/users?role=customer|shop_owner&status=all|active|inactive&page=1&limit=20&search=...
- PATCH /api/admin/users/:userId/status — JSON {"isActive":true|false}; deactivation invalidates sessions. Disabling a shop-owner account also disables its shop; reactivation of the account does not silently re-enable that shop.
- GET /api/admin/products?status=all|active|inactive&page=1&limit=20&search=...
- PATCH /api/admin/products/:productId/status — JSON {"isActive":true|false}; restores only when the shop and category are active.
- PATCH /api/admin/shops/:shopId/status — JSON {"status":"active|disabled|suspended"}; enabling requires an active owner and respects quota blocking.
- GET /api/admin/payments?type=all|shop_registration|quota_reset&status=all|created|captured|failed&page=1&limit=20
- GET /api/admin/reports?days=7..90 — daily captured Razorpay payment and order activity.
- GET /api/admin/audit-logs?resourceType=all&action=...&page=1&limit=20
- GET /api/admin/settings — read-only view of current server environment settings.

Account, shop and product status changes are audited. Platform revenue is limited to successfully captured Razorpay registration and quota-reset payments; COD sales are not misreported as platform revenue. Platform settings remain read-only until database-backed, auditable overrides are implemented and integrated with the existing business calculation services. No new dependencies or environment variables.

Development seed payment fixtures (`metadata.seed: true`) are excluded from captured platform revenue, reports and administrator payment history; they represent no real money movement.


## Phase 15 — Notifications and analytics

- Added a user-scoped Notifications collection with indexed recipient/read state and unique event deduplication keys.
- Added authenticated notification APIs for customer, shop owner and admin: list/paginate, unread count, mark one read and mark all read.
- Added a shared notification centre to customer, owner and admin dashboards.
- Added best-effort transactional email delivery through the existing Nodemailer configuration. Email failures never roll back a successful order, quota reset or registration payment.
- Added trusted backend notifications for customer welcome, shop registration payment, admin shop approval/rejection, multi-shop order placement, order status/cancellation, COD collection, quota exhaustion and successful quota reset.
- Added owner-scoped daily order, delivered-sales and COD analytics for 7, 30 or 90 days. Existing Phase 14 admin reports remain the platform-wide analytics view.
- No new dependencies or environment variables. SMTP delivery remains dependent on valid production email credentials.


## Production deployment (Phase 16)

See [DEPLOYMENT.md](DEPLOYMENT.md) for the production release checklist, environment configuration, MongoDB transaction requirements, HTTPS/CORS setup, payment webhooks, backups and post-deploy smoke tests.

Production API startup validates the required database, JWT, HTTPS frontend origin, Razorpay, Cloudinary and SMTP configuration before opening the listener. Set `TRUST_PROXY=1` only when exactly one trusted reverse proxy sits in front of the API. Never deploy development seed data or commit real environment files.


## Automatic nearby delivery partner matching (Phases 17–18)

Delivery partner accounts are admin-provisioned and use the shared authentication system. Shop owners accept orders and mark each ShopOrder ready/shipped. The backend then finds all active delivery partners who are online and have a fresh GPS location within the configured radius of that shop. Every nearby available partner receives an in-app offer; browser notifications are shown when permission is granted. Partners see the shop and distance, not customer contact details, until they win the offer. GPS sharing and browser notifications require the delivery dashboard to remain open in a supported browser; this version does not claim background push delivery while the app is closed.

The first eligible partner to accept each ShopOrder wins through a MongoDB transaction. A partner remains online and can accept multiple ShopOrders from the same or different shops; active order count does not block new offers. Other partners receive an offer-closed notification. Offers expire and are reconsidered when a nearby partner comes online or moves into range. Location updates are throttled to movement of 100 metres or 60 seconds; stale locations are excluded, and exact GPS coordinates are cleared when a partner goes offline or logs out. The dashboard uses one combined API request for live offers, assigned deliveries and summary counts, refreshed every 15 seconds while active.

After a partner accepts each order, that customer receives a unique six-digit delivery OTP by email. The partner collects multiple shop parcels, then opens Ask customer for OTP at each customer's home and submits that order's code. Only the assigned partner can complete that specific ShopOrder; other assigned orders remain active. OTPs are HMAC-hashed, expire after 24 hours and allow at most five incorrect attempts. Owner/admin status endpoints cannot set a ShopOrder to delivered. COD collection remains separate and shop-owner controlled after delivery.

Admin APIs: GET/POST /api/admin/delivery-boys; the admin order monitor shows automatic offer/claim state. An emergency admin reassignment endpoint remains available for support only. Delivery partner APIs: GET /api/delivery/dashboard, PATCH /api/delivery/presence, POST /api/delivery/offers/:shopOrderId/accept, GET /api/delivery/orders, PATCH /api/delivery/orders/:shopOrderId/verify, PATCH /api/delivery/profile and PATCH /api/delivery/password.

Optional settings: DELIVERY_MATCH_RADIUS_KM=5, DELIVERY_OFFER_TTL_SECONDS=90 and DELIVERY_LOCATION_MAX_AGE_SECONDS=120. No new dependencies or secrets. Existing JWT and SMTP configuration must be set. MongoDB replica-set/sharded transactions are required. See cmd.txt and ARCHITECTURE.md for detailed business rules and verification scenarios.


## Local delivery partner test accounts (development only)

The guarded `npm run seed:delivery-boy` command can create or refresh either `delivery_boy@gmail.com` or `delivery_boy2@gmail.com`. Configure `SEED_DELIVERY_BOY_NAME`, `SEED_DELIVERY_BOY_EMAIL` and `SEED_DELIVERY_BOY_PASSWORD` in the untracked `backend/.env`, then run the command from `backend/`. Change the email/name/password values and run it again for the second account. The seed refuses production mode, production-looking database names and an existing email assigned to a different role. Refreshing an existing fixture invalidates its previous sessions. Never commit or deploy these demo credentials.


## Shop owner workspace UX refresh

The shop-owner workspace is organized into five focused sections: Overview, Products & stock, Orders, Finances and Shop settings. Desktop uses a persistent section sidebar; mobile uses a compact horizontally scrollable navigation rail. Product creation/editing and shop profile editing use accessible dialogs instead of long inline forms. Product search/status filters, inventory adjustment/history, order fulfilment, COD collection and quota reset continue to use the existing backend APIs. This is a frontend-only refinement; no backend routes, models, permissions or business rules are changed.

### Automatic delivery offer reliability (Phase 20)

- The owner's Ready for delivery action waits for its initial matching attempt and reports whether a nearby partner received an offer or the order is waiting for an eligible partner.
- Pending shipped orders are retried when a partner comes online and during fresh online partner dashboard refreshes, covering transient dispatch failures without duplicate active offers.
- The delivery dashboard refreshes offers every 10 seconds. The notification badge and open feed refresh every 15 seconds.
- Native browser notifications still require permission and an open delivery dashboard; persisted in-app notifications remain available through the notification center.
- Regression tests cover pending-order retry and the no-nearby-partner waiting state. Local npm test/lint/build results must be recorded after the user runs the commands.



### Delivery offer destination details and low-traffic dashboard (Phase 21)

- Nearby active delivery partners receive an in-app offer containing the pickup address, customer delivery destination, distance from the partner to pickup, COD value, item count and expiry. Customer phone/contact details and exact GPS coordinates remain hidden until assignment.
- Accepting an offer atomically assigns only that shop order to the accepting partner and closes competing offers. The partner remains online and can accept any number of other orders; each appears separately in My Deliveries.
- The delivery dashboard remains a single API response for presence, counts, active deliveries and offers, polled every 15 seconds. Summary counts use one aggregation; matching retries run on partner GPS/presence heartbeats rather than every dashboard poll. The open notification feed uses the unread count returned with the list, avoiding a duplicate count request.
- Customer order flow remains owner-confirm/cancel, then owner Ready for delivery/cancel while confirmed. Once shipped, the order is routed to eligible nearby partners; cancellation is no longer allowed.


### Multi-order delivery partner workflow (Phase 22)

Delivery partners can accept multiple nearby ShopOrders without going busy after the first acceptance. They can collect several parcels from one or more shops, then deliver each parcel separately. Each active order card has an Ask customer for OTP action; after reaching that customer's home and handing over the complete order, the partner enters that order's unique emailed OTP. OTP verification completes only that ShopOrder and leaves the partner's other assigned orders active. Dashboard lists all active assignments without a fixed 100-order limit.


### Customer cart, checkout and order lifecycle (Phase 25)

The cart UI is a full-screen responsive shopping workspace with product images, quantity management, a persistent subtotal/footer and an in-cart Continue shopping action. Product-level Proceed to order sends only that product and selected quantity through the existing COD checkout service; it does not mutate the cart. Both checkout paths require server-side verification of the last four digits of the customer's saved phone (or delivery phone when no profile phone is set).

Repeat orders for the same customer and shop append to an existing ShopOrder only while its delivery address matches and the parent plus every child ShopOrder remain pending. The backend updates line-level price snapshots, child subtotals, parent totals and idempotency keys in the same MongoDB transaction as stock and quota ledger changes. Any progressed child or mismatched address creates a separate parent order. The customer account is a full-page responsive workspace with individual shop-order summaries, item images, order tracking, profile presentation and a consistent footer.
