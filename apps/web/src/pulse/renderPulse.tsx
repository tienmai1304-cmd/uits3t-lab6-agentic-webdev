import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { vi } from 'vitest';
import { getAuthClient } from '../features/auth';
import PulseRouter from './PulseRouter';

/** Test helper: the parts of the browser jsdom does not implement. */
export function stubBrowser() {
  localStorage.clear();
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false;
  };
}

/** Test helper: mounts the real router at `path`. */
export function openPulse(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="pulse/*" element={<PulseRouter />} />
      </Routes>
    </MemoryRouter>,
  );
}

export async function registerDemoUser() {
  return (await getAuthClient()).register(`${crypto.randomUUID()}@uit.edu.vn`, 'supersecret', 'tester');
}
