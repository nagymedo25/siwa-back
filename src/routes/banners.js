import express from 'express';
import {
  getActiveBanners,
  getAllBanners,
  createBanner,
  updateBanner,
  deleteBanner,
  toggleBannerActive,
  reorderBanners,
} from '../controllers/bannerController.js';
import { authenticate } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/admin.js';

const router = express.Router();

// Public routes
router.get('/', getActiveBanners);

// Admin-protected routes
router.get('/all', authenticate, requireAdmin, getAllBanners);
router.post('/', authenticate, requireAdmin, createBanner);
router.put('/reorder', authenticate, requireAdmin, reorderBanners);
router.put('/:id', authenticate, requireAdmin, updateBanner);
router.put('/:id/toggle', authenticate, requireAdmin, toggleBannerActive);
router.delete('/:id', authenticate, requireAdmin, deleteBanner);

export default router;
