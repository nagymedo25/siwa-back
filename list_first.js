import pool from './src/config/database.js';

async function listFirst30() {
  const products = await pool.query(`
    SELECT p.id, p.name, p.price, p.category_id, c.name as category_name, c.slug as category_slug
    FROM products p
    LEFT JOIN categories c ON p.category_id = c.id
    ORDER BY p.name ASC
    LIMIT 30
  `);
  products.rows.forEach((p, idx) => {
    console.log(`${idx + 1}. [${p.id}] "${p.name}" (Price: ${p.price}) -> Current Cat: "${p.category_name}"`);
  });
  process.exit(0);
}
listFirst30();
