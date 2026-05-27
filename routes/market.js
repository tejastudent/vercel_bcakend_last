const express = require('express');
const router = express.Router();
const { getMarketOverview, getPriceHistory } = require('../services/marketService');
const { runMarketMonitor } = require('../services/marketMonitor');
const { protect } = require('../middleware/auth');

router.use(protect);

router.get('/overview', async (req, res) => {
  try {
    const data = await getMarketOverview();
    res.json(data);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/history/:symbol', async (req, res) => {
  try {
    const days = parseInt(req.query.days) || 30;
    const data = await getPriceHistory(req.params.symbol, days);
    res.json(data);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/trigger-monitor', async (req, res) => {
  try {
    await runMarketMonitor();
    res.json({ message: 'Market monitor triggered successfully.' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
