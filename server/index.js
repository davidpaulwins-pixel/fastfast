import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import express from 'express';
import bcrypt from 'bcryptjs';
import {
  createTransferRecipient,
  finalizeTransfer,
  initiateTransfer,
  initializeTransaction,
  isValidWebhookSignature,
  listBanks,
  paystackConfigured,
  resendTransferOtp,
  verifyTransaction,
  verifyTransfer,
} from './paystack.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, 'catalog.json'), 'utf8'));
const CITY_MAP = Object.fromEntries(catalog.cities.map((city) => [city.id, city]));
const STORE_MAP = Object.fromEntries(catalog.stores.map((store) => [store.id, store]));
const PRODUCT_MAP = Object.fromEntries(catalog.products.map((product) => [product.id, product]));

const PLATFORM_PAYOUT = { provider: 'OPAY', accountNumber: '7048114243' };
const RATES = {
  producerItems: 0.82,
  creatorItems: 0.04,
  platformItems: 0.14,
  transporterDelivery: 0.85,
  platformDelivery: 0.15,
};
const BULKY_SURCHARGE = 2500;
const EXPRESS_MULTIPLIER = 1.6;
const FRAGILE_FEE = 500;
const SHIPMENT_SIZES = {
  small: { label: 'Small', price: 2500 },
  medium: { label: 'Medium', price: 4500 },
  large: { label: 'Large', price: 7500 },
  bulky: { label: 'Bulky', price: 15000 },
};

const PROVIDER_TYPES = ['barber', 'hair_salon', 'nail_salon', 'car_wash', 'mechanic'];
const ALL_SERVICE_TYPES = [...PROVIDER_TYPES, 'groceries'];
const PROPERTY_FEE = 150000;
const PROPERTY_SUCCESS_RATE = 0.01;
const BRAND_FEE_RATE = 0.1;
const BRAND_PRODUCT_CATEGORIES = ['clothing', 'accessories'];
const VENUE_TYPES = ['event_hall', 'garden', 'rooftop', 'hall', 'other'];
const VENUE_DOCUMENT_KINDS = ['government_id', 'ownership_proof', 'business_proof'];
const VENUE_EVENT_TYPES = ['birthday', 'wedding', 'party', 'meeting', 'other'];
const PROOF_CONTACTS = '07048114243, 08146213519 or davipaulwins@gmail.com';

const SESSION_COOKIE = 'fastfast_session';
const SESSION_DAYS = 30;
const isProduction = process.env.NODE_ENV === 'production';

/* -------------------------------------------------------------------------- */
/* Database                                                                    */
/* -------------------------------------------------------------------------- */

const dataDir = process.env.DATA_DIR || path.join(rootDir, 'data');
fs.mkdirSync(dataDir, { recursive: true });
const dbPath = process.env.DATABASE_PATH || path.join(dataDir, 'fastfast.db');
const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA busy_timeout = 5000;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    full_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('vendor', 'rider', 'admin', 'customer', 'provider', 'agent', 'brand', 'venue')),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pending', 'suspended')),
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS vendor_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    store_id TEXT NOT NULL UNIQUE,
    store_name TEXT NOT NULL,
    city_id TEXT,
    bank_code TEXT NOT NULL,
    bank_name TEXT NOT NULL,
    account_number TEXT NOT NULL,
    account_name TEXT NOT NULL,
    recipient_code TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS rider_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    city_id TEXT NOT NULL,
    bike_number TEXT NOT NULL,
    bank_code TEXT NOT NULL,
    bank_name TEXT NOT NULL,
    account_number TEXT NOT NULL,
    account_name TEXT NOT NULL,
    recipient_code TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    access_token TEXT NOT NULL,
    city_id TEXT NOT NULL,
    speed TEXT NOT NULL,
    payment_method TEXT NOT NULL,
    payment_status TEXT NOT NULL DEFAULT 'pending',
    paystack_reference TEXT UNIQUE,
    paid_at TEXT,
    fulfillment_status TEXT NOT NULL,
    rider_user_id INTEGER REFERENCES users(id),
    customer_user_id INTEGER REFERENCES users(id),
    has_products INTEGER NOT NULL DEFAULT 0,
    has_shipments INTEGER NOT NULL DEFAULT 0,
    customer_json TEXT NOT NULL,
    lines_json TEXT NOT NULL,
    totals_json TEXT NOT NULL,
    shares_json TEXT NOT NULL,
    delivery_code TEXT NOT NULL,
    eta_label TEXT NOT NULL,
    accepted_at TEXT,
    picked_up_at TEXT,
    delivered_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS order_stores (
    order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    store_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'preparing', 'ready')),
    updated_at TEXT NOT NULL,
    PRIMARY KEY (order_id, store_id)
  );

  CREATE TABLE IF NOT EXISTS order_locations (
    order_id TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS password_resets (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS provider_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    service_type TEXT NOT NULL CHECK (service_type IN ('barber', 'hair_salon', 'nail_salon', 'car_wash', 'mechanic')),
    business_name TEXT NOT NULL,
    city_id TEXT NOT NULL,
    area TEXT NOT NULL,
    address TEXT,
    latitude REAL,
    longitude REAL,
    description TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS service_requests (
    id TEXT PRIMARY KEY,
    access_token TEXT NOT NULL,
    service_type TEXT NOT NULL CHECK (service_type IN ('barber', 'hair_salon', 'nail_salon', 'car_wash', 'mechanic', 'groceries')),
    city_id TEXT NOT NULL,
    customer_user_id INTEGER REFERENCES users(id),
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    details_json TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'completed', 'cancelled')),
    provider_user_id INTEGER REFERENCES users(id),
    accepted_at TEXT,
    completed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS ledger_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entry_key TEXT NOT NULL UNIQUE,
    order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    party_type TEXT NOT NULL CHECK (party_type IN ('producer', 'creator', 'transporter', 'platform')),
    party_user_id INTEGER REFERENCES users(id),
    store_id TEXT,
    amount INTEGER NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('available', 'processing', 'paid', 'manual', 'creator', 'platform')),
    note TEXT,
    transfer_code TEXT,
    transfer_reference TEXT,
    otp_required INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    paid_at TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
  CREATE INDEX IF NOT EXISTS idx_orders_rider ON orders(rider_user_id);
  CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(fulfillment_status);
  CREATE INDEX IF NOT EXISTS idx_ledger_user ON ledger_entries(party_user_id);
  CREATE INDEX IF NOT EXISTS idx_ledger_status ON ledger_entries(status);
  CREATE TABLE IF NOT EXISTS agent_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    agency_name TEXT NOT NULL,
    city_id TEXT NOT NULL,
    area TEXT NOT NULL,
    address TEXT,
    about TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS property_listings (
    id TEXT PRIMARY KEY,
    agent_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    property_type TEXT NOT NULL CHECK (property_type IN ('house', 'land')),
    city_id TEXT NOT NULL,
    area TEXT NOT NULL,
    location TEXT NOT NULL,
    size TEXT NOT NULL,
    price INTEGER NOT NULL,
    description TEXT NOT NULL,
    image_url TEXT,
    proof_note TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending_payment' CHECK (status IN ('pending_payment', 'pending_review', 'active', 'rejected', 'sold')),
    verification_status TEXT NOT NULL DEFAULT 'awaiting_documents' CHECK (verification_status IN ('awaiting_documents', 'submitted', 'verified', 'rejected')),
    documents_submitted_at TEXT,
    fee_amount INTEGER NOT NULL DEFAULT 150000,
    fee_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (fee_status IN ('unpaid', 'paid')),
    paystack_reference TEXT UNIQUE,
    paid_at TEXT,
    reviewed_at TEXT,
    review_note TEXT,
    published_at TEXT,
    sold_at TEXT,
    sale_price INTEGER,
    success_fee INTEGER,
    success_fee_status TEXT NOT NULL DEFAULT 'none' CHECK (success_fee_status IN ('none', 'due', 'paid')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_service_requests_lookup ON service_requests(service_type, city_id, status);
  CREATE INDEX IF NOT EXISTS idx_service_requests_customer ON service_requests(customer_user_id);
  CREATE INDEX IF NOT EXISTS idx_service_requests_provider ON service_requests(provider_user_id);
  CREATE TABLE IF NOT EXISTS property_documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    property_id TEXT NOT NULL REFERENCES property_listings(id) ON DELETE CASCADE,
    uploaded_by INTEGER NOT NULL REFERENCES users(id),
    kind TEXT NOT NULL CHECK (kind IN ('property_photo', 'ownership_proof', 'agent_id', 'agent_business_proof')),
    file_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    data_base64 TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS buyer_verifications (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'rejected')),
    full_legal_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    id_type TEXT NOT NULL CHECK (id_type IN ('nin', 'passport', 'drivers_license', 'voter_card')),
    id_number TEXT NOT NULL,
    address TEXT NOT NULL,
    next_of_kin_name TEXT NOT NULL,
    next_of_kin_phone TEXT NOT NULL,
    document_file_name TEXT NOT NULL,
    document_mime_type TEXT NOT NULL,
    document_size_bytes INTEGER NOT NULL,
    document_base64 TEXT NOT NULL,
    submitted_at TEXT NOT NULL,
    reviewed_at TEXT,
    review_note TEXT,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_property_listings_status ON property_listings(status);
  CREATE INDEX IF NOT EXISTS idx_property_listings_agent ON property_listings(agent_user_id);
  CREATE INDEX IF NOT EXISTS idx_property_documents_property ON property_documents(property_id);

  CREATE TABLE IF NOT EXISTS brand_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    brand_name TEXT NOT NULL,
    city_id TEXT NOT NULL,
    area TEXT NOT NULL,
    instagram TEXT,
    about TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS brand_products (
    id TEXT PRIMARY KEY,
    brand_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('clothing', 'accessories')),
    description TEXT NOT NULL,
    price INTEGER NOT NULL,
    sizes TEXT,
    stock INTEGER NOT NULL DEFAULT 1,
    image_file_name TEXT NOT NULL,
    image_mime_type TEXT NOT NULL,
    image_size_bytes INTEGER NOT NULL,
    image_base64 TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending_review' CHECK (status IN ('pending_review', 'active', 'rejected')),
    review_note TEXT,
    reviewed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS brand_orders (
    id TEXT PRIMARY KEY,
    access_token TEXT NOT NULL,
    product_id TEXT NOT NULL REFERENCES brand_products(id),
    brand_user_id INTEGER NOT NULL REFERENCES users(id),
    customer_user_id INTEGER REFERENCES users(id),
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    customer_email TEXT,
    city_id TEXT NOT NULL,
    delivery_address TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    unit_price INTEGER NOT NULL,
    subtotal INTEGER NOT NULL,
    brand_share INTEGER NOT NULL,
    platform_fee INTEGER NOT NULL,
    note TEXT,
    status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'accepted', 'declined', 'completed')),
    fee_status TEXT NOT NULL DEFAULT 'none' CHECK (fee_status IN ('none', 'due', 'paid')),
    reviewed_at TEXT,
    completed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS venue_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    business_name TEXT NOT NULL,
    city_id TEXT NOT NULL,
    area TEXT NOT NULL,
    address TEXT NOT NULL,
    about TEXT,
    verification_status TEXT NOT NULL DEFAULT 'awaiting_documents' CHECK (verification_status IN ('awaiting_documents', 'submitted', 'verified', 'rejected')),
    submitted_at TEXT,
    reviewed_at TEXT,
    review_note TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS venue_documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    venue_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('government_id', 'ownership_proof', 'business_proof')),
    file_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    data_base64 TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS venue_listings (
    id TEXT PRIMARY KEY,
    venue_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    venue_type TEXT NOT NULL CHECK (venue_type IN ('event_hall', 'garden', 'rooftop', 'hall', 'other')),
    city_id TEXT NOT NULL,
    area TEXT NOT NULL,
    location TEXT NOT NULL,
    capacity INTEGER NOT NULL,
    price_per_day INTEGER NOT NULL,
    description TEXT NOT NULL,
    image_file_name TEXT,
    image_mime_type TEXT,
    image_size_bytes INTEGER,
    image_base64 TEXT,
    status TEXT NOT NULL DEFAULT 'pending_review' CHECK (status IN ('pending_review', 'active', 'rejected')),
    review_note TEXT,
    reviewed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS venue_bookings (
    id TEXT PRIMARY KEY,
    access_token TEXT NOT NULL,
    venue_id TEXT NOT NULL REFERENCES venue_listings(id),
    venue_user_id INTEGER NOT NULL REFERENCES users(id),
    customer_user_id INTEGER REFERENCES users(id),
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    customer_email TEXT,
    event_type TEXT NOT NULL CHECK (event_type IN ('birthday', 'wedding', 'party', 'meeting', 'other')),
    purpose TEXT NOT NULL,
    event_date TEXT NOT NULL,
    guests INTEGER NOT NULL,
    note TEXT,
    status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'accepted', 'declined', 'completed')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_brand_products_status ON brand_products(status, created_at);
  CREATE INDEX IF NOT EXISTS idx_brand_products_brand ON brand_products(brand_user_id);
  CREATE INDEX IF NOT EXISTS idx_brand_orders_brand ON brand_orders(brand_user_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_venue_documents_owner ON venue_documents(venue_user_id);
  CREATE INDEX IF NOT EXISTS idx_venue_listings_status ON venue_listings(status, created_at);
  CREATE INDEX IF NOT EXISTS idx_venue_bookings_venue ON venue_bookings(venue_user_id, created_at);

  CREATE TABLE IF NOT EXISTS rider_alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rider_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    alert_key TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('delivery_job', 'grocery_errand')),
    ref_id TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL,
    read_at TEXT,
    UNIQUE(rider_user_id, alert_key)
  );
  CREATE INDEX IF NOT EXISTS idx_rider_alerts_rider ON rider_alerts(rider_user_id, read_at, created_at);
`);

/* Existing databases need the OTP flag column added once. */
const ledgerColumns = db.prepare('PRAGMA table_info(ledger_entries)').all();
if (!ledgerColumns.some((column) => column.name === 'otp_required')) {
  db.exec('ALTER TABLE ledger_entries ADD COLUMN otp_required INTEGER NOT NULL DEFAULT 0;');
}
const providerColumns = db.prepare('PRAGMA table_info(provider_profiles)').all();
if (!providerColumns.some((column) => column.name === 'latitude')) {
  db.exec('ALTER TABLE provider_profiles ADD COLUMN latitude REAL;');
}
if (!providerColumns.some((column) => column.name === 'longitude')) {
  db.exec('ALTER TABLE provider_profiles ADD COLUMN longitude REAL;');
}

/* Existing databases need the customer, provider and agent roles allowed in the users table. */
const usersTableSql =
  db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'").get()?.sql || '';
if (
  !usersTableSql.includes("'customer'") ||
  !usersTableSql.includes("'provider'") ||
  !usersTableSql.includes("'agent'") ||
  !usersTableSql.includes("'brand'") ||
  !usersTableSql.includes("'venue'")
) {
  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('BEGIN IMMEDIATE');
  try {
    db.exec(`
      CREATE TABLE users_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        full_name TEXT NOT NULL,
        phone TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('vendor', 'rider', 'admin', 'customer', 'provider', 'agent', 'brand', 'venue')),
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pending', 'suspended')),
        created_at TEXT NOT NULL
      );
      INSERT INTO users_new (id, email, password_hash, full_name, phone, role, status, created_at)
        SELECT id, email, password_hash, full_name, phone, role, status, created_at FROM users;
      DROP TABLE users;
      ALTER TABLE users_new RENAME TO users;
    `);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  db.exec('PRAGMA foreign_keys = ON;');
}

/* Existing databases need the order-to-customer link added once. */
const orderColumns = db.prepare('PRAGMA table_info(orders)').all();
if (!orderColumns.some((column) => column.name === 'customer_user_id')) {
  db.exec('ALTER TABLE orders ADD COLUMN customer_user_id INTEGER REFERENCES users(id);');
  db.exec('CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_user_id);');
}

/* Existing databases need the real estate verification columns added once. */
const propertyColumns = db.prepare('PRAGMA table_info(property_listings)').all();
if (!propertyColumns.some((column) => column.name === 'verification_status')) {
  db.exec(
    "ALTER TABLE property_listings ADD COLUMN verification_status TEXT NOT NULL DEFAULT 'awaiting_documents';",
  );
}
if (!propertyColumns.some((column) => column.name === 'documents_submitted_at')) {
  db.exec('ALTER TABLE property_listings ADD COLUMN documents_submitted_at TEXT;');
}

const now = () => new Date().toISOString();
const parseJson = (value, fallback = null) => {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};
const roundTo50 = (value) => Math.round(value / 50) * 50;

/* -------------------------------------------------------------------------- */
/* Seed accounts                                                               */
/* -------------------------------------------------------------------------- */

const DEMO_VENDOR_EMAIL = 'vendor@fastfast.ng';
const DEMO_RIDER_EMAIL = 'rider@fastfast.ng';
const DEMO_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@fastfast.ng').trim().toLowerCase();
const DEMO_VENDOR_PASSWORD = process.env.DEMO_VENDOR_PASSWORD || 'FastFastVendor2026!';
const DEMO_RIDER_PASSWORD = process.env.DEMO_RIDER_PASSWORD || 'FastFastRider2026!';

function seedAccounts() {
  const adminPassword =
    process.env.ADMIN_PASSWORD ||
    (isProduction ? crypto.randomBytes(14).toString('base64url') : 'FastFastAdmin2026!');
  const seedDemo = process.env.SEED_DEMO_ACCOUNTS !== 'false';

  const admin = db.prepare('SELECT id FROM users WHERE role = ? LIMIT 1').get('admin');
  if (!admin) {
    db.prepare(
      'INSERT INTO users (email, password_hash, full_name, phone, role, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).run(
      DEMO_ADMIN_EMAIL,
      bcrypt.hashSync(adminPassword, 10),
      'FASTFAST Admin',
      '08000000000',
      'admin',
      'active',
      now(),
    );
    if (!process.env.ADMIN_PASSWORD) {
      console.log(`[seed] Admin login: ${DEMO_ADMIN_EMAIL} / ${adminPassword}`);
      if (isProduction) console.log('[seed] Set ADMIN_PASSWORD to choose your own admin password.');
    }
  }

  if (!seedDemo) return;

  const vendor = db.prepare('SELECT id FROM users WHERE email = ?').get(DEMO_VENDOR_EMAIL);
  if (!vendor) {
    const result = db
      .prepare(
        'INSERT INTO users (email, password_hash, full_name, phone, role, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .run(
        DEMO_VENDOR_EMAIL,
        bcrypt.hashSync(DEMO_VENDOR_PASSWORD, 10),
        'Mama Cass Demo Vendor',
        '08030000001',
        'vendor',
        'active',
        now(),
      );
    const store = STORE_MAP['mama-cass'];
    db.prepare(
      `INSERT INTO vendor_profiles
        (user_id, store_id, store_name, city_id, bank_code, bank_name, account_number, account_name, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      Number(result.lastInsertRowid),
      'mama-cass',
      store?.name || 'Mama Cass',
      'lagos',
      '058',
      'Guaranty Trust Bank',
      '0123456789',
      'FASTFAST Demo Vendor',
      now(),
    );
    console.log(`[seed] Demo vendor login: ${DEMO_VENDOR_EMAIL} / ${DEMO_VENDOR_PASSWORD}`);
  }

  const rider = db.prepare('SELECT id FROM users WHERE email = ?').get(DEMO_RIDER_EMAIL);
  if (!rider) {
    const result = db
      .prepare(
        'INSERT INTO users (email, password_hash, full_name, phone, role, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .run(
        DEMO_RIDER_EMAIL,
        bcrypt.hashSync(DEMO_RIDER_PASSWORD, 10),
        'Tunde Demo Rider',
        '08030000002',
        'rider',
        'active',
        now(),
      );
    db.prepare(
      `INSERT INTO rider_profiles
        (user_id, city_id, bike_number, bank_code, bank_name, account_number, account_name, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      Number(result.lastInsertRowid),
      'lagos',
      'LAG-482-QR',
      '058',
      'Guaranty Trust Bank',
      '0123456789',
      'FASTFAST Demo Rider',
      now(),
    );
    console.log(`[seed] Demo rider login: ${DEMO_RIDER_EMAIL} / ${DEMO_RIDER_PASSWORD}`);
  }
}

seedAccounts();

/* -------------------------------------------------------------------------- */
/* Small helpers                                                               */
/* -------------------------------------------------------------------------- */

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const asyncRoute = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

function cleanText(value, { field, min = 1, max = 200, optional = false }) {
  if (optional && (value === undefined || value === null || String(value).trim() === '')) return undefined;
  const text = String(value ?? '').trim();
  if (text.length < min || text.length > max) {
    throw new HttpError(400, `${field} is not valid.`);
  }
  return text;
}

function cleanEmail(value) {
  const email = String(value ?? '').trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpError(400, 'Enter a valid email address.');
  }
  return email;
}

function optionalEmail(value) {
  if (value === undefined || value === null || String(value).trim() === '') return undefined;
  return cleanEmail(value);
}

function cleanNigerianPhone(value) {
  const phone = String(value ?? '').trim().replace(/[\s-]/g, '');
  if (!/^(?:\+?234|0)[789][01]\d{8}$/.test(phone)) {
    throw new HttpError(400, 'Enter a valid Nigerian phone number, for example 0803 000 0000.');
  }
  return phone;
}

function cleanLoosePhone(value, field = 'Phone number') {
  const phone = String(value ?? '').trim().replace(/[\s-]/g, '');
  if (!/^[+0-9]{7,20}$/.test(phone)) throw new HttpError(400, `${field} is not valid.`);
  return phone;
}

function cleanPassword(value) {
  const password = String(value ?? '');
  if (password.length < 8 || password.length > 200) {
    throw new HttpError(400, 'Password must be at least 8 characters.');
  }
  return password;
}

function cleanCoordinate(value, field) {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  const number = Number(value);
  if (!Number.isFinite(number)) throw new HttpError(400, `${field} is not valid.`);
  return number;
}

function cleanBankDetails(body) {
  const bankCode = String(body.bankCode ?? '').trim();
  if (!/^\d{3,6}$/.test(bankCode)) throw new HttpError(400, 'Choose your bank.');
  const bankName = cleanText(body.bankName, { field: 'Bank name', min: 2, max: 100 });
  const accountNumber = String(body.accountNumber ?? '').trim();
  if (!/^\d{10}$/.test(accountNumber)) {
    throw new HttpError(400, 'Account number must be 10 digits.');
  }
  const accountName = cleanText(body.accountName, { field: 'Account name', min: 2, max: 120 });
  return { bankCode, bankName, accountNumber, accountName };
}

function publicBaseUrl(req) {
  const configuredBase = process.env.APP_URL || process.env.RENDER_EXTERNAL_URL;
  if (configuredBase) return configuredBase.replace(/\/+$/, '');
  const origin = req.get('origin');
  if (origin && /^https?:\/\//.test(origin)) return origin;
  const host = req.get('host');
  const local = !host || host.startsWith('localhost') || host.startsWith('127.0.0.1');
  const protocol = req.get('x-forwarded-proto')?.split(',')[0]?.trim() || (local ? 'http' : 'https');
  return `${protocol}://${host}`;
}

async function sendEmail({ to, subject, text }) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return false;
  const from = process.env.EMAIL_FROM || 'FASTFAST <onboarding@resend.dev>';
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [to], subject, text }),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Email service failed (${response.status}): ${detail.slice(0, 200)}`);
  }
  return true;
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = {};
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(value);
      } catch {
        cookies[key] = value;
      }
    }
  }
  return cookies;
}

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

function createSession(req, res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)').run(
    hashToken(token),
    userId,
    expires.toISOString(),
    now(),
  );
  const secure = req.secure || process.env.COOKIE_SECURE === 'true';
  const parts = [
    `${SESSION_COOKIE}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_DAYS * 24 * 60 * 60}`,
  ];
  if (secure) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSession(req, res) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

function getSessionUser(req) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token) return null;
  const row = db
    .prepare(
      `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`,
    )
    .get(hashToken(token), now());
  return row || null;
}

function userProfile(row) {
  const base = {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    phone: row.phone,
    role: row.role,
    status: row.status,
    createdAt: row.created_at,
  };
  if (row.role === 'vendor') {
    const profile = db.prepare('SELECT * FROM vendor_profiles WHERE user_id = ?').get(row.id);
    if (profile) {
      Object.assign(base, {
        storeId: profile.store_id,
        storeName: profile.store_name,
        cityId: profile.city_id,
        bankName: profile.bank_name,
        bankCode: profile.bank_code,
        accountLast4: profile.account_number.slice(-4),
        payoutReady: Boolean(profile.recipient_code),
      });
    }
  }
  if (row.role === 'rider') {
    const profile = db.prepare('SELECT * FROM rider_profiles WHERE user_id = ?').get(row.id);
    if (profile) {
      Object.assign(base, {
        cityId: profile.city_id,
        bikeNumber: profile.bike_number,
        bankName: profile.bank_name,
        bankCode: profile.bank_code,
        accountLast4: profile.account_number.slice(-4),
        payoutReady: Boolean(profile.recipient_code),
      });
    }
  }
  if (row.role === 'provider') {
    const profile = db.prepare('SELECT * FROM provider_profiles WHERE user_id = ?').get(row.id);
    if (profile) {
      Object.assign(base, {
        serviceType: profile.service_type,
        businessName: profile.business_name,
        cityId: profile.city_id,
        area: profile.area,
        address: profile.address,
        description: profile.description,
      });
    }
  }
  if (row.role === 'agent') {
    const profile = db.prepare('SELECT * FROM agent_profiles WHERE user_id = ?').get(row.id);
    if (profile) {
      Object.assign(base, {
        agencyName: profile.agency_name,
        cityId: profile.city_id,
        area: profile.area,
        address: profile.address,
        about: profile.about,
      });
    }
  }
  if (row.role === 'brand') {
    const profile = db.prepare('SELECT * FROM brand_profiles WHERE user_id = ?').get(row.id);
    if (profile) {
      Object.assign(base, {
        brandName: profile.brand_name,
        cityId: profile.city_id,
        area: profile.area,
        instagram: profile.instagram,
        about: profile.about,
      });
    }
  }
  if (row.role === 'venue') {
    const profile = db.prepare('SELECT * FROM venue_profiles WHERE user_id = ?').get(row.id);
    if (profile) {
      Object.assign(base, {
        businessName: profile.business_name,
        cityId: profile.city_id,
        area: profile.area,
        address: profile.address,
        about: profile.about,
        verificationStatus: profile.verification_status,
      });
    }
  }
  return base;
}

function requireRole(...roles) {
  return (req, res, next) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Please log in to continue.' });
    if (!roles.includes(user.role)) return res.status(403).json({ error: 'You do not have access to this page.' });
    if (user.status !== 'active') {
      return res.status(403).json({ error: 'This account is not active yet.' });
    }
    return next();
  };
}

/* -------------------------------------------------------------------------- */
/* Order pricing and formatting                                                */
/* -------------------------------------------------------------------------- */

function productDeliveryFee(city, bulkyCount, speed, hasProducts) {
  if (!hasProducts) return 0;
  const standard = city.baseFee + bulkyCount * BULKY_SURCHARGE;
  return speed === 'express' ? roundTo50(standard * EXPRESS_MULTIPLIER) : standard;
}

function quoteShipment(sizeId, express, fragile) {
  const size = SHIPMENT_SIZES[sizeId];
  let price = size.price;
  if (express) price = roundTo50(price * EXPRESS_MULTIPLIER);
  if (fragile) price += FRAGILE_FEE;
  return price;
}

function etaLabelFor(hasProducts, speed, anyShipmentExpress) {
  if (hasProducts) return speed === 'express' ? 'Today within 2 hours' : 'Today by 8:00 PM';
  return anyShipmentExpress ? 'Pickup within 30 minutes' : 'Pickup within 60 minutes';
}

function sharesFromLines(lines) {
  const cityGroups = new Map();
  let itemsSubtotal = 0;
  for (const line of lines) {
    if (line.kind === 'product') {
      itemsSubtotal += line.price * line.qty;
      cityGroups.set(line.storeId, (cityGroups.get(line.storeId) || 0) + line.price * line.qty);
    }
  }
  const storeShares = [];
  let producer = 0;
  let creator = 0;
  for (const [storeId, subtotal] of cityGroups) {
    const producerShare = Math.round(subtotal * RATES.producerItems);
    const creatorShare = Math.round(subtotal * RATES.creatorItems);
    producer += producerShare;
    creator += creatorShare;
    storeShares.push({ storeId, subtotal, producerShare, creatorShare });
  }
  const platformItems = itemsSubtotal - producer - creator;
  const deliveryPool = lines.reduce((sum, line) => {
    if (line.kind === 'shipment') return sum + line.price * line.qty;
    return sum;
  }, 0);
  return {
    itemsSubtotal,
    storeShares,
    producer,
    creator,
    platformItems,
    riderDeliveryPoolFromShipments: deliveryPool,
  };
}

function buildOrderDraft(body) {
  const city = CITY_MAP[body?.cityId];
  if (!city) throw new HttpError(400, 'Choose a city we deliver in.');

  const speed = body.speed === 'express' ? 'express' : 'standard';
  const paymentMethod = ['transfer', 'card', 'cod'].includes(body.paymentMethod)
    ? body.paymentMethod
    : null;
  if (!paymentMethod) throw new HttpError(400, 'Choose a payment method.');

  const rawCustomer = body.customer || {};
  const customer = {
    fullName: cleanText(rawCustomer.fullName, { field: 'Full name', min: 2, max: 100 }),
    phone: cleanNigerianPhone(rawCustomer.phone),
    email: optionalEmail(rawCustomer.email),
    address: '',
    area: '',
    landmark: cleanText(rawCustomer.landmark, { field: 'Landmark', min: 1, max: 200, optional: true }),
    notes: cleanText(rawCustomer.notes, { field: 'Delivery note', min: 1, max: 500, optional: true }),
  };

  if (!Array.isArray(body.lines) || body.lines.length === 0) {
    throw new HttpError(400, 'Your basket is empty.');
  }
  if (body.lines.length > 40) throw new HttpError(400, 'This basket has too many items.');

  const lines = [];
  let bulkyCount = 0;
  let hasProducts = false;
  let hasShipments = false;
  let anyShipmentExpress = false;

  body.lines.forEach((raw, index) => {
    const kind = raw?.kind || (raw?.productId ? 'product' : raw?.shipment ? 'shipment' : '');
    if (kind === 'product') {
      const product = PRODUCT_MAP[raw.productId];
      if (!product) throw new HttpError(400, 'One item in your basket is not available.');
      const store = STORE_MAP[product.storeId];
      if (!store || !store.cities.includes(city.id)) {
        throw new HttpError(400, `${store?.name || 'This store'} does not deliver to ${city.name}.`);
      }
      const qty = Number(raw.qty);
      if (!Number.isInteger(qty) || qty < 1 || qty > 20) {
        throw new HttpError(400, `Choose a quantity between 1 and 20 for ${product.name}.`);
      }
      lines.push({
        id: `p-${product.id}`,
        kind: 'product',
        productId: product.id,
        name: product.name,
        subtitle: store.name,
        price: product.price,
        qty,
        image: product.image,
        storeId: product.storeId,
        category: product.category,
        bulky: product.bulky ? true : undefined,
      });
      if (product.bulky) bulkyCount += qty;
      hasProducts = true;
      return;
    }

    if (kind === 'shipment') {
      const s = raw.shipment || {};
      if (s.cityId && s.cityId !== city.id) {
        throw new HttpError(400, `Courier jobs must be in ${city.name}.`);
      }
      if (!SHIPMENT_SIZES[s.sizeId]) throw new HttpError(400, 'Choose a parcel size.');
      const express = Boolean(s.express);
      const fragile = Boolean(s.fragile);
      const shipment = {
        cityId: city.id,
        pickupAddress: cleanText(s.pickupAddress, { field: 'Pickup address', min: 4, max: 250 }),
        dropoffAddress: cleanText(s.dropoffAddress, { field: 'Drop-off address', min: 4, max: 250 }),
        receiverName: cleanText(s.receiverName, { field: 'Receiver name', min: 2, max: 100 }),
        receiverPhone: cleanLoosePhone(s.receiverPhone, 'Receiver phone'),
        sizeId: s.sizeId,
        express,
        fragile,
        note: cleanText(s.note, { field: 'Note for the rider', min: 1, max: 300, optional: true }),
      };
      const price = quoteShipment(shipment.sizeId, express, fragile);
      const label = SHIPMENT_SIZES[s.sizeId].label;
      lines.push({
        id: `s-${index}-${crypto.randomInt(1000, 9999)}`,
        kind: 'shipment',
        name: `${label} courier job${fragile ? ' · Fragile' : ''}`,
        subtitle: `${shipment.pickupAddress} → ${shipment.dropoffAddress}`,
        price,
        qty: 1,
        category: 'groceries',
        shipment,
      });
      if (express) anyShipmentExpress = true;
      hasShipments = true;
      return;
    }

    throw new HttpError(400, 'One item in your basket is not valid.');
  });

  if (hasProducts) {
    customer.address = cleanText(rawCustomer.address, { field: 'Street address', min: 5, max: 300 });
    const area = cleanText(rawCustomer.area, { field: 'Area', min: 1, max: 100 });
    if (!city.areas.includes(area)) throw new HttpError(400, 'Choose an area we deliver to in your city.');
    customer.area = area;
  }

  const productDelivery = productDeliveryFee(city, bulkyCount, speed, hasProducts);
  const shipmentSubtotal = lines.reduce(
    (sum, line) => (line.kind === 'shipment' ? sum + line.price * line.qty : sum),
    0,
  );
  const { itemsSubtotal, storeShares, producer, creator } = sharesFromLines(lines);
  const deliveryPool = productDelivery + shipmentSubtotal;
  const transporter = Math.round(deliveryPool * RATES.transporterDelivery);
  const platformDelivery = deliveryPool - transporter;
  const platformItems = itemsSubtotal - producer - creator;
  const shares = { producer, creator, transporter, platform: platformItems + platformDelivery };
  const totals = {
    itemsSubtotal,
    shipmentSubtotal,
    productDeliveryFee: productDelivery,
    total: itemsSubtotal + deliveryPool,
    productCount: lines.reduce((sum, line) => (line.kind === 'product' ? sum + line.qty : sum), 0),
    bulkyCount,
    hasProducts,
    hasShipments,
    shares,
  };

  return {
    city,
    speed,
    paymentMethod,
    customer,
    lines,
    totals,
    shares,
    storeShares,
    hasProducts,
    hasShipments,
    etaLabel: etaLabelFor(hasProducts, speed, anyShipmentExpress),
  };
}

function newOrderId() {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const stamp = Date.now().toString(36).toUpperCase().slice(-5);
    const id = `FF-${stamp}${crypto.randomInt(10, 100)}`;
    if (!db.prepare('SELECT 1 FROM orders WHERE id = ?').get(id)) return id;
  }
  return `FF-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
}

function getOrderRow(orderId) {
  return db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
}

function getRiderForOrder(order) {
  if (!order.rider_user_id) return null;
  const row = db
    .prepare(
      `SELECT u.full_name, u.phone, rp.bike_number
       FROM users u LEFT JOIN rider_profiles rp ON rp.user_id = u.id
       WHERE u.id = ?`,
    )
    .get(order.rider_user_id);
  if (!row) return null;
  return { name: row.full_name, phone: row.phone, bike: row.bike_number || 'Rider' };
}

function getOrderStores(orderId) {
  return db
    .prepare('SELECT store_id, status FROM order_stores WHERE order_id = ? ORDER BY store_id')
    .all(orderId)
    .map((row) => ({
      storeId: row.store_id,
      storeName: STORE_MAP[row.store_id]?.name || row.store_id,
      status: row.status,
    }));
}

function getRiderLocation(orderId) {
  const row = db
    .prepare('SELECT lat, lng, updated_at FROM order_locations WHERE order_id = ?')
    .get(orderId);
  return row ? { lat: row.lat, lng: row.lng, updatedAt: row.updated_at } : null;
}

function orderForCustomer(order, includeSecret = 0) {
  const totals = parseJson(order.totals_json);
  const result = {
    id: order.id,
    createdAt: order.created_at,
    updatedAt: order.updated_at,
    cityId: order.city_id,
    speed: order.speed,
    paymentMethod: order.payment_method,
    paymentStatus: order.payment_status,
    status: order.fulfillment_status,
    etaLabel: order.eta_label,
    hasProducts: Boolean(order.has_products),
    hasShipments: Boolean(order.has_shipments),
    customer: parseJson(order.customer_json),
    lines: parseJson(order.lines_json, []),
    totals,
    shares: totals?.shares || parseJson(order.shares_json),
    rider: getRiderForOrder(order),
    riderLocation: getRiderLocation(order.id),
    stores: getOrderStores(order.id),
    paidAt: order.paid_at,
    acceptedAt: order.accepted_at,
    pickedUpAt: order.picked_up_at,
    deliveredAt: order.delivered_at,
  };
  if (includeSecret) result.deliveryCode = order.delivery_code;
  else delete result.deliveryCode;
  return result;
}

function orderForVendor(order, storeId, storeStatus) {
  const allLines = parseJson(order.lines_json, []);
  const lines = allLines.filter((line) => line.kind === 'product' && line.storeId === storeId);
  const itemsSubtotal = lines.reduce((sum, line) => sum + line.price * line.qty, 0);
  const totals = parseJson(order.totals_json);
  return {
    id: order.id,
    createdAt: order.created_at,
    status: order.fulfillment_status,
    storeStatus,
    paymentStatus: order.payment_status,
    paymentMethod: order.payment_method,
    cityId: order.city_id,
    speed: order.speed,
    etaLabel: order.eta_label,
    customer: parseJson(order.customer_json),
    lines,
    itemsSubtotal,
    producerShare: Math.round(itemsSubtotal * RATES.producerItems),
    orderTotal: totals?.total || 0,
    rider: order.rider_user_id ? getRiderForOrder(order) : null,
    pickedUpAt: order.picked_up_at,
    deliveredAt: order.delivered_at,
  };
}

function jobForRider(order) {
  const totals = parseJson(order.totals_json);
  const customer = parseJson(order.customer_json);
  const lines = parseJson(order.lines_json, []);
  const collectsCash = order.payment_method === 'cod' && order.payment_status === 'cod';
  return {
    id: order.id,
    createdAt: order.created_at,
    status: order.fulfillment_status,
    paymentStatus: order.payment_status,
    paymentMethod: order.payment_method,
    cityId: order.city_id,
    cityName: CITY_MAP[order.city_id]?.name || order.city_id,
    speed: order.speed,
    etaLabel: order.eta_label,
    customer: {
      fullName: customer.fullName,
      phone: customer.phone,
      address: customer.address,
      area: customer.area,
      landmark: customer.landmark,
      notes: customer.notes,
    },
    stores: getOrderStores(order.id),
    lines,
    totals,
    shares: totals?.shares || parseJson(order.shares_json),
    earnings: (totals?.shares?.transporter ?? 0),
    collectsCash,
    cashAmount: collectsCash ? totals.total : 0,
    acceptedAt: order.accepted_at,
    pickedUpAt: order.picked_up_at,
    deliveredAt: order.delivered_at,
  };
}

function ledgerEntryForOrder(entry) {
  const order = getOrderRow(entry.order_id);
  const totals = order ? parseJson(order.totals_json) : null;
  return {
    id: entry.id,
    orderId: entry.order_id,
    partyType: entry.party_type,
    partyUserId: entry.party_user_id,
    storeId: entry.store_id,
    amount: entry.amount,
    status: entry.status,
    note: entry.note,
    createdAt: entry.created_at,
    updatedAt: entry.updated_at,
    paidAt: entry.paid_at,
    orderTotal: totals?.total || 0,
  };
}

function balanceFromEntries(entries) {
  const sum = (status) =>
    entries.filter((entry) => entry.status === status).reduce((total, entry) => total + entry.amount, 0);
  return {
    available: sum('available'),
    processing: sum('processing'),
    paid: sum('paid'),
    manual: sum('manual'),
  };
}

function ledgerForUser(userId, partyType) {
  return db
    .prepare(
      `SELECT le.*, o.payment_method, o.payment_status AS order_payment_status
       FROM ledger_entries le JOIN orders o ON o.id = le.order_id
       WHERE le.party_user_id = ? AND le.party_type = ?
       ORDER BY le.id DESC`,
    )
    .all(userId, partyType)
    .map((entry) => ({
      ...ledgerEntryForOrder(entry),
      paymentMethod: entry.payment_method,
      orderPaymentStatus: entry.order_payment_status,
    }));
}

/* -------------------------------------------------------------------------- */
/* Service requests and providers                                              */
/* -------------------------------------------------------------------------- */

function newServiceRequestId() {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const stamp = Date.now().toString(36).toUpperCase().slice(-5);
    const id = `SR-${stamp}${crypto.randomInt(10, 100)}`;
    if (!db.prepare('SELECT 1 FROM service_requests WHERE id = ?').get(id)) return id;
  }
  return `SR-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
}

function getServiceRequestRow(id) {
  return db.prepare('SELECT * FROM service_requests WHERE id = ?').get(id);
}

function buildServiceRequest(body) {
  const serviceType = String(body?.serviceType ?? '');
  if (!ALL_SERVICE_TYPES.includes(serviceType)) {
    throw new HttpError(400, 'Choose a service from the list.');
  }
  const city = CITY_MAP[body?.cityId];
  if (!city) throw new HttpError(400, 'Choose a city we serve.');
  const fullName = cleanText(body.fullName, { field: 'Full name', min: 2, max: 100 });
  const phone = cleanNigerianPhone(body.phone);
  let details;

  if (['barber', 'hair_salon', 'nail_salon'].includes(serviceType)) {
    details = {
      service: cleanText(body.service, { field: 'Service', min: 2, max: 120 }),
      time: cleanText(body.time, { field: 'Time', min: 2, max: 100 }),
      notes: cleanText(body.notes, { field: 'Note', min: 1, max: 500, optional: true }) || '',
    };
  } else if (serviceType === 'car_wash') {
    details = {
      vehicle: cleanText(body.vehicle, { field: 'Vehicle', min: 2, max: 100 }),
      address: cleanText(body.address, { field: 'Address', min: 3, max: 250 }),
      time: cleanText(body.time, { field: 'Time', min: 2, max: 100 }),
      notes: cleanText(body.notes, { field: 'Note', min: 1, max: 500, optional: true }) || '',
    };
  } else if (serviceType === 'mechanic') {
    details = {
      vehicle: cleanText(body.vehicle, { field: 'Vehicle', min: 2, max: 100 }),
      problem: cleanText(body.problem, { field: 'Problem', min: 2, max: 100 }),
      problemDetails: cleanText(body.problemDetails, { field: 'Problem details', min: 3, max: 500 }),
      location: cleanText(body.location, { field: 'Location', min: 3, max: 250 }),
      time: cleanText(body.time, { field: 'Time', min: 2, max: 100, optional: true }) || '',
    };
  } else {
    let budget = null;
    if (body.budget !== undefined && body.budget !== null && String(body.budget).trim() !== '') {
      const value = Number(body.budget);
      if (!Number.isFinite(value) || value < 0 || value > 100000000) {
        throw new HttpError(400, 'Enter a valid budget in naira.');
      }
      budget = Math.round(value);
    }
    details = {
      list: cleanText(body.list, { field: 'Grocery list', min: 3, max: 1500 }),
      budget,
      address: cleanText(body.address, { field: 'Delivery address', min: 3, max: 250 }),
      time: cleanText(body.time, { field: 'Time', min: 2, max: 100, optional: true }) || '',
      notes: cleanText(body.notes, { field: 'Note', min: 1, max: 500, optional: true }) || '',
    };
  }

  return { serviceType, city, fullName, phone, details };
}

function providerForRequest(row) {
  if (!row.provider_user_id) return null;
  if (row.service_type === 'groceries') {
    const rider = db
      .prepare(
        `SELECT u.full_name, u.phone, rp.bike_number
         FROM users u LEFT JOIN rider_profiles rp ON rp.user_id = u.id
         WHERE u.id = ?`,
      )
      .get(row.provider_user_id);
    if (!rider) return null;
    return {
      kind: 'rider',
      name: rider.full_name,
      phone: rider.phone,
      bike: rider.bike_number || 'Rider',
    };
  }
  const provider = db
    .prepare(
      `SELECT u.full_name, u.phone, pp.business_name, pp.area, pp.address
       FROM users u LEFT JOIN provider_profiles pp ON pp.user_id = u.id
       WHERE u.id = ?`,
    )
    .get(row.provider_user_id);
  if (!provider) return null;
  return {
    kind: 'provider',
    name: provider.full_name,
    businessName: provider.business_name,
    phone: provider.phone,
    area: provider.area,
    address: provider.address,
  };
}

function serviceRequestView(row) {
  return {
    id: row.id,
    serviceType: row.service_type,
    cityId: row.city_id,
    cityName: CITY_MAP[row.city_id]?.name || row.city_id,
    status: row.status,
    customer: { fullName: row.customer_name, phone: row.customer_phone },
    details: parseJson(row.details_json, {}),
    provider: row.provider_user_id ? providerForRequest(row) : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    acceptedAt: row.accepted_at,
    completedAt: row.completed_at,
  };
}

/* -------------------------------------------------------------------------- */
/* Real estate                                                                 */
/* -------------------------------------------------------------------------- */

function newPropertyId() {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const stamp = Date.now().toString(36).toUpperCase().slice(-5);
    const id = `PR-${stamp}${crypto.randomInt(10, 100)}`;
    if (!db.prepare('SELECT 1 FROM property_listings WHERE id = ?').get(id)) return id;
  }
  return `PR-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
}

function getPropertyRow(id) {
  return db.prepare('SELECT * FROM property_listings WHERE id = ?').get(id);
}

function markPropertyFeePaid(propertyId, reference) {
  const row = getPropertyRow(propertyId);
  if (!row) return null;
  if (row.fee_status === 'paid') return row;
  const nextStatus = row.status === 'pending_payment' ? 'pending_review' : row.status;
  const stamp = now();
  db.prepare(
    `UPDATE property_listings
     SET fee_status = 'paid', paid_at = ?, paystack_reference = COALESCE(?, paystack_reference),
         status = ?, updated_at = ?
     WHERE id = ?`,
  ).run(stamp, reference || null, nextStatus, stamp, propertyId);
  return getPropertyRow(propertyId);
}

const PROPERTY_DOCUMENT_KINDS = ['property_photo', 'ownership_proof', 'agent_id', 'agent_business_proof'];
const REQUIRED_PROPERTY_DOCUMENTS = [
  { kind: 'property_photo', label: 'at least one picture of the property' },
  { kind: 'ownership_proof', label: 'proof of ownership, such as C of O, survey plan or deed' },
  { kind: 'agent_id', label: 'a government ID for the agent' },
  { kind: 'agent_business_proof', label: 'proof of your real estate business, such as CAC or agency licence' },
];
const IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp'];
const DOCUMENT_MIMES = [...IMAGE_MIMES, 'application/pdf'];
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

function cleanUploadedFile(file, allowedMimes, label = 'File') {
  if (!file || typeof file !== 'object') {
    throw new HttpError(400, `Choose a ${label.toLowerCase()} to upload.`);
  }
  const mimeType = String(file.mimeType || '').toLowerCase();
  if (!allowedMimes.includes(mimeType)) {
    throw new HttpError(400, `${label} must be a JPG, PNG, WEBP or PDF file.`);
  }
  let raw = String(file.dataBase64 || '');
  const comma = raw.indexOf(',');
  if (raw.startsWith('data:') && comma !== -1) raw = raw.slice(comma + 1);
  raw = raw.replace(/\s+/g, '');
  if (!raw || !/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) {
    throw new HttpError(400, `${label} is not a valid file.`);
  }
  const sizeBytes = Buffer.byteLength(raw, 'base64');
  if (!sizeBytes) throw new HttpError(400, `${label} is empty.`);
  if (sizeBytes > MAX_UPLOAD_BYTES) {
    throw new HttpError(400, `${label} is too large. Each file must be 2 MB or less.`);
  }
  const fileName = cleanText(file.fileName, { field: 'File name', min: 1, max: 180 });
  return { fileName, mimeType, sizeBytes, dataBase64: raw };
}

function safeDownloadName(name) {
  return String(name || 'file').replace(/[^A-Za-z0-9._ -]/g, '_').slice(0, 120) || 'file';
}

function propertyDocuments(propertyId) {
  return db
    .prepare(
      `SELECT id, kind, file_name, mime_type, size_bytes, created_at
       FROM property_documents WHERE property_id = ? ORDER BY id ASC`,
    )
    .all(propertyId)
    .map((doc) => ({
      id: doc.id,
      kind: doc.kind,
      fileName: doc.file_name,
      mimeType: doc.mime_type,
      sizeBytes: doc.size_bytes,
      createdAt: doc.created_at,
    }));
}

function propertyPublicView(row, includeContact = false) {
  const agent = db
    .prepare(
      `SELECT u.full_name, u.phone, u.email, ap.agency_name, ap.area AS agency_area
       FROM users u LEFT JOIN agent_profiles ap ON ap.user_id = u.id
       WHERE u.id = ?`,
    )
    .get(row.agent_user_id);
  return {
    id: row.id,
    title: row.title,
    propertyType: row.property_type,
    cityId: row.city_id,
    cityName: CITY_MAP[row.city_id]?.name || row.city_id,
    area: row.area,
    location: row.location,
    size: row.size,
    price: row.price,
    description: row.description,
    imageUrl: row.image_url || null,
    status: row.status,
    createdAt: row.created_at,
    publishedAt: row.published_at,
    soldAt: row.sold_at,
    photos: db
      .prepare(
        "SELECT id, file_name FROM property_documents WHERE property_id = ? AND kind = 'property_photo' ORDER BY id ASC",
      )
      .all(row.id)
      .map((doc) => ({
        id: doc.id,
        fileName: doc.file_name,
        url: `/api/properties/${encodeURIComponent(row.id)}/photos/${doc.id}`,
      })),
    canContact: includeContact,
    agent: agent
      ? {
          name: agent.full_name,
          agencyName: agent.agency_name,
          phone: includeContact ? agent.phone : null,
          email: includeContact ? agent.email : null,
          area: agent.agency_area,
        }
      : null,
  };
}

function propertyAgentView(row) {
  return {
    ...propertyPublicView(row, true),
    proofNote: row.proof_note,
    feeAmount: row.fee_amount,
    feeStatus: row.fee_status,
    paidAt: row.paid_at,
    reviewedAt: row.reviewed_at,
    reviewNote: row.review_note,
    verificationStatus: row.verification_status || 'awaiting_documents',
    documentsSubmittedAt: row.documents_submitted_at || null,
    documents: propertyDocuments(row.id),
    updatedAt: row.updated_at,
    salePrice: row.sale_price,
    successFee: row.success_fee,
    successFeeStatus: row.success_fee_status,
  };
}

function propertyAdminView(row) {
  return {
    ...propertyAgentView(row),
    documents: propertyDocuments(row.id).map((doc) => ({
      ...doc,
      fileUrl: `/api/admin/property-documents/${doc.id}/file`,
    })),
  };
}

function getBuyerVerification(userId) {
  return db.prepare('SELECT * FROM buyer_verifications WHERE user_id = ?').get(userId);
}

function isVerifiedBuyer(userId) {
  return getBuyerVerification(userId)?.status === 'verified';
}

function buyerVerificationSummary(row) {
  if (!row) return null;
  return {
    status: row.status,
    fullLegalName: row.full_legal_name,
    phone: row.phone,
    idType: row.id_type,
    idNumber: row.id_number,
    address: row.address,
    nextOfKinName: row.next_of_kin_name,
    nextOfKinPhone: row.next_of_kin_phone,
    documentFileName: row.document_file_name,
    documentMimeType: row.document_mime_type,
    documentSizeBytes: row.document_size_bytes,
    submittedAt: row.submitted_at,
    reviewedAt: row.reviewed_at,
    reviewNote: row.review_note,
    updatedAt: row.updated_at,
  };
}

function buyerVerificationAdminView(row) {
  const user = db.prepare('SELECT full_name, email, phone FROM users WHERE id = ?').get(row.user_id);
  return {
    ...buyerVerificationSummary(row),
    userId: row.user_id,
    accountName: user?.full_name || '',
    accountEmail: user?.email || '',
    accountPhone: user?.phone || '',
    hasDocument: Boolean(row.document_base64),
  };
}

function buildPropertyListing(body) {
  const title = cleanText(body.title, { field: 'Title', min: 3, max: 120 });
  const propertyType = String(body.propertyType ?? '');
  if (!['house', 'land'].includes(propertyType)) {
    throw new HttpError(400, 'Choose house or land.');
  }
  const city = CITY_MAP[body.cityId];
  if (!city) throw new HttpError(400, 'Choose a city.');
  const area = cleanText(body.area, { field: 'Area', min: 2, max: 100 });
  const location = cleanText(body.location, { field: 'Location', min: 3, max: 250 });
  const size = cleanText(body.size, { field: 'Size', min: 1, max: 100 });
  const rawPrice = Number(body.price);
  if (!Number.isFinite(rawPrice) || rawPrice < 50000 || rawPrice > 1000000000000) {
    throw new HttpError(400, 'Enter a valid price in naira.');
  }
  const price = Math.round(rawPrice);
  const description = cleanText(body.description, { field: 'Description', min: 10, max: 2000 });
  const proofNote = cleanText(body.proofNote, { field: 'Proof note', min: 3, max: 500 });
  const imageUrl = cleanText(body.imageUrl, { field: 'Photo link', min: 5, max: 500, optional: true }) || null;
  if (imageUrl && !/^https?:\/\//i.test(imageUrl)) {
    throw new HttpError(400, 'Photo link must start with http:// or https://.');
  }
  if (!body.proofConfirmed) {
    throw new HttpError(
      400,
      'Confirm that you sent your proof of ownership and proof of business to FASTFAST.',
    );
  }
  return { title, propertyType, city, area, location, size, price, description, proofNote, imageUrl };
}

/* -------------------------------------------------------------------------- */
/* Payment state changes                                                       */
/* -------------------------------------------------------------------------- */

function markOrderPaid(orderId, reference) {
  const order = getOrderRow(orderId);
  if (!order) return null;
  if (order.payment_status === 'paid') return order;
  if (order.payment_status === 'cod' || order.fulfillment_status === 'cancelled') return order;
  const nextFulfillment =
    order.fulfillment_status === 'pending_payment'
      ? order.has_products
        ? 'awaiting_vendor'
        : 'ready_for_pickup'
      : order.fulfillment_status;
  db.prepare(
    `UPDATE orders SET payment_status = 'paid', paid_at = ?, paystack_reference = COALESCE(?, paystack_reference),
       fulfillment_status = ?, updated_at = ? WHERE id = ?`,
  ).run(now(), reference || null, nextFulfillment, now(), orderId);
  return getOrderRow(orderId);
}

function insertLedgerEntry({ key, orderId, partyType, partyUserId = null, storeId = null, amount, status, note }) {
  if (!amount || amount <= 0) return;
  const stamp = now();
  db.prepare(
    `INSERT OR IGNORE INTO ledger_entries
      (entry_key, order_id, party_type, party_user_id, store_id, amount, status, note, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(key, orderId, partyType, partyUserId, storeId, amount, status, note || null, stamp, stamp);
}

function settleOrder(order) {
  const lines = parseJson(order.lines_json, []);
  const totals = parseJson(order.totals_json);
  const shares = totals?.shares;
  if (!shares) return;
  const onlinePaid = order.payment_status === 'paid';
  const { storeShares } = sharesFromLines(lines);

  for (const group of storeShares) {
    const vendor = db.prepare('SELECT user_id FROM vendor_profiles WHERE store_id = ?').get(group.storeId);
    let status;
    let note;
    if (!onlinePaid) {
      status = 'manual';
      note = 'Cash on delivery order. Settle this share outside Paystack.';
    } else if (!vendor) {
      status = 'manual';
      note = 'Store has no vendor account yet. Hold this share until the store is claimed.';
    } else {
      status = 'available';
      note = `Producer share for ${STORE_MAP[group.storeId]?.name || group.storeId}.`;
    }
    insertLedgerEntry({
      key: `order:${order.id}:producer:${group.storeId}`,
      orderId: order.id,
      partyType: 'producer',
      partyUserId: vendor?.user_id ?? null,
      storeId: group.storeId,
      amount: group.producerShare,
      status,
      note,
    });
  }

  insertLedgerEntry({
    key: `order:${order.id}:creator`,
    orderId: order.id,
    partyType: 'creator',
    amount: shares.creator,
    status: 'creator',
    note: 'Creator pool: 4% of item sales.',
  });

  if (order.rider_user_id && shares.transporter > 0) {
    insertLedgerEntry({
      key: `order:${order.id}:transporter`,
      orderId: order.id,
      partyType: 'transporter',
      partyUserId: order.rider_user_id,
      amount: shares.transporter,
      status: onlinePaid ? 'available' : 'manual',
      note: onlinePaid
        ? 'Rider share of delivery fees.'
        : 'Cash on delivery order. The rider collected cash; settle outside Paystack.',
    });
  } else if (shares.transporter > 0) {
    insertLedgerEntry({
      key: `order:${order.id}:transporter`,
      orderId: order.id,
      partyType: 'transporter',
      amount: shares.transporter,
      status: 'manual',
      note: 'No rider account linked.',
    });
  }

  insertLedgerEntry({
    key: `order:${order.id}:platform`,
    orderId: order.id,
    partyType: 'platform',
    amount: shares.platform,
    status: 'platform',
    note: 'FASTFAST platform share: 14% of items and 15% of delivery fees.',
  });
}

/* -------------------------------------------------------------------------- */
/* Express app                                                                 */
/* -------------------------------------------------------------------------- */

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

/* Paystack webhook must read the raw body before express.json(). */
app.post(
  '/api/payments/paystack/webhook',
  express.raw({ type: 'application/json', limit: '1mb' }),
  (req, res) => {
    try {
      const signature = req.get('x-paystack-signature');
      if (!isValidWebhookSignature(req.body, signature)) {
        return res.status(401).json({ error: 'Invalid signature.' });
      }
      const event = JSON.parse(req.body.toString('utf8'));
      const data = event?.data || {};

      if (event.event === 'charge.success') {
        const order = db.prepare('SELECT * FROM orders WHERE paystack_reference = ?').get(data.reference);
        if (order) {
          const totals = parseJson(order.totals_json);
          const expectedKobo = Math.round((totals?.total || 0) * 100);
          if (
            data.status === 'success' &&
            data.reference === order.paystack_reference &&
            Number(data.amount) >= expectedKobo &&
            (!data.currency || data.currency === 'NGN')
          ) {
            markOrderPaid(order.id, data.reference);
          }
        }
        const property = db
          .prepare('SELECT * FROM property_listings WHERE paystack_reference = ?')
          .get(data.reference);
        if (property && property.fee_status !== 'paid') {
          const expectedKobo = Math.round(property.fee_amount * 100);
          if (
            data.status === 'success' &&
            data.reference === property.paystack_reference &&
            Number(data.amount) >= expectedKobo &&
            (!data.currency || data.currency === 'NGN')
          ) {
            markPropertyFeePaid(property.id, data.reference);
          }
        }
      }

      if (
        event.event === 'transfer.success' ||
        event.event === 'transfer.failed' ||
        event.event === 'transfer.reversed'
      ) {
        const entry = db
          .prepare(
            'SELECT * FROM ledger_entries WHERE transfer_code = ? OR transfer_reference = ? LIMIT 1',
          )
          .get(data.transfer_code || '', data.reference || '');
        if (entry && entry.status === 'processing') {
          const stamp = now();
          if (event.event === 'transfer.success' || data.status === 'success') {
            db.prepare(
              "UPDATE ledger_entries SET status = 'paid', paid_at = ?, note = ?, otp_required = 0, updated_at = ? WHERE id = ?",
            ).run(stamp, 'Paid by Paystack transfer.', stamp, entry.id);
          } else {
            db.prepare(
              `UPDATE ledger_entries SET status = 'available', transfer_code = NULL, transfer_reference = NULL,
                 otp_required = 0, note = ?, updated_at = ? WHERE id = ?`,
            ).run(
              `Transfer ${event.event.split('.').pop()}: ${data.reason || data.status || 'failed'}. You can retry the payout.`,
              stamp,
              entry.id,
            );
          }
        }
      }

      return res.json({ received: true });
    } catch (error) {
      console.error('[paystack webhook]', error);
      return res.status(200).json({ received: true });
    }
  },
);

app.use(express.json({ limit: '25mb' }));

app.use((req, _res, next) => {
  req.user = getSessionUser(req);
  next();
});

/* ------------------------------- Public API ------------------------------- */

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, name: 'FASTFAST', time: now() });
});

app.get('/api/config', (_req, res) => {
  res.json({
    appName: 'FASTFAST',
    paystackConfigured: paystackConfigured(),
    platformPayout: PLATFORM_PAYOUT,
  });
});

app.get('/api/auth/stores', (_req, res) => {
  const claimed = new Set(db.prepare('SELECT store_id FROM vendor_profiles').all().map((row) => row.store_id));
  const stores = catalog.stores
    .filter((store) => !claimed.has(store.id))
    .map((store) => ({
      id: store.id,
      name: store.name,
      kind: store.kind,
      area: store.area,
      tagline: store.tagline,
      cities: store.cities,
    }));
  res.json({ stores });
});

app.get('/api/auth/me', (req, res) => {
  if (!req.user) return res.json({ user: null });
  return res.json({ user: userProfile(req.user) });
});

app.post(
  '/api/auth/login',
  asyncRoute(async (req, res) => {
    const email = cleanEmail(req.body?.email);
    const password = String(req.body?.password ?? '');
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      throw new HttpError(401, 'Email or password is not correct.');
    }
    if (user.status === 'pending') {
      throw new HttpError(403, 'Your vendor account is still waiting for approval.');
    }
    if (user.status !== 'active') {
      throw new HttpError(403, 'This account is suspended. Contact FASTFAST support.');
    }
    createSession(req, res, user.id);
    res.json({ user: userProfile(user) });
  }),
);

app.post('/api/auth/logout', (req, res) => {
  clearSession(req, res);
  res.json({ ok: true });
});

app.post(
  '/api/auth/forgot-password',
  asyncRoute(async (req, res) => {
    const email = cleanEmail(req.body?.email);
    if (!process.env.RESEND_API_KEY) {
      throw new HttpError(
        503,
        'Password reset email is not set up on this server yet. Contact FASTFAST support to reset your password.',
      );
    }
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    const message =
      'If an account exists for that email, we sent a reset link. Check your inbox and spam folder.';
    if (!user || user.status !== 'active') return res.json({ message });
    const token = crypto.randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(user.id);
    db.prepare(
      'INSERT INTO password_resets (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
    ).run(hashToken(token), user.id, expires, now());
    const link = `${publicBaseUrl(req)}/reset-password?token=${encodeURIComponent(token)}`;
    try {
      await sendEmail({
        to: email,
        subject: 'Reset your FASTFAST password',
        text: `Hello ${user.full_name},\n\nUse this link to choose a new FASTFAST password. The link works once and expires in 30 minutes.\n\n${link}\n\nIf you did not ask for this, ignore this email.`,
      });
    } catch (error) {
      console.error('[forgot password]', error.message);
      throw new HttpError(502, 'Could not send the reset email right now. Please try again.');
    }
    return res.json({ message });
  }),
);

app.post(
  '/api/auth/reset-password',
  asyncRoute(async (req, res) => {
    const token = String(req.body?.token ?? '').trim();
    if (!token) throw new HttpError(400, 'This reset link is not valid.');
    const password = cleanPassword(req.body?.password);
    const reset = db
      .prepare('SELECT * FROM password_resets WHERE token_hash = ?')
      .get(hashToken(token));
    if (!reset || reset.used_at || reset.expires_at <= now()) {
      throw new HttpError(400, 'This reset link is expired or already used. Request a new one.');
    }
    const passwordHash = await bcrypt.hash(password, 10);
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, reset.user_id);
      db.prepare('UPDATE password_resets SET used_at = ? WHERE token_hash = ?').run(
        now(),
        reset.token_hash,
      );
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(reset.user_id);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    res.json({ ok: true, message: 'Password updated. Log in with your new password.' });
  }),
);

app.post(
  '/api/auth/register/vendor',
  asyncRoute(async (req, res) => {
    const body = req.body || {};
    const storeId = cleanText(body.storeId, { field: 'Store', min: 1, max: 100 });
    const store = STORE_MAP[storeId];
    if (!store) throw new HttpError(400, 'Choose a store from the list.');
    if (db.prepare('SELECT 1 FROM vendor_profiles WHERE store_id = ?').get(storeId)) {
      throw new HttpError(409, 'This store already has a vendor account.');
    }
    const email = cleanEmail(body.email);
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
      throw new HttpError(409, 'An account with this email already exists.');
    }
    const fullName = cleanText(body.fullName, { field: 'Full name', min: 2, max: 100 });
    const phone = cleanNigerianPhone(body.phone);
    const password = cleanPassword(body.password);
    const cityId = CITY_MAP[body.cityId] ? body.cityId : 'lagos';
    const latitude = cleanCoordinate(body.latitude, 'Latitude');
    const longitude = cleanCoordinate(body.longitude, 'Longitude');
    const bank = cleanBankDetails(body);
    const passwordHash = await bcrypt.hash(password, 10);
    const stamp = now();

    db.exec('BEGIN IMMEDIATE');
    try {
      const result = db
        .prepare(
          'INSERT INTO users (email, password_hash, full_name, phone, role, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        )
        .run(email, passwordHash, fullName, phone, 'vendor', 'pending', stamp);
      const userId = Number(result.lastInsertRowid);
      db.prepare(
        `INSERT INTO vendor_profiles
          (user_id, store_id, store_name, city_id, bank_code, bank_name, account_number, account_name, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(userId, storeId, store.name, cityId, bank.bankCode, bank.bankName, bank.accountNumber, bank.accountName, stamp);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      if (String(error?.message || '').includes('UNIQUE')) {
        throw new HttpError(409, 'This store or email is already registered.');
      }
      throw error;
    }

    res.status(201).json({
      message: 'Vendor account created. It is waiting for FASTFAST admin approval before you can log in.',
      status: 'pending',
    });
  }),
);

app.post(
  '/api/auth/register/rider',
  asyncRoute(async (req, res) => {
    const body = req.body || {};
    const email = cleanEmail(body.email);
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
      throw new HttpError(409, 'An account with this email already exists.');
    }
    const fullName = cleanText(body.fullName, { field: 'Full name', min: 2, max: 100 });
    const phone = cleanNigerianPhone(body.phone);
    const password = cleanPassword(body.password);
    if (!CITY_MAP[body.cityId]) throw new HttpError(400, 'Choose your city.');
    const bikeNumber = cleanText(body.bikeNumber, { field: 'Bike number', min: 3, max: 30 });
    const bank = cleanBankDetails(body);
    const passwordHash = await bcrypt.hash(password, 10);
    const stamp = now();

    let userId;
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = db
        .prepare(
          'INSERT INTO users (email, password_hash, full_name, phone, role, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        )
        .run(email, passwordHash, fullName, phone, 'rider', 'active', stamp);
      userId = Number(result.lastInsertRowid);
      db.prepare(
        `INSERT INTO rider_profiles
          (user_id, city_id, bike_number, bank_code, bank_name, account_number, account_name, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(userId, body.cityId, bikeNumber, bank.bankCode, bank.bankName, bank.accountNumber, bank.accountName, stamp);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    createSession(req, res, userId);
    res.status(201).json({ user: userProfile(user) });
  }),
);

app.post(
  '/api/auth/register/customer',
  asyncRoute(async (req, res) => {
    const body = req.body || {};
    const email = cleanEmail(body.email);
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
      throw new HttpError(409, 'An account with this email already exists.');
    }
    const fullName = cleanText(body.fullName, { field: 'Full name', min: 2, max: 100 });
    const phone = cleanNigerianPhone(body.phone);
    const password = cleanPassword(body.password);
    const passwordHash = await bcrypt.hash(password, 10);
    const stamp = now();
    const result = db
      .prepare(
        'INSERT INTO users (email, password_hash, full_name, phone, role, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .run(email, passwordHash, fullName, phone, 'customer', 'active', stamp);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(result.lastInsertRowid));
    createSession(req, res, user.id);
    res.status(201).json({ user: userProfile(user) });
  }),
);

app.post(
  '/api/auth/register/provider',
  asyncRoute(async (req, res) => {
    const body = req.body || {};
    const serviceType = String(body.serviceType ?? '');
    if (!PROVIDER_TYPES.includes(serviceType)) {
      throw new HttpError(400, 'Choose the service you offer.');
    }
    const businessName = cleanText(body.businessName, { field: 'Business name', min: 2, max: 120 });
    const fullName = cleanText(body.fullName, { field: 'Full name', min: 2, max: 100 });
    const email = cleanEmail(body.email);
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
      throw new HttpError(409, 'An account with this email already exists.');
    }
    const phone = cleanNigerianPhone(body.phone);
    const password = cleanPassword(body.password);
    if (!CITY_MAP[body.cityId]) throw new HttpError(400, 'Choose your city.');
    const area = cleanText(body.area, { field: 'Area', min: 2, max: 100 });
    const address =
      cleanText(body.address, { field: 'Address', min: 2, max: 200, optional: true }) || '';
    const latitude = cleanCoordinate(body.latitude, 'Latitude');
    const longitude = cleanCoordinate(body.longitude, 'Longitude');
    const description =
      cleanText(body.description, { field: 'Description', min: 1, max: 500, optional: true }) || '';
    const passwordHash = await bcrypt.hash(password, 10);
    const stamp = now();

    let userId;
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = db
        .prepare(
          'INSERT INTO users (email, password_hash, full_name, phone, role, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        )
        .run(email, passwordHash, fullName, phone, 'provider', 'active', stamp);
      userId = Number(result.lastInsertRowid);
      db.prepare(
        `INSERT INTO provider_profiles
          (user_id, service_type, business_name, city_id, area, address, latitude, longitude, description, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(userId, serviceType, businessName, body.cityId, area, address, latitude, longitude, description, stamp);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    createSession(req, res, userId);
    res.status(201).json({ user: userProfile(user) });
  }),
);

app.post(
  '/api/auth/register/agent',
  asyncRoute(async (req, res) => {
    const body = req.body || {};
    const agencyName = cleanText(body.agencyName, { field: 'Agency name', min: 2, max: 120 });
    const fullName = cleanText(body.fullName, { field: 'Full name', min: 2, max: 100 });
    const email = cleanEmail(body.email);
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
      throw new HttpError(409, 'An account with this email already exists.');
    }
    const phone = cleanNigerianPhone(body.phone);
    const password = cleanPassword(body.password);
    if (!CITY_MAP[body.cityId]) throw new HttpError(400, 'Choose your city.');
    const area = cleanText(body.area, { field: 'Area', min: 2, max: 100 });
    const address =
      cleanText(body.address, { field: 'Address', min: 2, max: 200, optional: true }) || '';
    const about =
      cleanText(body.about, { field: 'About', min: 1, max: 500, optional: true }) || '';
    const passwordHash = await bcrypt.hash(password, 10);
    const stamp = now();

    let userId;
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = db
        .prepare(
          'INSERT INTO users (email, password_hash, full_name, phone, role, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        )
        .run(email, passwordHash, fullName, phone, 'agent', 'active', stamp);
      userId = Number(result.lastInsertRowid);
      db.prepare(
        `INSERT INTO agent_profiles (user_id, agency_name, city_id, area, address, about, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).run(userId, agencyName, body.cityId, area, address, about, stamp);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    createSession(req, res, userId);
    res.status(201).json({ user: userProfile(user) });
  }),
);

app.get('/api/service-providers', (req, res) => {
  const type = String(req.query.type ?? '');
  const cityId = String(req.query.cityId ?? '');
  if (!PROVIDER_TYPES.includes(type) || !CITY_MAP[cityId]) {
    return res.json({ providers: [] });
  }
  const rows = db
    .prepare(
      `SELECT u.full_name, u.phone, pp.user_id, pp.service_type, pp.business_name,
              pp.city_id, pp.area, pp.address, pp.latitude, pp.longitude, pp.description, pp.created_at
       FROM provider_profiles pp JOIN users u ON u.id = pp.user_id
       WHERE u.role = 'provider' AND u.status = 'active'
         AND pp.service_type = ? AND pp.city_id = ?
       ORDER BY pp.business_name ASC`,
    )
    .all(type, cityId);
  return res.json({
    providers: rows.map((row) => ({
      id: row.user_id,
      businessName: row.business_name,
      fullName: row.full_name,
      serviceType: row.service_type,
      cityId: row.city_id,
      area: row.area,
      address: row.address,
      latitude: row.latitude,
      longitude: row.longitude,
      description: row.description,
      phone: row.phone,
      createdAt: row.created_at,
    })),
  });
});

app.post(
  '/api/service-requests',
  asyncRoute(async (req, res) => {
    const draft = buildServiceRequest(req.body);
    const accountCustomer =
      req.user && req.user.role === 'customer' && req.user.status === 'active' ? req.user : null;
    const id = newServiceRequestId();
    const accessToken = crypto.randomBytes(24).toString('hex');
    const stamp = now();
    db.prepare(
      `INSERT INTO service_requests
        (id, access_token, service_type, city_id, customer_user_id, customer_name,
         customer_phone, details_json, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
    ).run(
      id,
      accessToken,
      draft.serviceType,
      draft.city.id,
      accountCustomer ? accountCustomer.id : null,
      draft.fullName,
      draft.phone,
      JSON.stringify(draft.details),
      stamp,
      stamp,
    );
    res.status(201).json({
      request: serviceRequestView(getServiceRequestRow(id)),
      accessToken,
    });
  }),
);

app.get(
  '/api/service-requests/:id',
  asyncRoute(async (req, res) => {
    const row = getServiceRequestRow(req.params.id);
    const token = String(req.query.t ?? '');
    const isOwner =
      req.user &&
      req.user.role === 'customer' &&
      row &&
      row.customer_user_id === req.user.id;
    if (!row || ((!token || token !== row.access_token) && !isOwner)) {
      throw new HttpError(404, 'Request not found. Check your request link.');
    }
    res.json({ request: serviceRequestView(row) });
  }),
);

/* ------------------------------- Orders ----------------------------------- */

app.post(
  '/api/orders',
  asyncRoute(async (req, res) => {
    const draft = buildOrderDraft(req.body);
    const paymentMethod = draft.paymentMethod;
    const accountCustomer =
      req.user && req.user.role === 'customer' && req.user.status === 'active' ? req.user : null;
    if (accountCustomer) {
      draft.customer.email = draft.customer.email || accountCustomer.email;
    }

    if (paymentMethod !== 'cod') {
      if (!paystackConfigured()) {
        throw new HttpError(
          503,
          'Paystack is not connected on this server yet. Use pay on delivery for now, or add PAYSTACK_SECRET_KEY and restart the server.',
        );
      }
      if (!draft.customer.email) {
        throw new HttpError(400, 'Enter your email for online payment.');
      }
    }

    const stamp = now();
    const orderId = newOrderId();
    const accessToken = crypto.randomBytes(24).toString('hex');
    const deliveryCode = String(crypto.randomInt(1000, 10000));
    const online = paymentMethod !== 'cod';
    const paymentStatus = online ? 'pending' : 'cod';
    const fulfillmentStatus = online
      ? 'pending_payment'
      : draft.hasProducts
        ? 'awaiting_vendor'
        : 'ready_for_pickup';
    const reference = online
      ? `ff_${orderId.toLowerCase()}_${crypto.randomBytes(6).toString('hex')}`
      : null;

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        `INSERT INTO orders
          (id, access_token, city_id, speed, payment_method, payment_status, paystack_reference,
           fulfillment_status, rider_user_id, customer_user_id, has_products, has_shipments,
           customer_json, lines_json, totals_json, shares_json, delivery_code, eta_label,
           created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        orderId,
        accessToken,
        draft.city.id,
        draft.speed,
        paymentMethod,
        paymentStatus,
        reference,
        fulfillmentStatus,
        null,
        accountCustomer ? accountCustomer.id : null,
        draft.hasProducts ? 1 : 0,
        draft.hasShipments ? 1 : 0,
        JSON.stringify(draft.customer),
        JSON.stringify(draft.lines),
        JSON.stringify(draft.totals),
        JSON.stringify(draft.shares),
        deliveryCode,
        draft.etaLabel,
        stamp,
        stamp,
      );
      for (const group of draft.storeShares) {
        db.prepare('INSERT INTO order_stores (order_id, store_id, status, updated_at) VALUES (?, ?, ?, ?)').run(
          orderId,
          group.storeId,
          'new',
          stamp,
        );
      }
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }

    if (paymentMethod === 'cod') {
      const order = getOrderRow(orderId);
      return res.status(201).json({
        order: orderForCustomer(order, 1),
        authorizationUrl: null,
        accessToken,
      });
    }

    try {
      const callbackUrl = `${publicBaseUrl(req)}/api/payments/paystack/callback`;
      const transaction = await initializeTransaction({
        email: draft.customer.email,
        amountKobo: draft.totals.total * 100,
        reference,
        callbackUrl,
        metadata: { order_id: orderId, order_ids: [orderId] },
      });
      const order = getOrderRow(orderId);
      return res.status(201).json({
        order: orderForCustomer(order, 1),
        authorizationUrl: transaction.authorization_url,
        accessToken,
      });
    } catch (error) {
      db.prepare("UPDATE orders SET payment_status = 'failed', updated_at = ? WHERE id = ?").run(now(), orderId);
      throw new HttpError(502, error.message || 'Could not start Paystack payment. Please try again.');
    }
  }),
);

app.get(
  '/api/orders/:id',
  asyncRoute(async (req, res) => {
    const order = getOrderRow(req.params.id);
    const token = String(req.query.t ?? '');
    const isOwner =
      req.user &&
      req.user.role === 'customer' &&
      order &&
      order.customer_user_id === req.user.id;
    if (!order || ((!token || token !== order.access_token) && !isOwner)) {
      throw new HttpError(404, 'Order not found. Check your order link.');
    }
    res.json({ order: orderForCustomer(order, 1) });
  }),
);

app.get(
  '/api/customer/orders',
  requireRole('customer'),
  asyncRoute(async (req, res) => {
    const rows = db
      .prepare('SELECT * FROM orders WHERE customer_user_id = ? ORDER BY created_at DESC LIMIT 100')
      .all(req.user.id);
    res.json({ orders: rows.map((row) => orderForCustomer(row, 1)) });
  }),
);

app.get(
  '/api/customer/requests',
  requireRole('customer'),
  asyncRoute(async (req, res) => {
    const rows = db
      .prepare('SELECT * FROM service_requests WHERE customer_user_id = ? ORDER BY created_at DESC LIMIT 100')
      .all(req.user.id);
    res.json({ requests: rows.map(serviceRequestView) });
  }),
);

app.post(
  '/api/orders/:id/pay',
  asyncRoute(async (req, res) => {
    const order = getOrderRow(req.params.id);
    const token = String(req.body?.token ?? '');
    const isOwner =
      req.user &&
      req.user.role === 'customer' &&
      order &&
      order.customer_user_id === req.user.id;
    if (!order || ((!token || token !== order.access_token) && !isOwner)) {
      throw new HttpError(404, 'Order not found.');
    }
    if (order.payment_status === 'paid' || order.payment_status === 'cod') {
      throw new HttpError(409, 'This order is already confirmed for payment.');
    }
    if (order.fulfillment_status === 'cancelled') {
      throw new HttpError(409, 'This order is cancelled.');
    }
    if (!paystackConfigured()) {
      throw new HttpError(503, 'Paystack is not connected on this server yet.');
    }
    const customer = parseJson(order.customer_json);
    if (!customer?.email) throw new HttpError(400, 'This order has no email. Place a new order and add your email.');
    const totals = parseJson(order.totals_json);
    const reference = `ff_${order.id.toLowerCase()}_${crypto.randomBytes(6).toString('hex')}`;
    const callbackUrl = `${publicBaseUrl(req)}/api/payments/paystack/callback`;
    try {
      const transaction = await initializeTransaction({
        email: customer.email,
        amountKobo: totals.total * 100,
        reference,
        callbackUrl,
        metadata: { order_id: order.id, order_ids: [order.id] },
      });
      db.prepare("UPDATE orders SET paystack_reference = ?, payment_status = 'pending', updated_at = ? WHERE id = ?").run(
        reference,
        now(),
        order.id,
      );
      res.json({ authorizationUrl: transaction.authorization_url });
    } catch (error) {
      throw new HttpError(502, error.message || 'Could not start Paystack payment. Please try again.');
    }
  }),
);

app.get('/api/payments/paystack/callback', async (req, res) => {
  const reference = String(req.query.reference || req.query.trxref || '');
  const order = reference ? db.prepare('SELECT * FROM orders WHERE paystack_reference = ?').get(reference) : null;
  const base = publicBaseUrl(req);
  const redirectToOrder = (paid) => {
    if (!order) return `${base}/orders`;
    return `${base}/order/${encodeURIComponent(order.id)}?t=${encodeURIComponent(order.access_token)}&paid=${paid ? 1 : 0}`;
  };

  if (!order || !reference || !paystackConfigured()) {
    return res.redirect(302, redirectToOrder(false));
  }

  try {
    const transaction = await verifyTransaction(reference);
    const totals = parseJson(order.totals_json);
    const expectedKobo = Math.round((totals?.total || 0) * 100);
    const ok =
      transaction?.status === 'success' &&
      transaction?.reference === reference &&
      Number(transaction?.amount) >= expectedKobo &&
      (!transaction?.currency || transaction.currency === 'NGN');
    if (ok) markOrderPaid(order.id, reference);
    else if (order.payment_status === 'pending') {
      db.prepare("UPDATE orders SET payment_status = 'failed', updated_at = ? WHERE id = ?").run(now(), order.id);
    }
    return res.redirect(302, redirectToOrder(ok));
  } catch (error) {
    console.error('[paystack callback]', error.message);
    return res.redirect(302, redirectToOrder(false));
  }
});

app.get('/api/payments/paystack/property-callback', async (req, res) => {
  const reference = String(req.query.reference || req.query.trxref || '');
  const property = reference
    ? db.prepare('SELECT * FROM property_listings WHERE paystack_reference = ?').get(reference)
    : null;
  const base = publicBaseUrl(req);
  const redirectToAgent = (paid) => `${base}/agent?fee=${paid ? 1 : 0}`;
  if (!property || !reference || !paystackConfigured()) {
    return res.redirect(302, redirectToAgent(false));
  }
  try {
    const transaction = await verifyTransaction(reference);
    const expectedKobo = Math.round(property.fee_amount * 100);
    const ok =
      transaction?.status === 'success' &&
      transaction?.reference === reference &&
      Number(transaction?.amount) >= expectedKobo &&
      (!transaction?.currency || transaction.currency === 'NGN');
    if (ok) markPropertyFeePaid(property.id, reference);
    return res.redirect(302, redirectToAgent(ok));
  } catch (error) {
    console.error('[property paystack callback]', error.message);
    return res.redirect(302, redirectToAgent(false));
  }
});

app.get('/api/paystack/banks', asyncRoute(async (_req, res) => {
  const banks = await listBanks();
  res.json({
    banks: (banks || []).map((bank) => ({ name: bank.name, code: bank.code })),
  });
}));

/* ------------------------------- Vendor API -------------------------------- */

app.get(
  '/api/vendor/orders',
  requireRole('vendor'),
  asyncRoute(async (req, res) => {
    const profile = db.prepare('SELECT * FROM vendor_profiles WHERE user_id = ?').get(req.user.id);
    if (!profile) throw new HttpError(404, 'Vendor profile not found.');
    const rows = db
      .prepare(
        `SELECT o.*, os.status AS store_status
         FROM order_stores os JOIN orders o ON o.id = os.order_id
         WHERE os.store_id = ? AND o.payment_status IN ('paid', 'cod')
         ORDER BY o.created_at DESC LIMIT 100`,
      )
      .all(profile.store_id);
    res.json({ orders: rows.map((row) => orderForVendor(row, profile.store_id, row.store_status)) });
  }),
);

app.post(
  '/api/vendor/orders/:id/status',
  requireRole('vendor'),
  asyncRoute(async (req, res) => {
    const profile = db.prepare('SELECT * FROM vendor_profiles WHERE user_id = ?').get(req.user.id);
    if (!profile) throw new HttpError(404, 'Vendor profile not found.');
    const nextStatus = req.body?.status;
    if (!['preparing', 'ready'].includes(nextStatus)) {
      throw new HttpError(400, 'Choose preparing or ready.');
    }
    const order = getOrderRow(req.params.id);
    const orderStore = db
      .prepare('SELECT * FROM order_stores WHERE order_id = ? AND store_id = ?')
      .get(req.params.id, profile.store_id);
    if (!order || !orderStore) throw new HttpError(404, 'Order not found for your store.');
    if (!['paid', 'cod'].includes(order.payment_status)) {
      throw new HttpError(409, 'This order is not paid yet.');
    }
    if (!['awaiting_vendor', 'preparing'].includes(order.fulfillment_status)) {
      throw new HttpError(409, 'This order is already with a rider or completed.');
    }
    if (orderStore.status === 'ready' && nextStatus === 'preparing') {
      throw new HttpError(409, 'This order is already marked ready for pickup.');
    }

    const stamp = now();
    db.exec('BEGIN IMMEDIATE');
    try {
      if (!(orderStore.status === 'ready' && nextStatus === 'ready')) {
        db.prepare('UPDATE order_stores SET status = ?, updated_at = ? WHERE order_id = ? AND store_id = ?').run(
          nextStatus,
          stamp,
          order.id,
          profile.store_id,
        );
      }
      const pending = db
        .prepare("SELECT COUNT(*) AS count FROM order_stores WHERE order_id = ? AND status != 'ready'")
        .get(order.id).count;
      const nextOrderStatus = pending > 0 ? 'preparing' : 'ready_for_pickup';
      db.prepare('UPDATE orders SET fulfillment_status = ?, updated_at = ? WHERE id = ?').run(
        nextOrderStatus,
        stamp,
        order.id,
      );
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }

    const freshOrder = getOrderRow(order.id);
    const freshStore = db
      .prepare('SELECT status FROM order_stores WHERE order_id = ? AND store_id = ?')
      .get(order.id, profile.store_id);
    res.json({ order: orderForVendor(freshOrder, profile.store_id, freshStore.status) });
  }),
);

app.get(
  '/api/vendor/summary',
  requireRole('vendor'),
  asyncRoute(async (req, res) => {
    const profile = db.prepare('SELECT * FROM vendor_profiles WHERE user_id = ?').get(req.user.id);
    if (!profile) throw new HttpError(404, 'Vendor profile not found.');
    const entries = ledgerForUser(req.user.id, 'producer');
    const count = db
      .prepare(
        `SELECT COUNT(*) AS count FROM order_stores os JOIN orders o ON o.id = os.order_id
         WHERE os.store_id = ? AND o.payment_status IN ('paid', 'cod')`,
      )
      .get(profile.store_id).count;
    res.json({
      profile: {
        storeId: profile.store_id,
        storeName: profile.store_name,
        cityId: profile.city_id,
        bankName: profile.bank_name,
        bankCode: profile.bank_code,
        accountLast4: profile.account_number.slice(-4),
        payoutReady: Boolean(profile.recipient_code),
      },
      ordersCount: count,
      balance: balanceFromEntries(entries),
      entries,
    });
  }),
);

/* ------------------------------- Rider API --------------------------------- */

app.get(
  '/api/rider/jobs',
  requireRole('rider'),
  asyncRoute(async (req, res) => {
    const profile = db.prepare('SELECT * FROM rider_profiles WHERE user_id = ?').get(req.user.id);
    if (!profile) throw new HttpError(404, 'Rider profile not found.');
    const available = db
      .prepare(
        `SELECT * FROM orders
         WHERE city_id = ? AND fulfillment_status = 'ready_for_pickup'
           AND rider_user_id IS NULL AND payment_status IN ('paid', 'cod')
         ORDER BY created_at ASC LIMIT 50`,
      )
      .all(profile.city_id);
    const mine = db
      .prepare(
        `SELECT * FROM orders
         WHERE rider_user_id = ? AND fulfillment_status IN ('rider_assigned', 'picked_up', 'on_the_way')
         ORDER BY updated_at DESC`,
      )
      .all(req.user.id);
    const completed = db
      .prepare(
        `SELECT * FROM orders WHERE rider_user_id = ? AND fulfillment_status = 'delivered'
         ORDER BY delivered_at DESC LIMIT 30`,
      )
      .all(req.user.id);
    res.json({
      available: available.map(jobForRider),
      mine: mine.map(jobForRider),
      completed: completed.map(jobForRider),
    });
  }),
);

app.post(
  '/api/rider/jobs/:id/accept',
  requireRole('rider'),
  asyncRoute(async (req, res) => {
    const profile = db.prepare('SELECT * FROM rider_profiles WHERE user_id = ?').get(req.user.id);
    if (!profile) throw new HttpError(404, 'Rider profile not found.');
    const order = getOrderRow(req.params.id);
    if (!order) throw new HttpError(404, 'Job not found.');
    if (order.city_id !== profile.city_id) throw new HttpError(403, 'This job is not in your city.');
    if (!['paid', 'cod'].includes(order.payment_status)) {
      throw new HttpError(409, 'This order is not paid yet.');
    }
    const result = db
      .prepare(
        `UPDATE orders SET rider_user_id = ?, fulfillment_status = 'rider_assigned',
           accepted_at = ?, updated_at = ?
         WHERE id = ? AND fulfillment_status = 'ready_for_pickup' AND rider_user_id IS NULL`,
      )
      .run(req.user.id, now(), now(), order.id);
    if (result.changes === 0) throw new HttpError(409, 'Another rider has already taken this job.');
    res.json({ job: jobForRider(getOrderRow(order.id)) });
  }),
);

app.post(
  '/api/rider/jobs/:id/status',
  requireRole('rider'),
  asyncRoute(async (req, res) => {
    const nextStatus = req.body?.status;
    if (!['picked_up', 'on_the_way'].includes(nextStatus)) {
      throw new HttpError(400, 'Choose picked_up or on_the_way.');
    }
    const order = getOrderRow(req.params.id);
    if (!order || order.rider_user_id !== req.user.id) throw new HttpError(404, 'Job not found.');
    const allowedFrom = nextStatus === 'picked_up' ? ['rider_assigned'] : ['picked_up'];
    if (!allowedFrom.includes(order.fulfillment_status)) {
      throw new HttpError(409, 'Update the job in order: accept, picked up, then on the way.');
    }
    const stamp = now();
    if (nextStatus === 'picked_up') {
      db.prepare(
        "UPDATE orders SET fulfillment_status = 'picked_up', picked_up_at = ?, updated_at = ? WHERE id = ?",
      ).run(stamp, stamp, order.id);
    } else {
      db.prepare("UPDATE orders SET fulfillment_status = 'on_the_way', updated_at = ? WHERE id = ?").run(
        stamp,
        order.id,
      );
    }
    res.json({ job: jobForRider(getOrderRow(order.id)) });
  }),
);

app.post(
  '/api/rider/jobs/:id/deliver',
  requireRole('rider'),
  asyncRoute(async (req, res) => {
    const order = getOrderRow(req.params.id);
    if (!order || order.rider_user_id !== req.user.id) throw new HttpError(404, 'Job not found.');
    if (!['picked_up', 'on_the_way'].includes(order.fulfillment_status)) {
      throw new HttpError(409, 'Pick up the parcel before you mark it delivered.');
    }
    const code = String(req.body?.code ?? '').trim();
    if (!code || code !== order.delivery_code) {
      throw new HttpError(400, 'Delivery code is not correct. Ask the customer for the 4-digit code.');
    }
    const stamp = now();
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        "UPDATE orders SET fulfillment_status = 'delivered', delivered_at = ?, updated_at = ? WHERE id = ?",
      ).run(stamp, stamp, order.id);
      settleOrder(getOrderRow(order.id));
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    res.json({
      ok: true,
      job: jobForRider(getOrderRow(order.id)),
      message: 'Delivery complete. Your share is in your earnings.',
    });
  }),
);

app.post(
  '/api/rider/jobs/:id/location',
  requireRole('rider'),
  asyncRoute(async (req, res) => {
    const order = getOrderRow(req.params.id);
    if (!order || order.rider_user_id !== req.user.id) throw new HttpError(404, 'Job not found.');
    if (!['rider_assigned', 'picked_up', 'on_the_way'].includes(order.fulfillment_status)) {
      throw new HttpError(409, 'Location sharing is only for active deliveries.');
    }
    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      throw new HttpError(400, 'Location is not valid.');
    }
    db.prepare(
      `INSERT INTO order_locations (order_id, lat, lng, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(order_id) DO UPDATE SET lat = excluded.lat, lng = excluded.lng, updated_at = excluded.updated_at`,
    ).run(order.id, lat, lng, now());
    res.json({ ok: true, location: getRiderLocation(order.id) });
  }),
);

app.get(
  '/api/rider/summary',
  requireRole('rider'),
  asyncRoute(async (req, res) => {
    const profile = db.prepare('SELECT * FROM rider_profiles WHERE user_id = ?').get(req.user.id);
    if (!profile) throw new HttpError(404, 'Rider profile not found.');
    const entries = ledgerForUser(req.user.id, 'transporter');
    res.json({
      profile: {
        cityId: profile.city_id,
        cityName: CITY_MAP[profile.city_id]?.name || profile.city_id,
        bikeNumber: profile.bike_number,
        bankName: profile.bank_name,
        bankCode: profile.bank_code,
        accountLast4: profile.account_number.slice(-4),
        payoutReady: Boolean(profile.recipient_code),
      },
      balance: balanceFromEntries(entries),
      entries,
    });
  }),
);

app.get(
  '/api/rider/opportunities',
  requireRole('rider'),
  asyncRoute(async (req, res) => {
    const profile = db.prepare('SELECT * FROM rider_profiles WHERE user_id = ?').get(req.user.id);
    if (!profile) throw new HttpError(404, 'Rider profile not found.');
    const cityName = CITY_MAP[profile.city_id]?.name || profile.city_id;
    const orderRows = db
      .prepare(
        `SELECT * FROM orders
         WHERE city_id = ? AND fulfillment_status = 'ready_for_pickup'
           AND rider_user_id IS NULL AND payment_status IN ('paid', 'cod')
         ORDER BY created_at ASC LIMIT 50`,
      )
      .all(profile.city_id);
    const groceryRows = db
      .prepare(
        `SELECT * FROM service_requests
         WHERE service_type = 'groceries' AND city_id = ? AND status = 'pending'
           AND provider_user_id IS NULL
         ORDER BY created_at ASC LIMIT 50`,
      )
      .all(profile.city_id);
    const jobs = orderRows.map(jobForRider);
    const groceries = groceryRows.map(serviceRequestView);
    const stamp = now();
    const insertAlert = db.prepare(
      `INSERT OR IGNORE INTO rider_alerts
         (rider_user_id, alert_key, kind, ref_id, title, message, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    const opportunities = [];
    for (const job of jobs) {
      const shipment = job.lines.find((line) => line.kind === 'shipment' && line.shipment)?.shipment;
      const pickup = shipment
        ? shipment.pickupAddress
        : job.stores.map((store) => STORE_MAP[store.storeId]?.name || store.storeName).join(' · ') ||
          'Store pickup';
      const dropoff = shipment
        ? shipment.dropoffAddress
        : `${job.customer.area}${job.customer.landmark ? ` · ${job.customer.landmark}` : ''}`;
      const earning = `₦${Number(job.earnings || 0).toLocaleString('en-NG')}`;
      insertAlert.run(
        req.user.id,
        `job:${job.id}`,
        'delivery_job',
        job.id,
        `New delivery job ${job.id}`,
        `Pick up: ${pickup}. Drop off: ${dropoff}. You earn ${earning}.`,
        job.createdAt || stamp,
      );
      opportunities.push({
        key: `job:${job.id}`,
        kind: 'delivery_job',
        refId: job.id,
        title: `Delivery job ${job.id}`,
        summary: `${pickup} → ${dropoff}`,
        area: shipment ? job.cityName : job.customer.area,
        earnings: job.earnings,
        collectsCash: job.collectsCash,
        cashAmount: job.cashAmount,
        createdAt: job.createdAt,
      });
    }
    for (const request of groceries) {
      const address = request.details?.address || 'Customer address';
      const list = String(request.details?.list || 'Grocery list');
      insertAlert.run(
        req.user.id,
        `grocery:${request.id}`,
        'grocery_errand',
        request.id,
        `New grocery errand ${request.id}`,
        `${request.customer.fullName} needs groceries in ${cityName}. Address: ${address}.`,
        request.createdAt || stamp,
      );
      opportunities.push({
        key: `grocery:${request.id}`,
        kind: 'grocery_errand',
        refId: request.id,
        title: `Grocery errand ${request.id}`,
        summary: list.length > 110 ? `${list.slice(0, 110)}…` : list,
        area: address,
        earnings: null,
        collectsCash: false,
        cashAmount: 0,
        createdAt: request.createdAt,
      });
    }
    const alertRows = db
      .prepare(
        `SELECT * FROM rider_alerts WHERE rider_user_id = ?
         ORDER BY created_at DESC, id DESC LIMIT 30`,
      )
      .all(req.user.id);
    const alerts = alertRows.map((row) => ({
      id: row.id,
      kind: row.kind,
      refId: row.ref_id,
      title: row.title,
      message: row.message,
      createdAt: row.created_at,
      readAt: row.read_at,
    }));
    res.json({
      profile: {
        cityId: profile.city_id,
        cityName,
        bikeNumber: profile.bike_number,
      },
      opportunities,
      counts: {
        deliveryJobs: jobs.length,
        groceryErrands: groceries.length,
        total: jobs.length + groceries.length,
      },
      potentialEarnings: jobs.reduce((sum, job) => sum + Number(job.earnings || 0), 0),
      alerts,
      unreadCount: alerts.filter((alert) => !alert.readAt).length,
      updatedAt: stamp,
    });
  }),
);

app.post(
  '/api/rider/alerts/read',
  requireRole('rider'),
  asyncRoute(async (req, res) => {
    const stamp = now();
    const result = db
      .prepare('UPDATE rider_alerts SET read_at = ? WHERE rider_user_id = ? AND read_at IS NULL')
      .run(stamp, req.user.id);
    res.json({ ok: true, marked: result.changes });
  }),
);

/* ------------------------------ Provider API ------------------------------- */

app.get(
  '/api/provider/requests',
  requireRole('provider'),
  asyncRoute(async (req, res) => {
    const profile = db.prepare('SELECT * FROM provider_profiles WHERE user_id = ?').get(req.user.id);
    if (!profile) throw new HttpError(404, 'Provider profile not found.');
    const pending = db
      .prepare(
        `SELECT * FROM service_requests
         WHERE service_type = ? AND city_id = ? AND status = 'pending' AND provider_user_id IS NULL
         ORDER BY created_at ASC LIMIT 100`,
      )
      .all(profile.service_type, profile.city_id);
    const mine = db
      .prepare(
        `SELECT * FROM service_requests
         WHERE provider_user_id = ? AND service_type = ? AND status = 'accepted'
         ORDER BY accepted_at DESC`,
      )
      .all(req.user.id, profile.service_type);
    const completed = db
      .prepare(
        `SELECT * FROM service_requests
         WHERE provider_user_id = ? AND service_type = ? AND status = 'completed'
         ORDER BY completed_at DESC LIMIT 50`,
      )
      .all(req.user.id, profile.service_type);
    res.json({
      profile: {
        serviceType: profile.service_type,
        businessName: profile.business_name,
        cityId: profile.city_id,
        cityName: CITY_MAP[profile.city_id]?.name || profile.city_id,
        area: profile.area,
        address: profile.address,
        description: profile.description,
      },
      pending: pending.map(serviceRequestView),
      mine: mine.map(serviceRequestView),
      completed: completed.map(serviceRequestView),
    });
  }),
);

app.post(
  '/api/provider/requests/:id/accept',
  requireRole('provider'),
  asyncRoute(async (req, res) => {
    const profile = db.prepare('SELECT * FROM provider_profiles WHERE user_id = ?').get(req.user.id);
    if (!profile) throw new HttpError(404, 'Provider profile not found.');
    const row = getServiceRequestRow(req.params.id);
    if (!row) throw new HttpError(404, 'Request not found.');
    if (row.service_type !== profile.service_type || row.city_id !== profile.city_id) {
      throw new HttpError(403, 'This request is not in your service area.');
    }
    if (row.status !== 'pending' || row.provider_user_id) {
      throw new HttpError(409, 'Another provider has already accepted this request.');
    }
    const stamp = now();
    const result = db
      .prepare(
        `UPDATE service_requests
         SET provider_user_id = ?, status = 'accepted', accepted_at = ?, updated_at = ?
         WHERE id = ? AND status = 'pending' AND provider_user_id IS NULL`,
      )
      .run(req.user.id, stamp, stamp, row.id);
    if (result.changes === 0) {
      throw new HttpError(409, 'Another provider has already accepted this request.');
    }
    res.json({ request: serviceRequestView(getServiceRequestRow(row.id)) });
  }),
);

app.post(
  '/api/provider/requests/:id/complete',
  requireRole('provider'),
  asyncRoute(async (req, res) => {
    const row = getServiceRequestRow(req.params.id);
    if (!row || row.provider_user_id !== req.user.id || row.service_type === 'groceries') {
      throw new HttpError(404, 'Request not found.');
    }
    if (row.status !== 'accepted') throw new HttpError(409, 'This request is not active.');
    const stamp = now();
    db.prepare(
      `UPDATE service_requests SET status = 'completed', completed_at = ?, updated_at = ? WHERE id = ?`,
    ).run(stamp, stamp, row.id);
    res.json({ request: serviceRequestView(getServiceRequestRow(row.id)) });
  }),
);

/* --------------------------- Rider grocery errands -------------------------- */

app.get(
  '/api/rider/grocery-requests',
  requireRole('rider'),
  asyncRoute(async (req, res) => {
    const profile = db.prepare('SELECT * FROM rider_profiles WHERE user_id = ?').get(req.user.id);
    if (!profile) throw new HttpError(404, 'Rider profile not found.');
    const pending = db
      .prepare(
        `SELECT * FROM service_requests
         WHERE service_type = 'groceries' AND city_id = ? AND status = 'pending'
           AND provider_user_id IS NULL
         ORDER BY created_at ASC LIMIT 50`,
      )
      .all(profile.city_id);
    const mine = db
      .prepare(
        `SELECT * FROM service_requests
         WHERE service_type = 'groceries' AND provider_user_id = ? AND status = 'accepted'
         ORDER BY accepted_at DESC`,
      )
      .all(req.user.id);
    const completed = db
      .prepare(
        `SELECT * FROM service_requests
         WHERE service_type = 'groceries' AND provider_user_id = ? AND status = 'completed'
         ORDER BY completed_at DESC LIMIT 20`,
      )
      .all(req.user.id);
    res.json({
      pending: pending.map(serviceRequestView),
      mine: mine.map(serviceRequestView),
      completed: completed.map(serviceRequestView),
    });
  }),
);

app.post(
  '/api/rider/grocery-requests/:id/accept',
  requireRole('rider'),
  asyncRoute(async (req, res) => {
    const profile = db.prepare('SELECT * FROM rider_profiles WHERE user_id = ?').get(req.user.id);
    if (!profile) throw new HttpError(404, 'Rider profile not found.');
    const row = getServiceRequestRow(req.params.id);
    if (!row || row.service_type !== 'groceries') throw new HttpError(404, 'Grocery request not found.');
    if (row.city_id !== profile.city_id) throw new HttpError(403, 'This grocery request is not in your city.');
    if (row.status !== 'pending' || row.provider_user_id) {
      throw new HttpError(409, 'Another rider has already accepted this grocery request.');
    }
    const stamp = now();
    const result = db
      .prepare(
        `UPDATE service_requests
         SET provider_user_id = ?, status = 'accepted', accepted_at = ?, updated_at = ?
         WHERE id = ? AND service_type = 'groceries' AND status = 'pending' AND provider_user_id IS NULL`,
      )
      .run(req.user.id, stamp, stamp, row.id);
    if (result.changes === 0) {
      throw new HttpError(409, 'Another rider has already accepted this grocery request.');
    }
    res.json({ request: serviceRequestView(getServiceRequestRow(row.id)) });
  }),
);

app.post(
  '/api/rider/grocery-requests/:id/complete',
  requireRole('rider'),
  asyncRoute(async (req, res) => {
    const row = getServiceRequestRow(req.params.id);
    if (!row || row.service_type !== 'groceries' || row.provider_user_id !== req.user.id) {
      throw new HttpError(404, 'Grocery request not found.');
    }
    if (row.status !== 'accepted') throw new HttpError(409, 'This grocery request is not active.');
    const stamp = now();
    db.prepare(
      `UPDATE service_requests SET status = 'completed', completed_at = ?, updated_at = ? WHERE id = ?`,
    ).run(stamp, stamp, row.id);
    res.json({ request: serviceRequestView(getServiceRequestRow(row.id)) });
  }),
);

/* ------------------------- Buyer identity verification ---------------------- */

app.get('/api/customer/verification', requireRole('customer'), (req, res) => {
  res.json({
    verification: buyerVerificationSummary(getBuyerVerification(req.user.id)),
    propertyContactRequired: true,
  });
});

app.post(
  '/api/customer/verification',
  requireRole('customer'),
  asyncRoute(async (req, res) => {
    const existing = getBuyerVerification(req.user.id);
    if (existing?.status === 'verified') {
      throw new HttpError(409, 'Your identity is already verified.');
    }
    if (existing?.status === 'pending') {
      throw new HttpError(409, 'Your identity check is already waiting for FASTFAST review.');
    }
    const fullLegalName = cleanText(req.body?.fullLegalName, {
      field: 'Full legal name',
      min: 3,
      max: 120,
    });
    const phone = cleanNigerianPhone(req.body?.phone);
    const idType = String(req.body?.idType ?? '');
    if (!['nin', 'passport', 'drivers_license', 'voter_card'].includes(idType)) {
      throw new HttpError(400, 'Choose your ID type.');
    }
    const idNumber = cleanText(req.body?.idNumber, { field: 'ID number', min: 4, max: 40 });
    const address = cleanText(req.body?.address, { field: 'House address', min: 5, max: 250 });
    const nextOfKinName = cleanText(req.body?.nextOfKinName, {
      field: 'Next of kin name',
      min: 2,
      max: 120,
    });
    const nextOfKinPhone = cleanNigerianPhone(req.body?.nextOfKinPhone);
    const file = cleanUploadedFile(req.body, DOCUMENT_MIMES, 'ID document');
    const stamp = now();
    db.prepare(
      `INSERT INTO buyer_verifications
        (user_id, status, full_legal_name, phone, id_type, id_number, address,
         next_of_kin_name, next_of_kin_phone, document_file_name, document_mime_type,
         document_size_bytes, document_base64, submitted_at, reviewed_at, review_note, updated_at)
       VALUES (?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         status = 'pending', full_legal_name = excluded.full_legal_name, phone = excluded.phone,
         id_type = excluded.id_type, id_number = excluded.id_number, address = excluded.address,
         next_of_kin_name = excluded.next_of_kin_name, next_of_kin_phone = excluded.next_of_kin_phone,
         document_file_name = excluded.document_file_name, document_mime_type = excluded.document_mime_type,
         document_size_bytes = excluded.document_size_bytes, document_base64 = excluded.document_base64,
         submitted_at = excluded.submitted_at, reviewed_at = NULL, review_note = NULL,
         updated_at = excluded.updated_at`,
    ).run(
      req.user.id,
      fullLegalName,
      phone,
      idType,
      idNumber,
      address,
      nextOfKinName,
      nextOfKinPhone,
      file.fileName,
      file.mimeType,
      file.sizeBytes,
      file.dataBase64,
      stamp,
      stamp,
    );
    res.status(201).json({
      verification: buyerVerificationSummary(getBuyerVerification(req.user.id)),
    });
  }),
);

/* ------------------------------ Real estate API ----------------------------- */

app.get('/api/properties', (req, res) => {
  const clauses = ["status = 'active'"];
  const params = [];
  const type = String(req.query.type ?? '');
  if (['house', 'land'].includes(type)) {
    clauses.push('property_type = ?');
    params.push(type);
  }
  const cityId = String(req.query.cityId ?? '');
  if (CITY_MAP[cityId]) {
    clauses.push('city_id = ?');
    params.push(cityId);
  }
  const q = String(req.query.q ?? '').trim();
  if (q) {
    clauses.push('(title LIKE ? OR area LIKE ? OR location LIKE ? OR description LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  const rows = db
    .prepare(
      `SELECT * FROM property_listings WHERE ${clauses.join(' AND ')}
       ORDER BY COALESCE(published_at, created_at) DESC LIMIT 100`,
    )
    .all(...params);
  res.json({ properties: rows.map(propertyPublicView) });
});

app.get('/api/properties/:id', (req, res) => {
  const row = getPropertyRow(req.params.id);
  if (!row || row.status !== 'active') {
    throw new HttpError(404, 'Property not found or no longer listed.');
  }
  const viewer = req.user;
  const canContact = Boolean(
    viewer &&
      (viewer.role === 'admin' ||
        (viewer.role === 'agent' && row.agent_user_id === viewer.id) ||
        (viewer.role === 'customer' && isVerifiedBuyer(viewer.id))),
  );
  res.json({ property: propertyPublicView(row, canContact) });
});

app.get('/api/properties/:id/photos/:docId', (req, res) => {
  const row = getPropertyRow(req.params.id);
  const doc = db
    .prepare("SELECT * FROM property_documents WHERE id = ? AND property_id = ? AND kind = 'property_photo'")
    .get(Number(req.params.docId), req.params.id);
  if (!row || !doc) throw new HttpError(404, 'Photo not found.');
  const viewer = req.user;
  const allowed =
    row.status === 'active' ||
    Boolean(
      viewer &&
        (viewer.role === 'admin' || (viewer.role === 'agent' && row.agent_user_id === viewer.id)),
    );
  if (!allowed) throw new HttpError(404, 'Photo not found.');
  res.type(doc.mime_type);
  res.set('Cache-Control', 'private, max-age=300');
  res.set('Content-Disposition', `inline; filename="${safeDownloadName(doc.file_name)}"`);
  res.send(Buffer.from(doc.data_base64, 'base64'));
});

app.get(
  '/api/agent/properties',
  requireRole('agent'),
  asyncRoute(async (req, res) => {
    const profile = db.prepare('SELECT * FROM agent_profiles WHERE user_id = ?').get(req.user.id);
    if (!profile) throw new HttpError(404, 'Agent profile not found.');
    const rows = db
      .prepare('SELECT * FROM property_listings WHERE agent_user_id = ? ORDER BY created_at DESC')
      .all(req.user.id);
    res.json({
      profile: {
        agencyName: profile.agency_name,
        cityId: profile.city_id,
        cityName: CITY_MAP[profile.city_id]?.name || profile.city_id,
        area: profile.area,
        address: profile.address,
        about: profile.about,
      },
      properties: rows.map(propertyAgentView),
      feeAmount: PROPERTY_FEE,
      successFeeRate: PROPERTY_SUCCESS_RATE,
    });
  }),
);

app.post(
  '/api/agent/properties',
  requireRole('agent'),
  asyncRoute(async (req, res) => {
    const draft = buildPropertyListing(req.body || {});
    const id = newPropertyId();
    const stamp = now();
    db.prepare(
      `INSERT INTO property_listings
        (id, agent_user_id, title, property_type, city_id, area, location, size, price,
         description, image_url, proof_note, status, fee_amount, fee_status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_payment', ?, 'unpaid', ?, ?)`,
    ).run(
      id,
      req.user.id,
      draft.title,
      draft.propertyType,
      draft.city.id,
      draft.area,
      draft.location,
      draft.size,
      draft.price,
      draft.description,
      draft.imageUrl,
      draft.proofNote,
      PROPERTY_FEE,
      stamp,
      stamp,
    );
    res.status(201).json({ property: propertyAgentView(getPropertyRow(id)) });
  }),
);

app.post(
  '/api/agent/properties/:id/pay-fee',
  requireRole('agent'),
  asyncRoute(async (req, res) => {
    const row = getPropertyRow(req.params.id);
    if (!row || row.agent_user_id !== req.user.id) throw new HttpError(404, 'Property not found.');
    if (row.fee_status === 'paid') {
      throw new HttpError(409, 'The service fee for this listing is already paid.');
    }
    if (!['pending_payment', 'pending_review'].includes(row.status)) {
      throw new HttpError(409, 'This listing cannot take a fee payment now.');
    }
    if (!paystackConfigured()) {
      throw new HttpError(
        503,
        `Paystack is not connected. Transfer ₦150,000 to FASTFAST ${PLATFORM_PAYOUT.provider} · ${PLATFORM_PAYOUT.accountNumber}, then send your payment proof and business proof to ${PROOF_CONTACTS}. Admin will confirm your payment.`,
      );
    }
    const reference = `ffprop_${row.id.toLowerCase()}_${crypto.randomBytes(6).toString('hex')}`;
    const callbackUrl = `${publicBaseUrl(req)}/api/payments/paystack/property-callback`;
    try {
      const transaction = await initializeTransaction({
        email: req.user.email,
        amountKobo: row.fee_amount * 100,
        reference,
        callbackUrl,
        metadata: { property_id: row.id },
      });
      db.prepare('UPDATE property_listings SET paystack_reference = ?, updated_at = ? WHERE id = ?').run(
        reference,
        now(),
        row.id,
      );
      res.json({ authorizationUrl: transaction.authorization_url });
    } catch (error) {
      throw new HttpError(502, error.message || 'Could not start Paystack payment. Please try again.');
    }
  }),
);

app.post(
  '/api/agent/properties/:id/documents',
  requireRole('agent'),
  asyncRoute(async (req, res) => {
    const row = getPropertyRow(req.params.id);
    if (!row || row.agent_user_id !== req.user.id) throw new HttpError(404, 'Property not found.');
    if (row.fee_status !== 'paid') {
      throw new HttpError(409, 'Pay and confirm the ₦150,000 service fee before you upload pictures and proof.');
    }
    if (row.status !== 'pending_review') {
      throw new HttpError(409, 'Uploads are only open while this listing is waiting for review.');
    }
    if (['submitted', 'verified'].includes(row.verification_status)) {
      throw new HttpError(409, 'Your documents are already submitted for review.');
    }
    const kind = String(req.body?.kind ?? '');
    if (!PROPERTY_DOCUMENT_KINDS.includes(kind)) {
      throw new HttpError(400, 'Choose a valid document type.');
    }
    const isPhoto = kind === 'property_photo';
    const file = cleanUploadedFile(
      req.body,
      isPhoto ? IMAGE_MIMES : DOCUMENT_MIMES,
      isPhoto ? 'Property picture' : 'Document',
    );
    const current = propertyDocuments(row.id);
    const maxPerKind = isPhoto ? 6 : kind === 'ownership_proof' ? 4 : 2;
    if (current.filter((doc) => doc.kind === kind).length >= maxPerKind) {
      throw new HttpError(400, `You can upload up to ${maxPerKind} files for this section.`);
    }
    if (current.length >= 14) {
      throw new HttpError(400, 'You have reached the upload limit for this listing.');
    }
    db.prepare(
      `INSERT INTO property_documents
        (property_id, uploaded_by, kind, file_name, mime_type, size_bytes, data_base64, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      row.id,
      req.user.id,
      kind,
      file.fileName,
      file.mimeType,
      file.sizeBytes,
      file.dataBase64,
      now(),
    );
    res.status(201).json({ property: propertyAgentView(getPropertyRow(row.id)) });
  }),
);

app.delete(
  '/api/agent/properties/:id/documents/:docId',
  requireRole('agent'),
  asyncRoute(async (req, res) => {
    const row = getPropertyRow(req.params.id);
    if (!row || row.agent_user_id !== req.user.id) throw new HttpError(404, 'Property not found.');
    if (row.status !== 'pending_review' || ['submitted', 'verified'].includes(row.verification_status)) {
      throw new HttpError(409, 'You cannot change documents after they are submitted for review.');
    }
    const doc = db
      .prepare('SELECT id FROM property_documents WHERE id = ? AND property_id = ?')
      .get(Number(req.params.docId), row.id);
    if (!doc) throw new HttpError(404, 'File not found.');
    db.prepare('DELETE FROM property_documents WHERE id = ?').run(doc.id);
    res.json({ property: propertyAgentView(getPropertyRow(row.id)) });
  }),
);

app.post(
  '/api/agent/properties/:id/submit-documents',
  requireRole('agent'),
  asyncRoute(async (req, res) => {
    const row = getPropertyRow(req.params.id);
    if (!row || row.agent_user_id !== req.user.id) throw new HttpError(404, 'Property not found.');
    if (row.fee_status !== 'paid') {
      throw new HttpError(409, 'Pay and confirm the ₦150,000 service fee before you submit proof.');
    }
    if (row.status !== 'pending_review') {
      throw new HttpError(409, 'This listing cannot take documents now.');
    }
    if (['submitted', 'verified'].includes(row.verification_status)) {
      throw new HttpError(409, 'Your documents are already submitted for review.');
    }
    const current = propertyDocuments(row.id);
    const missing = REQUIRED_PROPERTY_DOCUMENTS.filter(
      (required) => !current.some((doc) => doc.kind === required.kind),
    ).map((required) => required.label);
    if (missing.length > 0) {
      throw new HttpError(400, `Upload ${missing.join('; ')} before you submit for review.`);
    }
    const stamp = now();
    db.prepare(
      `UPDATE property_listings
       SET verification_status = 'submitted', documents_submitted_at = ?, updated_at = ?
       WHERE id = ?`,
    ).run(stamp, stamp, row.id);
    res.json({ property: propertyAgentView(getPropertyRow(row.id)) });
  }),
);

app.post(
  '/api/agent/properties/:id/sold',
  requireRole('agent'),
  asyncRoute(async (req, res) => {
    const row = getPropertyRow(req.params.id);
    if (!row || row.agent_user_id !== req.user.id) throw new HttpError(404, 'Property not found.');
    if (row.status !== 'active') throw new HttpError(409, 'Only a live listing can be marked as sold.');
    const rawSalePrice =
      req.body?.salePrice !== undefined &&
      req.body?.salePrice !== null &&
      String(req.body.salePrice).trim() !== ''
        ? Number(req.body.salePrice)
        : row.price;
    if (!Number.isFinite(rawSalePrice) || rawSalePrice <= 0 || rawSalePrice > 1000000000000) {
      throw new HttpError(400, 'Enter a valid sale price in naira.');
    }
    const salePrice = Math.round(rawSalePrice);
    const successFee = Math.round(salePrice * PROPERTY_SUCCESS_RATE);
    const stamp = now();
    db.prepare(
      `UPDATE property_listings
       SET status = 'sold', sold_at = ?, sale_price = ?, success_fee = ?, success_fee_status = 'due',
           updated_at = ?
       WHERE id = ?`,
    ).run(stamp, salePrice, successFee, stamp, row.id);
    res.json({ property: propertyAgentView(getPropertyRow(row.id)) });
  }),
);

/* ----------------------- Young brands and party venues --------------------- */

const newBrandProductId = () => `BP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
const newBrandOrderId = () => `BO-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
const newVenueId = () => `VN-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
const newVenueBookingId = () => `VB-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

function getBrandProductRow(id) {
  return db.prepare('SELECT * FROM brand_products WHERE id = ?').get(id);
}

function getBrandOrderRow(id) {
  return db.prepare('SELECT * FROM brand_orders WHERE id = ?').get(id);
}

function getVenueListingRow(id) {
  return db.prepare('SELECT * FROM venue_listings WHERE id = ?').get(id);
}

function brandProductView(row) {
  const brand = db
    .prepare(
      `SELECT u.id, u.full_name, bp.brand_name, bp.city_id, bp.area, bp.instagram
       FROM users u LEFT JOIN brand_profiles bp ON bp.user_id = u.id WHERE u.id = ?`,
    )
    .get(row.brand_user_id);
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    description: row.description,
    price: row.price,
    sizes: row.sizes || '',
    stock: row.stock,
    status: row.status,
    reviewNote: row.review_note || null,
    reviewedAt: row.reviewed_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    imageUrl: `/api/brand-products/${encodeURIComponent(row.id)}/image`,
    brand: brand
      ? {
          id: brand.id,
          brandName: brand.brand_name || brand.full_name,
          fullName: brand.full_name,
          cityId: brand.city_id,
          cityName: CITY_MAP[brand.city_id]?.name || brand.city_id,
          area: brand.area,
          instagram: brand.instagram || null,
        }
      : null,
  };
}

function brandOrderView(row, includeBuyer = false) {
  const product = getBrandProductRow(row.product_id);
  const brand = product ? brandProductView(product).brand : null;
  return {
    id: row.id,
    productId: row.product_id,
    productName: product?.name || '',
    productImageUrl: `/api/brand-products/${encodeURIComponent(row.product_id)}/image`,
    brand: brand ? { brandName: brand.brandName, cityName: brand.cityName } : null,
    quantity: row.quantity,
    unitPrice: row.unit_price,
    subtotal: row.subtotal,
    brandShare: row.brand_share,
    platformFee: row.platform_fee,
    feeStatus: row.fee_status,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    reviewedAt: row.reviewed_at || null,
    completedAt: row.completed_at || null,
    ...(includeBuyer
      ? {
          customerName: row.customer_name,
          customerPhone: row.customer_phone,
          customerEmail: row.customer_email || null,
          cityId: row.city_id,
          cityName: CITY_MAP[row.city_id]?.name || row.city_id,
          deliveryAddress: row.delivery_address,
          note: row.note || '',
        }
      : {}),
  };
}

function venueDocuments(venueUserId) {
  return db
    .prepare(
      `SELECT id, kind, file_name, mime_type, size_bytes, created_at
       FROM venue_documents WHERE venue_user_id = ? ORDER BY id ASC`,
    )
    .all(venueUserId)
    .map((doc) => ({
      id: doc.id,
      kind: doc.kind,
      fileName: doc.file_name,
      mimeType: doc.mime_type,
      sizeBytes: doc.size_bytes,
      createdAt: doc.created_at,
    }));
}

function venuePublicView(row) {
  const owner = db
    .prepare(
      `SELECT u.id, u.full_name, vp.business_name, vp.city_id, vp.area, vp.verification_status
       FROM users u LEFT JOIN venue_profiles vp ON vp.user_id = u.id WHERE u.id = ?`,
    )
    .get(row.venue_user_id);
  return {
    id: row.id,
    name: row.name,
    venueType: row.venue_type,
    cityId: row.city_id,
    cityName: CITY_MAP[row.city_id]?.name || row.city_id,
    area: row.area,
    location: row.location,
    capacity: row.capacity,
    pricePerDay: row.price_per_day,
    description: row.description,
    status: row.status,
    reviewNote: row.review_note || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    imageUrl: `/api/venues/${encodeURIComponent(row.id)}/image`,
    hasImage: Boolean(row.image_base64),
    owner: owner
      ? {
          id: owner.id,
          businessName: owner.business_name || owner.full_name,
          area: owner.area,
          verified: owner.verification_status === 'verified',
        }
      : null,
  };
}

function venueSellerView(row) {
  const profile = db.prepare('SELECT * FROM venue_profiles WHERE user_id = ?').get(row.venue_user_id);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(row.venue_user_id);
  return {
    ...venuePublicView(row),
    owner: {
      id: row.venue_user_id,
      businessName: profile?.business_name || user?.full_name || '',
      fullName: user?.full_name || '',
      email: user?.email || '',
      phone: user?.phone || '',
      area: profile?.area || '',
      address: profile?.address || '',
      about: profile?.about || '',
      verificationStatus: profile?.verification_status || 'awaiting_documents',
      reviewNote: profile?.review_note || null,
      verified: profile?.verification_status === 'verified',
    },
  };
}

function venueAdminProfileView(profileRow) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(profileRow.user_id);
  return {
    userId: profileRow.user_id,
    businessName: profileRow.business_name,
    fullName: user?.full_name || '',
    email: user?.email || '',
    phone: user?.phone || '',
    cityId: profileRow.city_id,
    cityName: CITY_MAP[profileRow.city_id]?.name || profileRow.city_id,
    area: profileRow.area,
    address: profileRow.address,
    about: profileRow.about || '',
    verificationStatus: profileRow.verification_status,
    submittedAt: profileRow.submitted_at || null,
    reviewedAt: profileRow.reviewed_at || null,
    reviewNote: profileRow.review_note || null,
    createdAt: profileRow.created_at,
    documents: venueDocuments(profileRow.user_id).map((doc) => ({
      ...doc,
      fileUrl: `/api/admin/venue-documents/${doc.id}/file`,
    })),
  };
}

function venueBookingView(row, includeBuyer = false) {
  const venue = getVenueListingRow(row.venue_id);
  const owner = db
    .prepare('SELECT full_name, email, phone FROM users WHERE id = ?')
    .get(row.venue_user_id);
  const profile = db.prepare('SELECT business_name FROM venue_profiles WHERE user_id = ?').get(row.venue_user_id);
  return {
    id: row.id,
    venueId: row.venue_id,
    venueName: venue?.name || '',
    venueCityId: venue?.city_id || '',
    venueCityName: CITY_MAP[venue?.city_id]?.name || venue?.city_id || '',
    venueAddress: venue?.location || '',
    venuePricePerDay: venue?.price_per_day || 0,
    owner: {
      businessName: profile?.business_name || owner?.full_name || '',
      phone: owner?.phone || '',
      email: owner?.email || '',
    },
    eventType: row.event_type,
    purpose: row.purpose,
    eventDate: row.event_date,
    guests: row.guests,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...(includeBuyer
      ? {
          customerName: row.customer_name,
          customerPhone: row.customer_phone,
          customerEmail: row.customer_email || null,
          note: row.note || '',
        }
      : {}),
  };
}

app.post(
  '/api/auth/register/brand',
  asyncRoute(async (req, res) => {
    const body = req.body || {};
    const brandName = cleanText(body.brandName, { field: 'Brand name', min: 2, max: 120 });
    const fullName = cleanText(body.fullName, { field: 'Full name', min: 2, max: 100 });
    const email = cleanEmail(body.email);
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
      throw new HttpError(409, 'An account with this email already exists.');
    }
    const phone = cleanNigerianPhone(body.phone);
    const password = cleanPassword(body.password);
    if (!CITY_MAP[body.cityId]) throw new HttpError(400, 'Choose your city.');
    const area = cleanText(body.area, { field: 'Area', min: 2, max: 100 });
    const instagram =
      cleanText(body.instagram, { field: 'Instagram handle', min: 1, max: 100, optional: true }) || '';
    const about = cleanText(body.about, { field: 'About', min: 1, max: 500, optional: true }) || '';
    const passwordHash = await bcrypt.hash(password, 10);
    const stamp = now();
    let userId;
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = db
        .prepare(
          'INSERT INTO users (email, password_hash, full_name, phone, role, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        )
        .run(email, passwordHash, fullName, phone, 'brand', 'active', stamp);
      userId = Number(result.lastInsertRowid);
      db.prepare(
        `INSERT INTO brand_profiles (user_id, brand_name, city_id, area, instagram, about, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).run(userId, brandName, body.cityId, area, instagram, about, stamp);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    createSession(req, res, userId);
    res.status(201).json({ user: userProfile(user) });
  }),
);

app.post(
  '/api/auth/register/venue',
  asyncRoute(async (req, res) => {
    const body = req.body || {};
    const businessName = cleanText(body.businessName, { field: 'Business or building name', min: 2, max: 120 });
    const fullName = cleanText(body.fullName, { field: 'Full name', min: 2, max: 100 });
    const email = cleanEmail(body.email);
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
      throw new HttpError(409, 'An account with this email already exists.');
    }
    const phone = cleanNigerianPhone(body.phone);
    const password = cleanPassword(body.password);
    if (!CITY_MAP[body.cityId]) throw new HttpError(400, 'Choose your city.');
    const area = cleanText(body.area, { field: 'Area', min: 2, max: 100 });
    const address = cleanText(body.address, { field: 'Building address', min: 3, max: 250 });
    const about = cleanText(body.about, { field: 'About', min: 1, max: 500, optional: true }) || '';
    const passwordHash = await bcrypt.hash(password, 10);
    const stamp = now();
    let userId;
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = db
        .prepare(
          'INSERT INTO users (email, password_hash, full_name, phone, role, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        )
        .run(email, passwordHash, fullName, phone, 'venue', 'active', stamp);
      userId = Number(result.lastInsertRowid);
      db.prepare(
        `INSERT INTO venue_profiles
          (user_id, business_name, city_id, area, address, about, verification_status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'awaiting_documents', ?, ?)`,
      ).run(userId, businessName, body.cityId, area, address, about, stamp, stamp);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    createSession(req, res, userId);
    res.status(201).json({ user: userProfile(user) });
  }),
);

app.get('/api/brand-products', (req, res) => {
  const clauses = ["bp.status = 'active' AND u.status = 'active'"];
  const params = [];
  const category = String(req.query.category ?? '');
  if (BRAND_PRODUCT_CATEGORIES.includes(category)) {
    clauses.push('bp.category = ?');
    params.push(category);
  }
  const cityId = String(req.query.cityId ?? '');
  if (CITY_MAP[cityId]) {
    clauses.push('pr.city_id = ?');
    params.push(cityId);
  }
  const q = String(req.query.q ?? '').trim();
  if (q) {
    clauses.push('(bp.name LIKE ? OR bp.description LIKE ? OR pr.brand_name LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }
  const rows = db
    .prepare(
      `SELECT bp.* FROM brand_products bp
       JOIN brand_profiles pr ON pr.user_id = bp.brand_user_id
       JOIN users u ON u.id = bp.brand_user_id
       WHERE ${clauses.join(' AND ')} ORDER BY bp.created_at DESC LIMIT 100`,
    )
    .all(...params);
  res.json({ products: rows.map(brandProductView), brandFeeRate: BRAND_FEE_RATE });
});

app.get('/api/brand-products/:id/image', (req, res) => {
  const row = getBrandProductRow(req.params.id);
  if (!row) throw new HttpError(404, 'Image not found.');
  const viewer = req.user;
  const allowed =
    row.status === 'active' ||
    Boolean(viewer && (viewer.role === 'admin' || (viewer.role === 'brand' && row.brand_user_id === viewer.id)));
  if (!allowed) throw new HttpError(404, 'Image not found.');
  res.type(row.image_mime_type);
  res.set('Cache-Control', 'private, max-age=300');
  res.set('Content-Disposition', `inline; filename="${safeDownloadName(row.image_file_name)}"`);
  res.send(Buffer.from(row.image_base64, 'base64'));
});

app.post(
  '/api/brand-orders',
  asyncRoute(async (req, res) => {
    const product = getBrandProductRow(String(req.body?.productId ?? ''));
    if (!product || product.status !== 'active') throw new HttpError(404, 'This item is not available.');
    const city = CITY_MAP[req.body?.cityId];
    if (!city) throw new HttpError(400, 'Choose your city.');
    const quantity = Number(req.body?.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
      throw new HttpError(400, 'Choose a quantity between 1 and 20.');
    }
    if (product.stock < 1) throw new HttpError(409, 'This item is out of stock.');
    if (quantity > product.stock) throw new HttpError(409, `Only ${product.stock} left in stock.`);
    const customerName = cleanText(req.body?.customerName, { field: 'Full name', min: 2, max: 100 });
    const customerPhone = cleanNigerianPhone(req.body?.customerPhone);
    const deliveryAddress = cleanText(req.body?.deliveryAddress, { field: 'Delivery address', min: 5, max: 250 });
    const note = cleanText(req.body?.note, { field: 'Note', min: 1, max: 400, optional: true }) || '';
    const subtotal = product.price * quantity;
    const platformFee = Math.round(subtotal * BRAND_FEE_RATE);
    const brandShare = subtotal - platformFee;
    const id = newBrandOrderId();
    const accessToken = crypto.randomBytes(24).toString('hex');
    const stamp = now();
    const accountCustomer =
      req.user && req.user.role === 'customer' && req.user.status === 'active' ? req.user : null;
    db.prepare(
      `INSERT INTO brand_orders
        (id, access_token, product_id, brand_user_id, customer_user_id, customer_name, customer_phone,
         customer_email, city_id, delivery_address, quantity, unit_price, subtotal, brand_share,
         platform_fee, note, status, fee_status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'requested', 'none', ?, ?)`,
    ).run(
      id,
      accessToken,
      product.id,
      product.brand_user_id,
      accountCustomer ? accountCustomer.id : null,
      customerName,
      customerPhone,
      accountCustomer?.email || '',
      city.id,
      deliveryAddress,
      quantity,
      product.price,
      subtotal,
      brandShare,
      platformFee,
      note,
      stamp,
      stamp,
    );
    res.status(201).json({ order: brandOrderView(getBrandOrderRow(id)), accessToken });
  }),
);

app.get(
  '/api/brand/dashboard',
  requireRole('brand'),
  asyncRoute(async (req, res) => {
    const profile = db.prepare('SELECT * FROM brand_profiles WHERE user_id = ?').get(req.user.id);
    if (!profile) throw new HttpError(404, 'Brand profile not found.');
    const products = db
      .prepare('SELECT * FROM brand_products WHERE brand_user_id = ? ORDER BY created_at DESC')
      .all(req.user.id)
      .map(brandProductView);
    const orders = db
      .prepare('SELECT * FROM brand_orders WHERE brand_user_id = ? ORDER BY created_at DESC')
      .all(req.user.id)
      .map((row) => brandOrderView(row, true));
    res.json({
      profile: {
        brandName: profile.brand_name,
        cityId: profile.city_id,
        cityName: CITY_MAP[profile.city_id]?.name || profile.city_id,
        area: profile.area,
        instagram: profile.instagram || '',
        about: profile.about || '',
      },
      products,
      orders,
      feeRate: BRAND_FEE_RATE,
    });
  }),
);

app.post(
  '/api/brand/products',
  requireRole('brand'),
  asyncRoute(async (req, res) => {
    const body = req.body || {};
    const name = cleanText(body.name, { field: 'Item name', min: 2, max: 120 });
    const category = String(body.category ?? '');
    if (!BRAND_PRODUCT_CATEGORIES.includes(category)) throw new HttpError(400, 'Choose clothing or accessories.');
    const description = cleanText(body.description, { field: 'Description', min: 3, max: 600 });
    const rawPrice = Number(body.price);
    if (!Number.isFinite(rawPrice) || rawPrice < 500 || rawPrice > 10000000) {
      throw new HttpError(400, 'Enter a valid price in naira.');
    }
    const price = Math.round(rawPrice);
    const sizes = cleanText(body.sizes, { field: 'Sizes', min: 1, max: 200, optional: true }) || '';
    const stock = Number(body.stock);
    if (!Number.isInteger(stock) || stock < 1 || stock > 500) {
      throw new HttpError(400, 'Enter available stock between 1 and 500.');
    }
    const file = cleanUploadedFile(body, IMAGE_MIMES, 'Product picture');
    const id = newBrandProductId();
    const stamp = now();
    db.prepare(
      `INSERT INTO brand_products
        (id, brand_user_id, name, category, description, price, sizes, stock,
         image_file_name, image_mime_type, image_size_bytes, image_base64, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_review', ?, ?)`,
    ).run(
      id,
      req.user.id,
      name,
      category,
      description,
      price,
      sizes,
      stock,
      file.fileName,
      file.mimeType,
      file.sizeBytes,
      file.dataBase64,
      stamp,
      stamp,
    );
    res.status(201).json({ product: brandProductView(getBrandProductRow(id)) });
  }),
);

function brandOrderAction(req, res, action) {
  const row = getBrandOrderRow(req.params.id);
  if (!row || row.brand_user_id !== req.user.id) throw new HttpError(404, 'Order not found.');
  const stamp = now();
  if (action === 'accept') {
    if (row.status !== 'requested') throw new HttpError(409, 'This order cannot be accepted now.');
    const product = getBrandProductRow(row.product_id);
    if (!product || product.stock < row.quantity) throw new HttpError(409, 'Not enough stock to accept this order.');
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('UPDATE brand_products SET stock = stock - ?, updated_at = ? WHERE id = ?').run(
        row.quantity,
        stamp,
        product.id,
      );
      db.prepare(
        "UPDATE brand_orders SET status = 'accepted', reviewed_at = ?, updated_at = ? WHERE id = ?",
      ).run(stamp, stamp, row.id);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  } else if (action === 'decline') {
    if (row.status !== 'requested') throw new HttpError(409, 'This order cannot be declined now.');
    db.prepare(
      "UPDATE brand_orders SET status = 'declined', reviewed_at = ?, updated_at = ? WHERE id = ?",
    ).run(stamp, stamp, row.id);
  } else {
    if (row.status !== 'accepted') throw new HttpError(409, 'Only an accepted order can be completed.');
    db.prepare(
      `UPDATE brand_orders
       SET status = 'completed', fee_status = 'due', completed_at = ?, updated_at = ? WHERE id = ?`,
    ).run(stamp, stamp, row.id);
  }
  res.json({ order: brandOrderView(getBrandOrderRow(row.id), true) });
}

app.post('/api/brand/orders/:id/accept', requireRole('brand'), asyncRoute(async (req, res) => brandOrderAction(req, res, 'accept')));
app.post('/api/brand/orders/:id/decline', requireRole('brand'), asyncRoute(async (req, res) => brandOrderAction(req, res, 'decline')));
app.post('/api/brand/orders/:id/complete', requireRole('brand'), asyncRoute(async (req, res) => brandOrderAction(req, res, 'complete')));

app.get('/api/venues', (req, res) => {
  const clauses = ["vl.status = 'active' AND u.status = 'active'"];
  const params = [];
  const cityId = String(req.query.cityId ?? '');
  if (CITY_MAP[cityId]) {
    clauses.push('vl.city_id = ?');
    params.push(cityId);
  }
  const q = String(req.query.q ?? '').trim();
  if (q) {
    clauses.push('(vl.name LIKE ? OR vl.area LIKE ? OR vl.location LIKE ? OR vl.description LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  const rows = db
    .prepare(
      `SELECT vl.* FROM venue_listings vl JOIN users u ON u.id = vl.venue_user_id
       WHERE ${clauses.join(' AND ')} ORDER BY vl.created_at DESC LIMIT 100`,
    )
    .all(...params);
  res.json({ venues: rows.map(venuePublicView) });
});

app.get('/api/venues/:id', (req, res) => {
  const row = getVenueListingRow(req.params.id);
  if (!row || row.status !== 'active') throw new HttpError(404, 'Venue not found or not listed.');
  res.json({ venue: venuePublicView(row) });
});

app.get('/api/venues/:id/image', (req, res) => {
  const row = getVenueListingRow(req.params.id);
  if (!row || !row.image_base64) throw new HttpError(404, 'Image not found.');
  const viewer = req.user;
  const allowed =
    row.status === 'active' ||
    Boolean(viewer && (viewer.role === 'admin' || (viewer.role === 'venue' && row.venue_user_id === viewer.id)));
  if (!allowed) throw new HttpError(404, 'Image not found.');
  res.type(row.image_mime_type);
  res.set('Cache-Control', 'private, max-age=300');
  res.set('Content-Disposition', `inline; filename="${safeDownloadName(row.image_file_name)}"`);
  res.send(Buffer.from(row.image_base64, 'base64'));
});

app.post(
  '/api/venue-bookings',
  asyncRoute(async (req, res) => {
    const venue = getVenueListingRow(String(req.body?.venueId ?? ''));
    if (!venue || venue.status !== 'active') throw new HttpError(404, 'This venue is not available.');
    const customerName = cleanText(req.body?.customerName, { field: 'Full name', min: 2, max: 100 });
    const customerPhone = cleanNigerianPhone(req.body?.customerPhone);
    const eventType = String(req.body?.eventType ?? '');
    if (!VENUE_EVENT_TYPES.includes(eventType)) throw new HttpError(400, 'Choose the event type.');
    const purpose = cleanText(req.body?.purpose, { field: 'What you want to use the venue for', min: 5, max: 600 });
    const eventDate = cleanText(req.body?.eventDate, { field: 'Event date', min: 4, max: 60 });
    const guests = Number(req.body?.guests);
    if (!Number.isInteger(guests) || guests < 1 || guests > venue.capacity) {
      throw new HttpError(400, `Enter guests between 1 and ${venue.capacity}.`);
    }
    const note = cleanText(req.body?.note, { field: 'Note', min: 1, max: 500, optional: true }) || '';
    const id = newVenueBookingId();
    const accessToken = crypto.randomBytes(24).toString('hex');
    const stamp = now();
    const accountCustomer =
      req.user && req.user.role === 'customer' && req.user.status === 'active' ? req.user : null;
    db.prepare(
      `INSERT INTO venue_bookings
        (id, access_token, venue_id, venue_user_id, customer_user_id, customer_name, customer_phone,
         customer_email, event_type, purpose, event_date, guests, note, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'requested', ?, ?)`,
    ).run(
      id,
      accessToken,
      venue.id,
      venue.venue_user_id,
      accountCustomer ? accountCustomer.id : null,
      customerName,
      customerPhone,
      accountCustomer?.email || '',
      eventType,
      purpose,
      eventDate,
      guests,
      note,
      stamp,
      stamp,
    );
    const bookingRow = db.prepare('SELECT * FROM venue_bookings WHERE id = ?').get(id);
    res.status(201).json({ booking: venueBookingView(bookingRow), accessToken });
  }),
);

app.get('/api/venue/dashboard', requireRole('venue'), asyncRoute(async (req, res) => {
  const profile = db.prepare('SELECT * FROM venue_profiles WHERE user_id = ?').get(req.user.id);
  if (!profile) throw new HttpError(404, 'Venue profile not found.');
  const listings = db
    .prepare('SELECT * FROM venue_listings WHERE venue_user_id = ? ORDER BY created_at DESC')
    .all(req.user.id)
    .map(venueSellerView);
  const bookings = db
    .prepare('SELECT * FROM venue_bookings WHERE venue_user_id = ? ORDER BY created_at DESC')
    .all(req.user.id)
    .map((row) => {
      const booking = venueBookingView(row, true);
      return { ...booking, customerName: row.customer_name, customerPhone: row.customer_phone, note: row.note || '' };
    });
  res.json({
    profile: {
      businessName: profile.business_name,
      cityId: profile.city_id,
      cityName: CITY_MAP[profile.city_id]?.name || profile.city_id,
      area: profile.area,
      address: profile.address,
      about: profile.about || '',
      verificationStatus: profile.verification_status,
      reviewNote: profile.review_note || null,
      submittedAt: profile.submitted_at || null,
    },
    documents: venueDocuments(req.user.id),
    listings,
    bookings,
  });
}));

app.post('/api/venue/documents', requireRole('venue'), asyncRoute(async (req, res) => {
  const profile = db.prepare('SELECT * FROM venue_profiles WHERE user_id = ?').get(req.user.id);
  if (!profile) throw new HttpError(404, 'Venue profile not found.');
  if (['submitted', 'verified'].includes(profile.verification_status)) {
    throw new HttpError(409, 'Your verification documents are already submitted for review.');
  }
  const kind = String(req.body?.kind ?? '');
  if (!VENUE_DOCUMENT_KINDS.includes(kind)) throw new HttpError(400, 'Choose a valid document type.');
  const file = cleanUploadedFile(req.body, DOCUMENT_MIMES, 'Document');
  const stamp = now();
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('DELETE FROM venue_documents WHERE venue_user_id = ? AND kind = ?').run(req.user.id, kind);
    db.prepare(
      `INSERT INTO venue_documents (venue_user_id, kind, file_name, mime_type, size_bytes, data_base64, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(req.user.id, kind, file.fileName, file.mimeType, file.sizeBytes, file.dataBase64, stamp);
    db.prepare("UPDATE venue_profiles SET verification_status = 'awaiting_documents', review_note = NULL, updated_at = ? WHERE user_id = ?").run(stamp, req.user.id);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  res.status(201).json({ documents: venueDocuments(req.user.id) });
}));

app.post('/api/venue/documents/submit', requireRole('venue'), asyncRoute(async (req, res) => {
  const profile = db.prepare('SELECT * FROM venue_profiles WHERE user_id = ?').get(req.user.id);
  if (!profile) throw new HttpError(404, 'Venue profile not found.');
  if (profile.verification_status === 'verified') throw new HttpError(409, 'Your venue account is already verified.');
  const docs = venueDocuments(req.user.id);
  const missing = VENUE_DOCUMENT_KINDS.filter((kind) => !docs.some((doc) => doc.kind === kind));
  if (missing.length > 0) {
    throw new HttpError(400, 'Upload your government ID, proof of ownership and proof of business before you submit.');
  }
  const stamp = now();
  db.prepare(
    `UPDATE venue_profiles SET verification_status = 'submitted', submitted_at = ?, reviewed_at = NULL, review_note = NULL, updated_at = ? WHERE user_id = ?`,
  ).run(stamp, stamp, req.user.id);
  res.json({ profile: { verificationStatus: 'submitted', submittedAt: stamp } });
}));

app.post('/api/venue/listings', requireRole('venue'), asyncRoute(async (req, res) => {
  const body = req.body || {};
  const name = cleanText(body.name, { field: 'Venue name', min: 2, max: 120 });
  const venueType = String(body.venueType ?? '');
  if (!VENUE_TYPES.includes(venueType)) throw new HttpError(400, 'Choose the venue type.');
  const city = CITY_MAP[body.cityId];
  if (!city) throw new HttpError(400, 'Choose your city.');
  const area = cleanText(body.area, { field: 'Area', min: 2, max: 100 });
  const location = cleanText(body.location, { field: 'Address or landmark', min: 3, max: 250 });
  const capacity = Number(body.capacity);
  if (!Number.isInteger(capacity) || capacity < 5 || capacity > 100000) throw new HttpError(400, 'Enter guest capacity.');
  const pricePerDay = Number(body.pricePerDay);
  if (!Number.isFinite(pricePerDay) || pricePerDay < 5000 || pricePerDay > 100000000) throw new HttpError(400, 'Enter a valid price per day.');
  const description = cleanText(body.description, { field: 'Description', min: 10, max: 1000 });
  let image = null;
  if (body.image && body.image.dataBase64) {
    image = cleanUploadedFile(body.image, IMAGE_MIMES, 'Venue picture');
  }
  const id = newVenueId();
  const stamp = now();
  db.prepare(
    `INSERT INTO venue_listings
      (id, venue_user_id, name, venue_type, city_id, area, location, capacity, price_per_day, description,
       image_file_name, image_mime_type, image_size_bytes, image_base64, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_review', ?, ?)`,
  ).run(
    id, req.user.id, name, venueType, city.id, area, location, capacity, Math.round(pricePerDay), description,
    image?.fileName || null, image?.mimeType || null, image?.sizeBytes || null, image?.dataBase64 || null, stamp, stamp,
  );
  res.status(201).json({ venue: venueSellerView(getVenueListingRow(id)) });
}));

function venueBookingAction(req, res, action) {
  const row = db.prepare('SELECT * FROM venue_bookings WHERE id = ?').get(req.params.id);
  if (!row || row.venue_user_id !== req.user.id) throw new HttpError(404, 'Booking request not found.');
  const stamp = now();
  if (action === 'accept') {
    if (row.status !== 'requested') throw new HttpError(409, 'This request cannot be accepted now.');
    db.prepare("UPDATE venue_bookings SET status = 'accepted', updated_at = ? WHERE id = ?").run(stamp, row.id);
  } else if (action === 'decline') {
    if (row.status !== 'requested') throw new HttpError(409, 'This request cannot be declined now.');
    db.prepare("UPDATE venue_bookings SET status = 'declined', updated_at = ? WHERE id = ?").run(stamp, row.id);
  } else {
    if (row.status !== 'accepted') throw new HttpError(409, 'Only an accepted booking can be completed.');
    db.prepare("UPDATE venue_bookings SET status = 'completed', updated_at = ? WHERE id = ?").run(stamp, row.id);
  }
  const fresh = db.prepare('SELECT * FROM venue_bookings WHERE id = ?').get(row.id);
  res.json({ booking: venueBookingView(fresh, true) });
}

app.post('/api/venue/bookings/:id/accept', requireRole('venue'), asyncRoute(async (req, res) => venueBookingAction(req, res, 'accept')));
app.post('/api/venue/bookings/:id/decline', requireRole('venue'), asyncRoute(async (req, res) => venueBookingAction(req, res, 'decline')));
app.post('/api/venue/bookings/:id/complete', requireRole('venue'), asyncRoute(async (req, res) => venueBookingAction(req, res, 'complete')));

/* ------------------------------- Admin API --------------------------------- */

const adminOnly = requireRole('admin');

function pendingVendors() {
  return db
    .prepare(
      `SELECT u.id, u.full_name, u.email, u.phone, u.created_at, vp.store_id, vp.store_name,
              vp.city_id, vp.bank_name, vp.account_number, vp.account_name
       FROM users u JOIN vendor_profiles vp ON vp.user_id = u.id
       WHERE u.role = 'vendor' AND u.status = 'pending'
       ORDER BY u.created_at ASC`,
    )
    .all()
    .map((row) => ({
      id: row.id,
      fullName: row.full_name,
      email: row.email,
      phone: row.phone,
      createdAt: row.created_at,
      storeId: row.store_id,
      storeName: row.store_name,
      cityId: row.city_id,
      bankName: row.bank_name,
      accountName: row.account_name,
      accountLast4: row.account_number.slice(-4),
    }));
}

function adminLedgerEntries() {
  return db
    .prepare(
      `SELECT le.*, u.full_name AS party_name, u.email AS party_email,
              vp.store_name AS vendor_store_name, o.payment_method, o.payment_status AS order_payment_status
       FROM ledger_entries le
       JOIN orders o ON o.id = le.order_id
       LEFT JOIN users u ON u.id = le.party_user_id
       LEFT JOIN vendor_profiles vp ON vp.user_id = le.party_user_id
       ORDER BY le.id DESC LIMIT 200`,
    )
    .all()
    .map((row) => ({
      id: row.id,
      orderId: row.order_id,
      partyType: row.party_type,
      partyName:
        row.party_name ||
        (row.party_type === 'producer'
          ? `${STORE_MAP[row.store_id]?.name || row.store_id} (unclaimed)`
          : row.party_type === 'creator'
            ? 'Creator pool'
            : 'FASTFAST'),
      partyEmail: row.party_email,
      storeId: row.store_id,
      storeName: row.vendor_store_name || STORE_MAP[row.store_id]?.name || null,
      amount: row.amount,
      status: row.status,
      note: row.note,
      transferCode: row.transfer_code,
      transferReference: row.transfer_reference,
      otpRequired: Boolean(row.otp_required),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      paidAt: row.paid_at,
      orderPaymentStatus: row.order_payment_status,
      paymentMethod: row.payment_method,
    }));
}

app.get(
  '/api/admin/overview',
  adminOnly,
  asyncRoute(async (_req, res) => {
    const orderRows = db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all();
    const allEntries = db.prepare('SELECT * FROM ledger_entries').all();
    const sumStatus = (status) =>
      allEntries.filter((entry) => entry.status === status).reduce((sum, entry) => sum + entry.amount, 0);

    const recentOrders = orderRows.slice(0, 40).map((order) => {
      const totals = parseJson(order.totals_json);
      const customer = parseJson(order.customer_json);
      return {
        id: order.id,
        createdAt: order.created_at,
        cityId: order.city_id,
        customerName: customer.fullName,
        total: totals?.total || 0,
        status: order.fulfillment_status,
        paymentStatus: order.payment_status,
        paymentMethod: order.payment_method,
        hasProducts: Boolean(order.has_products),
        hasShipments: Boolean(order.has_shipments),
      };
    });

    const onlinePaid = orderRows.filter((order) => order.payment_status === 'paid');
    const riders = db
      .prepare(
        `SELECT u.id, u.full_name, u.email, u.phone, u.status, u.created_at,
                rp.city_id, rp.bike_number
         FROM users u
         LEFT JOIN rider_profiles rp ON rp.user_id = u.id
         WHERE u.role = 'rider'
         ORDER BY u.created_at DESC`,
      )
      .all()
      .map((row) => ({
        id: row.id,
        fullName: row.full_name,
        email: row.email,
        phone: row.phone,
        status: row.status,
        cityId: row.city_id,
        bikeNumber: row.bike_number,
        createdAt: row.created_at,
      }));
    const properties = db
      .prepare('SELECT * FROM property_listings ORDER BY created_at DESC LIMIT 200')
      .all()
      .map(propertyAdminView);
    const buyerVerifications = db
      .prepare('SELECT * FROM buyer_verifications ORDER BY submitted_at DESC LIMIT 200')
      .all()
      .map(buyerVerificationAdminView);
    const brandProducts = db
      .prepare('SELECT * FROM brand_products ORDER BY created_at DESC LIMIT 200')
      .all()
      .map(brandProductView);
    const brandOrders = db
      .prepare('SELECT * FROM brand_orders ORDER BY created_at DESC LIMIT 200')
      .all()
      .map((row) => brandOrderView(row, true));
    const venueProfiles = db
      .prepare('SELECT * FROM venue_profiles ORDER BY created_at DESC LIMIT 200')
      .all()
      .map(venueAdminProfileView);
    const venueListings = db
      .prepare('SELECT * FROM venue_listings ORDER BY created_at DESC LIMIT 200')
      .all()
      .map(venueSellerView);
    res.json({
      stats: {
        orders: orderRows.length,
        onlinePaidOrders: onlinePaid.length,
        codOrders: orderRows.filter((order) => order.payment_status === 'cod').length,
        onlineRevenue: onlinePaid.reduce((sum, order) => sum + (parseJson(order.totals_json)?.total || 0), 0),
        vendorsActive: db
          .prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'vendor' AND status = 'active'")
          .get().count,
        vendorsPending: pendingVendors().length,
        ridersActive: db
          .prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'rider' AND status = 'active'")
          .get().count,
      },
      ledgerSummary: {
        available: sumStatus('available'),
        processing: sumStatus('processing'),
        paid: sumStatus('paid'),
        manual: sumStatus('manual'),
        creatorPool: sumStatus('creator'),
        platform: sumStatus('platform'),
      },
      pendingVendors: pendingVendors(),
      riders,
      properties,
      buyerVerifications,
      brandProducts,
      brandOrders,
      venueProfiles,
      venueListings,
      recentOrders,
      ledger: adminLedgerEntries(),
      paystackConfigured: paystackConfigured(),
    });
  }),
);

app.post(
  '/api/admin/vendors/:id/approve',
  adminOnly,
  asyncRoute(async (req, res) => {
    const userId = Number(req.params.id);
    const user = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'vendor'").get(userId);
    if (!user) throw new HttpError(404, 'Vendor account not found.');
    if (user.status === 'active') return res.json({ user: userProfile(user) });
    db.prepare("UPDATE users SET status = 'active' WHERE id = ?").run(userId);
    res.json({ user: userProfile(db.prepare('SELECT * FROM users WHERE id = ?').get(userId)) });
  }),
);

app.post(
  '/api/admin/vendors/:id/reject',
  adminOnly,
  asyncRoute(async (req, res) => {
    const userId = Number(req.params.id);
    const user = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'vendor'").get(userId);
    if (!user) throw new HttpError(404, 'Vendor account not found.');
    if (user.status !== 'pending') throw new HttpError(409, 'Only pending vendor accounts can be rejected.');
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('DELETE FROM vendor_profiles WHERE user_id = ?').run(userId);
      db.prepare('DELETE FROM users WHERE id = ?').run(userId);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    res.json({ ok: true });
  }),
);

app.get('/api/admin/property-documents/:docId/file', adminOnly, (req, res) => {
  const doc = db
    .prepare('SELECT * FROM property_documents WHERE id = ?')
    .get(Number(req.params.docId));
  if (!doc) throw new HttpError(404, 'Document not found.');
  res.type(doc.mime_type);
  res.set('Cache-Control', 'private, no-store');
  res.set('Content-Disposition', `inline; filename="${safeDownloadName(doc.file_name)}"`);
  res.send(Buffer.from(doc.data_base64, 'base64'));
});

app.get('/api/admin/buyer-verifications/:userId/document', adminOnly, (req, res) => {
  const row = getBuyerVerification(Number(req.params.userId));
  if (!row || !row.document_base64) throw new HttpError(404, 'ID document not found.');
  res.type(row.document_mime_type);
  res.set('Cache-Control', 'private, no-store');
  res.set('Content-Disposition', `inline; filename="${safeDownloadName(row.document_file_name)}"`);
  res.send(Buffer.from(row.document_base64, 'base64'));
});

app.post(
  '/api/admin/buyer-verifications/:userId/verify',
  adminOnly,
  asyncRoute(async (req, res) => {
    const userId = Number(req.params.userId);
    const row = getBuyerVerification(userId);
    if (!row) throw new HttpError(404, 'Buyer verification not found.');
    if (row.status !== 'verified') {
      const stamp = now();
      db.prepare(
        `UPDATE buyer_verifications
         SET status = 'verified', reviewed_at = ?, review_note = NULL, updated_at = ?
         WHERE user_id = ?`,
      ).run(stamp, stamp, userId);
    }
    res.json({ verification: buyerVerificationAdminView(getBuyerVerification(userId)) });
  }),
);

app.post(
  '/api/admin/buyer-verifications/:userId/reject',
  adminOnly,
  asyncRoute(async (req, res) => {
    const userId = Number(req.params.userId);
    const row = getBuyerVerification(userId);
    if (!row) throw new HttpError(404, 'Buyer verification not found.');
    if (row.status === 'verified') {
      throw new HttpError(409, 'This buyer is already verified.');
    }
    const note =
      cleanText(req.body?.note, { field: 'Reason', min: 1, max: 500, optional: true }) ||
      'Rejected by FASTFAST. Upload a clear ID document and correct details.';
    const stamp = now();
    db.prepare(
      `UPDATE buyer_verifications
       SET status = 'rejected', reviewed_at = ?, review_note = ?, updated_at = ?
       WHERE user_id = ?`,
    ).run(stamp, note, stamp, userId);
    res.json({ verification: buyerVerificationAdminView(getBuyerVerification(userId)) });
  }),
);

app.post(
  '/api/admin/brand-products/:id/approve',
  adminOnly,
  asyncRoute(async (req, res) => {
    const row = getBrandProductRow(req.params.id);
    if (!row) throw new HttpError(404, 'Brand product not found.');
    const stamp = now();
    db.prepare(
      `UPDATE brand_products SET status = 'active', reviewed_at = ?, review_note = NULL, updated_at = ? WHERE id = ?`,
    ).run(stamp, stamp, row.id);
    res.json({ product: brandProductView(getBrandProductRow(row.id)) });
  }),
);

app.post(
  '/api/admin/brand-products/:id/reject',
  adminOnly,
  asyncRoute(async (req, res) => {
    const row = getBrandProductRow(req.params.id);
    if (!row) throw new HttpError(404, 'Brand product not found.');
    const reason =
      cleanText(req.body?.note, { field: 'Reason', min: 1, max: 500, optional: true }) ||
      'Rejected by FASTFAST. Upload a clear picture and correct details.';
    const stamp = now();
    db.prepare(
      `UPDATE brand_products SET status = 'rejected', reviewed_at = ?, review_note = ?, updated_at = ? WHERE id = ?`,
    ).run(stamp, reason, stamp, row.id);
    res.json({ product: brandProductView(getBrandProductRow(row.id)) });
  }),
);

app.post(
  '/api/admin/brand-orders/:id/fee-paid',
  adminOnly,
  asyncRoute(async (req, res) => {
    const row = getBrandOrderRow(req.params.id);
    if (!row) throw new HttpError(404, 'Brand order not found.');
    if (row.status !== 'completed' || row.fee_status !== 'due') {
      throw new HttpError(409, 'This order has no brand service fee waiting for payment.');
    }
    db.prepare("UPDATE brand_orders SET fee_status = 'paid', updated_at = ? WHERE id = ?").run(now(), row.id);
    res.json({ order: brandOrderView(getBrandOrderRow(row.id), true) });
  }),
);

app.get('/api/admin/venue-documents/:docId/file', adminOnly, (req, res) => {
  const doc = db.prepare('SELECT * FROM venue_documents WHERE id = ?').get(Number(req.params.docId));
  if (!doc) throw new HttpError(404, 'Document not found.');
  res.type(doc.mime_type);
  res.set('Cache-Control', 'private, no-store');
  res.set('Content-Disposition', `inline; filename="${safeDownloadName(doc.file_name)}"`);
  res.send(Buffer.from(doc.data_base64, 'base64'));
});

app.post(
  '/api/admin/venues/:userId/verify',
  adminOnly,
  asyncRoute(async (req, res) => {
    const userId = Number(req.params.userId);
    const profile = db.prepare('SELECT * FROM venue_profiles WHERE user_id = ?').get(userId);
    if (!profile) throw new HttpError(404, 'Venue account not found.');
    const stamp = now();
    db.prepare(
      `UPDATE venue_profiles SET verification_status = 'verified', reviewed_at = ?, review_note = NULL, updated_at = ? WHERE user_id = ?`,
    ).run(stamp, stamp, userId);
    res.json({ profile: venueAdminProfileView(db.prepare('SELECT * FROM venue_profiles WHERE user_id = ?').get(userId)) });
  }),
);

app.post(
  '/api/admin/venues/:userId/reject',
  adminOnly,
  asyncRoute(async (req, res) => {
    const userId = Number(req.params.userId);
    const profile = db.prepare('SELECT * FROM venue_profiles WHERE user_id = ?').get(userId);
    if (!profile) throw new HttpError(404, 'Venue account not found.');
    const reason =
      cleanText(req.body?.note, { field: 'Reason', min: 1, max: 500, optional: true }) ||
      'Rejected by FASTFAST. Upload clear ID and building ownership proof.';
    const stamp = now();
    db.prepare(
      `UPDATE venue_profiles SET verification_status = 'rejected', reviewed_at = ?, review_note = ?, updated_at = ? WHERE user_id = ?`,
    ).run(stamp, reason, stamp, userId);
    res.json({ profile: venueAdminProfileView(db.prepare('SELECT * FROM venue_profiles WHERE user_id = ?').get(userId)) });
  }),
);

app.post(
  '/api/admin/venue-listings/:id/approve',
  adminOnly,
  asyncRoute(async (req, res) => {
    const row = getVenueListingRow(req.params.id);
    if (!row) throw new HttpError(404, 'Venue listing not found.');
    const profile = db.prepare('SELECT * FROM venue_profiles WHERE user_id = ?').get(row.venue_user_id);
    if (!profile || profile.verification_status !== 'verified') {
      throw new HttpError(409, 'Verify the building owner ID and ownership proof before you publish this venue.');
    }
    const stamp = now();
    db.prepare(
      `UPDATE venue_listings SET status = 'active', reviewed_at = ?, review_note = NULL, updated_at = ? WHERE id = ?`,
    ).run(stamp, stamp, row.id);
    res.json({ venue: venueSellerView(getVenueListingRow(row.id)) });
  }),
);

app.post(
  '/api/admin/venue-listings/:id/reject',
  adminOnly,
  asyncRoute(async (req, res) => {
    const row = getVenueListingRow(req.params.id);
    if (!row) throw new HttpError(404, 'Venue listing not found.');
    const reason =
      cleanText(req.body?.note, { field: 'Reason', min: 1, max: 500, optional: true }) ||
      'Rejected by FASTFAST. Check the venue details and try again.';
    const stamp = now();
    db.prepare(
      `UPDATE venue_listings SET status = 'rejected', reviewed_at = ?, review_note = ?, updated_at = ? WHERE id = ?`,
    ).run(stamp, reason, stamp, row.id);
    res.json({ venue: venueSellerView(getVenueListingRow(row.id)) });
  }),
);

app.post(
  '/api/admin/properties/:id/confirm-fee',
  adminOnly,
  asyncRoute(async (req, res) => {
    const row = getPropertyRow(req.params.id);
    if (!row) throw new HttpError(404, 'Property listing not found.');
    const updated = row.fee_status === 'paid' ? row : markPropertyFeePaid(row.id, null);
    res.json({ property: propertyAdminView(updated) });
  }),
);

app.post(
  '/api/admin/properties/:id/approve',
  adminOnly,
  asyncRoute(async (req, res) => {
    const row = getPropertyRow(req.params.id);
    if (!row) throw new HttpError(404, 'Property listing not found.');
    if (row.fee_status !== 'paid') {
      throw new HttpError(409, 'Confirm the ₦150,000 service fee before you publish this listing.');
    }
    if (row.status === 'sold') throw new HttpError(409, 'This property is already sold.');
    if (!['submitted', 'verified'].includes(row.verification_status)) {
      throw new HttpError(
        409,
        'Wait for the agent to upload and submit pictures, proof of ownership, agent ID and proof of business before you publish this listing.',
      );
    }
    const stamp = now();
    db.prepare(
      `UPDATE property_listings
       SET status = 'active', verification_status = 'verified', reviewed_at = ?,
           published_at = COALESCE(published_at, ?), review_note = NULL, updated_at = ?
       WHERE id = ?`,
    ).run(stamp, stamp, stamp, row.id);
    res.json({ property: propertyAdminView(getPropertyRow(row.id)) });
  }),
);

app.post(
  '/api/admin/properties/:id/reject',
  adminOnly,
  asyncRoute(async (req, res) => {
    const row = getPropertyRow(req.params.id);
    if (!row) throw new HttpError(404, 'Property listing not found.');
    if (row.status === 'sold') throw new HttpError(409, 'This property is already sold.');
    const reason =
      cleanText(req.body?.note, { field: 'Reason', min: 1, max: 500, optional: true }) ||
      'Rejected by FASTFAST. Send better proof to ' + PROOF_CONTACTS + '.';
    const stamp = now();
    db.prepare(
      `UPDATE property_listings
       SET status = 'rejected', verification_status = 'rejected', reviewed_at = ?,
           review_note = ?, updated_at = ?
       WHERE id = ?`,
    ).run(stamp, reason, stamp, row.id);
    res.json({ property: propertyAdminView(getPropertyRow(row.id)) });
  }),
);

app.post(
  '/api/admin/properties/:id/success-fee-paid',
  adminOnly,
  asyncRoute(async (req, res) => {
    const row = getPropertyRow(req.params.id);
    if (!row) throw new HttpError(404, 'Property listing not found.');
    if (row.status !== 'sold' || row.success_fee_status !== 'due') {
      throw new HttpError(409, 'This listing has no success fee waiting for payment.');
    }
    const stamp = now();
    db.prepare(
      `UPDATE property_listings SET success_fee_status = 'paid', updated_at = ? WHERE id = ?`,
    ).run(stamp, row.id);
    res.json({ property: propertyAdminView(getPropertyRow(row.id)) });
  }),
);

app.post(
  '/api/admin/payouts/run',
  adminOnly,
  asyncRoute(async (_req, res) => {
    if (!paystackConfigured()) {
      throw new HttpError(503, 'Paystack is not connected. Add PAYSTACK_SECRET_KEY and restart the server.');
    }
    const entries = db
      .prepare(
        `SELECT * FROM ledger_entries
         WHERE status = 'available' AND party_type IN ('producer', 'transporter') AND party_user_id IS NOT NULL
         ORDER BY id ASC`,
      )
      .all();
    const waitingForOtp = db
      .prepare("SELECT COUNT(*) AS count FROM ledger_entries WHERE status = 'processing' AND otp_required = 1")
      .get().count;
    if (waitingForOtp > 0) {
      throw new HttpError(
        409,
        'Finish the payout waiting for a Paystack one-time code before you send more payouts.',
      );
    }
    const results = [];
    let attempted = 0;
    for (let index = 0; index < entries.length; index += 1) {
      const entry = entries[index];
      attempted += 1;
      const profile =
        entry.party_type === 'producer'
          ? db.prepare('SELECT * FROM vendor_profiles WHERE user_id = ?').get(entry.party_user_id)
          : db.prepare('SELECT * FROM rider_profiles WHERE user_id = ?').get(entry.party_user_id);
      if (!profile) {
        results.push({ entryId: entry.id, ok: false, error: 'No bank profile found for this account.' });
        continue;
      }
      const user = db.prepare('SELECT full_name, email FROM users WHERE id = ?').get(entry.party_user_id);
      let recipientCode = profile.recipient_code;
      try {
        if (!recipientCode) {
          const recipient = await createTransferRecipient({
            name: profile.account_name,
            accountNumber: profile.account_number,
            bankCode: profile.bank_code,
          });
          recipientCode = recipient.recipient_code;
          db.prepare(
            entry.party_type === 'producer'
              ? 'UPDATE vendor_profiles SET recipient_code = ? WHERE user_id = ?'
              : 'UPDATE rider_profiles SET recipient_code = ? WHERE user_id = ?',
          ).run(recipientCode, entry.party_user_id);
        }
        const reference = `ff-payout-${entry.id}-${Date.now().toString(36)}`;
        const transfer = await initiateTransfer({
          amountKobo: entry.amount * 100,
          recipient: recipientCode,
          reason: `FASTFAST order ${entry.order_id} payout`,
          reference,
        });
        const transferCode = transfer.transfer_code || null;
        const paystackStatus = String(transfer.status || 'pending').toLowerCase();
        const stamp = now();
        if (paystackStatus === 'success') {
          db.prepare(
            `UPDATE ledger_entries SET status = 'paid', paid_at = ?, transfer_code = ?, transfer_reference = ?,
               otp_required = 0, note = ?, updated_at = ? WHERE id = ?`,
          ).run(stamp, transferCode, reference, 'Paid by Paystack transfer.', stamp, entry.id);
        } else if (['failed', 'reversed', 'abandoned'].includes(paystackStatus)) {
          db.prepare(
            `UPDATE ledger_entries SET transfer_code = NULL, transfer_reference = NULL, otp_required = 0,
               note = ?, updated_at = ? WHERE id = ?`,
          ).run(`Transfer ${paystackStatus}: ${transfer.reason || 'Paystack rejected it'}. You can retry.`, stamp, entry.id);
          results.push({ entryId: entry.id, ok: false, error: `Paystack transfer ${paystackStatus}.` });
          continue;
        } else if (paystackStatus === 'otp') {
          db.prepare(
            `UPDATE ledger_entries SET status = 'processing', transfer_code = ?, transfer_reference = ?,
               otp_required = 1, note = ?, updated_at = ? WHERE id = ?`,
          ).run(
            transferCode,
            reference,
            'Paystack needs a one-time code to finish this transfer. Enter the code under Paystack payouts.',
            stamp,
            entry.id,
          );
          results.push({
            entryId: entry.id,
            ok: true,
            payee: profile.account_name,
            amount: entry.amount,
            status: 'otp',
            requiresOtp: true,
            transferCode,
          });
          break;
        } else {
          db.prepare(
            `UPDATE ledger_entries SET status = 'processing', transfer_code = ?, transfer_reference = ?,
               otp_required = 0, note = ?, updated_at = ? WHERE id = ?`,
          ).run(transferCode, reference, 'Paystack transfer queued.', stamp, entry.id);
        }
        results.push({
          entryId: entry.id,
          ok: true,
          payee: profile.account_name,
          amount: entry.amount,
          status: paystackStatus,
          transferCode,
        });
      } catch (error) {
        const message = error?.message || 'Paystack payout failed.';
        db.prepare('UPDATE ledger_entries SET note = ?, updated_at = ? WHERE id = ?').run(
          `Payout error: ${message}`,
          now(),
          entry.id,
        );
        results.push({ entryId: entry.id, ok: false, error: message });
      }
    }
    res.json({
      attempted,
      sent: results.filter((row) => row.ok && !row.requiresOtp).length,
      failed: results.filter((row) => !row.ok).length,
      remaining: entries.length - attempted,
      requiresOtp: results.some((row) => row.requiresOtp),
      results,
      ...overviewForAdmin(),
    });
  }),
);

app.post(
  '/api/admin/payouts/finalize',
  adminOnly,
  asyncRoute(async (req, res) => {
    if (!paystackConfigured()) {
      throw new HttpError(503, 'Paystack is not connected. Add PAYSTACK_SECRET_KEY and restart the server.');
    }
    const entryId = Number(req.body?.entryId);
    const otp = String(req.body?.otp ?? '').replace(/\s+/g, '');
    if (!Number.isInteger(entryId) || entryId <= 0) {
      throw new HttpError(400, 'Choose a payout that is waiting for a one-time code.');
    }
    if (!/^\d{4,8}$/.test(otp)) {
      throw new HttpError(400, 'Enter the numeric one-time code from Paystack.');
    }
    const entry = db.prepare('SELECT * FROM ledger_entries WHERE id = ?').get(entryId);
    if (!entry) throw new HttpError(404, 'Payout entry not found.');
    if (entry.status !== 'processing' || !entry.otp_required) {
      throw new HttpError(409, 'This payout is not waiting for a one-time code.');
    }
    if (!entry.transfer_code) {
      throw new HttpError(409, 'This payout has no Paystack transfer code. Use Check processing or contact Paystack support.');
    }

    let transfer;
    try {
      transfer = await finalizeTransfer({ transferCode: entry.transfer_code, otp });
    } catch (error) {
      const message = error?.message || 'Paystack did not accept the one-time code.';
      db.prepare('UPDATE ledger_entries SET note = ?, updated_at = ? WHERE id = ?').run(
        `One-time code not accepted yet: ${message}`,
        now(),
        entry.id,
      );
      throw new HttpError(error?.paystackStatus === 400 ? 400 : error?.status || 502, message);
    }

    const status = String(transfer?.status || '').toLowerCase();
    const stamp = now();
    const transferCode = transfer?.transfer_code || entry.transfer_code;
    const transferReference = transfer?.reference || entry.transfer_reference;
    let result;
    if (status === 'success') {
      db.prepare(
        `UPDATE ledger_entries SET status = 'paid', paid_at = ?, transfer_code = ?, transfer_reference = ?,
           otp_required = 0, note = ?, updated_at = ? WHERE id = ?`,
      ).run(stamp, transferCode, transferReference, 'Paid by Paystack transfer.', stamp, entry.id);
      result = { entryId: entry.id, ok: true, status: 'paid', transferCode };
    } else if (['failed', 'reversed', 'abandoned'].includes(status)) {
      const reason = transfer?.reason || 'Paystack rejected the transfer';
      db.prepare(
        `UPDATE ledger_entries SET status = 'available', transfer_code = NULL, transfer_reference = NULL,
           otp_required = 0, note = ?, updated_at = ? WHERE id = ?`,
      ).run(`Transfer ${status}: ${reason}. You can retry.`, stamp, entry.id);
      result = { entryId: entry.id, ok: false, status, error: `Paystack transfer ${status}: ${reason}` };
    } else if (status === 'otp') {
      db.prepare(
        `UPDATE ledger_entries SET transfer_code = ?, transfer_reference = ?, otp_required = 1,
           note = ?, updated_at = ? WHERE id = ?`,
      ).run(
        transferCode,
        transferReference,
        'Paystack did not accept that one-time code. Check the code and try again, or resend it.',
        stamp,
        entry.id,
      );
      result = {
        entryId: entry.id,
        ok: false,
        status: 'otp',
        error: 'Paystack did not accept that one-time code. Check it and try again.',
      };
    } else {
      db.prepare(
        `UPDATE ledger_entries SET status = 'processing', transfer_code = ?, transfer_reference = ?,
           otp_required = 0, note = ?, updated_at = ? WHERE id = ?`,
      ).run(transferCode, transferReference, 'One-time code accepted. Paystack transfer queued.', stamp, entry.id);
      result = { entryId: entry.id, ok: true, status: status || 'pending', transferCode };
    }

    const overview = overviewForAdmin();
    const payee = overview.ledger.find((item) => item.id === entry.id)?.partyName || 'payee';
    res.json({
      results: [{ ...result, amount: entry.amount, payee }],
      requiresOtp: false,
      ...overview,
    });
  }),
);

app.post(
  '/api/admin/payouts/resend-otp',
  adminOnly,
  asyncRoute(async (req, res) => {
    if (!paystackConfigured()) {
      throw new HttpError(503, 'Paystack is not connected. Add PAYSTACK_SECRET_KEY and restart the server.');
    }
    const entryId = Number(req.body?.entryId);
    if (!Number.isInteger(entryId) || entryId <= 0) {
      throw new HttpError(400, 'Choose a payout that is waiting for a one-time code.');
    }
    const entry = db.prepare('SELECT * FROM ledger_entries WHERE id = ?').get(entryId);
    if (!entry) throw new HttpError(404, 'Payout entry not found.');
    if (entry.status !== 'processing' || !entry.otp_required) {
      throw new HttpError(409, 'This payout is not waiting for a one-time code.');
    }
    if (!entry.transfer_code) {
      throw new HttpError(409, 'This payout has no Paystack transfer code. Use Check processing or contact Paystack support.');
    }
    try {
      await resendTransferOtp(entry.transfer_code);
    } catch (error) {
      throw new HttpError(
        error?.paystackStatus === 400 ? 400 : error?.status || 502,
        error?.message || 'Paystack could not resend the one-time code.',
      );
    }
    const stamp = now();
    const message =
      'Paystack sent a new one-time code. Check the phone number or email on your Paystack account.';
    db.prepare('UPDATE ledger_entries SET note = ?, updated_at = ? WHERE id = ?').run(
      message,
      stamp,
      entry.id,
    );
    res.json({ ok: true, message, ...overviewForAdmin() });
  }),
);

app.post(
  '/api/admin/payouts/refresh',
  adminOnly,
  asyncRoute(async (_req, res) => {
    if (!paystackConfigured()) {
      throw new HttpError(503, 'Paystack is not connected. Add PAYSTACK_SECRET_KEY and restart the server.');
    }
    const entries = db.prepare("SELECT * FROM ledger_entries WHERE status = 'processing' ORDER BY id ASC").all();
    const results = [];
    for (const entry of entries) {
      try {
        const transfer = await verifyTransfer(entry.transfer_reference || entry.transfer_code);
        const status = String(transfer.status || '').toLowerCase();
        const stamp = now();
        if (status === 'success') {
          db.prepare(
            "UPDATE ledger_entries SET status = 'paid', paid_at = ?, note = ?, otp_required = 0, updated_at = ? WHERE id = ?",
          ).run(stamp, 'Paid by Paystack transfer.', stamp, entry.id);
          results.push({ entryId: entry.id, ok: true, status: 'paid' });
        } else if (['failed', 'reversed', 'abandoned'].includes(status)) {
          db.prepare(
            `UPDATE ledger_entries SET status = 'available', transfer_code = NULL, transfer_reference = NULL,
               otp_required = 0, note = ?, updated_at = ? WHERE id = ?`,
          ).run(`Transfer ${status}: ${transfer.reason || 'failed'}. You can retry.`, stamp, entry.id);
          results.push({ entryId: entry.id, ok: false, status });
        } else if (status === 'otp') {
          db.prepare(
            `UPDATE ledger_entries SET otp_required = 1, note = ?, updated_at = ? WHERE id = ?`,
          ).run(
            'Paystack needs a one-time code to finish this transfer. Enter the code under Paystack payouts.',
            stamp,
            entry.id,
          );
          results.push({ entryId: entry.id, ok: true, status: 'otp', requiresOtp: true });
        } else {
          db.prepare(
            `UPDATE ledger_entries SET otp_required = 0, note = ?, updated_at = ? WHERE id = ?`,
          ).run('Paystack transfer queued.', stamp, entry.id);
          results.push({ entryId: entry.id, ok: true, status: status || 'pending' });
        }
      } catch (error) {
        results.push({ entryId: entry.id, ok: false, error: error?.message || 'Could not verify transfer.' });
      }
    }
    res.json({
      checked: entries.length,
      requiresOtp: results.some((row) => row.requiresOtp),
      results,
      ...overviewForAdmin(),
    });
  }),
);

function overviewForAdmin() {
  const ledgerRows = db.prepare('SELECT status, amount FROM ledger_entries').all();
  const sumStatus = (status) =>
    ledgerRows.filter((entry) => entry.status === status).reduce((sum, entry) => sum + entry.amount, 0);
  return {
    ledgerSummary: {
      available: sumStatus('available'),
      processing: sumStatus('processing'),
      paid: sumStatus('paid'),
      manual: sumStatus('manual'),
      creatorPool: sumStatus('creator'),
      platform: sumStatus('platform'),
    },
    ledger: adminLedgerEntries(),
  };
}

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

/* --------------------------- Static site (production) ---------------------- */

if (isProduction || process.env.SERVE_STATIC === '1') {
  const distDir = path.join(rootDir, 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) return next();
      return res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    console.warn('[server] dist folder not found. Run "npm run build" first.');
  }
}

/* ------------------------------- Error handler ----------------------------- */

app.use((error, _req, res, _next) => {
  if (res.headersSent) return;
  if (error instanceof HttpError) {
    return res.status(error.status).json({ error: error.message });
  }
  const status = Number(error?.status);
  if (Number.isInteger(status) && status >= 400 && status < 600) {
    return res.status(status).json({ error: error.message || 'Paystack request failed.' });
  }
  if (error?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'The request body is not valid JSON.' });
  }
  if (String(error?.message || '').includes('UNIQUE constraint failed')) {
    return res.status(409).json({ error: 'That record already exists.' });
  }
  console.error('[server error]', error);
  return res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
});

const PORT = Number(process.env.PORT || (isProduction || process.env.SERVE_STATIC === '1' ? 3000 : 8787));
app.listen(PORT, '0.0.0.0', () => {
  console.log(`[server] FASTFAST API listening on port ${PORT}`);
  console.log(`[server] Paystack online payments: ${paystackConfigured() ? 'ON' : 'OFF (add PAYSTACK_SECRET_KEY)'}`);
  console.log(`[server] Data file: ${dbPath}`);
});
