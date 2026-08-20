import pool from '../config/database.js';

export class Category {
  static async create({ name, slug, description, sort_order = 0, icon = null, parent_id = null }) {
    const result = await pool.query(
      `INSERT INTO categories (name, slug, description, sort_order, icon, parent_id) 
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [name, slug, description, sort_order, icon, parent_id || null]
    );
    return result.rows[0];
  }

  static async findById(id) {
    const result = await pool.query(
      'SELECT * FROM categories WHERE id = $1',
      [id]
    );
    return result.rows[0];
  }

  static async findBySlug(slug) {
    const result = await pool.query(
      'SELECT * FROM categories WHERE slug = $1',
      [slug]
    );
    return result.rows[0];
  }

  static async findAll() {
    const result = await pool.query(
      'SELECT * FROM categories ORDER BY sort_order ASC, name ASC'
    );
    return result.rows;
  }

  static async findTree() {
    // Get all categories with product counts
    const result = await pool.query(`
      SELECT 
        c.*,
        COUNT(p.id) as product_count
      FROM categories c
      LEFT JOIN products p ON (p.category_id = c.id OR p.subcategory_id = c.id) AND p.is_active = true
      GROUP BY c.id
      ORDER BY c.sort_order ASC, c.name ASC
    `);

    const all = result.rows;
    const parents = all.filter(c => !c.parent_id);
    const children = all.filter(c => c.parent_id);

    return parents.map(parent => {
      const subs = children.filter(ch => ch.parent_id === parent.id);
      return {
        ...parent,
        subcategories: subs
      };
    });
  }

  static async update(id, updates) {
    const allowed = ['name', 'slug', 'description', 'sort_order', 'icon', 'parent_id'];
    const safeUpdates = Object.fromEntries(
      Object.entries(updates).filter(([k, v]) => allowed.includes(k) && v !== undefined)
    );

    if (Object.keys(safeUpdates).length === 0) {
      return this.findById(id);
    }

    const setClause = Object.keys(safeUpdates)
      .map((key, index) => `${key} = $${index + 2}`)
      .join(', ');
    
    const values = Object.values(safeUpdates);
    const result = await pool.query(
      `UPDATE categories SET ${setClause} WHERE id = $1 RETURNING *`,
      [id, ...values]
    );
    return result.rows[0];
  }

  static async delete(id) {
    await pool.query('DELETE FROM categories WHERE id = $1', [id]);
  }
}
