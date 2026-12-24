import { useSyncExternalStore } from 'react';
import { z } from 'zod';
import { readStored } from '../hooks/useStoredState';

export type Theme = 'light' | 'dark';

/**
 * Written only when somebody presses the toggle. The older "pulse.theme" key is not read:
 * Pulse saved it on every visit, so it says nothing about what the person wanted.
 */
export const THEME_CHOICE_KEY = 'theme.choice';
const DARK_QUERY = '(prefers-color-scheme: dark)';

const readChoice = (): Theme | null => readStored(THEME_CHOICE_KEY, z.enum(['light', 'dark']).nullable(), null);
const systemTheme = (): Theme => (window.matchMedia?.(DARK_QUERY).matches ? 'dark' : 'light');

let choice = readChoice();
let theme = choice ?? systemTheme();
const listeners = new Set<() => void>();

/** The saved choice, or else what the system asks for. One attribute on <html> themes every page. */
function update() {
  theme = choice ?? systemTheme();
  document.documentElement.dataset.theme = theme;
  listeners.forEach((listener) => listener());
}

/**
 * Called in main.tsx before React renders, so the first paint of the app has the right colours.
 * (The CSP allows no inline script; until this module runs, tokens.css follows the system.)
 * Returns the cleanup.
 */
export function initTheme(): () => void {
  const media = window.matchMedia?.(DARK_QUERY);
  const onStorage = (e: StorageEvent) => {
    // Another tab changed the choice; `key` is null when the storage was cleared.
    if (e.key !== null && e.key !== THEME_CHOICE_KEY) return;
    choice = readChoice();
    update();
  };
  choice = readChoice();
  update();
  media?.addEventListener('change', update);
  window.addEventListener('storage', onStorage);
  return () => {
    media?.removeEventListener('change', update);
    window.removeEventListener('storage', onStorage);
  };
}

export function toggleTheme(): void {
  choice = theme === 'dark' ? 'light' : 'dark';
  try {
    localStorage.setItem(THEME_CHOICE_KEY, JSON.stringify(choice));
  } catch {
    // Storage disabled: the choice lasts for this visit only.
  }
  update();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const useTheme = (): Theme => useSyncExternalStore(subscribe, () => theme);
