import pool from '../config/database.js';

export class Banner {
  static filterWritableFields(input = {}) {
    const allowedFields = [
      'title',
      'subtitle',
      'image_url',
      'link_url',
      'link_type',
      'cta_text',
      'position',
      'sort_order',
      'is_active',
    ];

    return Object.fromEntries(
      Object.entries(input).filter(([key, value]) => allowedFields.includes(key) && value !== undefined)
    );
  }

  static async create({
    title,
    subtitle = '',
    image_url = '',
    link_url = '/shop',
    link_type = 'general',
    cta_text = 'اكتشف العرض الآن',
    position = 'mid',
    sort_order = 0,
    is_active = true,
  }) {
    const result = await pool.query(
      `INSERT INTO banners (title, subtitle, image_url, link_url, link_type, cta_text, position, sort_order, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [title, subtitle, image_url, link_url, link_type, cta_text, position, sort_order, is_active]
    );
    return result.rows[0];
  }

  static async findById(id) {
    const result = await pool.query('SELECT * FROM banners WHERE id = $1', [id]);
    return result.rows[0];
  }

  static async findAll(position = null) {
    if (position) {
      if (position === 'home') {
        const result = await pool.query(
          "SELECT * FROM banners WHERE position IN ('top', 'mid', 'bottom') ORDER BY sort_order ASC, created_at DESC"
        );
        return result.rows;
      }
      const result = await pool.query(
        'SELECT * FROM banners WHERE position = $1 ORDER BY sort_order ASC, created_at DESC',
        [position]
      );
      return result.rows;
    }
    const result = await pool.query('SELECT * FROM banners ORDER BY sort_order ASC, created_at DESC');
    return result.rows;
  }

  static async findActive(position = null) {
    if (position) {
      if (position === 'home') {
        const result = await pool.query(
          "SELECT * FROM banners WHERE is_active = true AND position IN ('top', 'mid', 'bottom') ORDER BY sort_order ASC, created_at DESC"
        );
        return result.rows;
      }
      const result = await pool.query(
        'SELECT * FROM banners WHERE is_active = true AND position = $1 ORDER BY sort_order ASC, created_at DESC',
        [position]
      );
      return result.rows;
    }
    const result = await pool.query(
      'SELECT * FROM banners WHERE is_active = true ORDER BY sort_order ASC, created_at DESC'
    );
    return result.rows;
  }

  static async update(id, updates) {
    const safeUpdates = Banner.filterWritableFields(updates);
    const updateKeys = Object.keys(safeUpdates);

    if (updateKeys.length === 0) {
      return this.findById(id);
    }

    const setClause = updateKeys
      .map((key, index) => `${key} = $${index + 2}`)
      .join(', ');

    const values = Object.values(safeUpdates);
    const result = await pool.query(
      `UPDATE banners SET ${setClause}, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *`,
      [id, ...values]
    );
    return result.rows[0];
  }

  static async delete(id) {
    await pool.query('DELETE FROM banners WHERE id = $1', [id]);
  }

  static async toggleActive(id) {
    const result = await pool.query(
      'UPDATE banners SET is_active = NOT is_active, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *',
      [id]
    );
    return result.rows[0];
  }

  static async reorder(items = []) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const item of items) {
        if (item.id && typeof item.sort_order === 'number') {
          await client.query('UPDATE banners SET sort_order = $1 WHERE id = $2', [
            item.sort_order,
            item.id,
          ]);
        }
      }
      await client.query('COMMIT');
      return true;
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }
}
