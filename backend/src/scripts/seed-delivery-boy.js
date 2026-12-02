require('dotenv').config();

const mongoose = require('mongoose');
const connectDatabase = require('../config/database');
const User = require('../models/user.model');

const ALLOWED_DEMO_EMAILS = new Set([
  'delivery_boy@gmail.com',
  'delivery_boy2@gmail.com',
]);

async function seedDeliveryBoy() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to create a demo delivery account when NODE_ENV=production.');
  }
  if (!process.argv.includes('--confirm-delivery-demo-seed')) {
    throw new Error('Pass --confirm-delivery-demo-seed to confirm this local-only account setup.');
  }

  const email = String(process.env.SEED_DELIVERY_BOY_EMAIL || '').trim().toLowerCase();
  const password = String(process.env.SEED_DELIVERY_BOY_PASSWORD || '');
  const name = String(process.env.SEED_DELIVERY_BOY_NAME || 'Demo Delivery Partner').trim();

  if (!ALLOWED_DEMO_EMAILS.has(email)) {
    throw new Error('For this demo seed, SEED_DELIVERY_BOY_EMAIL must be delivery_boy@gmail.com or delivery_boy2@gmail.com.');
  }
  if (password.length < 8 || password.length > 72) {
    throw new Error('SEED_DELIVERY_BOY_PASSWORD must contain 8 to 72 characters.');
  }
  if (!name) throw new Error('SEED_DELIVERY_BOY_NAME is required.');
  if (!process.env.MONGODB_URI) throw new Error('Set MONGODB_URI in backend/.env first.');

  let databaseName = '';
  try {
    databaseName = new URL(process.env.MONGODB_URI).pathname.replace(/^\//, '').split('/')[0];
  } catch {
    throw new Error('MONGODB_URI must be a valid MongoDB connection URI.');
  }
  if (!databaseName || /prod|production|live/i.test(databaseName)) {
    throw new Error('Refusing to seed a database whose name is empty or appears to be production.');
  }

  await connectDatabase();
  const existing = await User.findOne({ email }).select('+password +tokenVersion');
  if (existing && existing.role !== 'delivery_boy') {
    throw new Error('This email belongs to a different role. No account changes were made.');
  }

  if (existing) {
    existing.name = name;
    existing.password = password;
    existing.isActive = true;
    existing.tokenVersion = (existing.tokenVersion || 0) + 1;
    await existing.save();
    console.log('Existing demo delivery partner refreshed; previous sessions were invalidated.');
  } else {
    await User.create({ name, email, password, role: 'delivery_boy', isActive: true });
    console.log('Demo delivery partner created.');
  }

  console.log(`Local test login: ${email}`);
  console.log('Use the password configured in backend/.env (do not use this demo account in production).');
}

seedDeliveryBoy()
  .catch((error) => {
    console.error('Delivery partner demo seed failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
