const { app, ensureReady } = require('./app');

const port = Number(process.env.PORT || 3000);

async function start() {
  await ensureReady();
  app.listen(port, '0.0.0.0', () => {
    console.log(`VEDA API listening on http://0.0.0.0:${port}`);
    console.log('DB: MongoDB | Vector DB: LanceDB | TTS: ElevenLabs');
  });
}

start().catch((err) => {
  console.error('Failed to start', err);
  process.exit(1);
});
