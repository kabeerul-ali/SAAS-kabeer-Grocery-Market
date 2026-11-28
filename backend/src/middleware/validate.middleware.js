const AppError = require('../utils/app-error');

function validate(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse({ body: req.body, params: req.params, query: req.query });
    if (!result.success) {
      const message = result.error.issues.map((issue) => issue.message).join(', ');
      return next(new AppError(message || 'Invalid request data', 400));
    }
    req.validated = result.data;
    return next();
  };
}

module.exports = validate;
