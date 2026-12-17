import { Link } from 'react-router';
import { usePageTitle } from '../hooks/usePageTitle';

export function PulseHome() {
  usePageTitle('Home');
  return (
    <>
      <section className="pulse-hero" aria-labelledby="pulse-title">
        <h1 id="pulse-title">
          Check the evidence <span className="tag">before you share it</span>
        </h1>
        <p>
          Dossiers pair handcam recordings with recoil telemetry so anyone can repeat the comparison. Read one, then decide whether to
          sign its petition.
        </p>
        <div className="pulse-actions">
          <Link className="btn" to="/pulse/dossiers">
            Browse dossiers
          </Link>
          <Link className="btn btn--ghost" to="/pulse/reels">
            Watch handcam reels
          </Link>
        </div>
      </section>
    </>
  );
}
