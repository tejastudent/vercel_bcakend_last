const mongoose = require('mongoose');

const holdingSchema = new mongoose.Schema({
  symbol: { type: String, required: true, uppercase: true },
  name: { type: String, required: true },
  sector: String,
  quantity: { type: Number, required: true, min: 0 },
  purchasePrice: { type: Number, required: true, min: 0 },
  currentPrice: { type: Number, default: 0 },
  purchaseDate: { type: Date, default: Date.now },
  exchange: { type: String, default: 'NSE' }
}, { _id: true });

// Virtual fields on holding
holdingSchema.virtual('currentValue').get(function() {
  return this.quantity * this.currentPrice;
});
holdingSchema.virtual('investedValue').get(function() {
  return this.quantity * this.purchasePrice;
});
holdingSchema.virtual('profitLoss').get(function() {
  return this.currentValue - this.investedValue;
});
holdingSchema.virtual('profitLossPct').get(function() {
  if (this.investedValue === 0) return 0;
  return ((this.profitLoss / this.investedValue) * 100).toFixed(2);
});
holdingSchema.set('toJSON', { virtuals: true });

const portfolioSchema = new mongoose.Schema({
  client: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Client',
    required: true,
    unique: true
  },
  advisor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Advisor',
    required: true
  },
  holdings: [holdingSchema],
  lastUpdated: { type: Date, default: Date.now },
  benchmarkIndex: { type: String, default: 'NIFTY50' }
}, { timestamps: true });

// Computed portfolio totals
portfolioSchema.virtual('totalInvested').get(function() {
  return this.holdings.reduce((sum, h) => sum + h.quantity * h.purchasePrice, 0);
});
portfolioSchema.virtual('totalCurrentValue').get(function() {
  return this.holdings.reduce((sum, h) => sum + h.quantity * h.currentPrice, 0);
});
portfolioSchema.virtual('totalProfitLoss').get(function() {
  return this.totalCurrentValue - this.totalInvested;
});
portfolioSchema.set('toJSON', { virtuals: true });

module.exports = mongoose.model('Portfolio', portfolioSchema);
