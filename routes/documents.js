const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { protect, authorizeRoles } = require('../middleware/auth');
const { processPDFAndStore, generateRagResponse } = require('../services/ragService');

// Multer setup
const uploadDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + '-' + file.originalname);
  }
});
const upload = multer({ storage: storage });

// POST /api/documents/upload (Only Compliance or Admin can upload research/guidelines)
router.post('/upload', protect, authorizeRoles('Compliance Officer', 'Admin', 'Operations'), upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const metadata = {
      filename: req.file.originalname,
      uploadedBy: req.advisor.id,
      uploadDate: new Date().toISOString()
    };

    const result = await processPDFAndStore(req.file.path, metadata);
    
    // Optionally remove the file after indexing to save space
    // fs.unlinkSync(req.file.path);

    res.json({ message: 'Document indexed successfully', chunks: result.chunks });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/documents/search (Conversational search)
router.post('/search', protect, async (req, res) => {
  try {
    const { query } = req.body;
    if (!query) return res.status(400).json({ error: 'Query is required' });

    const result = await generateRagResponse(query, req.advisor.id);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/documents/status
router.get('/status', protect, (req, res) => {
  const vectorStorePath = path.join(__dirname, '../vectorstore', 'faiss.index');
  if (fs.existsSync(vectorStorePath)) {
    const stats = fs.statSync(vectorStorePath);
    res.json({
      status: 'Ready',
      vectorDb: 'FAISS',
      indexSizeBytes: stats.size,
      lastUpdated: stats.mtime
    });
  } else {
    res.json({
      status: 'Empty',
      vectorDb: 'FAISS'
    });
  }
});

module.exports = router;
