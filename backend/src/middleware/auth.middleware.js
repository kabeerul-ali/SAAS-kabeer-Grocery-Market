const jwt = require('jsonwebtoken');
const User = require('../models/user.model');
const AppError = require('../utils/app-error');
const asyncHandler = require('../utils/async-handler');

const authenticate = asyncHandler(async (req, _res, next) => {
  const authorization = req.headers.authorization || '';
  const [scheme, token] = authorization.split(' ');
  if (scheme !== 'Bearer' || !token) throw new AppError('Authentication required', 401);

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    throw new AppError('Invalid or expired access token', 401);
  }

  const user = await User.findById(payload.sub).select('+tokenVersion');
  if (!user || !user.isActive || user.tokenVersion !== payload.tokenVersion) {
    throw new AppError('Session is no longer valid', 401);
  }

  req.user = user.toSafeObject();
  next();
});

function authorize(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(new AppError('Authentication required', 401));
    if (!roles.includes(req.user.role)) return next(new AppError('You do not have permission to perform this action', 403));
    return next();
  };
}

module.exports = { authenticate, authorize };
