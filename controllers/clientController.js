const Client = require('../models/Client');

// GET /api/clients
exports.getClients = async (req, res) => {
  try {
    const { search, riskTolerance, status, page = 1, limit = 50 } = req.query;
    const query = { advisor: req.advisor.id };

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } }
      ];
    }
    if (riskTolerance) query.riskTolerance = riskTolerance;
    if (status) query.status = status;

    const clients = await Client.find(query)
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Client.countDocuments(query);

    res.json({ clients, total, pages: Math.ceil(total / limit) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// GET /api/clients/:id
exports.getClient = async (req, res) => {
  try {
    const client = await Client.findOne({ _id: req.params.id, advisor: req.advisor.id });
    if (!client) return res.status(404).json({ error: 'Client not found.' });
    res.json(client);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// POST /api/clients
exports.createClient = async (req, res) => {
  try {
    const clientData = { ...req.body, advisor: req.advisor.id };
    const client = await Client.create(clientData);
    res.status(201).json(client);
  } catch (error) {
    if (error.name === 'ValidationError') {
      return res.status(400).json({ error: Object.values(error.errors).map(e => e.message).join(', ') });
    }
    res.status(500).json({ error: error.message });
  }
};

// PUT /api/clients/:id
exports.updateClient = async (req, res) => {
  try {
    const client = await Client.findOneAndUpdate(
      { _id: req.params.id, advisor: req.advisor.id },
      req.body,
      { new: true, runValidators: true }
    );
    if (!client) return res.status(404).json({ error: 'Client not found.' });
    res.json(client);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// DELETE /api/clients/:id
exports.deleteClient = async (req, res) => {
  try {
    const client = await Client.findOneAndDelete({ _id: req.params.id, advisor: req.advisor.id });
    if (!client) return res.status(404).json({ error: 'Client not found.' });

    // Also delete their portfolio
    const Portfolio = require('../models/Portfolio');
    await Portfolio.deleteOne({ client: req.params.id });

    res.json({ message: 'Client and associated portfolio deleted.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// POST /api/clients/:id/risk-questionnaire
exports.submitRiskQuestionnaire = async (req, res) => {
  try {
    const { answers } = req.body;

    // Score calculation
    const scoreMap = {
      age_under35: 20, age_35to50: 15, age_51to60: 10, age_over60: 5,
      income_high: 20, income_medium: 15, income_low: 10,
      experience_expert: 20, experience_moderate: 15, experience_beginner: 10, experience_none: 5,
      loss_buy_more: 20, loss_hold: 15, loss_sell_some: 8, loss_sell_all: 0,
      duration_over10: 20, duration_5to10: 15, duration_2to5: 10, duration_under2: 5
    };

    let totalScore = 0;
    const scoredAnswers = answers.map(a => {
      const score = scoreMap[a.value] || 10;
      totalScore += score;
      return { question: a.question, answer: a.answer, score };
    });

    const maxScore = answers.length * 20;
    const normalizedScore = Math.round((totalScore / maxScore) * 100);

    let riskTolerance;
    if (normalizedScore >= 70) riskTolerance = 'high';
    else if (normalizedScore >= 40) riskTolerance = 'medium';
    else riskTolerance = 'low';

    const client = await Client.findOneAndUpdate(
      { _id: req.params.id, advisor: req.advisor.id },
      {
        riskTolerance,
        riskScore: normalizedScore,
        riskQuestionnaire: { answers: scoredAnswers, completedAt: new Date() }
      },
      { new: true }
    );

    if (!client) return res.status(404).json({ error: 'Client not found.' });
    res.json({ client, score: normalizedScore, riskTolerance });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
