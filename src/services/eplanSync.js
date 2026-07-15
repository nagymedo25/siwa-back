import dotenv from 'dotenv';
import { Order } from '../models/Order.js';
import { syncSingleOrder } from '../controllers/syncController.js';
import { getOrderState } from './eplanService.js';

dotenv.config();

const isConfigured = !!(process.env.EPLAN_LOGIN && process.env.EPLAN_PASSWORD);
const INTERVAL_MS = Number(process.env.EPLAN_SYNC_INTERVAL_MS || 15 * 60 * 1000); // default 15 min

let timer = null;
let running = false;

/**
 * One polling pass: pull the latest state for all active E-Plan orders.
 * Runs serially to avoid hammering the E-Plan API.
 */
async function pollOnce() {
  if (running) return;
  running = true;
  try {
    const activeOrders = await Order.findActiveEplanOrders();
    if (activeOrders.length === 0) return;

    console.log(`🔄 E-Plan sync: checking ${activeOrders.length} active order(s)...`);
    let updated = 0;

    for (const order of activeOrders) {
      try {
        const result = await syncSingleOrder(order);
        if (result.changed) updated++;
      } catch (err) {
        console.error(`E-Plan sync error for order ${order.id}:`, err.message);
      }
      // Small delay between calls to be gentle on the API
      await new Promise((r) => setTimeout(r, 400));
    }

    console.log(`✅ E-Plan sync done: ${updated} of ${activeOrders.length} order(s) updated.`);
  } catch (err) {
    console.error('E-Plan poller error:', err.message);
  } finally {
    running = false;
  }
}

/**
 * Starts the background poller. Safe to call once at server startup.
 */
export function startEplanSync() {
  if (!isConfigured) {
    console.warn('⚠️ E-Plan poller disabled: EPLAN_LOGIN/EPLAN_PASSWORD not set.');
    return;
  }
  if (timer) return; // already started

  // Warm up the areas cache so the first order creation isn't slow
  getOrderState('__warmup__').catch(() => {});

  console.log(`🕒 E-Plan poller started (every ${Math.round(INTERVAL_MS / 1000)}s).`);

  // First pass shortly after startup, then on the interval
  setTimeout(pollOnce, 30 * 1000);
  timer = setInterval(pollOnce, INTERVAL_MS);
}

/**
 * Stops the background poller (used in tests / graceful shutdown).
 */
export function stopEplanSync() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
