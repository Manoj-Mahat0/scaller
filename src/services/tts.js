const DEFAULT_VOICE_ID = 'JBFqnCBsd6RMkjVDRZzb'; // George (premade)

let clientPromise;

async function getClient() {
  if (!process.env.ELEVENLABS_API_KEY) {
    return null;
  }
  if (!clientPromise) {
    clientPromise = (async () => {
      const { ElevenLabsClient } = await import('@elevenlabs/elevenlabs-js');
      return new ElevenLabsClient({ apiKey: process.env.ELEVENLABS_API_KEY });
    })();
  }
  return clientPromise;
}

/**
 * Convert text to speech (MP3 buffer). Used for VEDA confirmation replies.
 */
async function synthesize(text, { voiceId = DEFAULT_VOICE_ID, languageCode } = {}) {
  const client = await getClient();
  if (!client) {
    const err = new Error('ELEVENLABS_API_KEY not configured');
    err.code = 'TTS_UNAVAILABLE';
    throw err;
  }

  const trimmed = String(text || '').trim();
  if (!trimmed) {
    const err = new Error('text is required');
    err.code = 'BAD_REQUEST';
    throw err;
  }

  const audioStream = await client.textToSpeech.convert(voiceId, {
    text: trimmed,
    modelId: 'eleven_flash_v2_5', // low latency for confirmation replies
    outputFormat: 'mp3_44100_128',
    applyTextNormalization: 'on',
    ...(languageCode ? { languageCode } : {}),
  });

  const chunks = [];
  for await (const chunk of audioStream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

module.exports = { synthesize, DEFAULT_VOICE_ID };
