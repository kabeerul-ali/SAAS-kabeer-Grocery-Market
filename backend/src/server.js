require('dotenv').config();

const { validateRuntimeConfig } = require('./config/runtime');
const connectDatabase = require('./config/database');

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  try {
    validateRuntimeConfig(process.env);
    const app = require('./app');
    await connectDatabase();
    app.listen(PORT, () => {
      console.log(`Grocery Marketplace API listening on port ${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start API:', error.message);
    process.exit(1);
  }
}

startServer();
