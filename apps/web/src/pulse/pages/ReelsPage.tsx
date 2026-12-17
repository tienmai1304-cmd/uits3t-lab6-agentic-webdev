import { usePageTitle } from '../hooks/usePageTitle';

export default function ReelsPage() {
  usePageTitle('Handcam reels');
  return (
    <section aria-labelledby="reels-title">
      <h1 id="reels-title">Handcam reels</h1>
      <p>No reels have been published yet.</p>
    </section>
  );
}
