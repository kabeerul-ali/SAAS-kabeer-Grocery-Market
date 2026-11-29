require('dotenv').config();

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const connectDatabase = require('../config/database');
const User = require('../models/user.model');
const Shop = require('../models/shop.model');
const Payment = require('../models/payment.model');
const Product = require('../models/product.model');
const ProductCategory = require('../models/product-category.model');
const InventoryMovement = require('../models/inventory-movement.model');

const BASE = { lat: 28.42104, lng: 77.36673 }; // Sector 89 locality reference; shop pins are illustrative test coordinates.
const DEMO_PASSWORD = process.env.SEED_OWNER_PASSWORD || 'Demo@12345';
const ADDRESS = 'Sector 89, Faridabad, Haryana 121002, India';

const categories = [
  ['Fruits', 'Fresh seasonal fruits'],
  ['Vegetables', 'Daily fresh vegetables'],
  ['Dairy & Eggs', 'Milk, curd, paneer and eggs'],
  ['Staples', 'Atta, rice, pulses and cooking essentials'],
  ['Beverages', 'Water, juices and soft drinks'],
  ['Snacks', 'Biscuits, namkeen and packaged snacks'],
  ['Personal Care', 'Everyday personal care essentials'],
];

const shops = [
  {
    key: 'shop1', name: 'Shop1 Fresh Grocery', ownerName: 'shop1', phone: '9990000001',
    offset: [0.0000, 0.0000], address: 'Shop 1, Main Market, Sector 89, Faridabad, Haryana 121002, India',
    products: [
      ['Amul Taaza Toned Milk', 'Fresh toned milk, 1 litre pouch', 'Dairy & Eggs', _id('milk'), 68, 30, 'litre', 'photo-1563636619-e9143da7973b'],
      ['Amul Masti Dahi', 'Plain fresh curd, 400 g cup', 'Dairy & Eggs', _id('curd'), 38, 24, 'packet', 'photo-1488477181946-6428a0291777'],
      ['Mother Dairy Paneer', 'Fresh paneer, 200 g pack', 'Dairy & Eggs', _id('paneer'), 90, 15, 'packet', 'photo-1631452180519-c014fe946bc7'],
      ['Tata Salt', ' iodised salt, 1 kg pack', 'Staples', _id('salt'), 28, 50, 'packet', 'photo-1518843875459-f738682238a6'],
      ['Aashirvaad Atta', 'Whole wheat flour, 5 kg bag', 'Staples', _id('atta'), 265, 18, 'packet', 'photo-1509440159596-0249088772ff'],
      ['Fortune Sunflower Oil', 'Refined sunflower oil, 1 litre pouch', 'Staples', _id('oil'), 155, 20, 'litre', 'photo-1474979266404-7eaacbcd87c5'],
    ],
  },
  {
    key: 'shop2', name: 'Shop2 Fruits & Veggies', ownerName: 'shop2', phone: '9990000002',
    offset: [0.0010, 0.0005], address: 'Shop 2, Sector 89 Market Road, Faridabad, Haryana 121002, India',
    products: [
      ['Fresh Banana', 'Naturally ripened bananas', 'Fruits', _id('banana'), 60, 35, 'dozen', 'photo-1571771894821-ce9b6c11b08e'],
      ['Shimla Apple', 'Crisp red apples', 'Fruits', _id('apple'), 160, 25, 'kg', 'photo-1560806887-1e4cd0b6cbd6'],
      ['Nagpur Orange', 'Juicy seasonal oranges', 'Fruits', _id('orange'), 90, 20, 'kg', 'photo-1547514701-42782101795e'],
      ['Fresh Potato', 'Everyday table potatoes', 'Vegetables', _id('potato'), 30, 60, 'kg', 'photo-1518977676601-b53f82aba655'],
      ['Fresh Onion', 'Medium size red onions', 'Vegetables', _id('onion'), 35, 55, 'kg', 'photo-1518977676601-b53f82aba655'],
      ['Fresh Tomato', 'Ripe red tomatoes', 'Vegetables', _id('tomato'), 40, 40, 'kg', 'photo-1546094096-0df4bcaaa337'],
    ],
  },
  {
    key: 'shop3', name: 'Shop3 Daily Needs', ownerName: 'shop3', phone: '9990000003',
    offset: [-0.0008, 0.0012], address: 'Shop 3, Residential Market, Sector 89, Faridabad, Haryana 121002, India',
    products: [
      ['India Gate Basmati Rice', 'Classic basmati rice, 1 kg', 'Staples', _id('rice'), 145, 25, 'kg', 'photo-1586201375761-83865001e31c'],
      ['Tata Sampann Toor Dal', 'Premium split pigeon peas, 1 kg', 'Staples', _id('toor'), 165, 20, 'kg', 'photo-1515543904379-3d757afe72e4'],
      ['Rajma Chitra', 'Whole kidney beans, 1 kg', 'Staples', _id('rajma'), 145, 18, 'kg', 'photo-1515543904379-3d757afe72e4'],
      ['Moong Dal', 'Yellow split moong dal, 1 kg', 'Staples', _id('moong'), 135, 18, 'kg', 'photo-1515543904379-3d757afe72e4'],
      ['Sugar', 'Refined white sugar, 1 kg', 'Staples', _id('sugar'), 48, 40, 'kg', 'photo-1581441363689-1f3c3c414635'],
      ['Besan', 'Gram flour, 500 g pack', 'Staples', _id('besan'), 62, 24, 'packet', 'photo-1601050690597-df0568f70950'],
    ],
  },
  {
    key: 'shop4', name: 'Shop4 Dairy & Bakery', ownerName: 'shop4', phone: '9990000004',
    offset: [0.0015, -0.0010], address: 'Shop 4, Community Shopping Complex, Sector 89, Faridabad, Haryana 121002, India',
    products: [
      ['Amul Gold Full Cream Milk', 'Full cream milk, 500 ml pouch', 'Dairy & Eggs', _id('goldmilk'), 34, 35, 'packet', 'photo-1563636619-e9143da7973b'],
      ['Amul Butter', 'Pasteurised butter, 100 g pack', 'Dairy & Eggs', _id('butter'), 60, 20, 'packet', 'photo-1589985270826-4b7bb135bc9d'],
      ['Farm Fresh Eggs', 'Farm eggs, pack of 6', 'Dairy & Eggs', _id('eggs'), 48, 30, 'packet', 'photo-1506976785307-8732e854ad03'],
      ['Brown Bread', 'Whole wheat brown bread, 400 g', 'Dairy & Eggs', _id('bread'), 45, 18, 'packet', 'photo-1509440159596-0249088772ff'],
      ['Britannia Good Day', 'Butter cookies, 200 g pack', 'Snacks', _id('cookies'), 35, 25, 'packet', 'photo-1558961363-fa8fdf82db35'],
      ['Amul Cheese Slices', 'Processed cheese slices,  cheddar style, 200 g', 'Dairy & Eggs', _id('cheese'), 145, 12, 'packet', 'photo-1486297678162-eb2a19b0a32d'],
    ],
  },
  {
    key: 'shop5', name: 'Shop5 Snacks & Beverages', ownerName: 'shop5', phone: '9990000005',
    offset: [-0.0014, -0.0007], address: 'Shop 5, Sector 89 Main Market, Faridabad, Haryana 121002, India',
    products: [
      ['Coca-Cola', 'Carbonated soft drink, 750 ml bottle', 'Beverages', _id('coke'), 40, 24, 'piece', 'photo-1554866585-cd94860890b7'],
      ['Bisleri Mineral Water', 'Packaged drinking water, 1 litre', 'Beverages', _id('water'), 20, 48, 'piece', 'photo-1564419320461-6870880221ad'],
      ['Real Mango Juice', 'Mango fruit beverage, 1 litre', 'Beverages', _id('juice'), 110, 15, 'piece', 'photo-1622597467836-f3285f2131b8'],
      ['Haldirams Aloo Bhujia', 'Classic aloo bhujia namkeen, 200 g', 'Snacks', _id('bhujia'), 55, 25, 'packet', 'photo-1599490659213-e2b9527bd087'],
      ['Lays Classic Salted', 'Potato chips, sharing pack', 'Snacks', _id('chips'), 20, 40, 'packet', 'photo-1566478989037-eec170784d0b'],
      ['Parle-G Biscuits', 'Glucose biscuits,  family pack', 'Snacks', _id('parleg'), 30, 35, 'packet', 'photo-1558961363-fa8fdf82db35'],
    ],
  },
];

function _id(value) { return value; }

function imageUrl(photoId) {
  return `https://images.unsplash.com/${photoId}?auto=format&fit=crop&w=900&q=85`;
}

async function seed() {
  if (process.env.NODE_ENV === 'production') throw new Error('Refusing to seed when NODE_ENV=production.');
  if (!process.env.MONGODB_URI) throw new Error('Set MONGODB_URI in backend/.env first.');
  if (DEMO_PASSWORD.length < 12) throw new Error('SEED_OWNER_PASSWORD must be at least 12 characters.');
  await connectDatabase();

  const categoryByName = new Map();
  for (const [name, description] of categories) {
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const category = await ProductCategory.findOneAndUpdate(
      { slug }, { $set: { name, description, isActive: true }, $setOnInsert: { slug } },
      { new: true, upsert: true, runValidators: true },
    );
    categoryByName.set(name, category);
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  let productCount = 0;
  for (const shopData of shops) {
    const email = `${shopData.key}@freshlocal.test`;
    let owner = await User.findOne({ email });
    if (owner && owner.role !== 'shop_owner') {
      throw new Error(`Refusing to change role for existing account ${email}.`);
    }
    if (!owner) {
      owner = await User.create({
        name: shopData.ownerName, email, phone: shopData.phone,
        password: passwordHash, role: 'shop_owner', isActive: true,
      });
    } else {
      owner.name = shopData.ownerName;
      owner.phone = shopData.phone;
      owner.isActive = true;
      await owner.save();
    }

    const payment = await Payment.findOneAndUpdate(
      { providerOrderId: `seed_registration_${shopData.key}` },
      { $set: {
        type: 'shop_registration', status: 'captured', amount: 200000, currency: 'INR',
        provider: 'razorpay', providerPaymentId: `seed_payment_${shopData.key}`,
        capturedAt: new Date(), metadata: { seed: true, note: 'Development fixture only; no money was charged.' },
      } },
      { new: true, upsert: true, runValidators: true },
    );

    const lat = BASE.lat + shopData.offset[0];
    const lng = BASE.lng + shopData.offset[1];
    const shop = await Shop.findOneAndUpdate(
      { owner: owner._id },
      { $set: {
        name: shopData.name, address: shopData.address,
        location: { type: 'Point', coordinates: [lng, lat] },
        ownerName: shopData.ownerName, ownerEmail: email, ownerPhone: shopData.phone,
        registrationStatus: 'active', isActive: true, isAcceptingOrders: true,
        registrationPayment: payment._id, approvedAt: new Date(),
      } },
      { new: true, upsert: true, runValidators: true },
    );

    for (const [name, description, categoryName, sku, price, stock, unit, photoId] of shopData.products) {
      const category = categoryByName.get(categoryName);
      const existing = await Product.findOne({ shop: shop._id, name });
      const product = await Product.findOneAndUpdate(
        { shop: shop._id, name },
        { $set: {
          owner: owner._id, description, category: category._id,
          image: { url: imageUrl(photoId), publicId: `seed-external/${sku}` },
          pricePaise: price * 100, unit, stockQuantity: stock,
          isAvailable: true, isActive: true,
        } },
        { new: true, upsert: true, runValidators: true },
      );
      if (!existing) {
        await InventoryMovement.create({
          product: product._id, shop: shop._id, owner: owner._id,
          type: 'opening_stock', quantityChange: stock, quantityBefore: 0,
          quantityAfter: stock, reason: 'Demo seed opening stock', actor: owner._id,
        });
      }
      productCount += 1;
    }
    console.log(`Seeded ${shopData.name} — owner login: ${email}`);
  }

  console.log('\nFaridabad Sector 89 demo data is ready.');
  console.log(`Shops: ${shops.length} | Product rows processed: ${productCount} | Categories: ${categories.length}`);
  console.log(`Owner password for all demo accounts: ${DEMO_PASSWORD}`);
  console.log('These are fictional demo shops and indicative sample prices, not real registered businesses or live market quotes.');
}

seed()
  .catch((error) => {
    console.error('Demo seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
