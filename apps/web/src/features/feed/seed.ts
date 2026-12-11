import type { Post, Story } from '../../types/post';

// Inline SVG data URLs keep the demo offline and avoid any third-party hosts.
const swatch = (bg: string, fg: string, label: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><rect width="640" height="360" fill="${bg}"/><text x="40" y="200" font-family="monospace" font-size="42" fill="${fg}">${label}</text></svg>`,
  )}`;

export const SEED_STORIES: Story[] = [
  { _id: 's1', player: 'Himass', headline: 'Round 12 desync log', createdAt: '2026-12-01T08:00:00.000Z' },
  { _id: 's2', player: 'TanVuu', headline: 'Handcam POV uploaded', createdAt: '2026-12-01T08:10:00.000Z' },
  { _id: 's3', player: 'Referee', headline: 'Match report filed', createdAt: '2026-12-01T08:20:00.000Z' },
  { _id: 's4', player: 'Mod Team', headline: 'Dossier v2 published', createdAt: '2026-12-01T08:30:00.000Z' },
  { _id: 's5', player: 'Community', headline: '312 new submissions', createdAt: '2026-12-01T08:40:00.000Z' },
];

export const SEED_POSTS: Post[] = [
  {
    _id: 'p2',
    authorUid: 'mod-1',
    username: 'mod_team',
    caption: 'Timeline of the disputed round, verified against server logs.',
    mediaUrl: swatch('#191a23', '#b9ff66', 'timeline.webp'),
    createdAt: '2026-12-01T09:30:00.000Z',
  },
  {
    _id: 'p1',
    authorUid: 'user-7',
    username: 'fan_archive',
    caption: 'Scoreboard screenshot from the stream VOD at 41:12.',
    mediaUrl: swatch('#b9ff66', '#191a23', 'scoreboard.png'),
    createdAt: '2026-12-01T09:00:00.000Z',
  },
];

let counter = 0;
/** Builds a valid server-shaped document for the simulated broadcast. */
export function makeIncomingPost(): Post {
  counter += 1;
  return {
    _id: `live-${Date.now()}-${counter}`,
    authorUid: 'pusher-sim',
    username: 'live_witness',
    caption: `Live evidence #${counter} pushed over the realtime channel.`,
    mediaUrl: swatch('#f3f3f3', '#191a23', `live-${counter}.jpg`),
    createdAt: new Date().toISOString(),
  };
}
