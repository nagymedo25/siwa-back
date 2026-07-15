import { Order } from '../models/Order.js';
import { Notification } from '../models/Notification.js';
import { getOrderState, mapStateToInternal } from '../services/eplanService.js';

/**
 * Synchronizes a single order's status from E-Plan.
 * Used by both the manual endpoint and the background poller.
 *
 * @param {object} order - The order row (must have eplan_order_id)
 * @returns {Promise<{changed: boolean, internalStatus: string|null, eplanState: string}>}
 */
export const syncSingleOrder = async (order) => {
  const result = await getOrderState(order.eplan_order_id);
  if (!result) {
    return { changed: false, internalStatus: null, eplanState: null };
  }

  const internalStatus = mapStateToInternal(result.state);

  // No mappable terminal/transit state → nothing to update
  if (!internalStatus || order.status === internalStatus) {
    return { changed: false, internalStatus, eplanState: result.state };
  }

  await Order.updateStatus(order.id, internalStatus, null, {
    notes: `تحديث تلقائي من E-Plan: ${result.state}`,
  });

  // Notify the customer about the status change
  const statusText = {
    delivered: 'تم التسليم',
    shipped: 'تم الشحن',
    returned: 'مسترجع',
    cancelled: 'ملغي',
  }[internalStatus] || internalStatus;

  await Notification.create({
    user_id: order.user_id,
    type: 'order_update',
    title: 'تحديث حالة الشحنة',
    message: `تم تحديث حالة طلبك رقم ${order.id} إلى: ${statusText}. (E-Plan: ${result.state})`,
  });

  return { changed: true, internalStatus, eplanState: result.state };
};

/**
 * Manual "sync all" — admin triggers a refresh of all active E-Plan orders.
 */
export const syncAllOrders = async (req, res) => {
  try {
    const activeOrders = await Order.findActiveEplanOrders();
    const results = [];

    for (const order of activeOrders) {
      try {
        const r = await syncSingleOrder(order);
        results.push({
          order_id: order.id,
          eplan_order_id: order.eplan_order_id,
          ...r,
        });
      } catch (err) {
        results.push({
          order_id: order.id,
          eplan_order_id: order.eplan_order_id,
          changed: false,
          error: err.message,
        });
      }
    }

    res.json({
      message: `تمت مزامنة ${activeOrders.length} طلب`,
      checked: activeOrders.length,
      updated: results.filter((r) => r.changed).length,
      results,
    });
  } catch (error) {
    console.error('syncAllOrders error:', error);
    res.status(500).json({ error: 'Failed to sync orders' });
  }
};

/**
 * Manual "sync one" — admin refreshes a single order from E-Plan.
 * The :id here is OUR internal order id.
 */
export const syncOrder = async (req, res) => {
  try {
    const { id } = req.params;
    const order = await Order.findById(id);

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    if (!order.eplan_order_id) {
      return res.status(400).json({ error: 'هذا الطلب غير مربوط بـ E-Plan بعد' });
    }

    const result = await syncSingleOrder(order);

    // Re-fetch the updated order to return fresh data
    const updated = await Order.findById(id);
    res.json({
      message: result.changed ? 'تم تحديث حالة الطلب' : 'لا توجد تغييرات جديدة',
      ...result,
      order: updated,
    });
  } catch (error) {
    console.error('syncOrder error:', error);
    res.status(500).json({ error: 'Failed to sync order' });
  }
};
