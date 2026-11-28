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

- Phase 1 — foundation and architecture: implemented; user-confirmed backend startup, frontend production build and frontend lint.
- Phase 2 — authentication and authorization: implemented; user-confirmed 8 backend tests passing, MongoDB/API startup, frontend build and lint. Browser end-to-end authentication and live SMTP delivery remain manual checks.
- Phase 3 — shop registration and registration payment: backend workflow, responsive owner registration UI, email OTP, Razorpay order creation, server-side payment verification and webhook signature verification implemented. Local test/build/lint and Razorpay/SMTP integration checks are pending.
- Later phases: pending implementation.

## Local setup

1. Pull the latest repository changes from main.
2. From backend/, run npm install.
3. Copy backend/.env.example to backend/.env. Configure MongoDB, a unique random JWT secret (at least 32 characters), SMTP credentials and Razorpay test credentials.
4. Start the API from backend/ with npm run dev.
5. From frontend/, run npm install and npm run dev.

Never commit real .env files or expose server credentials through Vite environment variables.

## Customer authentication API

All endpoints are prefixed with /api/auth:

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | /register | Create a customer account and return a bearer token |
| POST | /login | Authenticate an active account |
| GET | /me | Return the authenticated account |
| POST | /logout | Invalidate existing access tokens |
| POST | /forgot-password | Send a time-limited six-digit OTP by email |
| POST | /reset-password | Verify the OTP and update the password |

Public customer signup cannot create shop-owner or administrator accounts.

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

## Razorpay webhook setup

Configure a Razorpay webhook for payment.captured pointing to:

https://YOUR_PUBLIC_API_HOST/api/shops/registration/payment/webhook

Use a secure public HTTPS endpoint (or a temporary HTTPS tunnel for local testing). Copy the webhook signing secret into backend/.env as RAZORPAY_WEBHOOK_SECRET. Never put Razorpay secret credentials in frontend environment variables.

## Verification status

Phase 3 is implemented but not yet locally verified. Run npm test in backend/, npm run build and npm run lint in frontend/. Test OTP email using configured SMTP, then test a ₹2,000 Razorpay test-mode registration. Do not use live payment credentials for development testing.
