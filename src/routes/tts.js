const express = require('express');
const { authRequired } = require('../middleware/auth');
const { synthesize, DEFAULT_VOICE_ID } = require('../services/tts');

const router = express.Router();

router.post('/speak', authRequired, async (req, res) => {
  try {
    const text = (req.body?.text || '').trim();
    const voiceId = req.body?.voice_id || DEFAULT_VOICE_ID;
    const languageCode = req.body?.language_code || undefined;

    if (!text) {
      return res.status(400).json({ error: 'text is required' });
    }

    const audio = await synthesize(text, { voiceId, languageCode });
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Disposition', 'inline; filename="veda-speak.mp3"');
    res.setHeader('Cache-Control', 'no-store');
    return res.send(audio);
  } catch (err) {
    if (err.code === 'TTS_UNAVAILABLE') {
      return res.status(503).json({ error: 'ElevenLabs TTS not configured' });
    }
    if (err.code === 'BAD_REQUEST') {
      return res.status(400).json({ error: err.message });
    }
    console.error('tts speak', err);
    return res.status(500).json({ error: 'Speech synthesis failed', detail: err.message });
  }
});

module.exports = router;
