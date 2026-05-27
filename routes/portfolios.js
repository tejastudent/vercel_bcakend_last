// routes/portfolios.js
const express = require('express');
const router = express.Router();
const {
  getPortfolio, addHolding, updateHolding, removeHolding, refreshPrices
} = require('../controllers/portfolioController');
const { protect } = require('../middleware/auth');

router.use(protect);
router.get('/:clientId', getPortfolio);
router.post('/:clientId/holdings', addHolding);
router.put('/:clientId/holdings/:holdingId', updateHolding);
router.delete('/:clientId/holdings/:holdingId', removeHolding);
router.post('/:clientId/refresh', refreshPrices);

module.exports = router;
