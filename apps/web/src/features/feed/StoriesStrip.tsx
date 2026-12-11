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

/** Horizontally scrolling, keyboard-reachable list of player incident logs. */
export function StoriesStrip({ stories }: { stories: readonly Story[] }) {
  return (
    <section aria-label="Incident stories">
      <ul className="stories" tabIndex={0} aria-label="Stories, scroll horizontally">
        {stories.map((s) => (
          <StoryChip key={s._id} story={s} />
        ))}
      </ul>
    </section>
  );
}
