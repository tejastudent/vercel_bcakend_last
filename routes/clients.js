const express = require('express');
const router = express.Router();
const {
  getClients, getClient, createClient, updateClient,
  deleteClient, submitRiskQuestionnaire
} = require('../controllers/clientController');
const { protect } = require('../middleware/auth');

router.use(protect);

router.get('/', getClients);
router.post('/', createClient);
router.get('/:id', getClient);
router.put('/:id', updateClient);
router.delete('/:id', deleteClient);
router.post('/:id/risk-questionnaire', submitRiskQuestionnaire);

module.exports = router;
