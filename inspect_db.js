import pool from './src/config/database.js';

async function inspectDb() {
  try {
    console.log('--- Inspecting Neon DB ---');
    
    // 1. Check categories
    const categories = await pool.query('SELECT * FROM categories ORDER BY sort_order, name');
    console.log('Categories count:', categories.rows.length);
    console.log('Categories:', categories.rows);

    // 2. Check products columns
    const productCols = await pool.query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'products'
    `);
    console.log('Products columns:', productCols.rows.map(c => `${c.column_name} (${c.data_type})`));

    // 3. Check categories columns
    const categoryCols = await pool.query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'categories'
    `);
    console.log('Categories columns:', categoryCols.rows.map(c => `${c.column_name} (${c.data_type})`));

    // 4. Check products
    const products = await pool.query(`
      SELECT p.id, p.name, p.price, p.category_id, p.description, c.name as category_name, c.slug as category_slug
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      ORDER BY p.created_at DESC
    `);
    console.log('Products count:', products.rows.length);
    console.log('Products sample:');
    products.rows.forEach(p => {
      console.log(`- [${p.id}] "${p.name}" | Price: ${p.price} | Cat: ${p.category_name} (${p.category_slug})`);
    });

    process.exit(0);
  } catch (error) {
    console.error('Inspect DB error:', error);
    process.exit(1);
  }
}

inspectDb();
