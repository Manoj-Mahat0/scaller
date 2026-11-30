const { Transaction } = require('../models');

function buildMatch(userId, { from, to } = {}) {
  const match = { user_id: userId, status: 'confirmed' };
  if (from || to) {
    match.occurred_at = {};
    if (from) match.occurred_at.$gte = new Date(from);
    if (to) match.occurred_at.$lte = new Date(to);
  }
  return match;
}

async function getTotals(userId, { from, to } = {}) {
  const rows = await Transaction.aggregate([
    { $match: buildMatch(userId, { from, to }) },
    {
      $group: {
        _id: null,
        income: {
          $sum: { $cond: [{ $eq: ['$type', 'income'] }, '$amount', 0] },
        },
        expense: {
          $sum: { $cond: [{ $eq: ['$type', 'expense'] }, '$amount', 0] },
        },
      },
    },
  ]);

  const income = Number(rows[0]?.income) || 0;
  const expense = Number(rows[0]?.expense) || 0;
  return {
    income,
    expense,
    remaining: income - expense,
    currency: 'INR',
    from: from || null,
    to: to || null,
  };
}

async function getCategoryBreakdown(userId, { from, to } = {}) {
  const rows = await Transaction.aggregate([
    { $match: buildMatch(userId, { from, to }) },
    {
      $group: {
        _id: {
          type: '$type',
          category: { $ifNull: ['$category', 'uncategorized'] },
        },
        total: { $sum: '$amount' },
      },
    },
    { $sort: { total: -1 } },
  ]);

  return rows.map((r) => ({
    type: r._id.type,
    category: r._id.category,
    total: Number(r.total) || 0,
  }));
}

module.exports = { getTotals, getCategoryBreakdown };
