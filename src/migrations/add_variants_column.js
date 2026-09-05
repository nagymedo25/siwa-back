/**
 * Migration: Add variants column to products table
 *
 * This migration is:
 *   - Additive only (no DROP, no ALTER existing columns)
 *   - Idempotent (IF NOT EXISTS guards)
 *   - Backward-compatible (default empty JSON array '[]')
 *   - Safe to run on production
 *
 * variants: JSONB array of variant objects, e.g.:
 *   [
 *     { "id": "v1", "name": "250 جرام", "price": 80, "original_price": 100 },
 *     { "id": "v2", "name": "500 جرام", "price": 150, "original_price": 180 },
 *     { "id": "v3", "name": "1 كيلو", "price": 280, "original_price": 320 }
 *   ]
 */
import pool from '../config/database.js';

async function runMigration() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    console.log('Running migration: add_variants_column...');

    await client.query(`
      ALTER TABLE products
      ADD COLUMN IF NOT EXISTS variants JSONB DEFAULT '[]'::jsonb;
    `);
    console.log('✓ Added variants column to products table (JSONB DEFAULT \'[]\')');

    await client.query('COMMIT');
    console.log('Migration completed successfully!');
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
