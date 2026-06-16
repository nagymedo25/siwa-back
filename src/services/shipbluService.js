import axios from 'axios';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const API_KEY = process.env.SHIPBLU_API_KEY;
const isProd = process.env.NODE_ENV === 'production';
const defaultUrl = isProd ? 'https://api.shipblu.com' : 'https://api.staging.shipblu.com';
const API_URL = process.env.SHIPBLU_API_URL || defaultUrl;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const zonesMap = JSON.parse(fs.readFileSync(path.join(__dirname, 'shipblu_zones.json'), 'utf8'));

function normalizeArabic(text) {
  if (!text) return '';
  return text
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ي/g, 'ى');
}

function formatPhone(phone) {
  if (!phone) return '01000000000';
  let clean = phone.replace(/\D/g, '');
  // Convert 201xxxxxxxxx to 01xxxxxxxxx
  if (clean.startsWith('20') && clean.length === 12) {
    clean = '0' + clean.slice(2);
  }
  return clean.length >= 10 ? clean : '01000000000';
}

function findZone(city) {
  const normalizedCity = normalizeArabic(city.trim());
  for (const item of zonesMap) {
    const govNorm = normalizeArabic(item.gov);
    const parts = govNorm.split('-').map(p => p.trim());
    if (parts.includes(normalizedCity)) {
      return item.zone;
    }
    const cityNorm = normalizeArabic(item.city);
    const cityParts = cityNorm.split('-').map(p => p.trim());
    if (cityParts.includes(normalizedCity)) {
      return item.zone;
    }
  }
  // Default to UNZONED (284) if not found
  return 284;
}

/**
 * Creates a new shipment in ShipBlu.
 * @param {Object} order - The order object from database.
 * @param {Object} shippingAddress - The shipping address object.
 * @returns {Promise<{shipment_id: string, tracking_number: string}>}
 */
export const createShipment = async (order, shippingAddress) => {
  if (!API_KEY) {
    console.warn("⚠️ SHIPBLU_API_KEY is not set. Simulating ShipBlu shipment creation...");
    // Simulate API delay
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    return {
      shipment_id: `sb_mock_${Date.now()}`,
      tracking_number: `SB-${Math.floor(10000000 + Math.random() * 90000000)}`
    };
  }

  try {
    const targetZone = findZone(shippingAddress.city || '');

    // ShipBlu official payload mapping matched with historical data
    let compiledNotes = `Total Items: ${order.items ? order.items.length : 0} \n`;
    if (order.items && order.items.length > 0) {
      order.items.forEach(item => {
        compiledNotes += `| QTY: ${item.quantity} - Title: ${item.product_name}\n`;
      });
    }
    if (order.notes) {
      compiledNotes += `\nملاحظات العميل: ${order.notes}`;
    }

    const payload = {
      customer: {
        full_name: shippingAddress.name || 'عميل الواحات',
        email: "customer@wahat-sewa.com",
        phone: formatPhone(shippingAddress.whatsapp || shippingAddress.phone),
        address: {
          line_1: shippingAddress.address || 'العنوان غير محدد',
          line_2: shippingAddress.city || 'Cairo',
          zone: targetZone
        }
      },
      packages: [
        {
          package_size: 1 // 1: Small, 2: Medium, 3: Large
        }
      ],
      cash_amount: parseFloat(order.total_amount),
      order_notes: compiledNotes,
      merchant_order_reference: `#${order.id}`,
      is_customer_allowed_to_open_packages: true // Replicated from real historical data
    };

    const response = await axios.post(`${API_URL}/api/v1/delivery-orders/`, payload, {
      headers: {
        'Authorization': `Api-Key ${API_KEY}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      }
    });

    return {
      shipment_id: response.data.id,
      tracking_number: response.data.tracking_number,
      awb_url: `https://app.shipblu.com/orders/delivery/${response.data.id}` // Link to the order in ShipBlu dashboard
    };
  } catch (error) {
    console.error("ShipBlu API Error:", error.response?.data || error.message);
    throw new Error("فشل في إنشاء بوليصة الشحن مع ShipBlu: " + (error.response?.data?.message || error.message));
  }
};
