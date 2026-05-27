const axios = require('axios');

const provider = () => process.env.MARKET_DATA_PROVIDER || 'finnhub';

// Fetch current prices for multiple symbols
const fetchCurrentPrices = async (symbols) => {
  if (!symbols || symbols.length === 0) return {};

  if (provider() === 'finnhub') {
    return fetchFinnhubPrices(symbols);
  } else {
    return fetchAlphaVantagePrices(symbols);
  }
};

// Finnhub: free tier allows 60 API calls/min
const fetchFinnhubPrices = async (symbols) => {
  const apiKey = process.env.FINNHUB_API_KEY;
  if (!apiKey) {
    console.warn('FINNHUB_API_KEY not set, using mock prices');
    return getMockPrices(symbols);
  }

  const prices = {};
  const batchSize = 5; // Be rate-limit friendly

  for (let i = 0; i < symbols.length; i += batchSize) {
    const batch = symbols.slice(i, i + batchSize);
    const requests = batch.map(symbol =>
      axios.get(`https://finnhub.io/api/v1/quote?symbol=${symbol}&token=${apiKey}`)
        .then(r => ({ symbol, price: r.data.c || r.data.pc || 0 }))
        .catch(() => ({ symbol, price: 0 }))
    );

    const results = await Promise.allSettled(requests);
    results.forEach(r => {
      if (r.status === 'fulfilled' && r.value.price > 0) {
        prices[r.value.symbol] = r.value.price;
      }
    });

    // Small delay between batches
    if (i + batchSize < symbols.length) {
      await new Promise(r => setTimeout(r, 200));
    }
  }

  return prices;
};

// Alpha Vantage: free tier 25 calls/day — use sparingly
const fetchAlphaVantagePrices = async (symbols) => {
  const apiKey = process.env.ALPHA_VANTAGE_API_KEY;
  if (!apiKey) return getMockPrices(symbols);

  const prices = {};
  // Alpha Vantage batch quote (Global Quote endpoint)
  for (const symbol of symbols.slice(0, 5)) { // Strict limit for free tier
    try {
      const r = await axios.get(
        `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${symbol}&apikey=${apiKey}`
      );
      const quote = r.data['Global Quote'];
      if (quote) prices[symbol] = parseFloat(quote['05. price']) || 0;
    } catch (e) {
      prices[symbol] = 0;
    }
    await new Promise(r => setTimeout(r, 500));
  }

  return prices;
};

// Market overview for dashboard
const getMarketOverview = async () => {
  // Mock data — replace with real API when keys available
  const mockOverview = {
    indices: [
      { name: 'NIFTY 50', value: 22150.75, change: 123.45, changePercent: 0.56 },
      { name: 'SENSEX', value: 73120.40, change: 398.60, changePercent: 0.55 },
      { name: 'NIFTY Bank', value: 46890.25, change: -156.30, changePercent: -0.33 },
      { name: 'NIFTY IT', value: 35640.80, change: 289.70, changePercent: 0.82 }
    ],
    sentiment: 'Cautiously Bullish',
    topGainers: [
      { symbol: 'TATAMOTORS', name: 'Tata Motors', changePercent: 3.2 },
      { symbol: 'HDFCBANK', name: 'HDFC Bank', changePercent: 2.1 },
      { symbol: 'INFY', name: 'Infosys', changePercent: 1.8 }
    ],
    topLosers: [
      { symbol: 'WIPRO', name: 'Wipro', changePercent: -1.9 },
      { symbol: 'ITC', name: 'ITC', changePercent: -1.4 },
      { symbol: 'SUNPHARMA', name: 'Sun Pharma', changePercent: -1.1 }
    ],
    timestamp: new Date().toISOString()
  };

  // Try Finnhub for real indices if key available
  if (process.env.FINNHUB_API_KEY) {
    try {
      const niftyR = await axios.get(
        `https://finnhub.io/api/v1/quote?symbol=^NSEI&token=${process.env.FINNHUB_API_KEY}`
      );
      if (niftyR.data.c) {
        mockOverview.indices[0].value = niftyR.data.c;
        mockOverview.indices[0].change = niftyR.data.d || 0;
        mockOverview.indices[0].changePercent = niftyR.data.dp || 0;
      }
    } catch (e) { /* use mock */ }
  }

  return mockOverview;
};

// Mock prices for dev/testing (uses realistic Indian market values)
const getMockPrices = (symbols) => {
  const mockBase = {
    RELIANCE: 2890.50, TCS: 3645.20, INFY: 1456.80, HDFCBANK: 1678.90,
    ICICIBANK: 1023.45, SBIN: 789.30, WIPRO: 456.70, ITC: 432.10,
    TATAMOTORS: 912.60, SUNPHARMA: 1234.50, AAPL: 185.50, TSLA: 245.80,
    MSFT: 425.30, AMZN: 198.40, GOOGL: 175.20, NVDA: 875.60
  };

  const prices = {};
  symbols.forEach(s => {
    if (mockBase[s]) {
      // Add small random variation ±2%
      const base = mockBase[s];
      prices[s] = Math.round((base * (1 + (Math.random() - 0.5) * 0.04)) * 100) / 100;
    } else {
      prices[s] = Math.round((100 + Math.random() * 900) * 100) / 100;
    }
  });

  return prices;
};

// Get recent price history for charts (mock)
const getPriceHistory = async (symbol, days = 30) => {
  const history = [];
  let price = getMockPrices([symbol])[symbol] || 500;
  const now = new Date();

  for (let i = days; i >= 0; i--) {
    const date = new Date(now);
    date.setDate(date.getDate() - i);
    price = price * (1 + (Math.random() - 0.48) * 0.02);
    history.push({ date: date.toISOString().split('T')[0], price: Math.round(price * 100) / 100 });
  }

  return history;
};

module.exports = { fetchCurrentPrices, getMarketOverview, getPriceHistory, getMockPrices };
