import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuthClient } from '../../features/auth';
import { demoBus } from '../../features/realtime/demoRealtime';
import { openPulse, registerDemoUser, stubBrowser } from '../renderPulse';
import { dossier, stubFetch } from '../testing';

const ID = dossier()._id;
const DOSSIER = `GET /api/v2/pulse/dossiers/${ID}`;
const STATUS = `GET /api/v2/pulse/dossiers/${ID}/petition`;
const SIGN = `POST /api/v2/pulse/dossiers/${ID}/petition`;

beforeEach(stubBrowser);
afterEach(async () => {
  vi.unstubAllGlobals();
  await act(async () => (await getAuthClient()).signOut());
});

const sentId = (init?: RequestInit) => (JSON.parse(String(init?.body)) as { clientRequestId: string }).clientRequestId;

describe('PetitionPanel', () => {
  it('counts at once, survives the realtime echo and confirms', async () => {
    await registerDemoUser();
    let answer!: () => void;
    const gate = new Promise<void>((resolve) => (answer = resolve));
    stubFetch({
      [DOSSIER]: () => ({ body: dossier() }),
      [STATUS]: () => ({ body: { signed: false } }),
      [SIGN]: async () => {
        await gate;
        return { status: 201, body: { dossierId: ID, petitionCount: 743 } };
      },
    });
    openPulse(`/pulse/dossier/${ID}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Sign the petition' }));
    expect(screen.getByText('743')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Signing…' })).toBeDisabled();

    act(() => demoBus.emit('pulse', 'petition.updated', { dossierId: ID, petitionCount: 743 }));
    expect(screen.getByText('743')).toBeInTheDocument();
    await act(async () => answer());
    expect(await screen.findByText('You signed this petition.')).toBeInTheDocument();
    expect(screen.getByText('Your signature was counted.')).toBeInTheDocument();
    expect(screen.getByText('743')).toBeInTheDocument();
  });

  it('a retry after a failure sends the same request id', async () => {
    await registerDemoUser();
    const ids: string[] = [];
    stubFetch({
      [DOSSIER]: () => ({ body: dossier() }),
      [STATUS]: () => ({ body: { signed: false } }),
      [SIGN]: (init) => {
        ids.push(sentId(init));
        return ids.length === 1 ? { status: 503, body: { error: 'Try later.' } } : { status: 200, body: { dossierId: ID, petitionCount: 743 } };
      },
    });
    openPulse(`/pulse/dossier/${ID}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Sign the petition' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('will not count you twice');
    expect(screen.getByText('742')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('You signed this petition.')).toBeInTheDocument();
    expect(ids).toHaveLength(2);
    expect(ids[0]).toBe(ids[1]);
  });

  it('signed out: opens the sign-in dialog and sends nothing', async () => {
    const fetchMock = stubFetch({ [DOSSIER]: () => ({ body: dossier() }) });
    openPulse(`/pulse/dossier/${ID}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Sign in to add your name' }));
    expect(await screen.findByRole('dialog', { name: 'Create account' })).toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(0);
    expect(screen.getByText('742')).toBeInTheDocument();
  });

  it('follows live updates, ignores malformed ones, and forgets the signature after signing out', async () => {
    await registerDemoUser();
    stubFetch({ [DOSSIER]: () => ({ body: dossier() }), [STATUS]: () => ({ body: { signed: true } }) });
    openPulse(`/pulse/dossier/${ID}`);
    expect(await screen.findByText('You signed this petition.')).toBeInTheDocument();
    act(() => {
      demoBus.emit('pulse', 'petition.updated', { dossierId: ID, petitionCount: 800 });
      demoBus.emit('pulse', 'petition.updated', { dossierId: ID, petitionCount: 'lots' });
      demoBus.emit('pulse', 'petition.updated', { dossierId: ID, petitionCount: 790 });
    });
    expect(screen.getByText('800')).toBeInTheDocument();
    await act(async () => (await getAuthClient()).signOut());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sign in to add your name' })).toBeInTheDocument());
    expect(screen.getByText('800')).toBeInTheDocument();
  });
});
