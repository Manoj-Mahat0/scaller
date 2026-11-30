const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { VoiceDraft } = require('../models');
const { authRequired } = require('../middleware/auth');
const { transcribe } = require('../services/stt');
const { parse } = require('../services/extract');
const { upsertMemory } = require('../services/vector');

const router = express.Router();

const uploadDir = path.resolve(process.env.UPLOAD_DIR || './uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const upload = multer({
  dest: uploadDir,
  limits: { fileSize: 25 * 1024 * 1024 },
});

router.post('/process', authRequired, upload.single('audio'), async (req, res) => {
  let filePath = req.file?.path;
  try {
    let transcript = (req.body?.transcript || '').trim();
    let sttMeta = null;

    if (!transcript) {
      if (!filePath) {
        return res.status(400).json({ error: 'audio file or transcript required' });
      }
      sttMeta = await transcribe(filePath);
      transcript = sttMeta.text;
    }

    if (!transcript) {
      return res.status(422).json({
        error: 'Could not transcribe audio',
        needs_clarification: true,
        clarification_question:
          'I could not hear that clearly. Please re-record or type the transcript.',
      });
    }

    const extraction = await parse(transcript);
    const draft = await VoiceDraft.create({
      user_id: req.user.id,
      transcript,
      extraction_json: extraction,
    });

    try {
      await upsertMemory({
        id: `voice-${draft._id}`,
        userId: req.user.id,
        sourceType: 'voice_draft',
        sourceId: draft._id,
        content: transcript,
      });
    } catch (err) {
      console.warn('voice vector index failed', err.message);
    }

    return res.json({
      draft_id: draft._id,
      transcript,
      stt: sttMeta,
      extraction,
      saved: false,
      note: 'Entries are not saved until confirmed via POST /api/transactions/confirm',
    });
  } catch (err) {
    console.error('voice process', err);
    return res.status(500).json({ error: 'Voice processing failed', detail: err.message });
  } finally {
    if (filePath) {
      fs.promises.unlink(filePath).catch(() => {});
    }
  }
});

router.post('/extract', authRequired, async (req, res) => {
  try {
    const transcript = (req.body?.transcript || '').trim();
    if (!transcript) {
      return res.status(400).json({ error: 'transcript required' });
    }
    const extraction = await parse(transcript);
    return res.json({ transcript, extraction, saved: false });
  } catch (err) {
    console.error('extract', err);
    return res.status(500).json({ error: 'Extraction failed' });
  }
});

module.exports = router;
