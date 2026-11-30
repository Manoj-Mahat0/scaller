const { z } = require('zod');
const OpenAI = require('openai');

const EntrySchema = z.object({
  type: z.enum(['income', 'expense']),
  amount: z.number().positive().nullable(),
  currency: z.string().default('INR'),
  category: z.string().nullable(),
  source: z.string().nullable(),
  description: z.string().nullable(),
  occurred_at: z.string().nullable(),
});

const ExtractionSchema = z.object({
  entries: z.array(EntrySchema),
  needs_clarification: z.boolean(),
  clarification_question: z.string().nullable(),
  summary: z.string().nullable(),
});

function getClient() {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return null;
  return new OpenAI({ apiKey: key });
}

function demoExtract(transcript) {
  const lower = (transcript || '').toLowerCase();
  const amounts = [...(transcript || '').matchAll(/(\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
  const entries = [];

  if (/kamaye|earn|income|mila|salary|fare|trip/i.test(lower) && amounts[0]) {
    entries.push({
      type: 'income',
      amount: amounts[0],
      currency: 'INR',
      category: 'earnings',
      source: null,
      description: transcript,
      occurred_at: new Date().toISOString(),
    });
  }
  if (/kharch|expense|spent|petrol|fuel|kharcha/i.test(lower)) {
    const expenseAmount = amounts.length > 1 ? amounts[1] : amounts[0];
    if (expenseAmount) {
      entries.push({
        type: 'expense',
        amount: expenseAmount,
        currency: 'INR',
        category: /petrol|fuel/i.test(lower) ? 'fuel' : 'other',
        source: null,
        description: transcript,
        occurred_at: new Date().toISOString(),
      });
    }
  }

  if (!entries.length) {
    return {
      entries: [],
      needs_clarification: true,
      clarification_question: 'I heard your note, but I could not find a clear amount. How much should I record, and is it income or expense?',
      summary: null,
      provider: 'demo-fallback',
    };
  }

  const income = entries.filter((e) => e.type === 'income').reduce((s, e) => s + e.amount, 0);
  const expense = entries.filter((e) => e.type === 'expense').reduce((s, e) => s + e.amount, 0);
  return {
    entries,
    needs_clarification: false,
    clarification_question: null,
    summary: `Your recorded income is ₹${income} and your recorded expenses are ₹${expense}. Your remaining amount after recorded expenses is ₹${income - expense}. Should I save this?`,
    provider: 'demo-fallback',
  };
}

async function parse(transcript) {
  const client = getClient();
  if (!client) {
    return demoExtract(transcript);
  }

  const today = new Date().toISOString().slice(0, 10);
  const completion = await client.chat.completions.create({
    model: 'gpt-4o-mini',
    response_format: { type: 'json_object' },
    messages: [
      {
        role: 'system',
        content: `You extract financial records from Hindi/English/Hinglish speech transcripts for VEDA.
Return JSON with keys: entries (array), needs_clarification (boolean), clarification_question (string|null), summary (string|null).
Each entry: type (income|expense), amount (number|null), currency (default INR), category, source, description, occurred_at (ISO or null).
Rules:
- Never invent missing amounts. If ambiguous, set needs_clarification=true and ask one clear question.
- Do not calculate "final profit" for incomplete data; only summarize stated income/expense.
- Today is ${today}. Prefer INR.`,
      },
      { role: 'user', content: transcript },
    ],
    temperature: 0,
  });

  const raw = JSON.parse(completion.choices[0].message.content || '{}');
  const parsed = ExtractionSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      entries: [],
      needs_clarification: true,
      clarification_question: 'I could not understand the amounts clearly. Please confirm income and expense amounts.',
      summary: null,
      provider: 'openai-gpt-4o-mini',
      validation_error: parsed.error.message,
    };
  }

  const data = parsed.data;
  const validEntries = data.entries.filter((e) => e.amount != null && e.amount > 0);
  if (!validEntries.length && !data.needs_clarification) {
    data.needs_clarification = true;
    data.clarification_question =
      data.clarification_question ||
      'I could not find a clear amount. How much should I record, and is it income or expense?';
  }

  if (!data.summary && validEntries.length) {
    const income = validEntries.filter((e) => e.type === 'income').reduce((s, e) => s + e.amount, 0);
    const expense = validEntries.filter((e) => e.type === 'expense').reduce((s, e) => s + e.amount, 0);
    data.summary = `Your recorded income is ₹${income} and your recorded expenses are ₹${expense}. Your remaining amount after recorded expenses is ₹${income - expense}. Should I save this?`;
  }

  return { ...data, entries: validEntries, provider: 'openai-gpt-4o-mini' };
}

module.exports = { parse, ExtractionSchema };
