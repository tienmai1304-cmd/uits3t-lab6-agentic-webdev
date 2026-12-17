import { useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { Logo } from '../../components/Logo';
import { tagRoute } from '../../lib/observability';
import { AgentBridge } from '../agent/AgentBridge';
import { ConsentProvider } from '../agent/ConsentProvider';
import { usePulseDispatch, usePulseState } from '../state/contexts';
import { routePattern } from '../routePattern';
import { AuthControls } from './AuthControls';
import { PulseErrorBoundary } from './PulseErrorBoundary';

const NAV = [
  { to: '/pulse', label: 'Home', end: true },
  { to: '/pulse/dossiers', label: 'Dossiers', end: false },
  { to: '/pulse/reels', label: 'Reels', end: false },
  { to: '/pulse/tracker', label: 'Man Dan FC', end: false },
] as const;

/** Shell for every /pulse route: skip link, banner, navigation, main, footer and one live region. */
export function PulseLayout() {
  const { theme, notice } = usePulseState();
  const dispatch = usePulseDispatch();
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const previousPath = useRef(pathname);

  // Errors and Core Web Vitals are then grouped per Pulse page.
  useEffect(() => tagRoute('pulse', routePattern(pathname)), [pathname]);

  // A client-side navigation moves no focus by itself, so screen readers would stay on the old link.
  useEffect(() => {
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;
    mainRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <div className="pulse" data-theme={theme}>
      <a className="skip-link" href="#pulse-main">
        Skip to content
      </a>
      <header className="pulse-header">
        <Link className="pulse-brand" to="/pulse" aria-label="S3T Lab6 Pulse home">
          <Logo />
          <span className="tag">Pulse</span>
        </Link>
        <nav aria-label="Pulse">
          <ul className="nav-list">
            {NAV.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to} end={item.end} className="nav-link">
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="pulse-tools">
          <button
            type="button"
            className="btn btn--ghost"
            aria-pressed={theme === 'dark'}
            onClick={() => dispatch({ type: 'theme/toggled' })}
          >
            Dark theme
          </button>
          <AuthControls />
        </div>
      </header>
      <ConsentProvider>
        <AgentBridge />
      </ConsentProvider>
      <main id="pulse-main" ref={mainRef} tabIndex={-1}>
        <PulseErrorBoundary>
          <Outlet />
        </PulseErrorBoundary>
      </main>
      <p role="status" className={notice ? 'pulse-notice' : 'visually-hidden'}>
        {notice}
      </p>
      <footer className="pulse-footer">
        <p>S3T Pulse is a UIT course project. Demo dossiers, reels and league results are synthetic.</p>
        <p>
          <Link to="/">All lab exercises</Link>
        </p>
      </footer>
    </div>
  );
}
