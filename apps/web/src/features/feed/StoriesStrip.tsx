import { useEffect, useId, useRef } from 'react';
import type { Story, StoryProps } from '../../types/post';

function StoryChip({ story }: StoryProps) {
  return (
    <li className="story">
      <span className="story-avatar" aria-hidden="true">
        {story.player.slice(0, 2).toUpperCase()}
      </span>
      <span className="story-player">{story.player}</span>
      <span className="story-headline">{story.headline}</span>
    </li>
  );
}

type Direction = -1 | 1;

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Width of one story card plus the flex gap, so one arrow press moves one card. */
function cardStep(track: HTMLElement): number {
  const first = track.querySelector<HTMLElement>('.story');
  const gap = Number.parseFloat(getComputedStyle(track.querySelector('.stories') ?? track).columnGap) || 16;
  return (first?.offsetWidth || 160) + gap;
}

function scrollTrack(track: HTMLElement, amount: number) {
  track.scrollBy?.({ left: amount, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
}

interface StoriesStripProps {
  stories: readonly Story[];
  /** Accessible name of the carousel, e.g. "Incident stories" or "Fan reactions". */
  label?: string;
}

/**
 * Stories carousel (WAI-ARIA APG pattern): a focusable, labelled region with
 * aria-roledescription="carousel", prev/next buttons that page through the
 * track, and ←/→ (one card) plus Home/End when the track has focus.
 */
export function StoriesStrip({ stories, label = 'Incident stories' }: StoriesStripProps) {
  const trackId = useId();
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    // Native listener: keeps the region semantics without a handler on a non-interactive role.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        scrollTrack(track, (e.key === 'ArrowRight' ? 1 : -1) * cardStep(track));
      } else if (e.key === 'Home' || e.key === 'End') {
        e.preventDefault();
        track.scrollTo?.({ left: e.key === 'Home' ? 0 : track.scrollWidth, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      }
    };
    track.addEventListener('keydown', onKey);
    return () => track.removeEventListener('keydown', onKey);
  }, []);

  const page = (dir: Direction) => {
    const track = trackRef.current;
    if (!track) return;
    scrollTrack(track, dir * Math.max(cardStep(track), track.clientWidth * 0.8));
  };

  return (
    <div className="stories-carousel">
      <div className="stories-controls">
        <button type="button" className="stories-nav" aria-controls={trackId} aria-label={`Previous ${label.toLowerCase()}`} onClick={() => page(-1)}>
          <span aria-hidden="true">←</span>
        </button>
        <button type="button" className="stories-nav" aria-controls={trackId} aria-label={`Next ${label.toLowerCase()}`} onClick={() => page(1)}>
          <span aria-hidden="true">→</span>
        </button>
      </div>
      <div
        id={trackId}
        ref={trackRef}
        role="region"
        aria-roledescription="carousel"
        aria-label={`${label}, use arrow keys to scroll`}
        tabIndex={0}
        className="stories-scroll"
      >
        <ul className="stories">
          {stories.map((s) => (
            <StoryChip key={s._id} story={s} />
          ))}
        </ul>
      </div>
    </div>
  );
}
