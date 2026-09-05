import express from 'express';
import { getTrackingSettings, updateTrackingSettings, sendMetaCapiEvent } from '../controllers/trackingController.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/admin.js';

const router = express.Router();

// Public: get tracking pixel IDs for frontend initialization
router.get('/settings', optionalAuth, getTrackingSettings);

// Admin only: update pixel IDs and secret CAPI access token
router.post('/settings', authenticate, requireAdmin, updateTrackingSettings);

// Send event to Meta Conversion API
router.post('/meta-capi', sendMetaCapiEvent);

export default router;
