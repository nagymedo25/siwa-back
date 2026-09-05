import pool from '../config/database.js';

// Table for dynamic tracking settings if needed
async function ensureTrackingSettingsTable() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS site_settings (
        key VARCHAR(100) PRIMARY KEY,
        value TEXT,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
  } catch (err) {
    console.error('ensureTrackingSettingsTable error:', err);
  }
}
ensureTrackingSettingsTable();

export const getTrackingSettings = async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT key, value FROM site_settings 
      WHERE key IN ('meta_pixel_id', 'meta_capi_token', 'tiktok_pixel_id', 'google_analytics_id', 'meta_test_code')
    `);

    const settings = {};
    result.rows.forEach(r => {
      settings[r.key] = r.value;
    });

    // Public view hides secret CAPI token if not admin
    if (req.user?.role !== 'admin') {
      delete settings.meta_capi_token;
    }

    res.json({ settings });
  } catch (error) {
    console.error('Get tracking settings error:', error);
    res.status(500).json({ error: 'Failed to fetch tracking settings' });
  }
};

export const updateTrackingSettings = async (req, res) => {
  try {
    const { meta_pixel_id, meta_capi_token, tiktok_pixel_id, google_analytics_id, meta_test_code } = req.body;
    const toUpdate = {
      meta_pixel_id,
      meta_capi_token,
      tiktok_pixel_id,
      google_analytics_id,
      meta_test_code
    };

    for (const [key, value] of Object.entries(toUpdate)) {
      if (value !== undefined) {
        await pool.query(`
          INSERT INTO site_settings (key, value, updated_at)
          VALUES ($1, $2, CURRENT_TIMESTAMP)
          ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = CURRENT_TIMESTAMP
        `, [key, value]);
      }
    }

    res.json({ message: 'Tracking settings updated successfully' });
  } catch (error) {
    console.error('Update tracking settings error:', error);
    res.status(500).json({ error: 'Failed to update tracking settings' });
  }
};

export const sendMetaCapiEvent = async (req, res) => {
  try {
    const { event_name, event_id, event_time, user_data, custom_data, event_source_url } = req.body;

    // Get CAPI settings from DB or env
    const settingsRes = await pool.query(`
      SELECT key, value FROM site_settings WHERE key IN ('meta_pixel_id', 'meta_capi_token', 'meta_test_code')
    `);
    const settingsMap = {};
    settingsRes.rows.forEach(r => { settingsMap[r.key] = r.value; });

    const pixelId = settingsMap.meta_pixel_id || process.env.META_PIXEL_ID;
    const capiToken = settingsMap.meta_capi_token || process.env.META_CAPI_ACCESS_TOKEN;
    const testCode = settingsMap.meta_test_code || process.env.META_TEST_EVENT_CODE;

    if (!pixelId || !capiToken) {
      // Not configured yet, return soft success so client continues normally
      return res.json({ status: 'skipped', reason: 'Meta CAPI credentials not configured yet' });
    }

    const payload = {
      data: [
        {
          event_name: event_name || 'Purchase',
          event_time: event_time || Math.floor(Date.now() / 1000),
          event_id: event_id || String(Date.now()),
          event_source_url: event_source_url || 'https://www.siwamagic.com',
          action_source: 'website',
          user_data: {
            client_ip_address: req.ip || req.headers['x-forwarded-for'] || '',
            client_user_agent: req.headers['user-agent'] || '',
            ...(user_data || {})
          },
          custom_data: custom_data || {}
        }
      ]
    };

    if (testCode) {
      payload.test_event_code = testCode;
    }

    const metaUrl = `https://graph.facebook.com/v19.0/${pixelId}/events?access_token=${capiToken}`;
    const fbRes = await fetch(metaUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const fbData = await fbRes.json();
    return res.json({ status: 'sent', fbData });
  } catch (error) {
    console.error('Meta CAPI error:', error);
    // Return 200 with error details so checkout is never blocked by tracking failure
    res.json({ status: 'failed', error: error.message });
  }
};
