import mongoose from 'mongoose';
import { createApp } from './app.js';
import { chainVerifiers, createFirebaseVerifier, demoVerifier, type TokenVerifier } from './auth/verifier.js';
import { cloudinaryConfig, csv, demoAuthAllowed, loadEnv, pusherConfig } from './config.js';
import { connectRedis, createRedisCounters } from './http/redisCounters.js';
import { selectStorage } from './media/index.js';
import { createMemoryModeration } from './moderation/memoryStore.js';
import { createPostgresModeration } from './moderation/postgresStore.js';
import { broadcastPostChanges, type PostBroadcast } from './posts/changeStream.js';
import { preparePostIndexes } from './posts/model.js';
import { createMemoryRepository, createMongoRepository } from './posts/repository.js';
import { broadcastPetitionChanges, type PetitionBroadcast } from './pulse/changeStream.js';
import { preparePulseIndexes } from './pulse/model.js';
import { createMongoDossiers } from './pulse/mongoRepository.js';
import { createMemoryDossiers } from './pulse/repository.js';
import { createMemoryReels, createMongoReels } from './pulse/reels.js';
import { SEED_DOSSIERS, SEED_REELS } from './pulse/seed.js';
import { connectPusher, noopPublisher } from './realtime/publisher.js';

const env = loadEnv();

const verifiers: TokenVerifier[] = [];
if (env.FIREBASE_PROJECT_ID) verifiers.push(await createFirebaseVerifier(env.FIREBASE_PROJECT_ID));
if (demoAuthAllowed(env)) verifiers.push(demoVerifier);

let posts = createMemoryRepository();
let dossiers = createMemoryDossiers({ seed: SEED_DOSSIERS });
let reels = createMemoryReels({ seed: SEED_REELS });
if (env.MONGODB_URI) {
  // Mongoose 6+ needs no useNewUrlParser / useUnifiedTopology flags.
  await mongoose.connect(env.MONGODB_URI);
  posts = createMongoRepository();
  dossiers = createMongoDossiers();
  reels = createMongoReels();
  await Promise.all([preparePostIndexes(), preparePulseIndexes()]);
}

const pusher = pusherConfig(env);
const realtime = pusher ? await connectPusher(pusher) : noopPublisher;

let broadcast: PetitionBroadcast | null = null;
if (env.MONGODB_URI && env.PULSE_CHANGE_STREAM === 'true') broadcast = broadcastPetitionChanges(realtime);
let postBroadcast: PostBroadcast | null = null;
if (env.MONGODB_URI && env.POSTS_CHANGE_STREAM === 'true') postBroadcast = await broadcastPostChanges(realtime);

// Everybody can be a moderator in the demo, so that needs all data to be in memory and demo sign-in to be on.
const demoRoles = !env.DATABASE_URL && !env.MONGODB_URI && demoAuthAllowed(env);
const moderation = env.DATABASE_URL ? createPostgresModeration(env.DATABASE_URL) : demoRoles ? createMemoryModeration() : null;

const { driver, devRouter } = selectStorage(env);
const app = createApp({
  verify: chainVerifiers(...verifiers),
  storage: driver,
  cloudinary: cloudinaryConfig(env),
  posts,
  dossiers,
  reels,
  moderation,
  demoRoles,
  counters: env.REDIS_URL ? createRedisCounters(connectRedis(env.REDIS_URL).commands) : undefined,
  moderatorUids: csv(env.PULSE_MODERATOR_UIDS),
  corsOrigins: csv(env.CORS_ORIGINS),
  devRouter,
  changeStreamActive: () => broadcast?.active() ?? false,
  postsStreamActive: () => postBroadcast?.active() ?? false,
  realtime,
});

// Bind to loopback in development; a reverse proxy fronts it in production.
const host = env.HOST;
app.listen(env.PORT, host, () => {
  console.log(`[api] http://${host}:${env.PORT} storage=${driver.name} db=${posts.kind} realtime=${realtime.name} moderation=${moderation?.kind ?? 'off'}`);
});
