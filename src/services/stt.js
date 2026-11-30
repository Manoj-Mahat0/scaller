const fs = require('fs');
const OpenAI = require('openai');

function getClient() {
  const key = process.env.OPENAI_API_KEY;
  if (!key) {
    return null;
  }
  return new OpenAI({ apiKey: key });
}

/**
 * Provider-swappable speech-to-text.
 * Falls back to a demo transcript when OPENAI_API_KEY is missing.
 */
async function transcribe(filePath, { languageHint } = {}) {
  const client = getClient();
  if (!client) {
    return {
      text: 'Aaj 1800 rupaye kamaye, petrol pe 450 kharch kiye',
      provider: 'demo-fallback',
      note: 'OPENAI_API_KEY not set — using labelled sample transcript for hackathon demo',
    };
  }

  const file = fs.createReadStream(filePath);
  const result = await client.audio.transcriptions.create({
    file,
    model: 'whisper-1',
    // Leave language unset for Hindi/English/Hinglish code-switching
    prompt: languageHint || 'Hindi English Hinglish mixed speech about money work income expense',
  });

  return {
    text: (result.text || '').trim(),
    provider: 'openai-whisper-1',
  };
}

module.exports = { transcribe };
