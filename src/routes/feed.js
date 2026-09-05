import express from 'express';
import { getFacebookCatalog, getGoogleCatalog, getJsonCatalog } from '../controllers/feedController.js';

const router = express.Router();

// Facebook / Meta Commerce Manager XML RSS Catalog Feed
router.get('/facebook-catalog.xml', getFacebookCatalog);

// Google Merchant Center Shopping XML Feed
router.get('/google-catalog.xml', getGoogleCatalog);

// JSON Catalog Feed for custom scrapers / integrations
router.get('/catalog.json', getJsonCatalog);

export default router;
