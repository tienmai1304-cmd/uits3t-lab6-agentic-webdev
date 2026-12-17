import { describe, expect, it, vi } from 'vitest';
import { initLeague } from '../../features/streak/leagueReducer';
import { SEED_MATCHES, SEED_TABLE } from '../../features/streak/seed';
import { dossier } from '../testing';
import type { ConsentAnswer } from './consent';
import { createPulseTools, type PulseToolDeps } from './pulseTools';
import type { ToolCallOptions } from './webMcpHost';

const ONE = dossier();
const TWO = dossier({ _id: '64b000000000000000000002', title: 'Round 13 comparison' });

function setup(over: Partial<PulseToolDeps> = {}, answer: ConsentAnswer = 'approved') {
  const deps = {
    getDossier: vi.fn(async (id: string) => (id === TWO._id ? TWO : ONE)),
    listDossiers: vi.fn(async () => ({ items: [ONE, TWO], total: 2 })),
    openDossier: vi.fn(),
    league: () => initLeague(SEED_MATCHES, SEED_TABLE),
    account: (): { name: string } | null => ({ name: 'tester' }),
    openSignIn: vi.fn(),
    sign: vi.fn(async (dossierId: string) => ({ dossierId, petitionCount: 743 })),
    askConsent: vi.fn(async () => answer),
    ...over,
  };
  const tools = createPulseTools(deps);
  const call = (name: string, input: unknown = {}, options: ToolCallOptions = {}) => tools.find((t) => t.name === name)!.execute(input, options);
  return { deps, tools, call };
}

describe('tool definitions', () => {
  it('marks exactly one tool as mutating, with closed JSON Schemas', () => {
    const { tools } = setup();
    expect(tools.map((t) => [t.name, t.annotations.readOnlyHint])).toEqual([
      ['open_dossier', true],
      ['sign_petition', false],
      ['summarize_streak', true],
    ]);
    for (const t of tools) expect(t.inputSchema).toMatchObject({ type: 'object', additionalProperties: false });
  });
});

describe('open_dossier', () => {
  it('opens by id or by a unique part of the title', async () => {
    const { call, deps } = setup();
    expect(await call('open_dossier', { dossier: TWO._id })).toMatchObject({ ok: true, dossier: { id: TWO._id } });
    expect(await call('open_dossier', { dossier: 'round 12' })).toMatchObject({ ok: true, dossier: { id: ONE._id } });
    expect(deps.openDossier).toHaveBeenCalledTimes(2);
  });

  it('opens nothing when the title is ambiguous or unknown, and lists ids instead', async () => {
    const { call, deps } = setup();
    expect(await call('open_dossier', { dossier: 'comparison' })).toMatchObject({ ok: false, candidates: [{ id: ONE._id }, { id: TWO._id }] });
    expect(await call('open_dossier', { dossier: 'nothing like this' })).toMatchObject({ ok: false, message: expect.stringContaining('No title') });
    expect(deps.openDossier).not.toHaveBeenCalled();
  });
});

describe('sign_petition', () => {
  const input = { dossierId: ONE._id };

  it('asks with the account and the title, then signs once', async () => {
    const { call, deps } = setup();
    expect(await call('sign_petition', input)).toMatchObject({ ok: true, petitionCount: 743 });
    expect(deps.askConsent).toHaveBeenCalledWith(expect.objectContaining({ details: expect.stringMatching(/“tester”.*“Round 12 comparison”/) }), undefined);
    expect(deps.sign).toHaveBeenCalledTimes(1);
  });

  it('never signs without approval, and does not ask again after a no', async () => {
    const { call, deps } = setup({}, 'declined');
    expect((await call('sign_petition', input)).ok).toBe(false);
    expect((await call('sign_petition', input)).message).toContain('already declined');
    expect(deps.askConsent).toHaveBeenCalledTimes(1);
    expect(deps.sign).not.toHaveBeenCalled();
  });

  it('a question that was never answered is not a no', async () => {
    const { call, deps } = setup({}, 'not-asked');
    await call('sign_petition', input);
    await call('sign_petition', input);
    expect(deps.askConsent).toHaveBeenCalledTimes(2);
    expect(deps.sign).not.toHaveBeenCalled();
  });

  it('goes through requestUserInteraction when the browser has it, and cannot be approved by it', async () => {
    const { call, deps } = setup();
    const honest = vi.fn(async (cb: () => Promise<unknown>) => cb()) as unknown as NonNullable<ToolCallOptions['requestUserInteraction']>;
    expect((await call('sign_petition', input, { requestUserInteraction: honest })).ok).toBe(true);
    expect(honest).toHaveBeenCalledTimes(1);

    // A host that skips the callback and answers on its own gets nothing signed.
    const forged = (async () => true) as unknown as NonNullable<ToolCallOptions['requestUserInteraction']>;
    expect((await call('sign_petition', input, { requestUserInteraction: forged })).ok).toBe(false);
    expect(deps.sign).toHaveBeenCalledTimes(1);
  });

  it('signed out: opens the sign-in dialog and asks nothing', async () => {
    const { call, deps } = setup({ account: () => null });
    expect((await call('sign_petition', input)).message).toContain('sign in first');
    expect(deps.openSignIn).toHaveBeenCalled();
    expect(deps.askConsent).not.toHaveBeenCalled();
  });

  it('refuses malformed input and reports API errors as results', async () => {
    const { call, deps } = setup({ sign: vi.fn(async () => Promise.reject(new Error('Dossier not found'))) });
    expect((await call('sign_petition', { dossierId: 'x' })).message).toContain('Invalid input');
    expect((await call('sign_petition', { ...input, approved: true })).message).toContain('Invalid input');
    expect(deps.askConsent).not.toHaveBeenCalled();
    expect(await call('sign_petition', input)).toEqual({ ok: false, message: 'Dossier not found' });
  });
});

describe('summarize_streak', () => {
  it('returns the sentence and the numbers behind it', async () => {
    const result = await setup().call('summarize_streak');
    expect(result).toMatchObject({ ok: true, currentStreak: 5, matchday: 11, message: expect.stringContaining('lost 5 league matches') });
  });
});
