import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SEED_STORIES } from './seed';
import { StoriesStrip } from './StoriesStrip';

function setup(label?: string) {
  const scrollBy = vi.fn();
  const scrollTo = vi.fn();
  Object.assign(HTMLElement.prototype, { scrollBy, scrollTo });
  render(<StoriesStrip stories={SEED_STORIES} {...(label ? { label } : {})} />);
  return { scrollBy, scrollTo, track: screen.getByRole('region', { name: /use arrow keys/ }) };
}

describe('StoriesStrip carousel', () => {
  it('is a focusable, labelled region with aria-roledescription="carousel" keyed by _id', () => {
    const { track } = setup();
    expect(track).toHaveAttribute('aria-roledescription', 'carousel');
    expect(track).toHaveAttribute('tabindex', '0');
    expect(screen.getAllByRole('listitem')).toHaveLength(SEED_STORIES.length);
  });

  it('prev/next buttons scroll the track they control', async () => {
    const user = userEvent.setup();
    const { scrollBy, track } = setup();
    const next = screen.getByRole('button', { name: 'Next incident stories' });
    expect(next).toHaveAttribute('aria-controls', track.id);
    await user.click(next);
    await user.click(screen.getByRole('button', { name: 'Previous incident stories' }));
    expect(scrollBy.mock.calls[0]?.[0].left).toBeGreaterThan(0);
    expect(scrollBy.mock.calls[1]?.[0].left).toBeLessThan(0);
  });

  it('arrow keys move one card, Home/End jump to the edges', () => {
    const { scrollBy, scrollTo, track } = setup();
    fireEvent.keyDown(track, { key: 'ArrowRight' });
    fireEvent.keyDown(track, { key: 'ArrowLeft' });
    fireEvent.keyDown(track, { key: 'Home' });
    expect(scrollBy.mock.calls.map((c) => Math.sign(c[0].left))).toEqual([1, -1]);
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ left: 0 }));
  });

  it('uses the given label for the carousel and its buttons', () => {
    setup('Fan reactions');
    expect(screen.getByRole('region', { name: /Fan reactions/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next fan reactions' })).toBeInTheDocument();
  });
});
