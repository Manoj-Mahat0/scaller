const path = require('path');
const fs = require('fs');
const OpenAI = require('openai');

let lance;
let tablePromise;

function getClient() {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return null;
  return new OpenAI({ apiKey: key });
}

async function getTable() {
  if (tablePromise) return tablePromise;
  tablePromise = (async () => {
    if (!lance) {
      lance = await import('@lancedb/lancedb');
    }
    const dbPath = path.resolve(process.env.VECTOR_DB_PATH || './data/lancedb');
    fs.mkdirSync(dbPath, { recursive: true });
    const db = await lance.connect(dbPath);
    const names = await db.tableNames();
    if (names.includes('memories')) {
      return db.openTable('memories');
    }
    // Seed with a dummy row so schema exists; deleted immediately after create if needed
    return db.createTable('memories', [
      {
        id: 'bootstrap',
        user_id: 'bootstrap',
        source_type: 'system',
        source_id: 'bootstrap',
        content: 'bootstrap',
        vector: Array(1536).fill(0),
        created_at: new Date().toISOString(),
      },
    ]);
  })();
  return tablePromise;
}

async function embed(text) {
  const client = getClient();
  if (!client) {
    // Deterministic pseudo-embedding for offline/demo mode
    const vec = Array(1536).fill(0);
    const s = String(text || '');
    for (let i = 0; i < s.length; i += 1) {
      vec[i % 1536] += s.charCodeAt(i) / 255;
    }
    const norm = Math.sqrt(vec.reduce((a, b) => a + b * b, 0)) || 1;
    return vec.map((v) => v / norm);
  }

  const res = await client.embeddings.create({
    model: 'text-embedding-3-small',
    input: text,
  });
  return res.data[0].embedding;
}

async function upsertMemory({ id, userId, sourceType, sourceId, content }) {
  const table = await getTable();
  const vector = await embed(content);
  const row = {
    id,
    user_id: userId,
    source_type: sourceType,
    source_id: sourceId,
    content,
    vector,
    created_at: new Date().toISOString(),
  };

  try {
    await table.delete(`id = '${id.replace(/'/g, "''")}'`);
  } catch {
    // ignore if missing
  }
  await table.add([row]);
  return { id, indexed: true };
}

async function searchMemory(userId, query, { limit = 5 } = {}) {
  const table = await getTable();
  const vector = await embed(query);
  const results = await table.search(vector).limit(limit * 3).toArray();
  return results
    .filter((r) => r.user_id === userId && r.source_type !== 'system')
    .slice(0, limit)
    .map((r) => ({
      id: r.id,
      source_type: r.source_type,
      source_id: r.source_id,
      content: r.content,
      score: r._distance,
      created_at: r.created_at,
    }));
}

module.exports = { upsertMemory, searchMemory, embed };
