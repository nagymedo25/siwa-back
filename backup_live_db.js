import pool from './src/config/database.js';
import fs from 'fs';

async function performBackup() {
  const client = await pool.connect();
  try {
    console.log('--- Starting safe live database backup ---');
    
    const products = await client.query('SELECT * FROM products ORDER BY id');
    const categories = await client.query('SELECT * FROM categories ORDER BY id');
    
    fs.writeFileSync('products_backup_live.json', JSON.stringify(products.rows, null, 2));
    fs.writeFileSync('categories_backup_live.json', JSON.stringify(categories.rows, null, 2));
    
    console.log(`✓ Successfully backed up ${products.rows.length} products to products_backup_live.json`);
    console.log(`✓ Successfully backed up ${categories.rows.length} categories to categories_backup_live.json`);
    process.exit(0);
  } catch (error) {
    console.error('Backup failed:', error);
    process.exit(1);
  } finally {
    client.release();
  }
}

performBackup();
