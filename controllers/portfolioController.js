const Portfolio = require('../models/Portfolio');
const Client = require('../models/Client');
const { fetchCurrentPrices } = require('../services/marketService');

// GET /api/portfolios/:clientId
exports.getPortfolio = async (req, res) => {
  try {
    let portfolio = await Portfolio.findOne({
      client: req.params.clientId,
      advisor: req.advisor.id
    });

    if (!portfolio) {
      // Auto-create empty portfolio
      const client = await Client.findOne({ _id: req.params.clientId, advisor: req.advisor.id });
      if (!client) return res.status(404).json({ error: 'Client not found.' });

      portfolio = await Portfolio.create({
        client: req.params.clientId,
        advisor: req.advisor.id,
        holdings: []
      });
    }

    // Refresh prices if holdings exist
    if (portfolio.holdings.length > 0) {
      const symbols = portfolio.holdings.map(h => h.symbol);
      try {
        const prices = await fetchCurrentPrices(symbols);
        portfolio.holdings.forEach(holding => {
          if (prices[holding.symbol]) {
            holding.currentPrice = prices[holding.symbol];
          }
        });
        portfolio.lastUpdated = new Date();
        await portfolio.save();
      } catch (priceError) {
        console.warn('Price fetch failed, using stored prices:', priceError.message);
      }
    }

    res.json(portfolio);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// POST /api/portfolios/:clientId/holdings
exports.addHolding = async (req, res) => {
  try {
    const { symbol, name, quantity, purchasePrice, sector, exchange, purchaseDate } = req.body;

    let portfolio = await Portfolio.findOne({
      client: req.params.clientId,
      advisor: req.advisor.id
    });

    if (!portfolio) {
      portfolio = new Portfolio({
        client: req.params.clientId,
        advisor: req.advisor.id,
        holdings: []
      });
    }

    // Check if symbol already exists → update quantity
    const existingIdx = portfolio.holdings.findIndex(h => h.symbol === symbol.toUpperCase());
    if (existingIdx > -1) {
      const existing = portfolio.holdings[existingIdx];
      const totalQty = existing.quantity + quantity;
      const avgPrice = ((existing.quantity * existing.purchasePrice) + (quantity * purchasePrice)) / totalQty;
      portfolio.holdings[existingIdx].quantity = totalQty;
      portfolio.holdings[existingIdx].purchasePrice = Math.round(avgPrice * 100) / 100;
    } else {
      portfolio.holdings.push({
        symbol: symbol.toUpperCase(),
        name, quantity, purchasePrice,
        currentPrice: purchasePrice, // Initial price estimate
        sector: sector || 'Unknown',
        exchange: exchange || 'NSE',
        purchaseDate: purchaseDate || new Date()
      });
    }

    portfolio.lastUpdated = new Date();
    await portfolio.save();
    res.status(201).json(portfolio);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// PUT /api/portfolios/:clientId/holdings/:holdingId
exports.updateHolding = async (req, res) => {
  try {
    const portfolio = await Portfolio.findOne({
      client: req.params.clientId,
      advisor: req.advisor.id
    });
    if (!portfolio) return res.status(404).json({ error: 'Portfolio not found.' });

    const holding = portfolio.holdings.id(req.params.holdingId);
    if (!holding) return res.status(404).json({ error: 'Holding not found.' });

    Object.assign(holding, req.body);
    portfolio.lastUpdated = new Date();
    await portfolio.save();
    res.json(portfolio);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// DELETE /api/portfolios/:clientId/holdings/:holdingId
exports.removeHolding = async (req, res) => {
  try {
    const portfolio = await Portfolio.findOne({
      client: req.params.clientId,
      advisor: req.advisor.id
    });
    if (!portfolio) return res.status(404).json({ error: 'Portfolio not found.' });

    portfolio.holdings.pull({ _id: req.params.holdingId });
    portfolio.lastUpdated = new Date();
    await portfolio.save();
    res.json(portfolio);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// POST /api/portfolios/:clientId/refresh
exports.refreshPrices = async (req, res) => {
  try {
    const portfolio = await Portfolio.findOne({
      client: req.params.clientId,
      advisor: req.advisor.id
    });
    if (!portfolio) return res.status(404).json({ error: 'Portfolio not found.' });

    if (portfolio.holdings.length > 0) {
      const symbols = portfolio.holdings.map(h => h.symbol);
      const prices = await fetchCurrentPrices(symbols);

      portfolio.holdings.forEach(holding => {
        if (prices[holding.symbol]) holding.currentPrice = prices[holding.symbol];
      });
      portfolio.lastUpdated = new Date();
      await portfolio.save();
    }

    res.json(portfolio);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
