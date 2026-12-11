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
    <div role="region" aria-label="Incident stories, scroll horizontally" tabIndex={0} className="stories-scroll">
      <ul className="stories">
        {stories.map((s) => (
          <StoryChip key={s._id} story={s} />
        ))}
      </ul>
    </div>
  );
}
