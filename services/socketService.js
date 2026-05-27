const socketIo = require('socket.io');
const jwt = require('jsonwebtoken');
const logger = require('../utils/logger');

let io;

const initSocket = (server) => {
  io = socketIo(server, {
    cors: {
      origin: process.env.FRONTEND_URL || 'http://localhost:3000',
      credentials: true
    }
  });

  // Authentication middleware for sockets
  io.use((socket, next) => {
    const token = socket.handshake.auth.token || socket.handshake.headers['authorization']?.split(' ')[1];
    if (!token) {
      return next(new Error('Authentication error: Token missing'));
    }
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.advisorId = decoded.id;
      next();
    } catch (err) {
      return next(new Error('Authentication error: Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    logger.info(`🔌 Socket connected: Advisor ID ${socket.advisorId} (Socket ID: ${socket.id})`);
    
    // Join a room specific to this advisor
    socket.join(`advisor_${socket.advisorId}`);

    socket.on('disconnect', () => {
      logger.info(`🔌 Socket disconnected: Advisor ID ${socket.advisorId}`);
    });
  });

  return io;
};

const getIo = () => {
  if (!io) {
    throw new Error('Socket.io not initialized!');
  }
  return io;
};

// Emit an alert to a specific advisor
const emitAlertToAdvisor = (advisorId, alertData) => {
  if (io) {
    io.to(`advisor_${advisorId}`).emit('new_alert', alertData);
    logger.info(`📡 Emitted alert to advisor_${advisorId}: ${alertData.title}`);
  }
};

module.exports = { initSocket, getIo, emitAlertToAdvisor };
