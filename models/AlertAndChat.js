const mongoose = require('mongoose');

// Alert model
const alertSchema = new mongoose.Schema({
  advisor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Advisor',
    required: true,
    index: true
  },
  type: {
    type: String,
    enum: ['market_drop', 'market_surge', 'risk_breach', 'rebalance_needed', 'portfolio_alert', 'system'],
    required: true
  },
  severity: {
    type: String,
    enum: ['low', 'medium', 'high', 'critical'],
    default: 'medium'
  },
  title: { type: String, required: true },
  message: { type: String, required: true },
  affectedClients: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Client'
  }],
  symbol: String, // Stock/index related to alert
  changePercent: Number,
  isRead: { type: Boolean, default: false },
  isResolved: { type: Boolean, default: false }
}, { timestamps: true });

// Chat history model
const chatMessageSchema = new mongoose.Schema({
  role: { type: String, enum: ['user', 'assistant'], required: true },
  content: { type: String, required: true },
  timestamp: { type: Date, default: Date.now },
  contextSnapshot: {
    clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client' },
    clientName: String,
    marketContext: Object
  }
});

const chatHistorySchema = new mongoose.Schema({
  advisor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Advisor',
    required: true,
    index: true
  },
  sessionId: { type: String, required: true },
  title: { type: String, default: 'New Conversation' },
  messages: [chatMessageSchema],
  activeClient: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Client'
  }
}, { timestamps: true });

const Alert = mongoose.model('Alert', alertSchema);
const ChatHistory = mongoose.model('ChatHistory', chatHistorySchema);

module.exports = { Alert, ChatHistory };
