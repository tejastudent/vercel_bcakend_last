const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const recommendationController = require('../controllers/recommendationController');

// GET /api/recommendations/:clientId
router.get('/:clientId', protect, recommendationController.generateRecommendations);

module.exports = router;
