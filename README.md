# Kaber Grocery Market

**Kaber Grocery Market** is a hyperlocal, multi-vendor grocery marketplace created by **Kabeerul Ali**.

Live website: [https://kabeer-grocery-market.netlify.app/](https://kabeer-grocery-market.netlify.app/)

The platform helps customers discover independent grocery shops nearby, browse products and place orders. Shop owners manage their own stores and fulfil their shop orders, while administrators manage marketplace operations.

## Main capabilities

- Location-based discovery of nearby grocery shops and products
- Independent shop-owner registration and administrator approval
- Product catalogue, categories, images and inventory management
- Guest browsing and persistent customer carts
- Multi-shop checkout with separate shop orders
- Cash on Delivery (COD) for customer grocery purchases
- Shop registration and quota-reset payments through Razorpay
- Delivery-partner matching and customer OTP-verified delivery
- Customer, shop-owner, delivery-partner and administrator workspaces
- Product/shop reviews, notifications and operational analytics

## Technology

| Layer | Technology |
| --- | --- |
| Frontend | React, Vite |
| Backend | Node.js, Express |
| Database | MongoDB, Mongoose |
| Authentication | JWT, bcrypt |
| Payments | Razorpay (shop registration and quota reset) |
| Image storage | Cloudinary |
| Email | Nodemailer |

The application uses a modular-monolith architecture with one Express API and MongoDB database.

## Repository structure

- `frontend/` — React/Vite application
- `backend/` — Express API, models, services and tests
- `ARCHITECTURE.md` — architecture and domain design
- `DEPLOYMENT.md` — production deployment and security checklist
- `cmd.txt` — approved product requirements and business rules

## Local development

Requirements: Node.js 20+ and a MongoDB replica-set deployment for transaction-dependent checkout and order workflows.

1. Configure the backend environment using `backend/.env.example` as a reference. Keep real credentials in an untracked `backend/.env`.
2. From `backend/`, install dependencies and start the API:
   ```bash
   npm install
   npm run dev
   ```
3. From `frontend/`, install dependencies and start Vite:
   ```bash
   npm install
   npm run dev
   ```
4. Set `VITE_API_BASE_URL` in the frontend environment when the API is not running at the local default.

## Verification

Run backend tests from `backend/`:

```bash
npm test
```

Run frontend checks from `frontend/`:

```bash
npm run lint
npm run build
```

## Production and security

- The live frontend is hosted on Netlify; the API is deployed separately.
- Configure production secrets only in the backend hosting provider's secret/environment settings.
- `VITE_*` variables are public in the built frontend. Never put database, JWT, Razorpay secret, SMTP or Cloudinary secret credentials in them.
- Use HTTPS, an exact CORS frontend origin, secure production credentials and MongoDB backups.
- Customer grocery orders are COD. Razorpay is used for shop registration and quota-reset payments.
- Multi-document transactions require MongoDB Atlas or another replica-set/sharded deployment.

See [DEPLOYMENT.md](DEPLOYMENT.md) before changing production configuration.

## Ownership

**Product:** Kaber Grocery Market  
**Created by:** Kabeerul Ali  
**Website:** [kabeer-grocery-market.netlify.app](https://kabeer-grocery-market.netlify.app/)
