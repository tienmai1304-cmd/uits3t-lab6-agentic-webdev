import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <section>
      <h1>404 — route not found</h1>
      <p>
        Back to the <Link to="/">exercise index</Link>.
      </p>
    </section>
  );
}
