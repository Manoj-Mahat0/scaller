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
const port = Number(process.env.PORT || 3000);

fs.mkdirSync(path.resolve(process.env.UPLOAD_DIR || './uploads'), { recursive: true });
fs.mkdirSync(path.resolve(process.env.VECTOR_DB_PATH || './data/lancedb'), { recursive: true });

app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'veda-api',
    db: 'mongodb',
    vector: 'lancedb',
    tts: process.env.ELEVENLABS_API_KEY ? 'elevenlabs' : 'disabled',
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

async function start() {
  await migrate();
  app.listen(port, '0.0.0.0', () => {
    console.log(`VEDA API listening on http://0.0.0.0:${port}`);
    console.log('DB: MongoDB | Vector DB: LanceDB | TTS: ElevenLabs');
  });
}

start().catch((err) => {
  console.error('Failed to start', err);
  process.exit(1);
});
