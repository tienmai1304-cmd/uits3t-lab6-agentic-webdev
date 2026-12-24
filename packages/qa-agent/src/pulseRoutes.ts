/** One page the agent audits: where it is, how to know it finished loading, and where its source lives. */
export interface QaRoute {
  route: string;
  /** Text that only appears once the page has its data. */
  waitForText?: string;
  sources: readonly string[];
}

const PULSE = 'apps/web/src/pulse';
const SHELL = [`${PULSE}/components/PulseLayout.tsx`, `${PULSE}/components/AuthControls.tsx`];
/** Seed dossier of the in-memory API (apps/api/src/pulse/seed.ts). */
export const SEED_DOSSIER = '64b000000000000000000001';

/** Every page of S3T Pulse. `pulseRoutes.test.ts` fails when a route or a source file is missing here. */
export const PULSE_ROUTES: readonly QaRoute[] = [
  { route: '/pulse', waitForText: 'Handcam and telemetry comparison', sources: [`${PULSE}/pages/PulseHome.tsx`, ...SHELL] },
  {
    route: '/pulse/dossiers',
    waitForText: 'Handcam and telemetry comparison',
    sources: [`${PULSE}/pages/DossierListPage.tsx`, `${PULSE}/components/DossierCard.tsx`, `${PULSE}/components/DossierFormDialog.tsx`],
  },
  {
    route: `/pulse/dossier/${SEED_DOSSIER}`,
    waitForText: 'Handcam and telemetry comparison',
    sources: [
      `${PULSE}/pages/DossierPage.tsx`,
      `${PULSE}/components/EvidenceDrawer.tsx`,
      `${PULSE}/components/PetitionPanel.tsx`,
      `${PULSE}/components/OwnerActions.tsx`,
    ],
  },
  {
    route: '/pulse/reels',
    waitForText: 'Recoil',
    sources: [
      `${PULSE}/pages/ReelsPage.tsx`,
      `${PULSE}/components/ReelPlayer.tsx`,
      `${PULSE}/components/RecoilHud.tsx`,
      `${PULSE}/components/ReelUploadDialog.tsx`,
    ],
  },
  { route: '/pulse/tracker', waitForText: 'Man Dan FC', sources: [`${PULSE}/pages/TrackerPage.tsx`, 'apps/web/src/features/streak/StreakTracker.tsx'] },
];
