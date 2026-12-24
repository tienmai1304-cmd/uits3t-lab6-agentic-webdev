import type { ReelDTO } from './reels.js';
import type { DossierDTO } from './schemas.js';
import { demoTelemetry } from './telemetry.js';

/**
 * Demo dossiers. Everything here is synthetic lab data: the recordings, logs and
 * numbers are invented to exercise the UI and make no claim about any real person.
 * Ids are valid ObjectIds so the same records can be loaded into MongoDB.
 */
export const SEED_AUTHOR = 'seed-editorial-team';

export const SEED_DOSSIERS: readonly DossierDTO[] = [
  {
    _id: '64b000000000000000000001',
    title: 'Handcam and telemetry comparison, round 12',
    summary:
      'A sample dossier that lines up a desk-camera recording with the recoil telemetry of the same spray, frame by frame. Synthetic demo data.',
    status: 'under-review',
    tags: ['JusticeForHimassTanVuu', 'handcam', 'round-12'],
    evidence: [
      { id: 'e1', kind: 'handcam', label: 'Desk camera, 60 fps', note: 'Mouse hand in frame for the whole spray. An animation drawn for this demo.' },
      { id: 'e2', kind: 'telemetry', label: 'Recoil samples, 60 Hz', note: 'Horizontal and vertical offset per frame, with shot markers.' },
      { id: 'e3', kind: 'server-log', label: 'Server tick excerpt', note: 'Tick numbers used to align the video clock with the telemetry clock.' },
    ],
    petitionGoal: 1000,
    petitionCount: 742,
    authorUid: SEED_AUTHOR,
    createdAt: '2026-12-10T08:00:00.000Z',
    updatedAt: '2026-12-12T09:30:00.000Z',
  },
  {
    _id: '64b000000000000000000002',
    title: 'How the review process works',
    summary:
      'What reviewers check before a dossier is marked verified: original files, matching timestamps, and a second person repeating the comparison.',
    status: 'verified',
    tags: ['process', 'media-literacy'],
    evidence: [
      { id: 'e1', kind: 'statement', label: 'Review checklist', note: 'Two reviewers, original files only, every claim linked to one evidence item.' },
    ],
    petitionGoal: 500,
    petitionCount: 318,
    authorUid: SEED_AUTHOR,
    createdAt: '2026-12-08T08:00:00.000Z',
    updatedAt: '2026-12-09T08:00:00.000Z',
  },
  {
    _id: '64b000000000000000000003',
    title: 'Open call: original recordings of the away final',
    summary: 'We are collecting unedited recordings from people who were there. Clips re-uploaded from social media cannot be reviewed.',
    status: 'collecting',
    tags: ['open-call'],
    evidence: [],
    petitionGoal: 250,
    petitionCount: 41,
    authorUid: SEED_AUTHOR,
    createdAt: '2026-12-05T08:00:00.000Z',
    updatedAt: '2026-12-05T08:00:00.000Z',
  },
];

/** The clip is a computer-drawn animation in apps/web/public/pulse, rendered from demoTelemetry(). */
export const SEED_REELS: readonly ReelDTO[] = [
  {
    _id: '64c000000000000000000001',
    title: 'Desk camera, 20-shot spray (animated demo)',
    dossierId: SEED_DOSSIERS[0]!._id,
    sources: [
      { src: '/pulse/handcam-demo.webm', type: 'video/webm' },
      { src: '/pulse/handcam-demo.mp4', type: 'video/mp4' },
    ],
    captionsVtt: [
      'WEBVTT',
      '',
      '00:00.000 --> 00:01.000',
      '[No sound. The hand rests on the mouse.]',
      '',
      '00:01.000 --> 00:03.000',
      '[The spray starts: the mouse is pulled down, then sideways.]',
      '',
      '00:03.000 --> 00:05.000',
      '[The spray ends and the aim returns to the centre.]',
      '',
    ].join('\n'),
    telemetry: demoTelemetry(),
    authorUid: SEED_AUTHOR,
    createdAt: '2026-12-11T08:00:00.000Z',
  },
];
