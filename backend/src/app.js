const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const { rateLimit } = require('express-rate-limit');
const { isOriginAllowed, parseTrustProxy } = require('./config/runtime');
const AppError = require('./utils/app-error');
const healthRoutes = require('./routes/health.routes');
const authRoutes = require('./routes/auth.routes');
const shopRegistrationRoutes = require('./routes/shop-registration.routes');
const publicShopRoutes = require('./routes/public-shop.routes');
const adminRoutes = require('./routes/admin.routes');
const productRoutes = require('./routes/product.routes');
const cartRoutes = require('./routes/cart.routes');
const addressRoutes = require('./routes/address.routes');
const orderRoutes = require('./routes/order.routes');
const ownerOrderRoutes = require('./routes/owner-order.routes');
const quotaRoutes = require('./routes/quota.routes');
const reviewRoutes = require('./routes/review.routes');
const adminReviewRoutes = require('./routes/admin-review.routes');
const customerRoutes = require('./routes/customer.routes');
const customerOrderRoutes = require('./routes/customer-order.routes');
const ownerShopRoutes = require('./routes/owner-shop.routes');
const notificationRoutes = require('./routes/notification.routes');
const deliveryRoutes = require('./routes/delivery.routes');
const { notFound, errorHandler } = require('./middleware/error.middleware');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', parseTrustProxy(process.env.TRUST_PROXY));
app.use(helmet());
app.use(cors({
  origin: (origin, callback) => {
    if (isOriginAllowed(origin)) return callback(null, true);
    return callback(new AppError('Origin is not allowed by this API.', 403));
  },
  credentials: true,
}));
app.use(express.json({
  limit: '1mb',
  verify: (req, _res, buffer) => {
    if (req.originalUrl === '/api/shops/registration/payment/webhook') req.rawBody = Buffer.from(buffer);
  },
}));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use('/api', rateLimit({
  windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  limit: Number(process.env.RATE_LIMIT_MAX_REQUESTS) || 100,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
}));

app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/delivery', deliveryRoutes);
app.use('/api/customer', customerRoutes);
app.use('/api/orders', customerOrderRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/addresses', addressRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/owner/shop', ownerShopRoutes);
app.use('/api/owner/orders', ownerOrderRoutes);
app.use('/api/owner/quota', quotaRoutes.ownerRouter);
app.use('/api/admin/quotas', quotaRoutes.adminRouter);
app.use('/api/shops/registration', shopRegistrationRoutes);
app.use('/api/shops', publicShopRoutes);
app.use('/api/admin/product-categories', productRoutes.adminCategoryRouter);
app.use('/api/admin', adminRoutes);
app.use('/api/admin/reviews', adminReviewRoutes);
app.use('/api/products', productRoutes.publicRouter);
app.use('/api/owner/products', productRoutes.ownerRouter);
app.use(notFound);
app.use(errorHandler);

module.exports = app;
