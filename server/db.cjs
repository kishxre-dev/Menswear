const fs = require('node:fs')
const { Pool } = require('pg')

if (fs.existsSync('.env') && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile('.env')
  } catch { }
}

const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://offhour:offhour@127.0.0.1:5433/offhour'

const pool = new Pool({
  connectionString: DATABASE_URL,
})

async function withTransaction(fn) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await fn(client)
    await client.query('COMMIT')
    return result
  } catch (err) {
    await client.query('ROLLBACK').catch(() => { })
    throw err
  } finally {
    client.release()
  }
}

async function initSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS stock (
      sku TEXT NOT NULL,
      size TEXT NOT NULL,
      qty INTEGER NOT NULL DEFAULT 10 CHECK (qty >= 0),
      PRIMARY KEY (sku, size)
    );

    CREATE TABLE IF NOT EXISTS variant_stock (
      sku TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '',
      size TEXT NOT NULL,
      qty INTEGER NOT NULL DEFAULT 10 CHECK (qty >= 0),
      PRIMARY KEY (sku, color, size)
    );

    CREATE TABLE IF NOT EXISTS members (
      uid TEXT PRIMARY KEY,
      phone TEXT UNIQUE NOT NULL,
      salt TEXT NOT NULL,
      digest BYTEA NOT NULL,
      role TEXT NOT NULL DEFAULT 'customer',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      name TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      addresses JSONB NOT NULL DEFAULT '[]'::jsonb,
      active_address INTEGER NOT NULL DEFAULT 0,
      wallet JSONB NOT NULL DEFAULT '{"method":"COD","upi":""}'::jsonb
    );
    ALTER TABLE members ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'customer';
    ALTER TABLE members ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

    CREATE TABLE IF NOT EXISTS logins (
      sid TEXT PRIMARY KEY,
      uid TEXT NOT NULL REFERENCES members(uid) ON DELETE CASCADE,
      expires BIGINT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_logins_expires ON logins(expires);

    CREATE TABLE IF NOT EXISTS favourites (
      uid TEXT NOT NULL REFERENCES members(uid) ON DELETE CASCADE,
      item INTEGER NOT NULL,
      PRIMARY KEY (uid, item)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      seq SERIAL,
      token TEXT NOT NULL,
      customer JSONB NOT NULL,
      lines JSONB NOT NULL,
      total INTEGER NOT NULL,
      savings INTEGER NOT NULL DEFAULT 0,
      date TIMESTAMPTZ NOT NULL,
      payment TEXT NOT NULL,
      status TEXT NOT NULL,
      link_id TEXT,
      url TEXT
    );
    ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipment JSONB;
    CREATE INDEX IF NOT EXISTS idx_orders_token ON orders(token);
    CREATE INDEX IF NOT EXISTS idx_orders_seq ON orders(seq DESC);

    CREATE TABLE IF NOT EXISTS custom_products (
      idx INTEGER PRIMARY KEY,
      sku TEXT UNIQUE NOT NULL,
      data JSONB NOT NULL
    );

    CREATE TABLE IF NOT EXISTS catalog_slots (
      product_key TEXT PRIMARY KEY,
      idx INTEGER UNIQUE NOT NULL
    );

    CREATE TABLE IF NOT EXISTS product_overrides (
      idx INTEGER PRIMARY KEY,
      data JSONB NOT NULL
    );

    CREATE TABLE IF NOT EXISTS removed_products (
      idx INTEGER PRIMARY KEY
    );

    CREATE TABLE IF NOT EXISTS outfits (
      idx INTEGER PRIMARY KEY,
      title TEXT NOT NULL,
      items JSONB NOT NULL,
      image_url TEXT NOT NULL DEFAULT '',
      published BOOLEAN NOT NULL DEFAULT true,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS admin_sessions (
      sid TEXT PRIMARY KEY,
      expires BIGINT NOT NULL,
      created BIGINT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires ON admin_sessions(expires);

    CREATE TABLE IF NOT EXISTS audit_logs (
      id SERIAL PRIMARY KEY,
      ts TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      target TEXT NOT NULL,
      outcome TEXT NOT NULL DEFAULT 'success'
    );
    CREATE INDEX IF NOT EXISTS idx_audit_logs_ts ON audit_logs(ts DESC);
  `)
}

module.exports = { pool, DATABASE_URL, withTransaction, initSchema }
