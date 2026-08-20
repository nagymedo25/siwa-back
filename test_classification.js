import pool from './src/config/database.js';

async function testRefined() {
  const products = await pool.query('SELECT * FROM products ORDER BY name ASC');
  
  const classify = (name, desc = '') => {
    const text = `${name} ${desc}`.toLowerCase();
    
    // 1. Soaps
    if (text.includes('صابون') || name.includes('بحليب المعاز')) {
      return { main: 'العناية والتجميل', sub: 'الصابون' };
    }
    // 2. Shampoos
    if (text.includes('شامبو')) {
      return { main: 'العناية والتجميل', sub: 'الشامبو' };
    }
    // 3. Jams
    if (text.includes('مربى') || text.includes('مربي')) {
      return { main: 'المربى', sub: null };
    }
    // 4. Candles
    if (text.includes('شمع') || text.includes('شموع')) {
      return { main: 'الشموع', sub: null };
    }
    // 5. Lamps
    if (text.includes('أباجورة') || text.includes('اباجورة') || text.includes('ملح صخرى') || text.includes('ملح صخري')) {
      return { main: 'أباجورات', sub: null };
    }
    // 6. Dates
    if (text.includes('تمر') || text.includes('تمور') || text.includes('معمول')) {
      return { main: 'التمور', sub: null };
    }
    // 7. Herbs & Teas
    if (text.includes('شاي') || text.includes('كركديه') || text.includes('لويزة') || text.includes('ملوخيه') || text.includes('نعناع') || text.includes('أعشاب') || text.includes('اعشاب')) {
      return { main: 'الأعشاب', sub: null };
    }
    // 8. Edible Oils (check BEFORE plain olives)
    if (text.includes('زيت زتون') || text.includes('زيت زيتون') || text.includes('زيت الزيتون') || text.includes('صفيحة زيت') || text.includes('زجاجة زيت') || text.includes('جركن زيت')) {
      return { main: 'الزيوت للأكل', sub: null };
    }
    // 9. Olives (jars, pickled olives, etc.)
    if (text.includes('زيتون') || text.includes('زتون')) {
      return { main: 'الزيتون', sub: null };
    }
    // 10. Beauty Oils / Care
    if (text.includes('أركان') || text.includes('اركان') || text.includes('عناية')) {
      return { main: 'العناية والتجميل', sub: null };
    }
    return { main: 'UNCLASSIFIED', sub: null };
  };

  const counts = {};
  products.rows.forEach(p => {
    const res = classify(p.name, p.description);
    const key = `${res.main}${res.sub ? ` -> ${res.sub}` : ''}`;
    counts[key] = (counts[key] || 0) + 1;
    console.log(`- "${p.name}" => ${key}`);
  });

  console.log('\n--- Summary by Category ---');
  console.log(counts);
  process.exit(0);
}

testRefined();
