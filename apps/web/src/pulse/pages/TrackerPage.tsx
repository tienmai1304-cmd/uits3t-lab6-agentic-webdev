import { usePageTitle } from '../hooks/usePageTitle';

export default function TrackerPage() {
  usePageTitle('Man Dan FC tracker');
  return (
    <section aria-labelledby="tracker-title">
      <h1 id="tracker-title">Man Dan FC tracker</h1>
      <p>The live streak counter and league table will appear here.</p>
    </section>
  );
}
