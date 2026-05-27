const Advisor = require('../models/Advisor');
const { generateToken } = require('../middleware/auth');

// POST /api/auth/register
exports.register = async (req, res) => {
  try {
    const { name, email, password, firm, license, role } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required.' });
    }

    const existing = await Advisor.findOne({ email });
    if (existing) {
      return res.status(409).json({ error: 'Email already registered.' });
    }

    const advisor = await Advisor.create({ name, email, password, firm, license, role: role || 'Advisor' });
    const token = generateToken(advisor._id);

    res.status(201).json({
      token,
      advisor: {
        id: advisor._id,
        name: advisor.name,
        email: advisor.email,
        firm: advisor.firm,
        role: advisor.role
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// POST /api/auth/login
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const advisor = await Advisor.findOne({ email }).select('+password');
    if (!advisor) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const isMatch = await advisor.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const token = generateToken(advisor._id);

    res.json({
      token,
      advisor: {
        id: advisor._id,
        name: advisor.name,
        email: advisor.email,
        firm: advisor.firm,
        role: advisor.role,
        preferences: advisor.preferences
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// GET /api/auth/me
exports.getMe = async (req, res) => {
  try {
    const advisor = await Advisor.findById(req.advisor.id);
    res.json(advisor);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// PUT /api/auth/profile
exports.updateProfile = async (req, res) => {
  try {
    const { name, firm, license, preferences } = req.body;
    const advisor = await Advisor.findByIdAndUpdate(
      req.advisor.id,
      { name, firm, license, preferences },
      { new: true, runValidators: true }
    );
    res.json(advisor);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
