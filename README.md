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

- Phase 1 — foundation and architecture: implemented; local backend startup, frontend build and frontend lint were confirmed by the user.
- Phase 2 — authentication and authorization: backend customer registration/login, JWT sessions, role authorization middleware, logout invalidation and email-OTP password reset are implemented; local API tests are pending.
- Later phases: pending implementation.

## Local setup

1. Install backend dependencies from backend/ with npm install.
2. Copy backend/.env.example to backend/.env and configure MongoDB, a random JWT secret (at least 32 characters), and SMTP credentials for password-reset emails.
3. Start the API from backend/ with npm run dev.
4. Install frontend dependencies from frontend/ with npm install, then use npm run dev.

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

## Verification status

Runtime verification of Phase 2 endpoints, MongoDB persistence, SMTP delivery and authorization tests is pending user execution. Do not treat external email delivery as verified until configured SMTP credentials are tested.
