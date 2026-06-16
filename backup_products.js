import pool from './src/config/database.js';
import fs from 'fs';

async function backupProducts() {
  try {
    const result = await pool.query('SELECT * FROM products');
    fs.writeFileSync('products_backup_before_stock_removal.json', JSON.stringify(result.rows, null, 2));
    console.log(`Backed up ${result.rows.length} products to products_backup_before_stock_removal.json`);
    process.exit(0);
  } catch (error) {
    console.error('Error backing up products:', error);
    process.exit(1);
  }
}

backupProducts();
