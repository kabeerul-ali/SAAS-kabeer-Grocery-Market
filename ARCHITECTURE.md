# Architecture and delivery plan

## Approved architecture

A modular monolith: one Express API and one MongoDB deployment, with clear domain boundaries. No microservices.

### Frontend (React + Vite)
- `app/`: router, providers and application bootstrap
- `components/`: shared accessible UI components
- `layouts/`: public, customer, owner and admin shells
- `pages/customer/`, `pages/owner/`, `pages/admin/`: role-specific screens
- `services/`: centralized API client and domain API modules
- `context/`, `hooks/`: shared client state and reusable hooks
- `styles/`: design tokens, light/dark themes and global CSS
- `utils/`: frontend helpers

### Backend (Node.js + Express + Mongoose)
- `config/`: environment, database and integration configuration
- `models/`: Mongoose schemas and indexes
- `routes/`: HTTP route definitions
- `controllers/`: HTTP boundary only
- `services/`: authoritative business logic and transactions
- `middleware/`: authentication, RBAC, validation and error handling
- `validators/`: request schemas
- `utils/`: shared primitives
- `jobs/`: background and scheduled work

### Authentication boundary
- User roles are `customer`, `shop_owner` and `admin`; public signup creates customers only.
- Shop-owner accounts are provisioned by the controlled shop-registration workflow, not public customer signup.
- Administrator accounts must be provisioned securely and cannot self-register.
- Passwords are bcrypt-hashed; JWTs are short-lived bearer credentials and every protected request rechecks active status and token version against MongoDB.
- Logout increments token version, invalidating existing access tokens.
- Password reset uses a hashed, six-digit, ten-minute email OTP with a limited number of verification attempts.
- Sensitive authentication endpoints have rate limits. Authorization is enforced on the API, not just in the UI.

### Data and security boundaries
- Users, Shops, Products, Categories, Carts, Orders, ShopOrders, Addresses, Reviews, Payments, QuotaTransactions, Notifications, OTPs and AuditLogs are the planned domain collections.
- Shop discovery uses a GeoJSON point with a 2dsphere index.
- All prices, roles, inventory, payment status and quota calculations are backend-authoritative.
- Parent orders and per-shop orders preserve independent fulfillment.
- Razorpay is restricted to shop registration and quota reset fees; grocery orders use COD.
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
