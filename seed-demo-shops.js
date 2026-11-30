/* Development-only additive seed for three Faridabad test shops.
 * Run from repository root:
 *   node .\seed-demo-shops.js --confirm-demo-seed
 * Loads backend/.env. Never deletes records or overwrites non-seed records.
 */
const path = require('node:path');
const ROOT = __dirname;
const BACKEND = path.join(ROOT, 'backend');
const resolveBackend = (name) => require(require.resolve(name, { paths: [BACKEND] }));
resolveBackend('dotenv').config({ path: path.join(BACKEND, '.env') });

const mongoose = resolveBackend('mongoose');
const bcrypt = resolveBackend('bcryptjs');
const connectDatabase = require(path.join(BACKEND, 'src/config/database'));
const User = require(path.join(BACKEND, 'src/models/user.model'));
const Shop = require(path.join(BACKEND, 'src/models/shop.model'));
const Payment = require(path.join(BACKEND, 'src/models/payment.model'));
const Product = require(path.join(BACKEND, 'src/models/product.model'));
const ProductCategory = require(path.join(BACKEND, 'src/models/product-category.model'));
const InventoryMovement = require(path.join(BACKEND, 'src/models/inventory-movement.model'));

const PASSWORD = 'mmmmmmmmmmmm';
const CONFIRM_FLAG = '--confirm-demo-seed';
const BASE = { lat: 28.429150445948814, lng: 77.3778675336712 };
const REGISTRATION_FEE_PAISE = Math.round(Number(process.env.SHOP_REGISTRATION_FEE || 2000) * 100);
const QUOTA_PAISE = Math.round(Number(process.env.SHOP_ORDER_QUOTA || 10000) * 100);

const categories = [
  ['Fruits', 'Fresh seasonal fruits'],
  ['Vegetables', 'Fresh daily vegetables'],
  ['Dairy & Eggs', 'Milk, curd, paneer and eggs'],
  ['Staples', 'Rice, flour, pulses, salt and cooking essentials'],
  ['Beverages', 'Packaged water, juices and soft drinks'],
  ['Snacks', 'Biscuits, namkeen, noodles and packaged snacks'],
  ['Personal Care', 'Daily personal care products'],
  ['Household', 'Cleaning and household essentials'],
  ['Bakery', 'Bread, rusk and bakery products'],
];

const photos = {
  dairy: 'photo-1563636619-e9143da7973b',
  curd: 'photo-1488477181946-6428a0291777',
  paneer: 'photo-1631452180519-c014fe946bc7',
  salt: 'photo-1518843875459-f738682238a6',
  atta: 'photo-1509440159596-0249088772ff',
  oil: 'photo-1474979266404-7eaacbcd87c5',
  rice: 'photo-1586201375761-83865001e31c',
  pulses: 'photo-1515543904379-3d757afe72e4',
  banana: 'photo-1571771894821-ce9b6c11b08e',
  apple: 'photo-1560806887-1e4cd0b6cbd6',
  orange: 'photo-1547514701-42782101795e',
  potato: 'photo-1518977676601-b53f82aba655',
  tomato: 'photo-1546094096-0df4bcaaa337',
  cookies: 'photo-1558961363-fa8fdf82db35',
  chips: 'photo-1566478989037-eec170784d0b',
  beverage: 'photo-1622597467836-f3285f2131b8',
  water: 'photo-1564419320461-6870880221ad',
  soap: 'photo-1600857544200-b2f666a9a2ec',
  detergent: 'photo-1585421514284-efb74c2b69ba',
  eggs: 'photo-1506976785307-8732e854ad03',
  bread: 'photo-1509440159596-0249088772ff',
  vegetable: 'photo-1542838132-92c53300491e',
};

const shops = [
  {
    key: 'faridabad-test-shop-1',
    name: 'Kabeer Daily Grocery',
    ownerName: 'Test Owner One',
    email: 'managerkabeerulali@gmail.com',
    phone: '+919900001101',
    address: 'Test Shop 1, near supplied test location, Faridabad, Haryana, India',
    offset: { lat: 0.0012, lng: 0.0010 },
    products: [
      ['Amul Taaza Toned Milk 500 ml', 'Amul toned milk pouch, 500 ml', 'Dairy & Eggs', 34, 35, 'packet', 'dairy'],
      ['Amul Gold Full Cream Milk 500 ml', 'Amul full cream milk pouch, 500 ml', 'Dairy & Eggs', 35, 25, 'packet', 'dairy'],
      ['Mother Dairy Classic Dahi 400 g', 'Plain set curd, 400 g cup', 'Dairy & Eggs', 42, 20, 'packet', 'curd'],
      ['Amul Malai Paneer 200 g', 'Fresh paneer, 200 g pack', 'Dairy & Eggs', 92, 15, 'packet', 'paneer'],
      ['Amul Butter 100 g', 'Pasteurised butter, 100 g pack', 'Dairy & Eggs', 60, 20, 'packet', 'dairy'],
      ['Farm Eggs 6 pcs', 'Farm fresh eggs, pack of six', 'Dairy & Eggs', 48, 30, 'packet', 'eggs'],
      ['Aashirvaad Superior MP Atta 5 kg', 'Whole wheat flour, 5 kg bag', 'Staples', 285, 16, 'packet', 'atta'],
      ['India Gate Classic Basmati Rice 1 kg', 'Basmati rice, 1 kg pack', 'Staples', 215, 18, 'packet', 'rice'],
      ['Tata Salt 1 kg', 'Iodised salt, 1 kg pack', 'Staples', 28, 45, 'packet', 'salt'],
      ['Fortune Sunflower Oil 1 L', 'Refined sunflower oil, 1 litre pouch', 'Staples', 155, 22, 'litre', 'oil'],
      ['Tata Sampann Toor Dal 1 kg', 'Unpolished toor dal, 1 kg pack', 'Staples', 168, 18, 'packet', 'pulses'],
      ['Tata Sampann Moong Dal 500 g', 'Yellow moong dal, 500 g pack', 'Staples', 82, 20, 'packet', 'pulses'],
      ['Rajma Chitra 500 g', 'Whole kidney beans, 500 g pack', 'Staples', 78, 20, 'packet', 'pulses'],
      ['Maggi 2-Minute Masala Noodles 70 g', 'Masala instant noodles, 70 g pack', 'Snacks', 14, 60, 'packet', 'cookies'],
      ['Parle-G Original Biscuits 800 g', 'Glucose biscuits, family pack 800 g', 'Snacks', 82, 20, 'packet', 'cookies'],
      ['Britannia Good Day Butter Cookies 200 g', 'Butter cookies, 200 g pack', 'Snacks', 38, 25, 'packet', 'cookies'],
      ['Tata Tea Premium 250 g', 'Black tea, 250 g pouch', 'Beverages', 145, 16, 'packet', 'beverage'],
      ['Nescafe Classic Coffee 45 g', 'Instant coffee jar, 45 g', 'Beverages', 165, 12, 'packet', 'beverage'],
      ['Surf Excel Easy Wash 1 kg', 'Detergent powder, 1 kg pack', 'Household', 125, 14, 'packet', 'detergent'],
    ],
  },
  {
    key: 'faridabad-test-shop-2',
    name: 'Ali Fresh Fruits & Vegetables',
    ownerName: 'Test Owner Two',
    email: 'alifruitshop4u@gmail.com',
    phone: '+919900001102',
    address: 'Test Shop 2, near supplied test location, Faridabad, Haryana, India',
    offset: { lat: -0.0020, lng: 0.0022 },
    products: [
      ['Fresh Banana 1 dozen', 'Naturally ripened bananas, one dozen', 'Fruits', 60, 35, 'dozen', 'banana'],
      ['Shimla Apple 1 kg', 'Crisp red apples, sold by weight', 'Fruits', 165, 25, 'kg', 'apple'],
      ['Nagpur Orange 1 kg', 'Juicy seasonal oranges', 'Fruits', 95, 24, 'kg', 'orange'],
      ['Pomegranate 1 kg', 'Fresh pomegranates', 'Fruits', 180, 18, 'kg', 'apple'],
      ['Papaya 1 kg', 'Fresh ripe papaya', 'Fruits', 55, 20, 'kg', 'vegetable'],
      ['Watermelon 1 kg', 'Fresh seasonal watermelon', 'Fruits', 35, 30, 'kg', 'vegetable'],
      ['Green Grapes 500 g', 'Fresh seedless green grapes, 500 g', 'Fruits', 65, 22, 'packet', 'apple'],
      ['Sweet Lime Mosambi 1 kg', 'Fresh mosambi citrus fruit', 'Fruits', 85, 20, 'kg', 'orange'],
      ['Fresh Potato 1 kg', 'Everyday table potatoes', 'Vegetables', 32, 60, 'kg', 'potato'],
      ['Fresh Onion 1 kg', 'Medium red onions', 'Vegetables', 38, 55, 'kg', 'potato'],
      ['Fresh Tomato 1 kg', 'Ripe red tomatoes', 'Vegetables', 42, 45, 'kg', 'tomato'],
      ['Green Capsicum 500 g', 'Fresh green capsicum, 500 g', 'Vegetables', 38, 25, 'packet', 'tomato'],
      ['Cauliflower 1 pc', 'Fresh medium cauliflower', 'Vegetables', 35, 20, 'piece', 'vegetable'],
      ['Cucumber 1 kg', 'Fresh green cucumber', 'Vegetables', 40, 28, 'kg', 'vegetable'],
      ['Carrot 1 kg', 'Fresh red carrots', 'Vegetables', 55, 25, 'kg', 'potato'],
      ['Spinach 1 bunch', 'Fresh spinach bunch', 'Vegetables', 25, 30, 'piece', 'vegetable'],
      ['Green Peas 500 g', 'Fresh green peas, 500 g', 'Vegetables', 55, 20, 'packet', 'vegetable'],
      ['Lemon 250 g', 'Fresh lemons, 250 g pack', 'Vegetables', 25, 24, 'packet', 'orange'],
      ['Coriander Leaves 1 bunch', 'Fresh coriander bunch', 'Vegetables', 15, 30, 'piece', 'vegetable'],
    ],
  },
  {
    key: 'faridabad-test-shop-3',
    name: 'Kabir General & Snacks Store',
    ownerName: 'Test Owner Three',
    email: 'alibhaikabirulali@gmail.com',
    phone: '+919900001103',
    address: 'Test Shop 3, near supplied test location, Faridabad, Haryana, India',
    offset: { lat: 0.0024, lng: -0.0021 },
    products: [
      ['Haldiram Aloo Bhujia 200 g', 'Classic aloo bhujia namkeen, 200 g', 'Snacks', 55, 24, 'packet', 'chips'],
      ['Lay’s Classic Salted 52 g', 'Classic salted potato chips, 52 g', 'Snacks', 20, 40, 'packet', 'chips'],
      ['Bingo! Mad Angles 60 g', 'Masala triangle chips, 60 g pack', 'Snacks', 20, 35, 'packet', 'chips'],
      ['Parle-G Gold 250 g', 'Glucose biscuits, 250 g pack', 'Snacks', 30, 30, 'packet', 'cookies'],
      ['Britannia Marie Gold 250 g', 'Marie biscuits, 250 g pack', 'Snacks', 45, 24, 'packet', 'cookies'],
      ['Cadbury Dairy Milk 50 g', 'Milk chocolate bar, 50 g', 'Snacks', 45, 20, 'piece', 'cookies'],
      ['Cadbury Oreo Chocolate Cream 120 g', 'Chocolate cream sandwich biscuits, 120 g', 'Snacks', 35, 24, 'packet', 'cookies'],
      ['Nestle KitKat 4 Finger 37.3 g', 'Wafer chocolate bar, 37.3 g', 'Snacks', 30, 25, 'piece', 'cookies'],
      ['Maggi Masala Noodles 280 g', 'Instant masala noodles, 4 pack', 'Snacks', 60, 22, 'packet', 'cookies'],
      ['Britannia Whole Wheat Bread 400 g', 'Whole wheat sliced bread, 400 g', 'Bakery', 48, 18, 'packet', 'bread'],
      ['Modern White Bread 400 g', 'White sandwich bread, 400 g', 'Bakery', 40, 16, 'packet', 'bread'],
      ['Britannia Rusk Toast 300 g', 'Crispy wheat rusk, 300 g pack', 'Bakery', 55, 18, 'packet', 'bread'],
      ['Bisleri Packaged Water 1 L', 'Packaged drinking water, 1 litre', 'Beverages', 20, 48, 'piece', 'water'],
      ['Coca-Cola Original 750 ml', 'Carbonated soft drink, 750 ml bottle', 'Beverages', 40, 24, 'piece', 'beverage'],
      ['Real Fruit Power Mango 1 L', 'Mango fruit beverage, 1 litre', 'Beverages', 120, 14, 'piece', 'beverage'],
      ['Tropicana Orange Delight 1 L', 'Orange fruit beverage, 1 litre', 'Beverages', 115, 14, 'piece', 'beverage'],
      ['Kissan Fresh Tomato Ketchup 500 g', 'Tomato ketchup, 500 g bottle', 'Staples', 105, 14, 'piece', 'tomato'],
      ['MDH Chunky Chat Masala 100 g', 'Chat masala spice blend, 100 g', 'Staples', 68, 18, 'packet', 'pulses'],
      ['Dabur Real Honey 500 g', 'Packaged honey, 500 g bottle', 'Staples', 225, 10, 'piece', 'beverage'],
      ['Dettol Original Soap 4 x 75 g', 'Bathing soap multipack, 4 bars', 'Personal Care', 135, 12, 'packet', 'soap'],
    ],
  },
];

function slugify(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
function imageUrl(key) {
  const id = photos[key] || photos.vegetable;
  return 'https://images.unsplash.com/' + id + '?auto=format&fit=crop&w=900&q=85';
}
function assertSafeTarget() {
  if (process.env.NODE_ENV === 'production') throw new Error('Refusing to run demo seed when NODE_ENV=production.');
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is missing. Configure backend/.env.');
  if (!process.argv.includes(CONFIRM_FLAG)) {
    throw new Error('Confirmation required. Run: node .\\seed-demo-shops.js ' + CONFIRM_FLAG);
  }
  const parsed = new URL(process.env.MONGODB_URI);
  const dbName = decodeURIComponent(parsed.pathname.replace(/^\/+/, '').split('/')[0] || '');
  if (!dbName) throw new Error('MONGODB_URI must include an explicit database name.');
  if (/prod(uction)?/i.test(dbName)) throw new Error('Refusing to seed production-looking database: ' + dbName);
  if (!Number.isSafeInteger(REGISTRATION_FEE_PAISE) || REGISTRATION_FEE_PAISE < 1) throw new Error('Invalid SHOP_REGISTRATION_FEE.');
  if (!Number.isSafeInteger(QUOTA_PAISE) || QUOTA_PAISE < 1) throw new Error('Invalid SHOP_ORDER_QUOTA.');
  return dbName;
}
async function getCategories() {
  const result = new Map();
  for (const [name, description] of categories) {
    const slug = slugify(name);
    let category = await ProductCategory.findOne({ slug });
    if (!category) category = await ProductCategory.create({ name, slug, description, isActive: true });
    else if (!category.isActive) throw new Error('Category "' + name + '" exists but is inactive. Activate it in admin; seed did not modify it.');
    result.set(name, category);
  }
  return result;
}
async function getOwnerAndExistingRecords(data) {
  const owner = await User.findOne({ email: data.email }).select('+password');
  if (!owner) return { owner: null, shop: null, payment: null };
  if (owner.role !== 'shop_owner') throw new Error(data.email + ' belongs to another role. No data changed.');
  const shop = await Shop.findOne({ owner: owner._id });
  if (shop) {
    const payment = await Payment.findById(shop.registrationPayment);
    if (!payment || payment.metadata?.seedKey !== data.key) {
      throw new Error(data.email + ' is already linked to a non-seed shop. Refusing to overwrite it.');
    }
    return { owner, shop, payment };
  }
  const payment = await Payment.findOne({ providerOrderId: 'demo_seed_' + data.key });
  if (payment && payment.metadata?.seedKey === data.key) {
    return { owner, shop: null, payment };
  }

  // Recover safely if a previous run created the test owner but failed before
  // inserting its payment/shop. Match all seed identity fields and password.
  const matchesInterruptedSeed =
    owner.name === data.ownerName &&
    owner.phone === data.phone &&
    await bcrypt.compare(PASSWORD, owner.password);
  if (matchesInterruptedSeed && !payment) {
    console.log('  Recovering incomplete owner account from earlier seed attempt.');
    return { owner, shop: null, payment: null };
  }

  throw new Error(data.email + ' already exists without this seed marker. Refusing to reset or repurpose the account.');
}
async function getOrCreatePayment(data, existingPayment) {
  if (existingPayment) return existingPayment;
  const providerOrderId = 'demo_seed_' + data.key;
  const collision = await Payment.findOne({ providerOrderId });
  if (collision && collision.metadata?.seedKey !== data.key) throw new Error('Payment reference collision: ' + providerOrderId);
  if (collision) return collision;
  return Payment.create({
    type: 'shop_registration',
    status: 'failed',
    amount: REGISTRATION_FEE_PAISE,
    currency: 'INR',
    provider: 'razorpay',
    providerOrderId,
    // Omit providerPaymentId until Razorpay returns a real ID. The database
    // has a unique sparse index; explicitly storing null collides on reruns.
    shop: null,
    metadata: {
      seed: true,
      seedKey: data.key,
      ownerEmail: data.email,
      note: 'Development fixture only. No Razorpay order/payment was created; status intentionally remains failed.',
    },
  });
}
async function getOrCreateShop(data, owner, payment, existingShop) {
  if (existingShop) return existingShop;
  const shop = await Shop.create({
    name: data.name,
    owner: owner._id,
    address: data.address,
    location: { type: 'Point', coordinates: [BASE.lng + data.offset.lng, BASE.lat + data.offset.lat] },
    ownerName: data.ownerName,
    ownerEmail: data.email,
    ownerPhone: data.phone,
    registrationStatus: 'pending_approval',
    isActive: false,
    isAcceptingOrders: false,
    quotaLimitPaise: QUOTA_PAISE,
    quotaConsumedPaise: 0,
    quotaBlocked: false,
    registrationPayment: payment._id,
  });
  payment.shop = shop._id;
  await payment.save();
  return shop;
}
async function seedProducts(data, owner, shop, categoryMap) {
  let inserted = 0;
  let skipped = 0;
  for (const [name, description, categoryName, rupees, stock, unit, photoKey] of data.products) {
    const category = categoryMap.get(categoryName);
    if (!category) throw new Error('Missing category: ' + categoryName);
    const existing = await Product.findOne({ shop: shop._id, name });
    if (existing) {
      if (!String(existing.image?.publicId || '').startsWith('seed-demo/' + data.key + '/')) {
        throw new Error('Product "' + name + '" exists as non-seed data in ' + data.name + '. Refusing to overwrite.');
      }
      skipped += 1;
      continue;
    }
    const product = await Product.create({
      shop: shop._id,
      owner: owner._id,
      name,
      description,
      category: category._id,
      image: { url: imageUrl(photoKey), publicId: 'seed-demo/' + data.key + '/' + slugify(name) },
      pricePaise: Math.round(rupees * 100),
      stockQuantity: stock,
      unit,
      isAvailable: stock > 0,
      isActive: true,
    });
    await InventoryMovement.create({
      product: product._id,
      shop: shop._id,
      owner: owner._id,
      type: 'opening_stock',
      quantityChange: stock,
      quantityBefore: 0,
      quantityAfter: stock,
      reason: 'Additive demo seed opening stock; existing inventory was not changed.',
      actor: owner._id,
    });
    inserted += 1;
  }
  return { inserted, skipped };
}
async function main() {
  const dbName = assertSafeTarget();
  await connectDatabase();
  console.log('Connected database: ' + dbName);
  console.log('ADD-ONLY mode: no existing records will be deleted.');
  const categoryMap = await getCategories();
  let totalInserted = 0;
  let totalSkipped = 0;
  for (const data of shops) {
    let records = await getOwnerAndExistingRecords(data);
    let owner = records.owner;
    if (!owner) {
      owner = await User.create({
        name: data.ownerName,
        email: data.email,
        phone: data.phone,
        password: await bcrypt.hash(PASSWORD, 12),
        role: 'shop_owner',
        isActive: true,
      });
    }
    const payment = await getOrCreatePayment(data, records.payment);
    const shop = await getOrCreateShop(data, owner, payment, records.shop);
    const counts = await seedProducts(data, owner, shop, categoryMap);
    totalInserted += counts.inserted;
    totalSkipped += counts.skipped;
    console.log('\n' + shop.name);
    console.log('  Owner: ' + data.email);
    console.log('  Shop ID: ' + shop._id);
    console.log('  Status: ' + shop.registrationStatus);
    console.log('  Products added: ' + counts.inserted + '; already seeded: ' + counts.skipped);
  }
  console.log('\nSeed completed. Shops: ' + shops.length + '; products added: ' + totalInserted + '; products already present: ' + totalSkipped);
  console.log('Test owner password: ' + PASSWORD);
  console.log('Payment fixtures remain FAILED (not captured). Shops stay pending approval, inactive and not publicly orderable.');
  console.log('Shop names/addresses and stock are fictional development fixtures. Prices are indicative, not live quotes.');
}
main()
  .catch((error) => {
    console.error('\nDemo seed failed: ' + error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => {});
  });
