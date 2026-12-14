import mongoose from 'mongoose';
import { createApp } from './app.js';
import { chainVerifiers, createFirebaseVerifier, demoVerifier, type TokenVerifier } from './auth/verifier.js';
import { loadEnv, pusherConfig } from './config.js';
import { selectStorage } from './media/index.js';
import { createMemoryRepository, createMongoRepository } from './posts/repository.js';
import { connectPusher, noopPublisher } from './realtime/publisher.js';

const env = loadEnv();

const verifiers: TokenVerifier[] = [];
if (env.FIREBASE_PROJECT_ID) verifiers.push(await createFirebaseVerifier(env.FIREBASE_PROJECT_ID));
if (env.ALLOW_DEMO_AUTH === 'true') verifiers.push(demoVerifier);

let posts = createMemoryRepository();
if (env.MONGODB_URI) {
  // Mongoose 6+ needs no useNewUrlParser / useUnifiedTopology flags.
  await mongoose.connect(env.MONGODB_URI);
  posts = createMongoRepository();
}

const pusher = pusherConfig(env);
const realtime = pusher ? await connectPusher(pusher) : noopPublisher;

const { driver, devRouter } = selectStorage(env);
const app = createApp({
  verify: chainVerifiers(...verifiers),
  storage: driver,
  posts,
  corsOrigins: env.CORS_ORIGINS.split(',').map((s) => s.trim()),
  devRouter,
  realtime,
});

// Bind to loopback in development; a reverse proxy fronts it in production.
const host = process.env.HOST ?? '127.0.0.1';
app.listen(env.PORT, host, () => {
  console.log(`[api] http://${host}:${env.PORT} storage=${driver.name} db=${posts.kind} realtime=${realtime.name}`);
});
