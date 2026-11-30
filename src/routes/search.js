const express = require('express');
const { authRequired } = require('../middleware/auth');
const { searchMemory } = require('../services/vector');
const { getTotals } = require('../services/finance');

const router = express.Router();

router.post('/query', authRequired, async (req, res) => {
  try {
    const question = (req.body?.question || '').trim();
    if (!question) {
      return res.status(400).json({ error: 'question required' });
    }

    const memories = await searchMemory(req.user.id, question, { limit: 8 });
    const lower = question.toLowerCase();

    let answer = null;
    let totals = null;

    if (/earn|income|kamaya|kamaye|revenue/i.test(lower)) {
      const period = /week|hafte/i.test(lower)
        ? 'week'
        : /month|mahine/i.test(lower)
          ? 'month'
          : 'day';
      const now = new Date();
      const start = new Date(now);
      if (period === 'week') start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
      if (period === 'month') start.setDate(1);
      start.setHours(0, 0, 0, 0);
      totals = await getTotals(req.user.id, {
        from: start.toISOString(),
        to: now.toISOString(),
      });
      answer = `From your saved records this ${period}, income is ₹${totals.income}, expenses are ₹${totals.expense}, remaining is ₹${totals.remaining}.`;
    } else if (/spend|expense|kharch/i.test(lower)) {
      totals = await getTotals(req.user.id, {});
      answer = `From your saved records, total expenses are ₹${totals.expense} and income is ₹${totals.income}.`;
    } else if (!memories.length) {
      answer = 'I could not find matching saved records for that question.';
    } else {
      answer = `Based on your saved records: ${memories
        .slice(0, 3)
        .map((m) => m.content)
        .join(' | ')}`;
    }

    return res.json({
      question,
      answer,
      totals,
      evidence: memories,
      note: 'Financial numbers come from MongoDB aggregates when applicable; memories come from LanceDB vector search.',
    });
  } catch (err) {
    console.error('search query', err);
    return res.status(500).json({ error: 'Search failed', detail: err.message });
  }
});

module.exports = router;
