import { Link } from 'react-router';
import { usePageTitle } from '../hooks/usePageTitle';

export function PulseNotFound() {
  usePageTitle('Page not found');
  return (
    <section aria-labelledby="nf-title">
      <h1 id="nf-title">Page not found</h1>
      <p>
        This address does not match a Pulse page. <Link to="/pulse/dossiers">Browse the dossiers</Link> instead.
      </p>
    </section>
  );
}
