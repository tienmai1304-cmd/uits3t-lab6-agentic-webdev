import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tagRoute } from '../../lib/observability';
import { routePattern } from '../routePattern';
import { PulseErrorBoundary } from './PulseErrorBoundary';

let failure: Error | null;
function Fragile() {
  if (failure) throw failure;
  return <h1>Recovered</h1>;
}

beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

const open = () =>
  render(
    <MemoryRouter initialEntries={['/pulse/reels']}>
      <nav>
        <Link to="/pulse">Home</Link>
      </nav>
      <PulseErrorBoundary>
        <Routes>
          <Route path="/pulse" element={<h1>Pulse home</h1>} />
          <Route path="/pulse/reels" element={<Fragile />} />
        </Routes>
      </PulseErrorBoundary>
    </MemoryRouter>,
  );

describe('PulseErrorBoundary', () => {
  it('keeps the navigation, and "Try again" renders the page again', async () => {
    failure = new Error('boom');
    open();
    expect(screen.getByRole('alert')).toHaveTextContent('This page stopped working');
    expect(screen.getByRole('link', { name: 'Home' })).toBeInTheDocument();
    expect(screen.queryByText(/boom/)).not.toBeInTheDocument();
    failure = null;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByRole('heading', { name: 'Recovered' })).toBeInTheDocument();
  });

  it('going to another page leaves the error behind', async () => {
    failure = new Error('boom');
    open();
    await userEvent.click(screen.getByRole('link', { name: 'Home' }));
    expect(await screen.findByRole('heading', { name: 'Pulse home' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('a chunk removed by a new deployment asks for a reload', () => {
    failure = new TypeError('Failed to fetch dynamically imported module: /assets/ReelsPage-1.js');
    open();
    expect(screen.getByRole('button', { name: 'Reload page' })).toBeInTheDocument();
  });
});

describe('route tags', () => {
  it('replaces ids and trailing slashes', () => {
    expect(routePattern('/pulse/dossier/64b000000000000000000001')).toBe('/pulse/dossier/:id');
    expect(routePattern('/pulse/')).toBe('/pulse');
    expect(routePattern('/')).toBe('/');
  });

  it('sets both tags and removes them on cleanup', () => {
    const setTag = vi.fn();
    tagRoute('pulse', '/pulse/reels', setTag)();
    expect(setTag.mock.calls).toEqual([['app.area', 'pulse'], ['route', '/pulse/reels'], ['app.area', undefined], ['route', undefined]]);
  });
});
