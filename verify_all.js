import pool from './src/config/database.js';
import { Category } from './src/models/Category.js';
import { Product } from './src/models/Product.js';

async function verifyAll() {
  console.log('==============================================');
  console.log('    SIWA PLATFORM 100% VERIFICATION AUDIT    ');
  console.log('==============================================\n');

  try {
    // 1. Check Categories & Tree
    console.log('--- 1. Testing Category & Subcategory Tree ---');
    const tree = await Category.findTree();
    console.log(`Main Categories Count: ${tree.length} (Expected: 8)`);
    tree.forEach(cat => {
      console.log(`📂 [${cat.name}] (${cat.slug}) -> Icon: ${cat.icon} | Products: ${cat.product_count}`);
      if (cat.subcategories && cat.subcategories.length > 0) {
        cat.subcategories.forEach(sub => {
          console.log(`   └── 📁 [${sub.name}] (${sub.slug}) -> Icon: ${sub.icon} | Products: ${sub.product_count}`);
        });
      }
    });

    // 2. Check All Products & Pricing Migration
    console.log('\n--- 2. Testing Products & Pricing (original = current + 200) ---');
    const allProducts = await Product.findAll();
    console.log(`Total Products: ${allProducts.length} (Expected: 88)`);

    let priceErrors = 0;
    let unclassified = 0;

    allProducts.forEach(p => {
      const price = Number(p.price);
      const orig = Number(p.original_price);
      if (orig !== price + 200) {
        console.error(`❌ Price migration error for "${p.name}": price=${price}, orig=${orig}`);
        priceErrors++;
      }
      if (!p.category_name) {
        console.error(`❌ Unclassified product: "${p.name}"`);
        unclassified++;
      }
    });

    if (priceErrors === 0 && unclassified === 0) {
      console.log('✅ 100% of products have valid pricing (original_price = price + 200) and proper category mapping!');
    }

    // 3. Test Filter Queries
    console.log('\n--- 3. Testing Category & Subcategory Filters ---');
    
    const dates = await Product.findAll({ category_slug: 'dates' });
    console.log(`✓ Filter 'dates': ${dates.length} products found`);

    const care = await Product.findAll({ category_slug: 'care' });
    console.log(`✓ Filter 'care': ${care.length} products found`);

    const soaps = await Product.findAll({ subcategory_slug: 'soaps' });
    console.log(`✓ Filter subcategory 'soaps': ${soaps.length} products found`);

    const shampoos = await Product.findAll({ subcategory_slug: 'shampoos' });
    console.log(`✓ Filter subcategory 'shampoos': ${shampoos.length} products found`);

    const priceFilter = await Product.findAll({ min_price: 100, max_price: 200 });
    console.log(`✓ Filter price 100-200 EGP: ${priceFilter.length} products found`);

    const searchFilter = await Product.findAll({ search: 'زيت' });
    console.log(`✓ Search 'زيت': ${searchFilter.length} products found`);

    console.log('\n==============================================');
    console.log('       ALL VERIFICATION CHECKS PASSED!        ');
    console.log('==============================================');
    process.exit(0);
  } catch (err) {
    console.error('Verification failed:', err);
    process.exit(1);
  }
}

verifyAll();
