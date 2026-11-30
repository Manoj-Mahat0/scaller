const express = require('express');
const { User, toPublicUser } = require('../models');
const { authRequired } = require('../middleware/auth');

const router = express.Router();

const OCCUPATIONS = [
  'auto_taxi_driver',
  'street_vendor',
  'construction_worker',
  'freelancer',
  'contractor',
  'general',
];

router.get('/occupations', (_req, res) => {
  res.json({
    occupations: [
      { id: 'auto_taxi_driver', label: 'Auto / Taxi Driver' },
      { id: 'street_vendor', label: 'Street Vendor' },
      { id: 'construction_worker', label: 'Construction Worker' },
      { id: 'freelancer', label: 'Freelancer' },
      { id: 'contractor', label: 'Contractor' },
      { id: 'general', label: 'General' },
    ],
  });
});

router.patch('/', authRequired, async (req, res) => {
  try {
    const { name, occupation, language, spoken_language, currency, timezone } = req.body || {};
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (name !== undefined) user.name = String(name);
    if (occupation !== undefined) {
      const value = String(occupation).trim();
      user.occupation = value || null;
    }
    if (language) user.language = language;
    if (spoken_language) user.spoken_language = spoken_language;
    if (currency) user.currency = currency;
    if (timezone) user.timezone = timezone;

    await user.save();
    return res.json({
      user: toPublicUser(user),
      known_occupations: OCCUPATIONS,
    });
  } catch (err) {
    console.error('profile update', err);
    return res.status(500).json({ error: 'Failed to update profile' });
  }
});

module.exports = router;
