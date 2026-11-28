require('dotenv').config();

const mongoose = require('mongoose');
const connectDatabase = require('../config/database');
const User = require('../models/user.model');

async function createAdmin() {
  const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const name = String(process.env.ADMIN_NAME || 'Platform Administrator').trim();
  const password = String(process.env.ADMIN_PASSWORD || '');
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) throw new Error('Set a valid ADMIN_EMAIL in backend/.env');
  if (password.length < 12 || password.length > 72) throw new Error('ADMIN_PASSWORD must contain 12 to 72 characters');
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw new Error('Configure JWT_SECRET (32+ characters) first');

  await connectDatabase();
  const existing = await User.findOne({ email }).select('+password');
  if (existing) {
    throw new Error('An account already exists for ADMIN_EMAIL. No role changes were made. Use a new dedicated admin email.');
  }
  const admin = await User.create({ name, email, password, role: 'admin' });
  console.log(`Administrator created: ${admin.email}`);
}

createAdmin()
  .catch((error) => {
    console.error('Admin creation failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
