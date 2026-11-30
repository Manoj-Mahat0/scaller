const mongoose = require('mongoose');

async function connectDb() {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/veda';
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  return mongoose.connection;
}

async function migrate() {
  await connectDb();
  // Indexes are defined on schemas; ensure they exist.
  const { User, Transaction, VoiceDraft } = require('./models');
  await Promise.all([User.init(), Transaction.init(), VoiceDraft.init()]);
}

module.exports = { connectDb, migrate, mongoose };
