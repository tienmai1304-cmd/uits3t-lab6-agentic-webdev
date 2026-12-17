import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuthClient } from '../../features/auth';
import { openPulse, registerDemoUser, stubBrowser } from '../renderPulse';
import { dossier, stubFetch } from '../testing';

const LIST = 'GET /api/v2/pulse/dossiers';
const ID = dossier()._id;

beforeEach(stubBrowser);
afterEach(async () => {
  vi.unstubAllGlobals();
  await act(async () => (await getAuthClient()).signOut());
});

describe('dossier list', () => {
  const items = [dossier(), dossier({ _id: '64b000000000000000000002', title: 'Review process', tags: ['process'] })];

  it('filters as you type and says how many are left', async () => {
    stubFetch({ [LIST]: () => ({ body: { items, total: 2 } }) });
    openPulse('/pulse/dossiers');
    expect(await screen.findByText('2 of 2 dossiers')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('searchbox'), 'process');
    expect(screen.getAllByRole('article')).toHaveLength(1);
    await userEvent.type(screen.getByRole('searchbox'), 'zzz');
    expect(screen.getByText(/No dossier matches/)).toBeInTheDocument();
  });

  it('asks the API for the chosen status', async () => {
    const fetchMock = stubFetch({ [LIST]: () => ({ body: { items, total: 2 } }) });
    openPulse('/pulse/dossiers');
    await screen.findByText('2 of 2 dossiers');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'Verified');
    await waitFor(() => expect(fetchMock.mock.lastCall?.[0]).toContain('status=verified'));
  });

  it('shows an alert with a working retry when loading fails', async () => {
    let fail = true;
    stubFetch({ [LIST]: () => (fail ? { status: 503, body: { error: 'Database is restarting' } } : { body: { items, total: 2 } }) });
    openPulse('/pulse/dossiers');
    expect(await screen.findByRole('alert')).toHaveTextContent('Database is restarting');
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('2 of 2 dossiers')).toBeInTheDocument();
  });

  it('signed-out create keeps the form and opens the sign-in dialog', async () => {
    const fetchMock = stubFetch({ [LIST]: () => ({ body: { items, total: 2 } }) });
    openPulse('/pulse/dossiers');
    await screen.findByText('2 of 2 dossiers');
    await userEvent.click(screen.getByRole('button', { name: 'New dossier' }));
    const form = screen.getByRole('dialog', { name: 'New dossier' });
    await userEvent.type(within(form).getByLabelText('Title'), 'My recording');
    await userEvent.type(within(form).getByLabelText('Summary'), 'Filmed from the stands.');
    await userEvent.click(within(form).getByRole('button', { name: 'Create dossier' }));
    expect(await screen.findByRole('dialog', { name: 'Create account' })).toBeInTheDocument();
    expect(within(form).getByLabelText('Title')).toHaveValue('My recording');
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  });

  it('ties validation messages to their fields, including evidence rows', async () => {
    stubFetch({ [LIST]: () => ({ body: { items, total: 2 } }) });
    openPulse('/pulse/dossiers');
    await userEvent.click(await screen.findByRole('button', { name: 'New dossier' }));
    const form = screen.getByRole('dialog', { name: 'New dossier' });
    await userEvent.click(within(form).getByRole('button', { name: 'Add evidence item' }));
    await userEvent.type(within(form).getByLabelText('Source link (optional)'), 'javascript:alert(1)');
    await userEvent.click(within(form).getByRole('button', { name: 'Create dossier' }));
    expect(within(form).getByLabelText('Title')).toHaveAccessibleDescription('Use at least 5 characters');
    expect(within(form).getByLabelText('Name')).toHaveAccessibleDescription('Give this item a name');
    expect(within(form).getByLabelText('Source link (optional)')).toHaveAccessibleDescription('Use a full https:// address');
  });
});

describe('dossier page', () => {
  it('opens the evidence drawer with focus inside and returns focus on Escape', async () => {
    stubFetch({ [`GET /api/v2/pulse/dossiers/${ID}`]: () => ({ body: dossier() }) });
    openPulse(`/pulse/dossier/${ID}`);
    const toggle = await screen.findByRole('button', { name: 'Evidence (1)' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('heading', { name: 'Evidence' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveFocus();
  });

  it('shows author controls only to the author, and deletes after confirmation', async () => {
    const user = await registerDemoUser();
    const mine = dossier({ authorUid: user.uid });
    const remove = vi.fn(() => ({ status: 204 }));
    stubFetch({
      [`GET /api/v2/pulse/dossiers/${ID}`]: () => ({ body: mine }),
      [`DELETE /api/v2/pulse/dossiers/${ID}`]: remove,
      [LIST]: () => ({ body: { items: [], total: 0 } }),
    });
    openPulse(`/pulse/dossier/${ID}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Delete dossier' }));
    const confirm = screen.getByRole('dialog', { name: 'Delete this dossier?' });
    expect(remove).not.toHaveBeenCalled();
    await userEvent.click(within(confirm).getByRole('button', { name: 'Delete dossier' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Dossiers' })).toBeInTheDocument();
    expect(remove).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Dossier deleted.')).toBeInTheDocument();
  });

  it('hides author controls from everyone else', async () => {
    stubFetch({ [`GET /api/v2/pulse/dossiers/${ID}`]: () => ({ body: dossier() }) });
    openPulse(`/pulse/dossier/${ID}`);
    await screen.findByRole('heading', { level: 1, name: 'Round 12 comparison' });
    expect(screen.queryByRole('button', { name: 'Edit dossier' })).not.toBeInTheDocument();
  });

  it('treats a malformed id as an unknown page without calling the API', () => {
    const fetchMock = stubFetch({});
    openPulse('/pulse/dossier/not-an-id');
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
