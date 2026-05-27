const jwt = require('jsonwebtoken');
const Advisor = require('../models/Advisor');

const protect = async (req, res, next) => {
  try {
    let token;
    if (req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      return res.status(401).json({ error: 'Not authorized. Token missing.' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const advisor = await Advisor.findById(decoded.id).select('-password');

    if (!advisor) {
      return res.status(401).json({ error: 'Advisor not found.' });
    }

    req.advisor = advisor;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired. Please login again.' });
    }
    return res.status(401).json({ error: 'Invalid token.' });
  }
};

const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE || '7d'
  });
};

const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!req.advisor || !roles.includes(req.advisor.role)) {
      return res.status(403).json({ error: `Role (${req.advisor?.role}) is not authorized to access this route.` });
    }
    next();
  };
};

module.exports = { protect, generateToken, authorizeRoles };
