const mongoose = require('mongoose');

async function connectDatabase() {
  const { MONGODB_URI } = process.env;
  if (!MONGODB_URI) {
    throw new Error('MONGODB_URI is required. Configure backend/.env before starting the API.');
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(MONGODB_URI);
  console.log('MongoDB connected');
}

module.exports = connectDatabase;
