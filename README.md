# Hyperlocal Grocery Marketplace SaaS

A multi-vendor, location-aware grocery marketplace connecting customers with independent local shops. The approved requirements and business rules are defined in [`cmd.txt`](./cmd.txt).

## Architecture

See [`ARCHITECTURE.md`](./ARCHITECTURE.md) for the modular monolith structure and 16-phase delivery sequence.

- **Frontend:** React 19 + Vite.
- **Backend:** Node.js 20+ + Express + Mongoose.
- **Database:** MongoDB with geospatial indexes and transaction-aware workflows.
- **Integrations:** Razorpay for shop registration and quota-reset fees only; Nodemailer; Cloudinary.

## Roles

- Customer
- Shop owner
- Platform administrator

## Repository setup

- [Frontend commands](./frontend-commands.txt) — execute from `frontend/`.
- [Backend commands](./backend-commands.txt) — execute from `backend/`.
- [Backend environment template](./backend/.env.example).
- [Frontend environment template](./frontend/.env.example).

Copy `backend/.env.example` to `backend/.env` locally and supply real credentials. Never commit `.env` files. The frontend environment may contain only public Vite configuration; never put server secrets in `VITE_*` variables.

## Current implementation status

### Phase 1 — foundation and architecture

- Modular frontend and backend directory boundaries established.
- Backend package scripts and initial integration dependencies declared.
- Express application bootstrap, security middleware, request logging, API rate limiting and centralized error responses added.
- MongoDB connection bootstrap and `GET /api/health` endpoint added.
- Environment templates, command guides, architecture document and secret-safe Git ignore rules added.

**Verification status:** Repository files were re-fetched from GitHub after writes. Runtime/build/test execution is still pending because dependencies and credentials must be configured in the user's local environment. Do not treat the API as runtime-verified yet.

## Business-critical rules

- Shop registration fee: ₹2,000 (configurable).
- Initial shop order quota: ₹10,000 per shop (configurable).
- Quota reset fee: 2% of eligible delivered sales (configurable).
- Nearby discovery radius: 5 KM (configurable).
- Customer grocery orders: COD only.
- Razorpay: shop registration and quota reset payments only.
