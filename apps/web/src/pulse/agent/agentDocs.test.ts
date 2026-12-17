import { describe, expect, it } from 'vitest';
import agents from '../../../../../AGENTS.md?raw';
import llms from '../../../public/llms.txt?raw';
import router from '../PulseRouter.tsx?raw';
import { initLeague } from '../../features/streak/leagueReducer';
import { SEED_MATCHES, SEED_TABLE } from '../../features/streak/seed';
import { createPulseTools } from './pulseTools';

const never = async () => Promise.reject(new Error('not used'));
const tools = createPulseTools({
  getDossier: never,
  listDossiers: never,
  openDossier: () => {},
  league: () => initLeague(SEED_MATCHES, SEED_TABLE),
  account: () => null,
  openSignIn: () => {},
  sign: never,
  askConsent: never,
});

/** Docs that agents read are part of the interface, so they are checked against the code. */
describe('agent documentation', () => {
  it('llms.txt lists exactly the registered tools, with the right kind of access', () => {
    const listed = [...llms.matchAll(/^- `(\w+)` \((read-only|changes data)\)/gm)].map((m) => [m[1], m[2] === 'read-only']);
    expect(listed).toEqual(tools.map((t) => [t.name, t.annotations.readOnlyHint]));
  });

  it('llms.txt links every Pulse route', () => {
    const routes = [...router.matchAll(/<Route path="([^"*]+)"/g)].map((m) => m[1]!.replace(':id', ''));
    expect(routes.length).toBeGreaterThan(3);
    for (const route of routes) expect(llms).toContain(`](/pulse/${route}`);
  });

  it('the AGENTS.md table lists the same tools and marks the mutating ones', () => {
    const table = agents.slice(agents.indexOf('| Page tool |'), agents.indexOf('## Approved stack'));
    const rows = [...table.matchAll(/^\| `(\w+)` \| (read-only|\*\*mutating\*\*)/gm)].map((m) => [m[1], m[2] === 'read-only']);
    expect(rows).toEqual(tools.map((t) => [t.name, t.annotations.readOnlyHint]));
  });
});
