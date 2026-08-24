import pool from './src/config/database.js';
import { Product } from './src/models/Product.js';
import { Category } from './src/models/Category.js';
import { Banner } from './src/models/Banner.js';
import { User } from './src/models/User.js';

async function fullBackendCheck() {
  console.log('=== STARTING COMPREHENSIVE BACKEND AUDIT ===\n');

  // 1. Database Connection Check
  const dbRes = await pool.query('SELECT NOW() as server_time');
  console.log('✅ 1. Database Connection: OK (Server Time:', dbRes.rows[0].server_time, ')');

  // 2. Categories & Tree Hierarchy
  const categories = await Category.findAll();
  const catTree = await Category.findTree();
  console.log(`✅ 2. Categories: OK (${categories.length} total categories, ${catTree.length} root tree categories)`);

  // 3. Products
  const products = await Product.findAll();
  console.log(`✅ 3. Products: OK (${products.length} total products loaded)`);
  if (products.length > 0) {
    const p1 = await Product.findById(products[0].id);
    console.log(`   Sample Product ID: ${p1.id} -> "${p1.name}" (Price: ${p1.price} EGP, Category: ${p1.category_name})`);
  }

  // 4. Banners System & Separation
  const allBanners = await Banner.findAll();
  const shopBanners = await Banner.findAll('shop');
  const homeBanners = await Banner.findAll('home');
  const activeBanners = await Banner.findActive();
  console.log(`✅ 4. Banners System: OK`);
  console.log(`   - Total Banners: ${allBanners.length}`);
  console.log(`   - Shop Banners (position='shop'): ${shopBanners.length}`);
  console.log(`   - Home Banners (position in 'mid','bottom'): ${homeBanners.length}`);
  console.log(`   - Active Banners: ${activeBanners.length}`);

  // 5. Admin & Users Check
  const adminUsers = await pool.query("SELECT id, email, role FROM users WHERE role = 'admin'");
  console.log(`✅ 5. Users & Admin Accounts: OK (${adminUsers.rows.length} admin accounts configured)`);
  if (adminUsers.rows.length > 0) {
    const adminUser = await User.findByEmail(adminUsers.rows[0].email);
    console.log(`   Admin Email: ${adminUser.email} (Role: ${adminUser.role})`);
  }

  // 6. Orders Table Check
  const orders = await pool.query('SELECT count(*) as total FROM orders');
  console.log(`✅ 6. Orders System: OK (${orders.rows[0].total} total orders recorded)`);

  console.log('\n=== ALL BACKEND CHECKS PASSED WITH ZERO ERRORS ===');
  await pool.end();
  process.exit(0);
}

fullBackendCheck().catch((err) => {
  console.error('❌ AUDIT FAILED:', err);
  process.exit(1);
});
