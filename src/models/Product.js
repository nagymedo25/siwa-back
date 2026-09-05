import pool from '../config/database.js';

export class Product {
  static filterWritableFields(input = {}) {
    const allowedFields = [
      'name',
      'image_url',
      'price',
      'original_price',
      'wholesale_price',
      'description',
      'category_id',
      'subcategory_id',
      'badge',
      'sort_order',
      'is_active',
      'variants',
    ];

    const filtered = Object.fromEntries(
      Object.entries(input).filter(([key, value]) => allowedFields.includes(key) && value !== undefined)
    );

    if (filtered.variants !== undefined && Array.isArray(filtered.variants)) {
      filtered.variants = JSON.stringify(filtered.variants);
    }

    return filtered;
  }

  static async create({ 
    name, 
    image_url, 
    price, 
    original_price = null, 
    wholesale_price = 0, 
    description, 
    category_id, 
    subcategory_id = null, 
    badge = 'none', 
    sort_order = 0, 
    is_active = true,
    variants = []
  }) {
    const variantsJson = JSON.stringify(Array.isArray(variants) ? variants : []);
    const result = await pool.query(
      `INSERT INTO products (name, image_url, price, original_price, wholesale_price, description, category_id, subcategory_id, badge, sort_order, is_active, variants)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING *`,
      [name, image_url, price, original_price || null, wholesale_price, description, category_id || null, subcategory_id || null, badge, sort_order, is_active, variantsJson]
    );
    return result.rows[0];
  }

  static async findById(id) {
    const result = await pool.query(
      `SELECT 
        p.*, 
        c.name as category_name, 
        c.slug as category_slug,
        sub.name as subcategory_name,
        sub.slug as subcategory_slug
       FROM products p
       LEFT JOIN categories c ON p.category_id = c.id
       LEFT JOIN categories sub ON p.subcategory_id = sub.id
       WHERE p.id = $1`,
      [id]
    );
    return result.rows[0];
  }

  static async findAll(filters = {}) {
    let query = `
      SELECT
        p.*,
        c.name as category_name,
        c.slug as category_slug,
        sub.name as subcategory_name,
        sub.slug as subcategory_slug,
        COALESCE(sales.total_sold, 0) as total_sold
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN categories sub ON p.subcategory_id = sub.id
      LEFT JOIN (
        SELECT product_id, COALESCE(SUM(quantity), 0) as total_sold
        FROM order_items
        GROUP BY product_id
      ) sales ON sales.product_id = p.id
      WHERE 1 = 1
    `;
    const params = [];
    let paramIndex = 1;

    if (!filters.include_inactive) {
      query += ' AND p.is_active = true';
    }

    if (filters.category_id) {
      query += ` AND (p.category_id = $${paramIndex} OR p.subcategory_id = $${paramIndex})`;
      params.push(filters.category_id);
      paramIndex++;
    }

    if (filters.category_slug && filters.category_slug !== 'all') {
      query += ` AND (c.slug = $${paramIndex} OR sub.slug = $${paramIndex})`;
      params.push(filters.category_slug);
      paramIndex++;
    }

    if (filters.subcategory_id) {
      query += ` AND p.subcategory_id = $${paramIndex}`;
      params.push(filters.subcategory_id);
      paramIndex++;
    }

    if (filters.subcategory_slug) {
      query += ` AND sub.slug = $${paramIndex}`;
      params.push(filters.subcategory_slug);
      paramIndex++;
    }

    if (filters.badge) {
      query += ` AND p.badge = $${paramIndex}`;
      params.push(filters.badge);
      paramIndex++;
    }

    if (filters.search) {
      query += ` AND (p.name ILIKE $${paramIndex} OR p.description ILIKE $${paramIndex} OR c.name ILIKE $${paramIndex} OR sub.name ILIKE $${paramIndex})`;
      params.push(`%${filters.search}%`);
      paramIndex++;
    }

    if (filters.min_price !== undefined && filters.min_price !== null && filters.min_price !== '') {
      query += ` AND p.price >= $${paramIndex}`;
      params.push(Number(filters.min_price));
      paramIndex++;
    }

    if (filters.max_price !== undefined && filters.max_price !== null && filters.max_price !== '') {
      query += ` AND p.price <= $${paramIndex}`;
      params.push(Number(filters.max_price));
      paramIndex++;
    }

    if (filters.on_sale === true || filters.on_sale === 'true') {
      query += ` AND p.original_price IS NOT NULL AND p.original_price > p.price`;
    }

    const sortMap = {
      catalog: 'COALESCE(p.sort_order, 0) ASC, p.created_at DESC',
      best_selling: 'COALESCE(sales.total_sold, 0) DESC, p.created_at DESC',
      newest: 'p.created_at DESC',
      price_asc: 'p.price ASC, p.created_at DESC',
      price_desc: 'p.price DESC, p.created_at DESC',
      name_asc: 'p.name ASC',
    };

    query += ` ORDER BY ${sortMap[filters.sort] || sortMap.catalog}`;

    if (filters.limit) {
      query += ` LIMIT $${paramIndex}`;
      params.push(filters.limit);
      paramIndex++;
    }

    if (filters.offset) {
      query += ` OFFSET $${paramIndex}`;
      params.push(filters.offset);
    }

    const result = await pool.query(query, params);
    return result.rows;
  }

  static async update(id, updates) {
    const safeUpdates = Product.filterWritableFields(updates);
    const updateKeys = Object.keys(safeUpdates);

    if (updateKeys.length === 0) {
      return this.findById(id);
    }

    const setClause = updateKeys
      .map((key, index) => `${key} = $${index + 2}`)
      .join(', ');
    
    const values = Object.values(safeUpdates);
    const result = await pool.query(
      `UPDATE products SET ${setClause}, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *`,
      [id, ...values]
    );
    return result.rows[0];
  }

  static async delete(id) {
    await pool.query('DELETE FROM products WHERE id = $1', [id]);
  }

  static async toggleActive(id) {
    const result = await pool.query(
      'UPDATE products SET is_active = NOT is_active, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *',
      [id]
    );
    return result.rows[0];
  }

  static async updateStock(id, quantity) {
    return true;
  }
}
