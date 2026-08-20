import pool from './src/config/database.js';

async function cleanBadgeCategories() {
  const res = await pool.query(`
    DELETE FROM categories
    WHERE slug IN ('most-requested', 'best-sellers', 'new-arrivals')
    AND id NOT IN (SELECT DISTINCT category_id FROM products WHERE category_id IS NOT NULL)
  `);
  console.log('Removed empty badge categories:', res.rowCount);
  process.exit(0);
}
cleanBadgeCategories();
