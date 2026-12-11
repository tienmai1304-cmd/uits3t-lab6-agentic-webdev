import Pusher from 'pusher-js';
import { env } from '../../lib/env';
import { createDemoRealtime } from './demoRealtime';
import type { RealtimeFactory } from './types';

/** Pusher when VITE_PUSHER_KEY/CLUSTER exist, in-browser demo bus otherwise. */
export const defaultRealtimeFactory: RealtimeFactory = () => {
  if (env.VITE_PUSHER_KEY && env.VITE_PUSHER_CLUSTER) {
    return new Pusher(env.VITE_PUSHER_KEY, { cluster: env.VITE_PUSHER_CLUSTER });
  }
  return createDemoRealtime();
};

export const realtimeMode = env.VITE_PUSHER_KEY ? 'pusher' : 'demo';
export type { RealtimeClient, RealtimeChannel, RealtimeFactory } from './types';
