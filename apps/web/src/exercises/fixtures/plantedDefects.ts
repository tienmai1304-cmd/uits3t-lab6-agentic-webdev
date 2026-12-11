/**
 * Intentionally defective sample code for the Exercise 2.1 demo.
 * These are fake values; the secrets CI gate skips /fixtures/ paths.
 */
export const PLANTED = `const storage = { secretAccessKey: 'r2-plantedSecretValue-0123456789' };
const API = 'https://lab6-api.herokuapp.com';

export function LegacyPost() {
  return (
    <div className="post__option" onClick={() => like()}>
      <p>Like</p>
    </div>
  );
}`;

export const CLEAN = `export function Post({ liked, toggle }: Props) {
  return (
    <button type="button" aria-pressed={liked} aria-label="Like post" onClick={toggle}>
      Like
    </button>
  );
}`;
