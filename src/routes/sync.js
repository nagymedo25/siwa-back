import express from 'express';
import { syncAllOrders, syncOrder } from '../controllers/syncController.js';
import { authenticate } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/admin.js';

const router = express.Router();

// Manual E-Plan sync endpoints (admin only)
router.post('/eplan', authenticate, requireAdmin, syncAllOrders);
router.post('/eplan/:id', authenticate, requireAdmin, syncOrder);

export default router;
