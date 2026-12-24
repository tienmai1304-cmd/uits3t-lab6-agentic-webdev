import { toggleTheme, useTheme } from '../lib/theme';

/** The same button on the lab pages and in Pulse: both show and change one shared theme. */
export function ThemeToggle() {
  const theme = useTheme();
  return (
    <button type="button" className="btn btn--ghost" aria-pressed={theme === 'dark'} onClick={toggleTheme}>
      Dark theme
    </button>
  );
}
