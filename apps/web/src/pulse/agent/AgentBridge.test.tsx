import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuthClient } from '../../features/auth';
import { openPulse, registerDemoUser, stubBrowser } from '../renderPulse';
import { dossier, stubFetch } from '../testing';

const ID = dossier()._id;
interface Registered {
  name: string;
  execute: (input: object, client: object) => Promise<{ isError: boolean; structuredContent: { ok: boolean; message: string } }>;
}

/** navigator.modelContext as in the lab contract: honours the signal and offers requestUserInteraction. */
let tools: Map<string, Registered>;
const requestUserInteraction = vi.fn(async (callback: () => Promise<unknown>) => callback());
const signPetition = vi.fn(() => ({ status: 201, body: { dossierId: ID, petitionCount: 743 } }));

beforeEach(() => {
  stubBrowser();
  tools = new Map();
  Object.defineProperty(navigator, 'modelContext', {
    configurable: true,
    value: {
      async registerTool(tool: Registered, { signal }: { signal: AbortSignal }) {
        if (tools.has(tool.name)) throw new DOMException('duplicate', 'InvalidStateError');
        tools.set(tool.name, tool);
        signal.addEventListener('abort', () => tools.delete(tool.name));
      },
    },
  });
  stubFetch({
    'GET /api/v2/pulse/dossiers': () => ({ body: { items: [dossier()], total: 1 } }),
    [`GET /api/v2/pulse/dossiers/${ID}`]: () => ({ body: dossier() }),
    [`GET /api/v2/pulse/dossiers/${ID}/petition`]: () => ({ body: { signed: false } }),
    [`POST /api/v2/pulse/dossiers/${ID}/petition`]: signPetition,
  });
});
afterEach(async () => {
  Reflect.deleteProperty(navigator, 'modelContext');
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  await act(async () => (await getAuthClient()).signOut());
});

function call(name: string, input: object = {}) {
  let result!: ReturnType<Registered['execute']>;
  act(() => {
    result = tools.get(name)!.execute(input, { requestUserInteraction });
  });
  return result;
}

describe('AgentBridge', () => {
  it('registers the tools while Pulse is open and removes them afterwards', async () => {
    const { unmount } = openPulse('/pulse');
    expect([...tools.keys()]).toEqual(['open_dossier', 'sign_petition', 'summarize_streak']);
    await screen.findByRole('link', { name: 'Round 12 comparison' });
    unmount();
    expect(tools.size).toBe(0);
  });

  it('open_dossier navigates and tells the person who did it', async () => {
    openPulse('/pulse');
    await call('open_dossier', { dossier: 'round 12' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Round 12 comparison' })).toBeInTheDocument();
    expect(screen.getByText('An AI agent opened “Round 12 comparison”.')).toBeInTheDocument();
  });

  it('sign_petition waits for the consent dialog and signs after approval', async () => {
    await registerDemoUser();
    openPulse('/pulse');
    await screen.findByRole('button', { name: /Sign out/ });
    const result = call('sign_petition', { dossierId: ID });
    const dialog = await screen.findByRole('dialog', { name: 'Sign this petition?' });
    expect(requestUserInteraction).toHaveBeenCalledTimes(1);
    expect(signPetition).not.toHaveBeenCalled();
    expect(dialog).toHaveTextContent('Your account “tester” will sign the petition of “Round 12 comparison”');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Sign the petition' }));
    expect((await result).structuredContent).toMatchObject({ ok: true, petitionCount: 743 });
    expect(signPetition).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByText('743 of 1,000 signatures')).toBeInTheDocument());
  });

  it.each(['Do not allow', 'Close dialog'])('"%s" sends nothing', async (button) => {
    await registerDemoUser();
    openPulse('/pulse');
    await screen.findByRole('button', { name: /Sign out/ });
    const result = call('sign_petition', { dossierId: ID });
    const dialog = await screen.findByRole('dialog', { name: 'Sign this petition?' });
    await userEvent.click(within(dialog).getByRole('button', { name: button }));
    expect(await result).toMatchObject({ isError: true, structuredContent: { ok: false } });
    expect(signPetition).not.toHaveBeenCalled();
  });

  it('a second request cannot stack a dialog on top of the first', async () => {
    await registerDemoUser();
    openPulse('/pulse');
    await screen.findByRole('button', { name: /Sign out/ });
    const first = call('sign_petition', { dossierId: ID });
    const dialog = await screen.findByRole('dialog', { name: 'Sign this petition?' });
    expect((await call('sign_petition', { dossierId: ID })).isError).toBe(true);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Sign the petition' }));
    expect((await first).isError).toBe(false);
    expect(signPetition).toHaveBeenCalledTimes(1);
  });
});
