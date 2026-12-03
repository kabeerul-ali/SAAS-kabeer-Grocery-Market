# Architecture and delivery plan

## Approved architecture

A modular monolith: one Express API and one MongoDB deployment, with clear domain boundaries. No microservices.

### Frontend (React + Vite)
- app/: router, providers and application bootstrap
- components/: shared accessible UI components
- layouts/: public, customer, owner and admin shells
- pages/customer/, pages/owner/, pages/admin/, pages/delivery/: role-specific screens
- services/: centralized API client and domain API modules
- context/, hooks/: shared client state and reusable hooks
- styles/: design tokens, light/dark themes and global CSS
- utils/: frontend helpers

### Backend (Node.js + Express + Mongoose)
- config/: environment, database and integration configuration
- models/: Mongoose schemas and indexes
- routes/: HTTP route definitions
- controllers/: HTTP boundary only
- services/: authoritative business logic and transactions
- middleware/: authentication, RBAC, validation and error handling
- validators/: request schemas
- utils/: shared primitives
- jobs/: background and scheduled work

### Product and inventory domain
- ProductCategory records are administrator-managed and soft-deactivated; products reference a category.
- Every Product belongs to one Shop and one owner. Shop-owner product APIs resolve the authenticated owner's approved active shop on the server; clients cannot select a shop or owner ID.
- Product prices are persisted as integer paise. Product quantities support decimals and are bounded to prevent invalid stock values.
- Product images are uploaded to Cloudinary through a memory-limited multipart endpoint; only secure image URLs and Cloudinary public IDs are stored.
- Product deactivation is soft deletion so historical order snapshots and image references remain available.
- Inventory adjustments use a conditional atomic stock update and create an InventoryMovement audit record with before/after quantities, actor, reason and timestamp. Checkout stock reservation/decrement is performed by the Phase 8 transactional order service with conditional stock updates and inventory movement records.
- Public product discovery only returns active, available, in-stock products belonging to approved, active shops currently accepting orders.

### Authentication and shop registration
- Public signup creates customer accounts only. Shop-owner accounts are created only after verified shop email and verified registration payment.
- Administrator accounts must be provisioned securely and cannot self-register.
- Passwords are bcrypt-hashed; JWTs are short-lived bearer credentials and every protected request rechecks active status and token version against MongoDB.
- Logout increments token version. Password reset uses a hashed six-digit ten-minute email OTP.
- Shop registration stores a separately bcrypt-hashed pending password, verifies owner email with a hashed six-digit OTP, and issues a short-lived registration-only token.
- Registration fee is read from SHOP_REGISTRATION_FEE. Razorpay order amount is created server-side in paise; checkout signature and captured payment are verified server-side.
- Razorpay webhook raw request bytes are HMAC-verified using RAZORPAY_WEBHOOK_SECRET. Payment records use unique Razorpay order/payment references to prevent duplicate financial processing.
- Successful payment creates a shop-owner account and a shop in pending_approval. It does not activate or publish the shop. Admin approval is a separate phase.
- Registration payment and future quota-reset payments are distinct payment types. Grocery orders remain COD.

### Data and security boundaries
- Users, ShopRegistrations, Shops, Products, Categories, Carts, Orders, ShopOrders, Addresses, Reviews, Payments, QuotaTransactions, Notifications and AuditLogs are the planned domain collections.
- Shop discovery uses a GeoJSON point with a 2dsphere index.
- All prices, roles, inventory, payment status and quota calculations are backend-authoritative.
- Parent orders and per-shop orders preserve independent fulfillment. Checkout uses MongoDB transactions, idempotency keys, product/price/address snapshots, per-shop quota consumption and COD-only payment status. MongoDB must run as a replica set or sharded cluster for checkout transactions.
- Secrets remain server-side. Vite variables are public by definition.

## Delivery sequence
1. Foundation and architecture
2. Authentication and authorization
3. Shop registration and payments
4. Admin shop approval
5. Product and inventory
6. Geolocation marketplace
7. Customer registration and guest cart
8. Multi-shop cart and checkout
9. COD and order management
10. Quota and financial management
11. Ratings and reviews
12. Customer dashboard
13. Shop owner dashboard
14. Admin dashboard
15. Notifications and analytics
16. Testing, security and deployment

Each phase must be verified before advancing. External integrations remain credential-dependent until exercised in a real test environment.


### Quota and financial management (Phase 10)
- Shop quota balances remain on Shop in integer paise. A quota-period start timestamp scopes delivered sales for the next reset-fee calculation.
- QuotaTransaction is the append-only ledger for quota consumption, cancellation reversals and successful resets. Checkout and cancellation write ledger entries in the same MongoDB transaction as stock/order/quota updates.
- Eligible reset sales include only delivered ShopOrders created in the current quota period. Each ShopOrder snapshots the quota-period start at checkout, so an older pending order delivered after a reset cannot be charged again in the new period. Reset fees are calculated server-side in integer paise using SHOP_QUOTA_RESET_PERCENT.
- Razorpay quota reset payments use the existing Payment collection with type quota_reset. A captured payment must match provider order, exact amount, INR currency, owner/shop and a current quota usage of at least 40% before resetting the balance.
- The existing raw-body-signed Razorpay payment.captured webhook dispatches registration and quota-reset events by stored payment type. Duplicate webhook delivery is idempotent.
- Admin financial visibility is read-only; quota reset remains owner-initiated and payment-gated.
\n\n### Ratings and reviews (Phase 11)\n- A Review belongs to a customer, delivered ShopOrder and shop; product reviews also reference a product from that exact ShopOrder.\n- Customer-only review writes verify ShopOrder ownership, delivered status and purchased-product membership on the server. One review per purchase/target is enforced by partial unique indexes.\n- Public queries return visible reviews only and calculate rating averages/counts from visible records; product catalog responses include product and shop rating summaries.\n- Customers can edit or soft-remove their own reviews. Administrators can hide, restore or remove reviews; each moderation change writes an AuditLog in a MongoDB transaction.\n\n\n### Customer dashboard (Phase 12)\n- Frontend customer account panel consumes the authenticated customer order, address and review APIs. Customer profile and password operations use a dedicated customer-only router.\n- Profile writes are restricted to name and phone. Password updates compare the current bcrypt password, save the new bcrypt password and increment tokenVersion to invalidate all previously issued access tokens.\n- Customer cancellation is permitted only for a ShopOrder owned by that customer and still pending. It reuses the existing transaction to restore stock, record inventory movements, reverse applicable quota consumption, and synchronize parent order/payment state.\n- Dashboard presents each child ShopOrder independently so multi-vendor order status and COD collection remain distinct.\n

### Shop owner dashboard (Phase 13)
- Owner dashboard aggregation scopes every query to the authenticated owner's Shop and reports product availability, order status counts, delivered sales and delivered COD outstanding.
- Owner profile updates resolve the Shop by authenticated owner ID; clients cannot submit shop/owner identifiers. Location writes are validated as GeoJSON longitude/latitude coordinates.
- Shop image upload reuses the memory-limited image middleware and Cloudinary integration, with replacement cleanup after successful persistence.
- Order acceptance can be toggled only for an admin-approved active shop. Quota-blocked shops cannot reopen through the owner endpoint; admin disabled state is never overridden.
- Owner profile endpoints are mounted behind authenticate + shop_owner authorization. No new collections, dependencies or environment variables.


### Administrator dashboard (Phase 14)
- Admin platform services aggregate shop/user/order/payment/product/review totals and expose paginated account, product, payment and audit-log views behind the existing authenticate + admin authorization middleware.
- Captured Razorpay registration and quota-reset payments are the only amounts reported as platform revenue; customer COD order values are reported separately as operational order activity.
- Account deactivation increments tokenVersion to invalidate sessions. Deactivating a shop-owner account also disables its shop; reactivating the account does not silently reactivate the shop. Admin shop reactivation requires an active owner and preserves quota-blocked order acceptance.
- Product moderation uses soft activation flags and preserves historical order snapshots. Product restoration requires an active shop and category.
- Administrative status changes write AuditLog records. Settings are exposed read-only from environment configuration; database-backed overrides are intentionally not enabled until all business services can consume audited settings consistently.
- No new collections, dependencies or environment variables.

- Development seed Payment records carry `metadata.seed: true` and are excluded from revenue totals, daily captured-payment reports and the administrator payment ledger so test fixtures cannot inflate financial reporting.


### Notifications and analytics (Phase 15)

- Notifications are persisted per recipient with event type, safe metadata, read timestamp and a unique dedupe key. Compound indexes support recipient inbox pagination and unread counts.
- The authenticated notification API scopes every read/update to the current user. Customers, shop owners and admins share the same inbox contract; role authorization remains enforced by the existing JWT middleware.
- Transactional email uses the existing Nodemailer transporter and EMAIL_* configuration. Notification persistence and email delivery happen after successful business operations; email failure is recorded as failed and never reverses an order, COD collection, quota reset or shop payment.
- Event hooks are emitted after checkout/order/quota/payment/admin decision writes have completed, not from inside MongoDB transactions. Unique dedupe keys protect retries from duplicate inbox entries and emails.
- Owner analytics aggregates only the authenticated owner's own shop orders and reports delivered sales and COD collection separately. Admin platform reports remain based on the Phase 14 reporting service and do not mislabel COD as platform revenue.


### Production hardening and deployment (Phase 16)

- API startup validates required runtime configuration; production requires MongoDB, a strong JWT secret, exact HTTPS frontend origins, Razorpay, Cloudinary and SMTP configuration.
- CORS uses an explicit origin allowlist. Localhost origins on arbitrary ports are allowed only outside production to support Vite's automatic port fallback.
- Express trusts forwarded client IP headers only when the operator explicitly configures a bounded `TRUST_PROXY` hop count. This keeps IP-based rate limits from trusting arbitrary client-supplied forwarding headers.
- Production deployment uses HTTPS, a MongoDB replica set or sharded cluster, managed secrets, restricted database/network access, backups with restore tests and the health endpoint for monitoring.
- Frontend build artifacts are deployed as static files; the Express API is deployed separately. No platform-specific hosting dependency or new npm package is required.


### Delivery partner and OTP-verified fulfillment (Phase 17)
- Delivery partners are a fourth User role (delivery_boy) in the existing identity collection. They use the same JWT/bcrypt auth infrastructure, password reset OTP, tokenVersion invalidation and account active-state checks. Accounts are admin-provisioned; no public signup route is added.
- Shop owners mark ready orders shipped; the service then queries all active delivery partners whose fresh GeoJSON location is within the configured radius. Partners explicitly go online/offline. Browser location updates are throttled by movement/time, and stale locations are never eligible.
- Nearby partners receive persisted offers with a short expiry. First acceptance transactionally claims that ShopOrder and guards against two partners claiming the same order. Partner availability remains independent from assigned-order count, so one online partner may claim multiple active ShopOrders. Other offered partners receive a closed notification.
- User stores delivery availability, GeoJSON location and last-location timestamp with a 2dsphere index. Exact coordinates are cleared when a partner goes offline, logs out, changes password or is deactivated. ShopOrder stores offer recipient IDs, offer status/expiry/radius, assigned partner and assignment timestamp.
- The ShopOrder stores HMAC-SHA256 OTP hash, 24-hour expiry, bounded attempt count and email delivery state. The raw OTP is transient and emailed only to the customer after the claim transaction commits; it is never returned by a delivery API or stored in notifications/audit details.
- OTP verification and deliveredAt write occur in a MongoDB transaction with AuditLog creation and parent Order status/payment recalculation. Owner/admin order-status transitions deliberately exclude delivered; the dedicated delivery endpoint is the only path that can set it.
- COD collection remains independent and shop-owner controlled after delivery. A multi-shop parent order becomes delivered only when every non-cancelled ShopOrder is delivered.
- Admin can provision, list and deactivate partner accounts; the admin order monitor displays offer and claim state but does not perform normal assignment. Partner dashboard combines active deliveries, nearby offers and stats in one API request; it polls at a modest interval and uses browser notifications while open when permitted. Background push while the dashboard is closed is not part of this version. Location writes are sent after 100 m movement or 60 seconds.
- DELIVERY_MATCH_RADIUS_KM, DELIVERY_OFFER_TTL_SECONDS and DELIVERY_LOCATION_MAX_AGE_SECONDS are optional environment settings with safe defaults. No new dependencies or secrets. MongoDB replica-set/sharded transaction support is required.


## Shop owner workspace presentation

The owner dashboard is a frontend-only section workspace with Overview, Products & stock, Orders, Finances and Shop settings views. Product and shop-profile editing use dialogs; order, inventory, COD and quota actions retain their existing API contracts. Navigation and page-level mounting are client presentation concerns only. No backend module, route, schema, authorization rule or marketplace business calculation is altered by this refinement.

### Automatic delivery offer reliability (Phase 20)

- ShopOrder status remains shipped for the owner-facing Ready for delivery state. The owner status service awaits the first dispatchShopOrder attempt after the status transaction commits and returns structured matching metadata; a matching error never reverses the committed order transition.
- Orders without an eligible nearby partner remain deliveryOfferStatus=waiting. When a partner comes online, the backend searches nearby shops and retries eligible shipped orders. The online delivery dashboard also triggers this retry while its stored location is fresh, so a transient failure is not dependent solely on a later GPS movement.
- Offer creation remains guarded by ShopOrder status/assignment/expiry filters and per-partner deduplication. The first-accept transaction and OTP lifecycle are unchanged.
- Delivery dashboard offer polling is 10 seconds; shared notification unread count/open feed refresh is 15 seconds. Native browser notifications remain permission- and foreground-dependent; no service worker/background push was introduced.



### Delivery offer address visibility and low-traffic dashboard (Phase 21)

- Offer recipients are limited to active delivery accounts marked available with fresh GPS inside the configured shop radius. Offer cards and persisted delivery_offer notifications include the shop pickup address, customer destination address and partner-to-pickup distance; customer phone/contact and exact GPS remain private until atomic assignment.
- Accepting the offer claims only that ShopOrder in a transaction, keeps the partner online/available, clears competing offers and exposes the assigned delivery in that partner's dashboard. A partner can hold multiple active ShopOrders.
- The dashboard endpoint returns presence, aggregated summary counters, assigned deliveries and offers together. Summary counters use one facet aggregation and the already-read presence is reused. Pending dispatch retries happen on partner GPS/presence heartbeats, not every dashboard poll.
- Owner order transitions remain pending → confirmed/cancelled and confirmed → shipped/cancelled. Shipped is the terminal owner-managed handoff state; delivery completion remains OTP-gated by the assigned partner.


### Multi-order delivery and per-order OTP handover (Phase 22)

- `deliveryAvailability` describes online/offline presence only; it is not a workload lock. Active ShopOrder count does not change availability or restrict offer dispatch/acceptance. Legacy `busy` users can return online using the presence endpoint.
- Each ShopOrder remains independently assigned and has its own HMAC OTP. Delivery partners may collect multiple shop orders and deliver them separately. The UI exposes an Ask customer for OTP action on each active card; only after the customer receives the parcel does the partner enter that order's OTP. Verification updates only that ShopOrder and parent aggregation, leaving other assignments untouched.
- The assigned-delivery query returns all active orders without a hard-coded 100-row cap. COD collection remains separate and owner-controlled after OTP delivery completion.


### Customer checkout confirmation and order grouping (Phase 25)

Checkout requests require a server-verified four-digit phone confirmation. The backend compares it with the customer's saved profile phone, falling back to the selected saved delivery-address phone when the profile phone is not configured. Individual product checkout accepts an optional validated items array and does not clear or modify the customer's persistent cart.

A repeat checkout by the same customer may append new line snapshots to a matching same-shop ShopOrder only when the delivery address matches and the parent plus every child ShopOrder remain pending. The parent totals and ShopOrder count are updated transactionally. A progressed order, changed address or ambiguous multiple parent match creates a separate parent order. Appended checkout idempotency keys are persisted separately from the original order key.
