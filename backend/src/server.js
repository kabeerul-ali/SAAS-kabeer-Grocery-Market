require('dotenv').config();

const app = require('./app');
const connectDatabase = require('./config/database');

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  try {
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
      throw new Error('JWT_SECRET is required and must contain at least 32 characters. Configure backend/.env.');
    }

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
