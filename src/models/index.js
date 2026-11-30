const crypto = require('crypto');
const mongoose = require('mongoose');

const newId = () => crypto.randomUUID();

const userSchema = new mongoose.Schema(
  {
    _id: { type: String, default: newId },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password_hash: { type: String, required: true },
    name: { type: String, default: '' },
    occupation: { type: String, default: null },
    language: { type: String, default: 'en' },
    spoken_language: { type: String, default: 'hinglish' },
    currency: { type: String, default: 'INR' },
    timezone: { type: String, default: 'Asia/Kolkata' },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    versionKey: false,
  }
);

const transactionSchema = new mongoose.Schema(
  {
    _id: { type: String, default: newId },
    user_id: { type: String, required: true, index: true },
    type: { type: String, enum: ['income', 'expense'], required: true, index: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR' },
    category: { type: String, default: null },
    source: { type: String, default: null },
    description: { type: String, default: null },
    status: { type: String, enum: ['confirmed', 'rejected'], default: 'confirmed' },
    occurred_at: { type: Date, required: true, index: true },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    versionKey: false,
  }
);

transactionSchema.index({ user_id: 1, occurred_at: -1 });

const voiceDraftSchema = new mongoose.Schema(
  {
    _id: { type: String, default: newId },
    user_id: { type: String, required: true, index: true },
    transcript: { type: String, required: true },
    extraction_json: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: false },
    versionKey: false,
  }
);

function toPublicUser(doc) {
  if (!doc) return null;
  return {
    id: doc._id,
    email: doc.email,
    name: doc.name,
    occupation: doc.occupation,
    language: doc.language,
    spoken_language: doc.spoken_language,
    currency: doc.currency,
    timezone: doc.timezone,
    created_at: doc.created_at,
  };
}

function toPublicTx(doc) {
  if (!doc) return null;
  return {
    id: doc._id,
    user_id: doc.user_id,
    type: doc.type,
    amount: Number(doc.amount),
    currency: doc.currency,
    category: doc.category,
    source: doc.source,
    description: doc.description,
    status: doc.status,
    occurred_at: doc.occurred_at,
    created_at: doc.created_at,
    updated_at: doc.updated_at,
  };
}

const User = mongoose.models.User || mongoose.model('User', userSchema);
const Transaction = mongoose.models.Transaction || mongoose.model('Transaction', transactionSchema);
const VoiceDraft = mongoose.models.VoiceDraft || mongoose.model('VoiceDraft', voiceDraftSchema);

module.exports = { User, Transaction, VoiceDraft, toPublicUser, toPublicTx };
