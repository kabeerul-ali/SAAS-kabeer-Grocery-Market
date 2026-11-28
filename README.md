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

- Phase 1 — foundation and architecture: implemented; local backend startup, frontend production build and frontend lint were confirmed by the user.
- Phase 2 — authentication and authorization: backend customer registration/login, JWT sessions, role authorization middleware, logout invalidation and email-OTP password reset implemented. Responsive customer login/signup and password-reset screens are integrated with the API. Local tests and browser/API verification are pending.
- Later phases: pending implementation.

## Local setup

1. From backend/, run npm install.
2. Copy backend/.env.example to backend/.env. Configure MongoDB, a unique random JWT secret (at least 32 characters), and SMTP credentials for password-reset emails.
3. Start the API from backend/ with npm run dev.
4. From frontend/, run npm install and then npm run dev.

Never commit real .env files or expose server credentials through Vite environment variables.

## Authentication API

All endpoints are prefixed with /api/auth:

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | /register | Create a customer account and return a bearer token |
| POST | /login | Authenticate an active account |
| GET | /me | Return the authenticated account |
| POST | /logout | Invalidate all existing access tokens for that account |
| POST | /forgot-password | Send a time-limited six-digit OTP by email |
| POST | /reset-password | Verify the OTP and update the password |

Public registration creates customer accounts only. Shop-owner accounts are created through the controlled shop-registration workflow; administrator accounts must be provisioned securely and cannot self-register through the public API.

The browser client stores the access token in sessionStorage for the active tab and revalidates it with the API on reload. The API remains authoritative for account status and roles.

## Verification status

Phase 2 implementation is committed but not locally verified. Run npm test from backend/, then exercise registration, login, /me, logout and password reset. Password-reset email delivery requires working SMTP credentials. Run npm run build and npm run lint from frontend/ after pulling the latest changes.
