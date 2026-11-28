# Hyperlocal Grocery Marketplace SaaS

A multi-vendor, location-aware grocery marketplace connecting customers with independent local shops. The approved product requirements and business rules are maintained in [`cmd.txt`](./cmd.txt).

## Architecture

- **Frontend:** React 19 + Vite, organized by application shell, role-based pages, shared components, services, contexts and styles.
- **Backend:** Node.js + Express + Mongoose in a modular monolith.
- **Database:** MongoDB with geospatial indexes and transaction-aware workflows.
- **Integrations:** Razorpay for shop registration and quota-reset fees only; Nodemailer for transactional email; Cloudinary for images.

## Roles

- Customer
- Shop owner
- Platform administrator

## Development

Read `cmd.txt` before making product or business-rule changes. Follow the exact working directories and commands in [`frontend-commands.txt`](./frontend-commands.txt) and [`backend-commands.txt`](./backend-commands.txt). Copy `backend/.env.example` to `backend/.env` and configure real credentials locally; never commit `.env` files.

## Project status

Phase 1 — foundation and architecture is being established. Feature completion will be reported only after implementation and verification of the complete workflows.