# Kaber Grocery Market

### Hyperlocal Multi-Vendor Grocery Marketplace

![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?style=for-the-badge&logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-47A248?style=for-the-badge&logo=mongodb&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)

**A full-stack MERN marketplace connecting local grocery shops, customers, delivery partners and marketplace administrators through a unified digital platform.**

[Live Application](https://kabeer-grocery-market.netlify.app/) · [Architecture](ARCHITECTURE.md) · [Deployment Guide](DEPLOYMENT.md) · [Developer Portfolio](https://my-portfolio-kabeer.netlify.app/)

![Grocery Market Preview](https://res.cloudinary.com/dfjttwg1q/image/upload/v1796053992/t5zgu4fdico7pignkuwo.png)

---

## Project Overview

Kaber Grocery Market is a location-based grocery marketplace developed by Kabeerul Ali.

The platform enables customers to discover nearby independent grocery shops, purchase products from multiple vendors and receive deliveries through location-based delivery partner matching.

It provides dedicated workspaces for customers, shop owners, delivery partners and administrators, with backend-authoritative business logic, transactional inventory management and role-based authorization.

## Key Features

### Customer

- Location-based shop and product discovery
- Guest browsing and persistent shopping cart
- Multi-vendor checkout
- Cash on Delivery
- Saved delivery addresses
- Independent shop-order tracking
- OTP-verified delivery
- Product and shop reviews
- Account management and notifications

### Shop Owner

- Email-verified shop registration
- Razorpay registration payment
- Administrator approval workflow
- Product and inventory management
- Order processing and fulfillment
- Shop profile and location management
- Quota management and paid quota resets
- Sales analytics and COD collection tracking

### Delivery Partner

- Administrator-provisioned accounts
- Online and offline availability
- GPS-based delivery matching
- Nearby delivery offers
- Multiple active delivery assignments
- Independent OTP verification for each order
- Delivery dashboard and notifications

### Administrator

- Shop registration approval
- Customer and employee-role account management
- Product and review moderation
- Delivery partner provisioning
- Order and payment monitoring
- Platform revenue reporting
- Administrative audit logs

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, Vite, CSS |
| Backend | Node.js, Express.js |
| Database | MongoDB, Mongoose |
| Authentication | JWT, bcrypt |
| Authorization | Role-Based Access Control |
| Payment Integration | Razorpay |
| Media Storage | Cloudinary |
| Email Services | Nodemailer |
| Geolocation | GeoJSON, MongoDB 2dsphere indexes |
| Frontend Hosting | Netlify |
| Architecture | Modular Monolith |

## System Architecture

The application follows a modular-monolith architecture with a separate React frontend and Express API.

```mermaid
flowchart TD
    A[Customer] --> E[React Frontend]
    B[Shop Owner] --> E
    C[Delivery Partner] --> E
    D[Administrator] --> E
    E --> F[Express REST API]
    F --> G[Authentication and RBAC]
    G --> H[Domain Services]
    H --> I[(MongoDB)]
    H --> J[Razorpay]
    H --> K[Cloudinary]
    H --> L[Nodemailer]
```

Business logic, authorization, pricing, inventory and payment verification are handled by the backend rather than trusted to the frontend.

## Order Fulfillment Workflow

```mermaid
flowchart TD
    A[Browse Nearby Shops] --> B[Select Products]
    B --> C[Confirm Address and Phone]
    C --> D[Transactional COD Checkout]
    D --> E[Parent Order and Shop Orders]
    E --> F[Shop Owner Confirms Order]
    F --> G[Ready for Delivery]
    G --> H[Nearby Partner Matching]
    H --> I[Partner Accepts Offer]
    I --> J[Customer Receives Delivery]
    J --> K[OTP Verification]
    K --> L[Shop Order Delivered]
    L --> M[Separate COD Collection]
```

### Transactional Order Management

- Multi-shop checkout creates a parent order with independent shop orders.
- Stock updates, quota consumption and order creation use MongoDB transactions.
- Conditional stock updates help prevent overselling.
- Idempotency keys protect checkout against duplicate processing.
- Product, price and address snapshots preserve historical order information.
- Eligible cancellations restore inventory and reverse applicable quota consumption.
- Repeat pending orders may be grouped when the documented address and order-state conditions are satisfied.

## Payment Architecture

| Transaction | Payment Method |
|---|---|
| Customer grocery purchase | Cash on Delivery |
| Shop registration | Razorpay |
| Shop quota reset | Razorpay |

Razorpay payments are verified server-side using payment references, signatures and captured-payment checks.

Webhook processing uses raw-body signature verification and duplicate-processing protection.

Customer COD order values are tracked separately from platform revenue.

## Repository Structure

```text
SAAS-kabeer-Grocery-Market/
├── frontend/
│   ├── app/
│   ├── components/
│   ├── layouts/
│   ├── pages/
│   ├── services/
│   ├── context/
│   ├── hooks/
│   ├── styles/
│   └── utils/
├── backend/
│   ├── config/
│   ├── models/
│   ├── routes/
│   ├── controllers/
│   ├── services/
│   ├── middleware/
│   ├── validators/
│   ├── utils/
│   └── jobs/
├── ARCHITECTURE.md
├── DEPLOYMENT.md
├── cmd.txt
└── README.md
```

The diagram represents the documented logical module structure. Refer to the source directories for exact file locations.

## Database Design

The documented domain model includes:

| Domain | Collections |
|---|---|
| Identity | Users |
| Shop management | ShopRegistrations, Shops |
| Catalogue | Products, Categories |
| Shopping | Carts, Addresses |
| Fulfillment | Orders, ShopOrders |
| Inventory | InventoryMovements |
| Finance | Payments, QuotaTransactions |
| Engagement | Reviews, Notifications |
| Administration | AuditLogs |

MongoDB replica-set or sharded-cluster support is required for multi-document transactions.

## Security and Authentication

- JWT-based authentication
- bcrypt password hashing
- Server-side role authorization
- Account-status and token-version validation
- Hashed password-reset OTPs
- HMAC-protected delivery OTPs
- Server-side payment verification
- Request validation and rate limiting
- Explicit production CORS configuration
- Restricted image upload handling
- Administrative audit logging
- Backend-authoritative pricing and inventory
- Environment-based secret management

Delivery OTPs are not returned through delivery APIs. Exact delivery-partner location is cleared under the documented offline and account-security workflows.

## Getting Started

### Prerequisites

- Node.js 20+
- npm
- MongoDB Atlas or another replica-set deployment
- Razorpay test credentials for payment testing
- Cloudinary account
- SMTP configuration for email workflows

### 1. Clone the repository

```bash
git clone https://github.com/kabeerul-ali/SAAS-kabeer-Grocery-Market.git
cd SAAS-kabeer-Grocery-Market
```

### 2. Configure the backend

```bash
cd backend
npm install
```

Create a local `.env` using `backend/.env.example` as the reference.

Configure the required database, authentication and integration settings.

```bash
npm run dev
```

### 3. Start the frontend

Open a separate terminal:

```bash
cd frontend
npm install
npm run dev
```

Set `VITE_API_BASE_URL` when using a non-default backend address.

## Environment Configuration

### Backend

| Variable | Purpose |
|---|---|
| PORT | API server port |
| NODE_ENV | Runtime environment |
| MONGODB_URI | MongoDB connection |
| JWT_SECRET | JWT signing secret |
| JWT_EXPIRES_IN | Token expiration |
| FRONTEND_URL | Trusted frontend origins |
| TRUST_PROXY | Trusted reverse-proxy configuration |
| SHOP_REGISTRATION_FEE | Registration fee |
| SHOP_ORDER_QUOTA | Shop quota configuration |
| SHOP_QUOTA_RESET_PERCENT | Quota reset fee configuration |
| SHOP_SEARCH_RADIUS_KM | Nearby shop discovery radius |
| RAZORPAY_KEY_ID | Payment integration identifier |
| RAZORPAY_KEY_SECRET | Payment verification secret |
| RAZORPAY_WEBHOOK_SECRET | Webhook verification secret |
| CLOUDINARY_CLOUD_NAME | Media storage account |
| CLOUDINARY_API_KEY | Media integration key |
| CLOUDINARY_API_SECRET | Media integration secret |
| EMAIL_HOST | SMTP host |
| EMAIL_PORT | SMTP port |
| EMAIL_SECURE | SMTP security configuration |
| EMAIL_USER | SMTP username |
| EMAIL_PASS | SMTP password |
| EMAIL_FROM | Sender address |

Additional delivery-matching and rate-limit settings are documented in the architecture and deployment guides.

### Frontend

```env
VITE_API_BASE_URL=http://localhost:5000/api
```

All `VITE_*` variables are public in the frontend build. Never store private credentials in them.

## Administrator Provisioning

Administrators cannot self-register.

Configure the documented one-time administrator environment variables and run:

```bash
cd backend
npm run admin:create
```

Remove the one-time administrator password from the deployment environment after provisioning.

## API Documentation

The REST API is organized around authentication, shops, products, carts, orders, payments, delivery, reviews, notifications and administration.

Documented endpoints include:

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /api/health | API health check |
| POST | /api/shops/registration/payment/webhook | Razorpay payment webhook |

Refer to the backend route definitions for exact endpoint paths, request schemas and authorization requirements.

## Testing and Verification

### Backend

```bash
cd backend
npm test
```

### Frontend

```bash
cd frontend
npm run lint
npm run build
```

### Recommended Integration Checks

- Role-based access restrictions
- Multi-shop checkout and inventory updates
- Order cancellation and quota reversal
- Razorpay test payments and duplicate webhooks
- Delivery partner matching and OTP verification
- Notification isolation
- Cloudinary image uploads
- Mobile and desktop responsiveness

These commands and checks describe the verification procedure, not a claim that a new test run has passed.

## Production Deployment

The frontend is deployed on Netlify, with the Express API hosted separately.

Production requirements include:

- HTTPS
- MongoDB replica-set or sharded deployment
- Managed backend secrets
- Exact trusted frontend origins
- Database backups and recovery procedures
- API health monitoring
- Payment webhook verification
- Dependency security reviews

Build the frontend:

```bash
cd frontend
npm ci
npm run build
```

Publish the generated `dist/` directory.

Start the production backend:

```bash
cd backend
npm ci
npm start
```

See [DEPLOYMENT.md](DEPLOYMENT.md) for the complete production checklist.

## Current Limitations

- Customer grocery payments are COD-only.
- External integrations require valid service credentials.
- Transactional checkout requires a compatible MongoDB deployment.
- Delivery matching depends on fresh partner location and availability.
- Background push notifications while the delivery dashboard is closed are not part of the documented version.

## Additional Documentation

| Document | Description |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | System architecture and business rules |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Production deployment and security |
| [cmd.txt](cmd.txt) | Product requirements |

## Developer

**Kabeerul Ali — MERN Stack Developer**

Full-stack web development, REST APIs, database-driven applications and third-party integrations.

- [GitHub](https://github.com/kabeerul-ali)
- [Portfolio](https://my-portfolio-kabeer.netlify.app/)
- [LinkedIn](https://linkedin.com/in/kabeerul-ali-04b03a2b7)

---

**Kaber Grocery Market — Connecting Local Shops with Digital Commerce.**
