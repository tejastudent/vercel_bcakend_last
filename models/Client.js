const mongoose = require('mongoose');

const clientSchema = new mongoose.Schema({
  advisor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Advisor',
    required: true,
    index: true
  },
  name: {
    type: String,
    required: [true, 'Client name is required'],
    trim: true
  },
  age: {
    type: Number,
    required: [true, 'Age is required'],
    min: [18, 'Client must be at least 18'],
    max: [100, 'Invalid age']
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    lowercase: true,
    trim: true
  },
  phone: {
    type: String,
    trim: true
  },
  income: {
    type: Number, // Annual income in base currency
    required: [true, 'Income is required'],
    min: 0
  },
  investmentGoal: {
    type: String,
    enum: ['wealth_building', 'retirement', 'education', 'tax_saving', 'emergency_fund', 'home_purchase', 'other'],
    required: true
  },
  investmentDuration: {
    type: Number, // In years
    required: true,
    min: 1
  },
  riskTolerance: {
    type: String,
    enum: ['low', 'medium', 'high'],
    default: 'medium'
  },
  riskScore: {
    type: Number,
    min: 0,
    max: 100
  },
  riskQuestionnaire: {
    answers: [{ question: String, answer: String, score: Number }],
    completedAt: Date
  },
  notes: String,
  status: {
    type: String,
    enum: ['active', 'inactive', 'prospect'],
    default: 'active'
  }
}, { timestamps: true });

// Virtual for initials
clientSchema.virtual('initials').get(function() {
  return this.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
});

clientSchema.set('toJSON', { virtuals: true });

module.exports = mongoose.model('Client', clientSchema);
