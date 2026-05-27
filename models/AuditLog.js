const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema({
  advisor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Advisor',
    required: true
  },
  client: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Client'
  },
  action: {
    type: String,
    enum: ['AI_CHAT', 'RECOMMENDATION_GENERATED', 'DOCUMENT_UPLOAD', 'RISK_OVERRIDE'],
    required: true
  },
  details: {
    prompt: String,
    aiResponse: String,
    flaggedKeywords: [String]
  },
  isFlagged: {
    type: Boolean,
    default: false
  },
  complianceScore: {
    type: Number,
    min: 0,
    max: 100,
    default: 100
  },
  status: {
    type: String,
    enum: ['SAFE', 'WARNING', 'RESTRICTED'],
    default: 'SAFE'
  }
}, { timestamps: true });

module.exports = mongoose.model('AuditLog', auditLogSchema);
