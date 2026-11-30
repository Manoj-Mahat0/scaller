require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { migrate } = require('./db');

const authRoutes = require('./routes/auth');
const profileRoutes = require('./routes/profile');
const transactionRoutes = require('./routes/transactions');
const financeRoutes = require('./routes/finance');
const voiceRoutes = require('./routes/voice');
const searchRoutes = require('./routes/search');
const ttsRoutes = require('./routes/tts');

const app = express();

const isVercel = Boolean(process.env.VERCEL);
const uploadDir = process.env.UPLOAD_DIR || (isVercel ? '/tmp/uploads' : './uploads');
const vectorDir = process.env.VECTOR_DB_PATH || (isVercel ? '/tmp/lancedb' : './data/lancedb');

process.env.UPLOAD_DIR = uploadDir;
process.env.VECTOR_DB_PATH = vectorDir;

try {
  fs.mkdirSync(path.resolve(uploadDir), { recursive: true });
  fs.mkdirSync(path.resolve(vectorDir), { recursive: true });
} catch (err) {
  console.warn('mkdir warning', err.message);
}

app.use(cors());
app.use(express.json({ limit: '2mb' }));

let ready;
async function ensureReady() {
  if (!ready) {
    ready = migrate().catch((err) => {
      ready = null;
      throw err;
    });
  }
  return ready;
}

app.use(async (req, res, next) => {
  try {
    await ensureReady();
    next();
  } catch (err) {
    console.error('db init', err);
    res.status(503).json({ error: 'Database unavailable', detail: err.message });
  }
});

app.get('/', (_req, res) => {
  res.json({
    service: 'veda-api',
    ok: true,
    docs: '/health',
  });
});

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'veda-api',
    db: 'mongodb',
    vector: 'lancedb',
    tts: process.env.ELEVENLABS_API_KEY ? 'elevenlabs' : 'disabled',
    runtime: isVercel ? 'vercel' : 'node',
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/finance', financeRoutes);
app.use('/api/voice', voiceRoutes);
app.use('/api/tts', ttsRoutes);
app.use('/api/search', searchRoutes);

app.use((err, _req, res, _next) => {
  console.error('unhandled', err);
  res.status(500).json({ error: 'Internal server error' });
});

module.exports = { app, ensureReady };
