import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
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
    expect(screen.getByRole('button', { name: 'Remove verification' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Like post' })).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAccessibleName(SEED_POSTS[0]!.caption);
  });

  it('renders the stream without React key warnings', () => {
    const errors: unknown[] = [];
    const orig = console.error;
    console.error = (...a: unknown[]) => errors.push(a);
    render(<PostStream posts={SEED_POSTS} />);
    console.error = orig;
    expect(errors).toHaveLength(0);
    expect(screen.getAllByRole('article')).toHaveLength(SEED_POSTS.length);
  });
});
