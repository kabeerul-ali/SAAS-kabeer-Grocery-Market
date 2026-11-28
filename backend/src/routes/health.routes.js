const { Router } = require('express');
const mongoose = require('mongoose');

const router = Router();

router.get('/', (_req, res) => {
  const databaseReady = mongoose.connection.readyState === 1;
  res.status(databaseReady ? 200 : 503).json({
    success: databaseReady,
    data: {
      service: 'grocery-marketplace-api',
      status: databaseReady ? 'ok' : 'database_unavailable',
      timestamp: new Date().toISOString(),
    },
  });
});

module.exports = router;
