import pool from '../config/database.js';

function escapeXml(unsafe) {
  if (unsafe === null || unsafe === undefined) return '';
  return String(unsafe)
    .replace(/[<>&'"]/g, (c) => {
      switch (c) {
        case '<': return '&lt;';
        case '>': return '&gt;';
        case '&': return '&amp;';
        case '\'': return '&apos;';
        case '"': return '&quot;';
        default: return c;
      }
    });
}

export const getFacebookCatalog = async (req, res) => {
  try {
    const siteUrl = process.env.CORS_ORIGIN || 'https://www.siwamagic.com';
    const result = await pool.query(`
      SELECT p.*, c.name as category_name
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE p.is_active = true
      ORDER BY p.sort_order ASC, p.created_at DESC
    `);

    const products = result.rows;

    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
    xml += '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">\n';
    xml += '  <channel>\n';
    xml += '    <title>Wahat Sewa Product Catalog</title>\n';
    xml += `    <link>${siteUrl}</link>\n`;
    xml += '    <description>منتجات سحر سيوة الطبيعية الفاخرة - تمور، زيت زيتون، وأعشاب نقية</description>\n';

    for (const p of products) {
      const priceVal = parseFloat(p.price || 0).toFixed(2);
      const prodLink = `${siteUrl}/shop/product/${p.id}`;
      const imgLink = p.image_url || '';
      const description = p.description || 'منتج طبيعي نقي 100% من مزارع واحة سيوة.';

      xml += '    <item>\n';
      xml += `      <g:id>${escapeXml(p.id)}</g:id>\n`;
      xml += `      <g:title>${escapeXml(p.name)}</g:title>\n`;
      xml += `      <g:description>${escapeXml(description)}</g:description>\n`;
      xml += `      <g:link>${escapeXml(prodLink)}</g:link>\n`;
      xml += `      <g:image_link>${escapeXml(imgLink)}</g:image_link>\n`;
      xml += '      <g:brand>سحر سيوة</g:brand>\n';
      xml += '      <g:condition>new</g:condition>\n';
      xml += '      <g:availability>in stock</g:availability>\n';
      xml += `      <g:price>${priceVal} EGP</g:price>\n`;
      if (p.original_price && parseFloat(p.original_price) > parseFloat(p.price)) {
        const salePrice = priceVal;
        const originalPriceVal = parseFloat(p.original_price).toFixed(2);
        xml += `      <g:sale_price>${salePrice} EGP</g:sale_price>\n`;
      }
      if (p.category_name) {
        xml += `      <g:product_type>${escapeXml(p.category_name)}</g:product_type>\n`;
      }
      xml += '    </item>\n';
    }

    xml += '  </channel>\n';
    xml += '</rss>';

    res.header('Content-Type', 'application/xml; charset=utf-8');
    res.send(xml);
  } catch (error) {
    console.error('Facebook catalog feed error:', error);
    res.status(500).send('Error generating Facebook catalog feed');
  }
};

export const getGoogleCatalog = async (req, res) => {
  // Standard Google Shopping feed uses the same Google Base XML format
  return getFacebookCatalog(req, res);
};

export const getJsonCatalog = async (req, res) => {
  try {
    const siteUrl = process.env.CORS_ORIGIN || 'https://www.siwamagic.com';
    const result = await pool.query(`
      SELECT p.*, c.name as category_name, c.slug as category_slug
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE p.is_active = true
      ORDER BY p.sort_order ASC, p.created_at DESC
    `);

    const items = result.rows.map(p => ({
      id: p.id,
      title: p.name,
      description: p.description,
      link: `${siteUrl}/shop/product/${p.id}`,
      image_link: p.image_url,
      brand: 'سحر سيوة',
      availability: 'in stock',
      price: `${parseFloat(p.price || 0).toFixed(2)} EGP`,
      sale_price: p.original_price ? `${parseFloat(p.price || 0).toFixed(2)} EGP` : undefined,
      category: p.category_name,
      variants: p.variants || [],
    }));

    res.json({ count: items.length, items });
  } catch (error) {
    console.error('JSON catalog feed error:', error);
    res.status(500).json({ error: 'Error generating JSON catalog feed' });
  }
};
