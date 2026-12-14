import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Post } from '../../types/post';
import { PostLightbox } from './PostLightbox';

const post: Post = {
  _id: 'p1',
  authorUid: 'u1',
  username: 'fan',
  caption: 'Scoreboard at 41:12',
  mediaUrl: 'https://cdn.example.com/p1.png',
  createdAt: '2026-12-01T09:00:00.000Z',
};

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
});
afterEach(() => vi.unstubAllGlobals());

function renderAt(path: string, posts: Post[] = []) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/feed" element={<p>Feed page</p>} />
        <Route path="/feed/post/:id" element={<PostLightbox posts={posts} backTo="/feed" />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('PostLightbox', () => {
  it('shows an on-screen post in a labelled dialog without fetching', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    renderAt('/feed/post/p1', [post]);
    const dialog = screen.getByRole('dialog', { name: 'Evidence by @fan' });
    expect(dialog).toContainElement(screen.getByRole('img', { name: 'Scoreboard at 41:12' }));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('fetches a post that is not loaded yet (deep link)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(post))));
    renderAt('/feed/post/p1');
    expect(await screen.findByRole('img', { name: 'Scoreboard at 41:12' })).toBeInTheDocument();
  });

  it('reports a missing post', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })));
    renderAt('/feed/post/nope');
    expect(await screen.findByRole('alert')).toHaveTextContent(/does not exist/);
  });

  it('closing returns to the feed route', async () => {
    const user = userEvent.setup();
    renderAt('/feed/post/p1', [post]);
    await user.click(screen.getByRole('button', { name: 'Close dialog' }));
    expect(screen.getByText('Feed page')).toBeInTheDocument();
  });
});
