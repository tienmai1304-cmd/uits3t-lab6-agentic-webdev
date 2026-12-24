import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SEED_POSTS } from './seed';
import { EvidencePostCard } from './EvidencePostCard';
import { PostStream } from './PostStream';

describe('EvidencePostCard', () => {
  it('exposes actions as buttons with aria-pressed toggles', async () => {
    const user = userEvent.setup();
    render(<EvidencePostCard post={SEED_POSTS[0]!} />);
    const verify = screen.getByRole('button', { name: 'Verify evidence' });
    expect(verify).toHaveAttribute('aria-pressed', 'false');
    await user.click(verify);
    // Constant name, state only through aria-pressed.
    expect(screen.getByRole('button', { name: 'Verify evidence' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Like post' })).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAccessibleName(SEED_POSTS[0]!.caption);
  });

  it('controlled reactions: pressed state and counts come from props, clicks go to onToggle', async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    render(
      <EvidencePostCard post={SEED_POSTS[0]!} reactions={{ liked: true, verified: false, likeCount: 3, verifyCount: 1, onToggle }} />,
    );
    expect(screen.getByRole('button', { name: 'Like post' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('3 likes · 1 verification')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Verify evidence' }));
    expect(onToggle).toHaveBeenCalledWith('verify');
    // Controlled: no local flip until the parent re-renders.
    expect(screen.getByRole('button', { name: 'Verify evidence' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('a queued post says "Pending sync" and shows no spinner or progress', () => {
    render(<PostStream posts={[SEED_POSTS[0]!]} pending={new Map([[SEED_POSTS[0]!._id, 'queued']])} />);
    expect(screen.getByText('Pending sync')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.getByRole('article')).not.toHaveAttribute('aria-busy');
    expect(screen.getByRole('button', { name: 'Like post' })).toBeDisabled();
  });

  it('renders the stream without React key warnings', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<PostStream posts={SEED_POSTS} />);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
    expect(screen.getAllByRole('article')).toHaveLength(SEED_POSTS.length);
  });
});
