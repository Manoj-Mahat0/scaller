const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { VoiceDraft } = require('../models');
const { authRequired } = require('../middleware/auth');
const { transcribe } = require('../services/stt');
const { parse } = require('../services/extract');
const { upsertMemory } = require('../services/vector');

const router = express.Router();

// Vercel only allows writes under /tmp — never mkdir under /var/task
function getUploadDir() {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return path.join(os.tmpdir(), 'veda-uploads');
  }
  return path.resolve(process.env.UPLOAD_DIR || path.join(os.tmpdir(), 'veda-uploads'));
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

async function saveTempAudio(file) {
  const dir = getUploadDir();
  fs.mkdirSync(dir, { recursive: true });
  const ext = path.extname(file.originalname || '') || '.m4a';
  const filePath = path.join(dir, `audio_${Date.now()}${ext}`);
  await fs.promises.writeFile(filePath, file.buffer);
  return filePath;
}

router.post('/process', authRequired, upload.single('audio'), async (req, res) => {
  let filePath = null;
  try {
    let transcript = (req.body?.transcript || '').trim();
    let sttMeta = null;

    if (!transcript) {
      if (!req.file) {
        return res.status(400).json({ error: 'audio file or transcript required' });
      }
      filePath = await saveTempAudio(req.file);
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
