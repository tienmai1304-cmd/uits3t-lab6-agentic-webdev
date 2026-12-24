import { z } from 'zod';
import type { LeagueState } from '../../features/streak/leagueReducer';
import { computeStreak } from '../../features/streak/computeStreak';
import { CLUB } from '../../features/streak/seed';
import type { PetitionUpdate } from '../schemas';
import { DossierId, type Dossier, type DossierList } from '../schemas';
import { describeStreak } from '../streakSummary';
import { consentFor, type AskConsent } from './consent';
import type { PageTool, ToolResult } from './webMcpHost';

/** What the tools may do, injected so they can be tested without React, a network or a browser. */
export interface PulseToolDeps {
  getDossier: (id: string, signal?: AbortSignal) => Promise<Dossier>;
  listDossiers: (signal?: AbortSignal) => Promise<DossierList>;
  openDossier: (dossier: Dossier) => void;
  league: () => LeagueState;
  /** The signed-in person, or null. */
  account: () => { name: string } | null;
  openSignIn: () => void;
  sign: (dossierId: string, signal?: AbortSignal) => Promise<PetitionUpdate>;
  askConsent: AskConsent;
}

const OpenInput = z.strictObject({
  dossier: z.string().trim().min(1).max(120).describe('A dossier id (24 hex characters) or words from its title'),
});
const SignInput = z.strictObject({ dossierId: DossierId.describe('Dossier id, for example from open_dossier') });
const NoInput = z.strictObject({});

const fail = (message: string, extra: object = {}): ToolResult => ({ ok: false, message, ...extra });
const reason = (err: unknown) => (err instanceof Error ? err.message : 'Unknown error');

/** Validates input and turns every exception into a result the agent can read. */
function guarded<T>(schema: z.ZodType<T>, run: (input: T, options: Parameters<PageTool['execute']>[1]) => Promise<ToolResult>): PageTool['execute'] {
  return async (raw, options) => {
    const input = schema.safeParse(raw ?? {});
    if (!input.success) return fail(`Invalid input: ${z.prettifyError(input.error)}`);
    try {
      return await run(input.data, options);
    } catch (err) {
      return fail(reason(err));
    }
  };
}

export function createPulseTools(deps: PulseToolDeps): PageTool[] {
  /** A "no" lasts for the rest of the visit: an agent must not ask until the person gives in. */
  const declined = new Set<string>();

  return [
    {
      name: 'open_dossier',
      title: 'Open a dossier',
      description:
        'Shows one evidence dossier in this tab and returns its title, status, evidence list and petition count. ' +
        'Accepts an id or words from the title; when several match, it returns them and opens nothing. Changes no data.',
      inputSchema: z.toJSONSchema(OpenInput),
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      execute: guarded(OpenInput, async ({ dossier: wanted }, { signal }) => {
        let found: Dossier;
        if (DossierId.safeParse(wanted).success) found = await deps.getDossier(wanted, signal);
        else {
          const { items } = await deps.listDossiers(signal);
          const matches = items.filter((d) => d.title.toLowerCase().includes(wanted.toLowerCase()));
          const only = matches.length === 1 ? matches[0] : undefined;
          if (!only) {
            const candidates = (matches.length ? matches : items).map(({ _id, title }) => ({ id: _id, title }));
            return fail(matches.length ? 'Several dossiers match. Call again with one id.' : 'No title matches. These dossiers exist.', { candidates });
          }
          found = only;
        }
        deps.openDossier(found);
        const { _id: id, title, status, summary, petitionCount, petitionGoal } = found;
        const evidence = found.evidence.map(({ kind, label, note }) => ({ kind, label, note }));
        return { ok: true, message: `Opened “${title}”.`, dossier: { id, title, status, summary, petitionCount, petitionGoal, evidence } };
      }),
    },
    {
      name: 'sign_petition',
      title: 'Sign a petition',
      description:
        "MUTATING. Adds the signed-in person's signature to a dossier's petition. Always shows a consent dialog first and does nothing " +
        'unless the person approves. A signature cannot be withdrawn. Only call this when the person asked to sign. Do not repeat a declined request.',
      inputSchema: z.toJSONSchema(SignInput),
      annotations: { readOnlyHint: false, consequentialHint: true },
      execute: guarded(SignInput, async ({ dossierId }, options) => {
        if (declined.has(dossierId)) return fail('The person already declined to sign this petition. Do not ask again.');
        const account = deps.account();
        if (!account) {
          deps.openSignIn();
          return fail('The person has to sign in first. The sign-in dialog is open.');
        }
        const dossier = await deps.getDossier(dossierId, options.signal);
        const answer = await consentFor(deps.askConsent, options, {
          title: 'Sign this petition?',
          details: `Your account “${account.name}” will sign the petition of “${dossier.title}”. A signature cannot be withdrawn.`,
          approveLabel: 'Sign the petition',
        });
        if (answer === 'declined') declined.add(dossierId);
        // Compared with 'approved' on purpose: any unexpected value from the browser means no.
        if (answer !== 'approved') return fail('The person did not approve the signature. Nothing was sent.');
        const { petitionCount } = await deps.sign(dossierId);
        return { ok: true, message: `Signed. The petition now has ${petitionCount} signatures.`, petitionCount };
      }),
    },
    {
      name: 'summarize_streak',
      title: 'Summarize the Man Dan FC streak',
      description: 'Returns the current losing streak, league position and distance to safety of the fictional club Man Dan FC. Read-only.',
      inputSchema: z.toJSONSchema(NoInput),
      annotations: { readOnlyHint: true },
      execute: guarded(NoInput, async () => {
        const league = deps.league();
        const { current, longest, form } = computeStreak(league.matches, CLUB);
        return { ok: true, message: describeStreak(league), currentStreak: current, longestStreak: longest, form, matchday: league.matchday };
      }),
    },
  ];
}
