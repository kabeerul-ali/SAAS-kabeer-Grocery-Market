const jwt = require('jsonwebtoken');
const AppError = require('../utils/app-error');

function authenticateShopRegistration(req, _res, next) {
  const authorization = req.headers.authorization || '';
  const [scheme, token] = authorization.split(' ');
  if (scheme !== 'Bearer' || !token) return next(new AppError('Verified shop registration session required', 401));

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (payload.purpose !== 'shop_registration' || !payload.registrationId) {
      return next(new AppError('Invalid shop registration session', 401));
    }
    req.shopRegistrationId = payload.registrationId;
    return next();
  } catch {
    return next(new AppError('Invalid or expired shop registration session', 401));
  }
}

module.exports = authenticateShopRegistration;
