// routes/chat.js
const express = require('express');
const router = express.Router();
const { sendMessage, getSessions, getSession, deleteSession } = require('../controllers/chatController');
const { protect } = require('../middleware/auth');

router.use(protect);
router.post('/message', sendMessage);
router.get('/sessions', getSessions);
router.get('/sessions/:sessionId', getSession);
router.delete('/sessions/:sessionId', deleteSession);

module.exports = router;
