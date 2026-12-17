/**
 * npm run seed:pulse -w @lab6/api
 * Loads the synthetic demo dossiers and reel into the database at MONGODB_URI.
 * Existing documents with the same ids are left untouched, so it is safe to repeat.
 */
import mongoose from 'mongoose';
import { loadEnv } from '../config.js';
import { DossierModel, preparePulseIndexes } from './model.js';
import { ReelModel } from './reels.js';
import { SEED_DOSSIERS, SEED_REELS } from './seed.js';

const { MONGODB_URI } = loadEnv();
if (!MONGODB_URI) {
  console.error('Set MONGODB_URI in apps/api/.env first.');
  process.exit(1);
}
await mongoose.connect(MONGODB_URI);
try {
  await preparePulseIndexes();
  let added = 0;
  for (const { _id, ...doc } of SEED_DOSSIERS) {
    const res = await DossierModel.updateOne({ _id }, { $setOnInsert: doc }, { upsert: true, timestamps: false });
    added += res.upsertedCount;
  }
  for (const { _id, ...doc } of SEED_REELS) {
    const res = await ReelModel.updateOne({ _id }, { $setOnInsert: doc }, { upsert: true, timestamps: false });
    added += res.upsertedCount;
  }
  console.log(`Added ${added} of ${SEED_DOSSIERS.length + SEED_REELS.length} demo documents.`);
} finally {
  await mongoose.disconnect();
}
