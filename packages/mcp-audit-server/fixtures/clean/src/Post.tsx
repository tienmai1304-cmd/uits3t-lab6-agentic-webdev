export function Post({ liked, toggle }: { liked: boolean; toggle: () => void }) {
  return (
    <button type="button" aria-pressed={liked} aria-label="Like post" onClick={toggle}>
      Like
    </button>
  );
}
