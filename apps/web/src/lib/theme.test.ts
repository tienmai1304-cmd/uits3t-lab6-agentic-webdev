import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** A system setting that can change while the page is open. */
let systemDark = false;
let mediaListeners = new Set<() => void>();
function setSystem(dark: boolean) {
  systemDark = dark;
  act(() => mediaListeners.forEach((l) => l()));
}

let cleanup = () => {};
/** A fresh page load: the module reads the storage again. */
async function load() {
  cleanup();
  vi.resetModules();
  const mod = await import('./theme');
  cleanup = mod.initTheme();
  return mod;
}
const shown = () => document.documentElement.dataset.theme;

beforeEach(() => {
  localStorage.clear();
  systemDark = false;
  mediaListeners = new Set();
  vi.stubGlobal('matchMedia', () => ({
    get matches() {
      return systemDark;
    },
    addEventListener: (_: string, l: () => void) => mediaListeners.add(l),
    removeEventListener: (_: string, l: () => void) => mediaListeners.delete(l),
  }));
});
afterEach(() => {
  cleanup();
  cleanup = () => {};
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.theme;
});

describe('shared theme', () => {
  it('follows the system, also when it changes live, and saves nothing by itself', async () => {
    systemDark = true;
    await load();
    expect(shown()).toBe('dark');
    setSystem(false);
    expect(shown()).toBe('light');
    setSystem(true);
    expect(shown()).toBe('dark');
    expect(localStorage).toHaveLength(0);
  });

  it('a press on the toggle is saved and wins over the system from then on', async () => {
    const { toggleTheme, THEME_CHOICE_KEY } = await load();
    toggleTheme();
    expect(shown()).toBe('dark');
    expect(localStorage.getItem(THEME_CHOICE_KEY)).toBe('"dark"');
    setSystem(true);
    toggleTheme();
    expect(shown()).toBe('light');
    await load();
    expect(shown()).toBe('light');
  });

  it('an old pulse.theme value is not a choice', async () => {
    localStorage.setItem('pulse.theme', '"dark"');
    await load();
    expect(shown()).toBe('light');
    setSystem(true);
    expect(shown()).toBe('dark');
  });

  it('ignores a corrupted stored theme', async () => {
    localStorage.setItem('theme.choice', '"<script>"');
    await load();
    expect(shown()).toBe('light');
  });

  it('takes over a choice made in another tab', async () => {
    const { useTheme } = await load();
    const { result } = renderHook(() => useTheme());
    localStorage.setItem('theme.choice', '"dark"');
    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: 'theme.choice' })));
    expect(shown()).toBe('dark');
    expect(result.current).toBe('dark');
  });

  it('still works for this visit when the storage is disabled', async () => {
    const { toggleTheme } = await load();
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('disabled');
    });
    toggleTheme();
    expect(shown()).toBe('dark');
    setItem.mockRestore();
  });
});
