const express = require('express');
const { Transaction, toPublicTx } = require('../models');
const { authRequired } = require('../middleware/auth');
const { upsertMemory } = require('../services/vector');

const router = express.Router();

async function indexTransaction(tx) {
  const content = `${tx.type} ₹${tx.amount} ${tx.category || ''} ${tx.source || ''} ${tx.description || ''} on ${tx.occurred_at}`;
  try {
    await upsertMemory({
      id: `tx-${tx.id}`,
      userId: tx.user_id,
      sourceType: 'transaction',
      sourceId: tx.id,
      content,
    });
  } catch (err) {
    console.warn('vector index failed', err.message);
  }
}

router.get('/', authRequired, async (req, res) => {
  try {
    const { q, type, from, to } = req.query;
    const filter = { user_id: req.user.id, status: 'confirmed' };
    if (type) filter.type = type;
    if (from || to) {
      filter.occurred_at = {};
      if (from) filter.occurred_at.$gte = new Date(from);
      if (to) filter.occurred_at.$lte = new Date(to);
    }
    if (q) {
      filter.$or = [
        { description: { $regex: q, $options: 'i' } },
        { category: { $regex: q, $options: 'i' } },
        { source: { $regex: q, $options: 'i' } },
      ];
    }

    const rows = await Transaction.find(filter).sort({ occurred_at: -1, created_at: -1 }).limit(200);
    return res.json({ transactions: rows.map(toPublicTx) });
  } catch (err) {
    console.error('list tx', err);
    return res.status(500).json({ error: 'Failed to list transactions' });
  }
});

router.post('/', authRequired, async (req, res) => {
  try {
    const { type, amount, currency, category, source, description, occurred_at } = req.body || {};
    if (!['income', 'expense'].includes(type)) {
      return res.status(400).json({ error: 'type must be income or expense' });
    }
    const value = Number(amount);
    if (!value || value <= 0) {
      return res.status(400).json({ error: 'amount must be a positive number' });
    }

    const doc = await Transaction.create({
      user_id: req.user.id,
      type,
      amount: value,
      currency: currency || 'INR',
      category: category || null,
      source: source || null,
      description: description || null,
      status: 'confirmed',
      occurred_at: occurred_at ? new Date(occurred_at) : new Date(),
    });

    const tx = toPublicTx(doc);
    await indexTransaction(tx);
    return res.status(201).json({ transaction: tx });
  } catch (err) {
    console.error('create tx', err);
    return res.status(500).json({ error: 'Failed to create transaction' });
  }
});

router.post('/confirm', authRequired, async (req, res) => {
  try {
    const { entries } = req.body || {};
    if (!Array.isArray(entries) || !entries.length) {
      return res.status(400).json({ error: 'entries array required' });
    }

    const saved = [];
    for (const entry of entries) {
      if (!['income', 'expense'].includes(entry.type)) continue;
      const value = Number(entry.amount);
      if (!value || value <= 0) continue;

      const doc = await Transaction.create({
        user_id: req.user.id,
        type: entry.type,
        amount: value,
        currency: entry.currency || 'INR',
        category: entry.category || null,
        source: entry.source || null,
        description: entry.description || null,
        status: 'confirmed',
        occurred_at: entry.occurred_at ? new Date(entry.occurred_at) : new Date(),
      });
      const tx = toPublicTx(doc);
      await indexTransaction(tx);
      saved.push(tx);
    }

    if (!saved.length) {
      return res.status(400).json({ error: 'No valid entries to save' });
    }
    return res.status(201).json({ transactions: saved });
  } catch (err) {
    console.error('confirm tx', err);
    return res.status(500).json({ error: 'Failed to confirm transactions' });
  }
});

router.patch('/:id', authRequired, async (req, res) => {
  try {
    const doc = await Transaction.findOne({ _id: req.params.id, user_id: req.user.id });
    if (!doc) {
      return res.status(404).json({ error: 'Transaction not found' });
    }

    const {
      type = doc.type,
      amount = doc.amount,
      currency = doc.currency,
      category = doc.category,
      source = doc.source,
      description = doc.description,
      occurred_at = doc.occurred_at,
    } = req.body || {};

    const value = Number(amount);
    if (!value || value <= 0) {
      return res.status(400).json({ error: 'amount must be a positive number' });
    }

    doc.type = type;
    doc.amount = value;
    doc.currency = currency;
    doc.category = category;
    doc.source = source;
    doc.description = description;
    doc.occurred_at = new Date(occurred_at);
    await doc.save();

    const tx = toPublicTx(doc);
    await indexTransaction(tx);
    return res.json({ transaction: tx });
  } catch (err) {
    console.error('update tx', err);
    return res.status(500).json({ error: 'Failed to update transaction' });
  }
});

router.delete('/:id', authRequired, async (req, res) => {
  try {
    const result = await Transaction.deleteOne({ _id: req.params.id, user_id: req.user.id });
    if (result.deletedCount === 0) {
      return res.status(404).json({ error: 'Transaction not found' });
    }
    return res.json({ ok: true });
  } catch (err) {
    console.error('delete tx', err);
    return res.status(500).json({ error: 'Failed to delete transaction' });
  }
});

module.exports = router;
