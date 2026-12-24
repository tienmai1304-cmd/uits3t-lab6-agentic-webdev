import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthClient } from '../../features/auth/authClient';
import { ModerationDesk } from './ModerationDesk';

const UID = 'demo-1';
const post = { _id: 'p1', authorUid: 'x', username: 'fan', caption: 'Spam link', mediaUrl: 'https://cdn.example.com/a.png', createdAt: '2026-12-01T10:00:00.000Z', hidden: false };
const access = { configured: true, roles: ['moderator'], canModerate: true, demoRoles: true };

/** A small stand-in for the API; `routes` overrides single answers. */
function api(routes: Record<string, () => Response> = {}) {
  const log: object[] = [];
  let current = { ...post };
  const defaults: Record<string, (body: { hidden: boolean; reason: string }) => Response> = {
    'GET /me': () => Response.json(access),
    'GET /posts': () => Response.json({ items: [current], nextCursor: null }),
    'GET /log': () => Response.json({ items: log }),
    'PUT /posts/p1/visibility': ({ hidden, reason }) => {
      current = { ...current, hidden };
      log.unshift({ id: String(log.length + 1), actorUid: UID, action: hidden ? 'post_hide' : 'post_restore', targetId: 'p1', reason, actionTimestamp: '2026-12-02T10:00:00.000Z' });
      return Response.json(current);
    },
  };
  return vi.fn(async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${url.replace('/api/v2/moderation', '')}`;
    const answer = routes[key] ?? defaults[key];
    if (!answer) throw new Error(`unexpected request ${key}`);
    return answer(init?.body ? JSON.parse(init.body as string) : undefined);
  });
}
const client = { mode: 'demo', getIdToken: async () => 'token-1' } as unknown as AuthClient;
const show = (fetchMock: ReturnType<typeof api>) => {
  vi.stubGlobal('fetch', fetchMock);
  render(
    <MemoryRouter>
      <ModerationDesk client={client} user={{ uid: UID, email: 'a@uit.edu.vn', displayName: 'a' } as never} />
    </MemoryRouter>,
  );
  return userEvent.setup();
};

beforeEach(() => {
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false;
  };
});
afterEach(() => vi.unstubAllGlobals());

describe('ModerationDesk', () => {
  it('hides a post only with a reason, then shows the new state and the log entry', async () => {
    const fetchMock = api();
    const user = show(fetchMock);
    await user.click(await screen.findByRole('button', { name: 'Hide “Spam link”' }));
    const dialog = screen.getByRole('dialog', { name: 'Hide this post' });
    await user.type(within(dialog).getByLabelText('Reason'), ' x ');
    await user.click(within(dialog).getByRole('button', { name: 'Hide post' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('at least 3 characters');
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(false);

    await user.type(within(dialog).getByLabelText('Reason'), 'advertising');
    await user.click(within(dialog).getByRole('button', { name: 'Hide post' }));
    expect(await screen.findByRole('button', { name: 'Restore “Spam link”' })).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('“Spam link” is hidden from every feed.');
    const row = (await screen.findByText('x advertising')).closest('tr')!;
    expect(row).toHaveTextContent('Hidden');
    expect(row).toHaveTextContent('You');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps the dialog and the reason when the server refuses', async () => {
    const user = show(api({ 'PUT /posts/p1/visibility': () => Response.json({ error: 'You do not have the moderator role' }, { status: 403 }) }));
    await user.click(await screen.findByRole('button', { name: 'Hide “Spam link”' }));
    await user.type(screen.getByLabelText('Reason'), 'advertising');
    await user.click(screen.getByRole('button', { name: 'Hide post' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('You do not have the moderator role');
    expect(screen.getByLabelText('Reason')).toHaveValue('advertising');
    expect(screen.getByRole('button', { name: 'Hide “Spam link”' })).toBeInTheDocument();
  });

  it('offers the demo role only when the server does, and loads nothing before that', async () => {
    let moderator = false;
    const fetchMock = api({
      'GET /me': () => Response.json({ ...access, canModerate: moderator }),
      'PUT /demo-role': () => {
        moderator = true;
        return new Response(null, { status: 204 });
      },
    });
    const user = show(fetchMock);
    const become = await screen.findByRole('button', { name: 'Become a moderator in this demo' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await user.click(become);
    expect(await screen.findByRole('list', { name: 'Posts to moderate' })).toBeVisible();
  });

  it('shows the user id to pass on when only an administrator can give the role', async () => {
    show(api({ 'GET /me': () => Response.json({ ...access, canModerate: false, demoRoles: false }) }));
    expect(await screen.findByText(UID)).toBeVisible();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('says so when the server has no PostgreSQL', async () => {
    const fetchMock = api({ 'GET /me': () => Response.json({ configured: false, roles: [], canModerate: false, demoRoles: false }) });
    show(fetchMock);
    expect(await screen.findByText(/no PostgreSQL database/)).toBeVisible();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('an answer with a wrong shape becomes a message with a way to retry', async () => {
    let broken = true;
    const user = show(api({ 'GET /log': () => Response.json(broken ? { items: [{ id: 1 }] } : { items: [] }) }));
    await screen.findByText('The server sent an answer this page does not understand.');
    broken = false;
    await user.click(screen.getByRole('button', { name: 'Load the log again' }));
    await waitFor(() => expect(screen.getByText('Nothing has been moderated yet.')).toBeVisible());
  });
});
