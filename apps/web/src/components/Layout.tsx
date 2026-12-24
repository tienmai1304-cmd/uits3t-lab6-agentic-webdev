import { NavLink, Outlet, Link } from 'react-router';
import { Logo } from './Logo';
import { ThemeToggle } from './ThemeToggle';

const NAV = [
  { to: '/exercises/0-1', label: 'Ex 0' },
  { to: '/exercises/1-1', label: 'Ex 1' },
  { to: '/exercises/2-1', label: 'Ex 2' },
  { to: '/exercises/3-1', label: 'Ex 3' },
  { to: '/homework/1', label: 'HW 1' },
  { to: '/homework/2', label: 'HW 2' },
  { to: '/homework/3', label: 'HW 3' },
  { to: '/pulse', label: 'Pulse' },
] as const;

export function Layout() {
  return (
    <div className="page">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <div className="frame">
        <header className="site-header">
          <Link to="/" aria-label="S3T Lab6 home">
            <Logo />
          </Link>
          <nav aria-label="Primary">
            <ul className="nav-list">
              {NAV.map((item) => (
                <li key={item.to}>
                  <NavLink to={item.to} className="nav-link">
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className="site-tools">
            <ThemeToggle />
            <a className="btn btn--ghost" href="https://github.com/tienmai1304-cmd/uits3t-lab6-agentic-webdev" rel="noreferrer" target="_blank">
              View repo
            </a>
          </div>
        </header>
        <main id="main" tabIndex={-1}>
          <Outlet />
        </main>
        <footer className="site-footer">
          <Logo />
          <p className="mono">UIT · S3T · Lab 6 — Generate with AI. Verify with Engineering.</p>
        </footer>
      </div>
    </div>
  );
}
