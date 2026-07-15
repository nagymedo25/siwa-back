import axios from 'axios';
import dotenv from 'dotenv';

dotenv.config();

const LOGIN = process.env.EPLAN_LOGIN;
const PASSWORD = process.env.EPLAN_PASSWORD;
const DB = process.env.EPLAN_DB || 'e-plan';
const API_URL = process.env.EPLAN_API_URL || 'https://e-plan.olivery.io';
const ORDER_TYPE_ID = process.env.EPLAN_ORDER_TYPE_ID || '1';

const isConfigured = !!(LOGIN && PASSWORD);

/**
 * Normalizes Arabic text for loose area-name comparison.
 * Removes the harakat differences (أإآ→ا, ة→ه, ي→ى) so that
 * customer-entered governorate names match E-Plan's stored names.
 */
function normalizeArabic(text) {
  if (!text) return '';
  return text
    .replace(/[\u064B-\u0652]/g, '') // remove diacritics (tashkeel)
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Cache of E-Plan areas fetched once at startup so we can
 * validate / normalize the customer_area sent with each order.
 */
let areasCache = null;

async function loadAreas() {
  if (areasCache) return areasCache;
  try {
    const res = await axios.get(`${API_URL}/get_areas`, {
      headers: { 'Content-Type': 'application/json' },
      data: {
        jsonrpc: '2.0',
        params: { login: LOGIN, password: PASSWORD, db: DB },
      },
    });
    areasCache = (res.data?.result?.response || []).map((a) => ({
      id: a.id,
      name: a.name,
      norm: normalizeArabic(a.name),
    }));
    console.log(`✅ E-Plan: loaded ${areasCache.length} areas`);
    return areasCache;
  } catch (err) {
    console.error('E-Plan get_areas failed:', err.response?.data || err.message);
    areasCache = [];
    return areasCache;
  }
}

/**
 * Resolves the customer's city/governorate to a valid E-Plan area name.
 * Falls back to "جميع المحافظات" (all governorates) if no match.
 */
async function resolveAreaName(city) {
  const areas = await loadAreas();
  const normCity = normalizeArabic(city || '');

  // Exact normalized match first
  const exact = areas.find((a) => a.norm === normCity);
  if (exact) return exact.name;

  // Loose "contains" match
  const loose = areas.find(
    (a) => a.norm && (normCity.includes(a.norm) || a.norm.includes(normCity))
  );
  if (loose) return loose.name;

  // Default: "جميع المحافظات" exists in their list
  const fallback = areas.find((a) => a.norm === normalizeArabic('جميع المحافظات'));
  return fallback ? fallback.name : city || 'القاهرة';
}

function formatPhone(phone) {
  if (!phone) return '01000000000';
  let clean = String(phone).replace(/\D/g, '');
  // Convert 201xxxxxxxxx → 01xxxxxxxxx
  if (clean.startsWith('20') && clean.length === 12) {
    clean = '0' + clean.slice(2);
  }
  return clean.length >= 10 ? clean : '01000000000';
}

/**
 * Maps an E-Plan order state to our internal order status.
 * E-Plan states were fetched live from the /status endpoint.
 *
 * @param {string} state - E-Plan state name (e.g. "delivered", "in_progress")
 * @returns {string|null} internal status or null if no relevant change
 */
export function mapStateToInternal(state) {
  if (!state) return null;
  const s = state.toLowerCase();

  // Terminal success
  if (s === 'delivered' || s === 'delivered_partial' || s === 'completed' || s === 'money_received' || s === 'money_in') {
    return 'delivered';
  }
  // Terminal returns / cancellations
  if (s === 'returned' || s === 'returned_delivered' || s === 'completed_returned' ||
      s === 'branch_returned' || s === 'ready_for_return' || s === 'returned_in_progress' ||
      s === 'rejected' || s === 'rejected_partial') {
    return 'returned';
  }
  if (s === 'canceled' || s === 'deleted') {
    return 'cancelled';
  }
  // In transit
  if (s === 'picked_up' || s === 'in_progress' || s === 'in_branch' ||
      s === 'ready_for_dispatch' || s === 'to_branch' || s === 'picking_up') {
    return 'shipped';
  }
  // Still pre-dispatch — leave as processing
  return null;
}

/**
 * Creates a delivery order in E-Plan.
 *
 * @param {Object} order - The order row from DB (with .items attached).
 * @param {Object} shippingAddress - { name, phone, whatsapp, address, city }
 * @returns {Promise<{eplan_order_id: string, eplan_tracking_number: string, eplan_delivery_cost: number}>}
 */
export const createShipment = async (order, shippingAddress) => {
  // Simulation mode when credentials are missing
  if (!isConfigured) {
    console.warn('⚠️ EPLAN_LOGIN/PASSWORD not set. Simulating E-Plan order creation...');
    await new Promise((r) => setTimeout(r, 1000));
    return {
      eplan_order_id: `ep_mock_${Date.now()}`,
      eplan_tracking_number: `EP-${Math.floor(10000000 + Math.random() * 90000000)}`,
      eplan_delivery_cost: null,
    };
  }

  try {
    const areaName = await resolveAreaName(shippingAddress.city);

    // Build the product note with item details (mirrors the old ShipBlu notes)
    let productNote = '';
    if (order.items && order.items.length > 0) {
      order.items.forEach((item) => {
        productNote += `الكمية: ${item.quantity} - ${item.product_name || 'منتج'}\n`;
      });
    }
    if (order.notes) {
      productNote += `\nملاحظات العميل: ${order.notes}`;
    }
    productNote = productNote.trim() || 'طلب من متجر واحة سيوة';

    const customerName = shippingAddress.name || 'عميل واحة سيوة';
    const customerAddress = shippingAddress.address || 'العنوان غير محدد';

    // E-Plan requires reference_id to be numeric and between 2 and 20 digits.
    // Our order id is a UUID — strip non-digits and take the last 18 to stay unique
    // while respecting the length constraint.
    const digitsOnly = String(order.id).replace(/\D/g, '');
    const referenceId = (digitsOnly + Date.now().toString().slice(-6)).slice(-18);

    const payload = {
      jsonrpc: '2.0',
      params: {
        login: LOGIN,
        password: PASSWORD,
        db: DB,
        customer_address: customerAddress,
        customer_mobile: formatPhone(shippingAddress.whatsapp || shippingAddress.phone),
        customer_area: areaName,
        customer_name: customerName,
        reference_id: referenceId,
        cost: parseFloat(order.total_amount),
        order_type_id: ORDER_TYPE_ID,
        note: productNote,
        paid: false, // COD by default — cash collected on delivery
        delivery_fee_on_customer: false,
        delivery_fee_on_sender: false,
        product_note: productNote,
      },
    };

    const response = await axios.post(`${API_URL}/create_order`, payload, {
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });

    const result = response.data?.result;

    // E-Plan signals failure with { fail: true } even on HTTP 200
    if (!result || result.fail || result.success === false) {
      const msg = result?.message || result?.error || 'unknown error';
      throw new Error(msg);
    }

    return {
      eplan_order_id: String(result.id),
      eplan_tracking_number: String(result.Sequence || result.sequence || ''),
      eplan_delivery_cost: result['Delivery cost'] ?? result.delivery_cost ?? null,
    };
  } catch (error) {
    console.error('E-Plan create_order error:', error.response?.data || error.message);
    const detail =
      error.response?.data?.result?.message ||
      error.response?.data?.error?.message ||
      error.message;
    throw new Error('فشل في إنشاء بوليصة الشحن مع E-Plan: ' + detail);
  }
};

/**
 * Fetches the current state of an order from E-Plan.
 *
 * @param {string|number} eplanOrderId - E-Plan order id
 * @returns {Promise<{state: string, raw: object}|null>}
 */
export const getOrderState = async (eplanOrderId) => {
  if (!isConfigured) return null;

  try {
    // order_ids MUST be integers (tested: string ids cause AccessError)
    const response = await axios.get(`${API_URL}/order`, {
      headers: { 'Content-Type': 'application/json' },
      data: {
        jsonrpc: '2.0',
        params: {
          db: DB,
          login: LOGIN,
          password: PASSWORD,
          order_ids: [parseInt(eplanOrderId, 10)],
          context: { lang: 'ar_SY' },
        },
      },
    });

    const arr = response.data?.result?.response;
    if (!Array.isArray(arr) || arr.length === 0) return null;
    return { state: arr[0].state, raw: arr[0] };
  } catch (error) {
    console.error(
      `E-Plan getOrderState(${eplanOrderId}) error:`,
      error.response?.data?.error?.message || error.message
    );
    return null;
  }
};

/**
 * Cancels an order in E-Plan via the edit_order endpoint.
 * Sets the order state to "canceled" so E-Plan stops processing it.
 *
 * @param {string|number} eplanOrderId - E-Plan order id
 * @returns {Promise<boolean>} true if successful
 */
export const cancelOrder = async (eplanOrderId) => {
  if (!isConfigured) return true; // simulate success in dev

  try {
    const response = await axios.post(`${API_URL}/edit_order`, {
      jsonrpc: '2.0',
      params: {
        login: LOGIN,
        password: PASSWORD,
        db: DB,
        order_id: parseInt(eplanOrderId, 10), // MUST be integer
        vals: { state: 'canceled' },
      },
    }, {
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });

    const result = response.data?.result;
    if (!result || result.fail || result.success === false) {
      throw new Error(result?.message || 'فشل الإلغاء');
    }
    return true;
  } catch (error) {
    console.error(`E-Plan cancelOrder(${eplanOrderId}) error:`, error.response?.data || error.message);
    throw new Error('فشل في إلغاء الطلب من E-Plan: ' + (error.response?.data?.result?.message || error.message));
  }
};
