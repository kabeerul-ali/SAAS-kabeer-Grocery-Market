function notFound(req, res, _next) {
  res.status(404).json({
    success: false,
    error: { message: `Route not found: ${req.method} ${req.originalUrl}` },
  });
}

function errorHandler(error, _req, res, _next) {
  const statusCode = Number(error.statusCode) || 500;
  if (statusCode >= 500) {
    console.error(error);
  }

  res.status(statusCode).json({
    success: false,
    error: {
      message: statusCode >= 500 ? 'Internal server error' : error.message,
      ...(process.env.NODE_ENV !== 'production' && statusCode >= 500
        ? { details: error.message }
        : {}),
    },
  });
}

module.exports = { notFound, errorHandler };
