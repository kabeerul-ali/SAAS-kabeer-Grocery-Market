# FreshLocal production deployment checklist

This guide is platform-neutral. Deploy the React/Vite frontend as static HTTPS assets and the Express API as a separate Node.js service. Keep MongoDB, payment, email and image-storage credentials in the hosting provider's secret manager.

## 1. Release prerequisites

- Review and merge the phase pull requests in dependency order only after their own verification and explicit project-owner approval.
- Use a clean release commit. Do not deploy a stacked feature branch that contains unreviewed changes.
- Rotate development Razorpay credentials and any credentials previously shared outside the secret manager.
- Create separate production credentials for MongoDB, Razorpay, Cloudinary and SMTP.
- Use a MongoDB replica set or sharded cluster. Multi-shop checkout, order cancellation and review moderation rely on transactions.
- Provision a dedicated production administrator account. Never enable public admin registration.

## 2. Backend service

Runtime:
- Node.js 20 or newer.
- Install from `backend/package-lock.json` using `npm ci`.
- Start with `npm start` and set `NODE_ENV=production`.
- Expose the service through HTTPS at the hosting provider's reverse proxy.
- Configure a persistent production MongoDB replica-set URI and restrict database network access to the API service.

Required backend environment variables:
- `PORT`: hosting platform's assigned port, or 5000 where a fixed port is required.
- `NODE_ENV=production`.
- `MONGODB_URI`: production replica-set connection string.
- `JWT_SECRET`: unique random secret with at least 32 characters.
- `JWT_EXPIRES_IN`: access-token lifetime; current default is 7d.
- `FRONTEND_URL`: exact HTTPS origin(s), comma-separated only if multiple trusted frontends exist. Do not include paths or wildcards.
- `TRUST_PROXY`: leave false unless behind a trusted reverse proxy. Set to the exact hop count (normally 1) only when that topology is confirmed.
- `SHOP_REGISTRATION_FEE`, `SHOP_ORDER_QUOTA`, `SHOP_QUOTA_RESET_PERCENT`, `SHOP_SEARCH_RADIUS_KM`: approved business configuration.
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`: production Razorpay credentials; server-side only.
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.
- `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_SECURE`, `EMAIL_USER`, `EMAIL_PASS`, `EMAIL_FROM`.
- `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX_REQUESTS`: tune to expected traffic and hosting topology.

The API refuses to start in production if its required integration configuration is missing, the frontend origin is not HTTPS, or the JWT secret is too short.

## 3. Frontend static hosting

- Run `npm ci` and `npm run build` from `frontend/`.
- Publish the generated `frontend/dist/` directory.
- Configure `VITE_API_BASE_URL` at build time to the public API origin ending in `/api`, for example `https://api.example.com/api`.
- Do not put Razorpay secrets, JWT signing secrets, SMTP credentials, Cloudinary API secrets or database credentials in any `VITE_*` variable.
- Configure the static host to serve `index.html` for application routes if client-side routes are introduced.
- Enable HTTPS and redirect HTTP to HTTPS at the hosting provider.

## 4. Razorpay webhook

Configure the production Razorpay `payment.captured` webhook to:

`https://<api-host>/api/shops/registration/payment/webhook`

Store the matching webhook signing secret as `RAZORPAY_WEBHOOK_SECRET`. Confirm that the hosting proxy forwards the request body unchanged and that the API receives the raw JSON bytes used for signature verification. Test registration and quota-reset payments with the provider's approved test process before enabling live payments.

Customer grocery orders remain COD. Do not enable Razorpay checkout for customer grocery orders.

## 5. Administrator provisioning

- Set `ADMIN_NAME`, `ADMIN_EMAIL` and a unique 12+ character `ADMIN_PASSWORD` as a one-time backend job environment.
- Run `npm run admin:create` from `backend/` once.
- Remove the one-time password from the deployment environment after provisioning.
- Store the admin credentials in an approved password manager and enable any provider-side MFA available for deployment/database accounts.

## 6. Database, backups and recovery

- Confirm MongoDB is a replica set or sharded cluster before enabling checkout.
- Use a least-privilege database user scoped to the application database.
- Enable automated encrypted backups and point-in-time recovery where supported.
- Define retention and recovery-point objectives before launch.
- Perform a restore rehearsal into an isolated database before production launch and periodically thereafter.
- Monitor storage, connection limits, slow queries, index health and transaction failures.
- Do not run development seed scripts against production.

## 7. Security and operations

- Terminate TLS at the trusted hosting proxy; do not expose the API directly without HTTPS.
- Set `TRUST_PROXY` only to the verified number of trusted proxy hops. Never use an unrestricted trust-all setting.
- Restrict `FRONTEND_URL` to exact production HTTPS origins.
- Keep environment secrets out of source control, build logs, issue trackers and chat.
- Rotate credentials after suspected exposure and on the organization's rotation schedule.
- Keep Node.js and npm dependencies patched; review `npm audit` output before each release.
- Monitor `/api/health`, server errors, authentication failures, rate-limit responses, payment webhook failures, notification email failures and MongoDB transaction errors.
- Centralize logs in the hosting provider. Do not log passwords, OTPs, bearer tokens, payment signatures or full secret-bearing request bodies.
- Establish an incident contact and a rollback procedure to the previous known-good release.

## 8. Pre-launch smoke test

Use dedicated test accounts and controlled test data:
1. Confirm `GET /api/health` returns HTTP 200.
2. Confirm an untrusted website origin is rejected by CORS and the configured frontend origin succeeds.
3. Verify customer, shop-owner and admin login and role restrictions.
4. Verify one multi-shop COD checkout, independent shop fulfillment and COD collection.
5. Verify cancellation restores stock and reverses quota only where policy permits.
6. Verify shop registration and quota reset with Razorpay test credentials, including duplicate webhook delivery.
7. Verify notification inbox isolation and transactional email delivery.
8. Verify Cloudinary product/shop image uploads and size/type rejection.
9. Verify admin audit logs and captured-payment-only platform revenue reporting.
10. Check frontend mobile/desktop rendering and browser console/network errors.

## 9. Rollback

- Keep the previous frontend static artifact and backend release available.
- Roll back application code independently from database migrations.
- Do not roll back or manually edit payment, order, inventory, quota or audit records to recover from an application deployment issue.
- For data-impacting incidents, stop affected writes, preserve logs and use the approved database recovery procedure.
