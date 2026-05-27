const express = require('express');
const router = express.Router();
const { Alert } = require('../models/AlertAndChat');
const { protect } = require('../middleware/auth');

router.use(protect);

// GET all alerts
router.get('/', async (req, res) => {
  try {
    const { unread, severity, limit = 50 } = req.query;
    const query = { advisor: req.advisor.id };
    if (unread === 'true') query.isRead = false;
    if (severity) query.severity = severity;

    const alerts = await Alert.find(query)
      .populate('affectedClients', 'name')
      .sort({ createdAt: -1 })
      .limit(Number(limit));

    const unreadCount = await Alert.countDocuments({ advisor: req.advisor.id, isRead: false });
    res.json({ alerts, unreadCount });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// PATCH mark as read
router.patch('/:id/read', async (req, res) => {
  try {
    const alert = await Alert.findOneAndUpdate(
      { _id: req.params.id, advisor: req.advisor.id },
      { isRead: true },
      { new: true }
    );
    res.json(alert);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// PATCH mark all as read
router.patch('/read-all', async (req, res) => {
  try {
    await Alert.updateMany({ advisor: req.advisor.id, isRead: false }, { isRead: true });
    res.json({ message: 'All alerts marked as read.' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// DELETE alert
router.delete('/:id', async (req, res) => {
  try {
    await Alert.findOneAndDelete({ _id: req.params.id, advisor: req.advisor.id });
    res.json({ message: 'Alert deleted.' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
