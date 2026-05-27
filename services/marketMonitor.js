const Portfolio = require('../models/Portfolio');
const { Alert } = require('../models/AlertAndChat');
const { getMarketOverview, fetchCurrentPrices } = require('./marketService');
const { emitAlertToAdvisor } = require('./socketService');

// Threshold: alert when a stock drops more than this %
const DROP_THRESHOLD = -3.0;
const SURGE_THRESHOLD = 5.0;

// Cache of last known prices to detect changes
const priceCache = {};

const runMarketMonitor = async () => {
  try {
    const overview = await getMarketOverview();

    // Check index drops
    for (const index of overview.indices) {
      if (index.changePercent <= DROP_THRESHOLD) {
        // Find all portfolios containing this index exposure
        await createIndexAlert(index, 'market_drop');
      }
    }

    // Check individual stock portfolios
    const portfolios = await Portfolio.find({ 'holdings.0': { $exists: true } })
      .populate('client', 'name advisor')
      .populate('advisor', 'name');

    // Group portfolios by advisor
    const advisorPortfolios = {};
    portfolios.forEach(p => {
      const advId = p.advisor?._id?.toString() || p.advisor?.toString();
      if (!advisorPortfolios[advId]) advisorPortfolios[advId] = [];
      advisorPortfolios[advId].push(p);
    });

    // Fetch real price movements for monitoring (falls back to mock if no API key)
    const allSymbols = [...new Set(portfolios.flatMap(p => p.holdings.map(h => h.symbol)))];
    const currentPrices = await fetchCurrentPrices(allSymbols);

    // Detect significant moves
    const significantMoves = [];
    for (const [symbol, currentPrice] of Object.entries(currentPrices)) {
      if (priceCache[symbol]) {
        const change = ((currentPrice - priceCache[symbol]) / priceCache[symbol]) * 100;
        if (change <= DROP_THRESHOLD || change >= SURGE_THRESHOLD) {
          significantMoves.push({ symbol, currentPrice, change, previousPrice: priceCache[symbol] });
        }
      }
      priceCache[symbol] = currentPrice;
    }

    // For each significant move, find affected clients and create alerts
    for (const move of significantMoves) {
      for (const [advisorId, advPortfolios] of Object.entries(advisorPortfolios)) {
        const affectedClients = advPortfolios
          .filter(p => p.holdings.some(h => h.symbol === move.symbol))
          .map(p => p.client._id);

        if (affectedClients.length > 0) {
          const severity = Math.abs(move.change) > 8 ? 'critical' : Math.abs(move.change) > 5 ? 'high' : 'medium';
          const type = move.change < 0 ? 'market_drop' : 'market_surge';

          const existingAlert = await Alert.findOne({
            advisor: advisorId,
            symbol: move.symbol,
            type,
            createdAt: { $gt: new Date(Date.now() - 60 * 60 * 1000) } // Within 1 hour
          });

          if (!existingAlert) {
            const newAlert = await Alert.create({
              advisor: advisorId,
              type,
              severity,
              title: `${move.symbol} ${move.change > 0 ? 'surged' : 'dropped'} ${Math.abs(move.change).toFixed(1)}%`,
              message: `${move.symbol} moved ${move.change.toFixed(2)}% (₹${move.previousPrice.toFixed(2)} → ₹${move.currentPrice.toFixed(2)}). ${affectedClients.length} client portfolio(s) affected.`,
              affectedClients,
              symbol: move.symbol,
              changePercent: move.change
            });
            emitAlertToAdvisor(advisorId, newAlert);
          }
        }
      }
    }

    console.log(`Market monitor completed. ${significantMoves.length} significant moves detected.`);
  } catch (error) {
    console.error('Market monitor error:', error.message);
    throw error;
  }
};

const createIndexAlert = async (index, type) => {
  // For now just log — can extend to create index-level alerts per advisor
  console.log(`Index alert: ${index.name} ${index.changePercent}%`);
};

module.exports = { runMarketMonitor };
