import express from 'express';

const router = express.Router();

// E-Plan does not push webhooks to merchants (unlike ShipBlu).
// Order statuses are instead pulled via the /api/sync routes and the
// background poller (see services/eplanSync.js). This router is kept
// only to avoid breaking any existing references.
router.post('/shipblu', (req, res) => {
  res.status(410).json({ error: 'Webhooks are no longer used. E-Plan is polled instead.' });
});

export default router;
