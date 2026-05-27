const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const advisorSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true,
    maxlength: [100, 'Name cannot exceed 100 characters']
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/, 'Invalid email']
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [8, 'Password must be at least 8 characters'],
    select: false
  },
  firm: {
    type: String,
    trim: true
  },
  role: {
    type: String,
    enum: ['Advisor', 'Compliance Officer', 'Operations', 'Admin'],
    default: 'Advisor'
  },
  license: {
    type: String,
    trim: true
  },
  avatar: String,
  preferences: {
    theme: { type: String, enum: ['light', 'dark'], default: 'dark' },
    currency: { type: String, default: 'INR' },
    notifications: { type: Boolean, default: true }
  }
}, { timestamps: true });

// Hash password before save
advisorSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// Compare password
advisorSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('Advisor', advisorSchema);
