const express = require('express');
const { authRequired } = require('../middleware/auth');
const { getTotals, getCategoryBreakdown } = require('../services/finance');

const router = express.Router();

function periodRange(period) {
  const now = new Date();
  const start = new Date(now);
  if (period === 'week') {
    const day = start.getDay();
    const diff = day === 0 ? 6 : day - 1;
    start.setDate(start.getDate() - diff);
  } else if (period === 'month') {
    start.setDate(1);
  } else if (period === 'year') {
    start.setMonth(0, 1);
  }
  start.setHours(0, 0, 0, 0);
  // Use ISO strings so MongoDB Date comparisons stay timezone-safe
  return {
    from: start.toISOString(),
    to: now.toISOString(),
  };
}

router.get('/summary', authRequired, async (req, res) => {
  try {
    const period = req.query.period || 'day';
    const range =
      req.query.from || req.query.to
        ? { from: req.query.from, to: req.query.to }
        : periodRange(period);

    const totals = await getTotals(req.user.id, range);
    const categories = await getCategoryBreakdown(req.user.id, range);
    return res.json({
      period,
      ...totals,
      categories,
      source: 'mongodb_aggregates',
    });
  } catch (err) {
    console.error('finance summary', err);
    return res.status(500).json({ error: 'Failed to compute finance summary' });
  }
});

module.exports = router;
