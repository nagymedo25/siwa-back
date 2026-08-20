import pool from './src/config/database.js';

async function runSiwaMigration() {
  const client = await pool.connect();
  try {
    console.log('=== STARTING SIWA PRODUCTION MIGRATION ===');
    await client.query('BEGIN');

    // 1. Safe Schema Updates
    console.log('Step 1: Updating schema (adding nullable columns)...');
    
    await client.query(`
      ALTER TABLE categories
      ADD COLUMN IF NOT EXISTS parent_id UUID REFERENCES categories(id) ON DELETE SET NULL;
    `);
    
    await client.query(`
      ALTER TABLE categories
      ADD COLUMN IF NOT EXISTS icon VARCHAR(100) DEFAULT NULL;
    `);

    await client.query(`
      ALTER TABLE products
      ADD COLUMN IF NOT EXISTS original_price NUMERIC(10,2) DEFAULT NULL;
    `);

    await client.query(`
      ALTER TABLE products
      ADD COLUMN IF NOT EXISTS subcategory_id UUID REFERENCES categories(id) ON DELETE SET NULL;
    `);
    console.log('✓ Schema updated successfully.');

    // 2. Ensure Required Categories & Subcategories
    console.log('Step 2: Upserting main categories and subcategories...');

    const mainCategories = [
      { name: 'الزيوت للأكل', slug: 'oils', description: 'زيوت زيتون بكر طبيعية وعالية الجودة من واحة سيوة', sort_order: 1, icon: 'Droplets' },
      { name: 'الزيتون', slug: 'olives', description: 'أجود أنواع الزيتون السيوي المخلل والفاخر', sort_order: 2, icon: 'CircleDot' },
      { name: 'الأعشاب', slug: 'herbs', description: 'أعشاب سيوية طبيعية وشاي وخلطات تقليدية', sort_order: 3, icon: 'Sprout' },
      { name: 'التمور', slug: 'dates', description: 'تمور سيوية فاخرة ومعمول طبيعي طازج', sort_order: 4, icon: 'Palmtree' },
      { name: 'العناية والتجميل', slug: 'care', description: 'منتجات العناية الطبيعية المستوحاة من بيئة سيوة', sort_order: 5, icon: 'Sparkles' },
      { name: 'أباجورات', slug: 'lamps', description: 'أباجورات الملح الصخري وخشب الزيتون للإضاءة والطاقة الإيجابية', sort_order: 6, icon: 'Lamp' },
      { name: 'المربى', slug: 'jams', description: 'مربات سيوية طبيعية بمذاقات تراثية فريدة', sort_order: 7, icon: 'Package' },
      { name: 'الشموع', slug: 'candles', description: 'شموع عطرية طبيعية ولمسات منزلية دافئة', sort_order: 8, icon: 'Flame' },
    ];

    const categoryMap = {}; // name -> id
    const slugMap = {}; // slug -> id

    // Upsert main categories
    for (const cat of mainCategories) {
      // Check by slug or name
      const existing = await client.query(
        'SELECT * FROM categories WHERE slug = $1 OR name = $2 LIMIT 1',
        [cat.slug, cat.name]
      );

      let catId;
      if (existing.rows.length > 0) {
        catId = existing.rows[0].id;
        await client.query(
          `UPDATE categories 
           SET name = $1, slug = $2, description = $3, sort_order = $4, icon = $5, parent_id = NULL 
           WHERE id = $6`,
          [cat.name, cat.slug, cat.description, cat.sort_order, cat.icon, catId]
        );
        console.log(`- Updated main category: "${cat.name}" (${catId})`);
      } else {
        const insertRes = await client.query(
          `INSERT INTO categories (name, slug, description, sort_order, icon, parent_id)
           VALUES ($1, $2, $3, $4, $5, NULL) RETURNING id`,
          [cat.name, cat.slug, cat.description, cat.sort_order, cat.icon]
        );
        catId = insertRes.rows[0].id;
        console.log(`- Created main category: "${cat.name}" (${catId})`);
      }

      categoryMap[cat.name] = catId;
      slugMap[cat.slug] = catId;
    }

    // Upsert subcategories under "العناية والتجميل"
    const careId = categoryMap['العناية والتجميل'];
    const subCategories = [
      { name: 'الصابون', slug: 'soaps', description: 'صابون طبيعي مصنوع يدوياً بزيوت وأعشاب سيوة', sort_order: 1, icon: 'Sparkles', parent_id: careId },
      { name: 'الشامبو', slug: 'shampoos', description: 'شامبو طبيعي بالزيوت والمستخلصات النقية', sort_order: 2, icon: 'Droplets', parent_id: careId },
    ];

    const subCategoryMap = {}; // name -> id

    for (const sub of subCategories) {
      const existing = await client.query(
        'SELECT * FROM categories WHERE slug = $1 OR (name = $2 AND parent_id = $3) LIMIT 1',
        [sub.slug, sub.name, careId]
      );

      let subId;
      if (existing.rows.length > 0) {
        subId = existing.rows[0].id;
        await client.query(
          `UPDATE categories 
           SET name = $1, slug = $2, description = $3, sort_order = $4, icon = $5, parent_id = $6 
           WHERE id = $7`,
          [sub.name, sub.slug, sub.description, sub.sort_order, sub.icon, careId, subId]
        );
        console.log(`- Updated subcategory: "${sub.name}" under Care (${subId})`);
      } else {
        const insertRes = await client.query(
          `INSERT INTO categories (name, slug, description, sort_order, icon, parent_id)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
          [sub.name, sub.slug, sub.description, sub.sort_order, sub.icon, careId]
        );
        subId = insertRes.rows[0].id;
        console.log(`- Created subcategory: "${sub.name}" under Care (${subId})`);
      }

      subCategoryMap[sub.name] = subId;
    }

    // 3. Classify all products & migrate pricing
    console.log('\nStep 3: Classifying all products and migrating prices (original = price + 200)...');
    
    const allProducts = await client.query('SELECT * FROM products ORDER BY id');
    let classifiedCount = 0;

    for (const prod of allProducts.rows) {
      const text = `${prod.name} ${prod.description || ''}`.toLowerCase();
      let mainCatName = null;
      let subCatName = null;

      // Classification Logic
      if (text.includes('صابون') || prod.name.includes('بحليب المعاز')) {
        mainCatName = 'العناية والتجميل';
        subCatName = 'الصابون';
      } else if (text.includes('شامبو')) {
        mainCatName = 'العناية والتجميل';
        subCatName = 'الشامبو';
      } else if (text.includes('مربى') || text.includes('مربي')) {
        mainCatName = 'المربى';
      } else if (text.includes('شمع') || text.includes('شموع')) {
        mainCatName = 'الشموع';
      } else if (text.includes('أباجورة') || text.includes('اباجورة') || text.includes('ملح صخرى') || text.includes('ملح صخري')) {
        mainCatName = 'أباجورات';
      } else if (text.includes('تمر') || text.includes('تمور') || text.includes('معمول')) {
        mainCatName = 'التمور';
      } else if (text.includes('شاي') || text.includes('كركديه') || text.includes('لويزة') || text.includes('ملوخيه') || text.includes('نعناع') || text.includes('أعشاب') || text.includes('اعشاب')) {
        mainCatName = 'الأعشاب';
      } else if (text.includes('زيت زتون') || text.includes('زيت زيتون') || text.includes('زيت الزيتون') || text.includes('صفيحة زيت') || text.includes('زجاجة زيت') || text.includes('جركن زيت')) {
        mainCatName = 'الزيوت للأكل';
      } else if (text.includes('زيتون') || text.includes('زتون')) {
        mainCatName = 'الزيتون';
      } else if (text.includes('أركان') || text.includes('اركان') || text.includes('عناية')) {
        mainCatName = 'العناية والتجميل';
      } else {
        mainCatName = 'التمور'; // Safe default
      }

      const targetCatId = categoryMap[mainCatName];
      const targetSubCatId = subCatName ? subCategoryMap[subCatName] : null;

      // Pricing migration: original_price = current price + 200
      const currentPrice = Number(prod.price);
      const originalPrice = currentPrice + 200;

      await client.query(
        `UPDATE products
         SET category_id = $1,
             subcategory_id = $2,
             original_price = $3,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $4`,
        [targetCatId, targetSubCatId, originalPrice, prod.id]
      );

      classifiedCount++;
    }

    console.log(`✓ Successfully classified and migrated pricing for ${classifiedCount} products.`);

    // 4. Verification in Transaction
    const statsRes = await client.query(`
      SELECT 
        c.name as category_name,
        sub.name as subcategory_name,
        COUNT(p.id) as product_count,
        AVG(p.price) as avg_price,
        AVG(p.original_price) as avg_orig_price
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN categories sub ON p.subcategory_id = sub.id
      GROUP BY c.name, sub.name
      ORDER BY c.name, sub.name
    `);

    console.log('\n--- Migration Breakdown Table ---');
    console.table(statsRes.rows);

    await client.query('COMMIT');
    console.log('\n=== MIGRATION COMMITTED SUCCESSFULLY ===');
    process.exit(0);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('MIGRATION FAILED — ROLLED BACK:', err);
    process.exit(1);
  } finally {
    client.release();
  }
}

runSiwaMigration();
