/**
 * Migration: Add original_price to products, icon to categories
 *
 * This migration is:
 *   - Additive only (no DROP, no ALTER existing columns)
 *   - Idempotent (IF NOT EXISTS guards)
 *   - Backward-compatible (nullable columns, existing rows unaffected)
 *   - Safe to run on production
 *
 * original_price: The "was" price shown crossed out. NULL = no discount.
 * icon: Category icon name (Lucide icon string). NULL = default icon used.
 */
import pool from '../config/database.js';

async function runMigration() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    console.log('Running migration: add_discount_and_icon...');

    // 1. Add original_price to products (nullable — existing rows get NULL = no discount)
    await client.query(`
      ALTER TABLE products
      ADD COLUMN IF NOT EXISTS original_price NUMERIC(10,2) DEFAULT NULL;
    `);
    console.log('✓ Added original_price to products (nullable, existing rows = NULL = no discount)');

    // 2. Add icon to categories (nullable — frontend falls back to default icon)
    await client.query(`
      ALTER TABLE categories
      ADD COLUMN IF NOT EXISTS icon VARCHAR(100) DEFAULT NULL;
    `);
    console.log('✓ Added icon to categories (nullable, existing rows = NULL = default icon)');

    await client.query('COMMIT');
    console.log('Migration completed successfully!');
    console.log('');
    console.log('Next steps:');
    console.log('  - Deploy updated backend code');
    console.log('  - original_price can now be set via admin product form');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Migration failed — rolled back:', error);
    process.exit(1);
  } finally {
    client.release();
    process.exit(0);
  }
}

runMigration();
