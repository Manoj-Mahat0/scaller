const express = require('express');
const bcrypt = require('bcryptjs');
const { User, toPublicUser } = require('../models');
const { authRequired, signToken } = require('../middleware/auth');

const router = express.Router();

router.post('/register', async (req, res) => {
  try {
    const { email, password, name } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const normalized = String(email).toLowerCase().trim();
    const existing = await User.findOne({ email: normalized }).lean();
    if (existing) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    const password_hash = await bcrypt.hash(String(password), 10);
    const user = await User.create({
      email: normalized,
      password_hash,
      name: name || '',
    });

    const publicUser = toPublicUser(user);
    return res.status(201).json({ token: signToken(publicUser), user: publicUser });
  } catch (err) {
    console.error('register', err);
    return res.status(500).json({ error: 'Registration failed' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const user = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const ok = await bcrypt.compare(String(password), user.password_hash);
    if (!ok) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const publicUser = toPublicUser(user);
    return res.json({ token: signToken(publicUser), user: publicUser });
  } catch (err) {
    console.error('login', err);
    return res.status(500).json({ error: 'Login failed' });
  }
});

router.get('/me', authRequired, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    return res.json({ user: toPublicUser(user) });
  } catch (err) {
    console.error('me', err);
    return res.status(500).json({ error: 'Failed to load profile' });
  }
});

module.exports = router;
