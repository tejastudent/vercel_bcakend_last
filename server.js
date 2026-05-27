const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const cron = require('node-cron');
const morgan = require('morgan');
require('dotenv').config();

const logger = require('./utils/logger');
const { initSocket } = require('./services/socketService');

const authRoutes = require('./routes/auth');
const clientRoutes = require('./routes/clients');
const portfolioRoutes = require('./routes/portfolios');
const alertRoutes = require('./routes/alerts');
const chatRoutes = require('./routes/chat');
const marketRoutes = require('./routes/market');
const documentRoutes = require('./routes/documents');
const recommendationRoutes = require('./routes/recommendations');
const { runMarketMonitor } = require('./services/marketMonitor');

const app = express();
app.set('trust proxy', 1);

// Security middleware
app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true
}));

// Request logging
app.use(morgan('combined', { stream: { write: message => logger.info(message.trim()) } }));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100
});
app.use('/api/', limiter);

// AI chat rate limit (more restrictive)
const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  message: { error: 'Too many AI requests. Please wait a moment.' }
});
app.use('/api/chat', chatLimiter);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/clients', clientRoutes);
app.use('/api/portfolios', portfolioRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/market', marketRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/recommendations', recommendationRoutes);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// Error handler
app.use((err, req, res, next) => {
  logger.error(`${err.status || 500} - ${err.message} - ${req.originalUrl} - ${req.method} - ${req.ip}`);
  res.status(err.status || 500).json({
    error: err.message || 'Internal Server Error'
  });
});

// Database connection
mongoose.connect(process.env.MONGODB_URI)
  .then(() => {
    logger.info('✅ MongoDB connected');

    const PORT = process.env.PORT || 5000;
    // Attach socket.io
    const server = app.listen(PORT, () => {
      logger.info(`🚀 Advisor AI server running on port ${PORT}`);
    });
    
    initSocket(server);

    // Market monitoring cron job – runs every 5 minutes
    cron.schedule('*/5 * * * *', async () => {
      try {
        await runMarketMonitor();
      } catch (error) {
        logger.error(`Market monitor error: ${error.message}`);
      }
    });
  })
  .catch(err => {
    logger.error(`❌ MongoDB connection failed: ${err.message}`);
    process.exit(1);
  });

module.exports = app;
