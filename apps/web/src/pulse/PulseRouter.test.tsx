import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openPulse, stubBrowser } from './renderPulse';
import { stubFetch } from './testing';

beforeEach(() => {
  stubBrowser();
  stubFetch({ 'GET /api/v2/pulse/dossiers': () => ({ body: { items: [], total: 0 } }) });
});
afterEach(() => vi.unstubAllGlobals());

describe('/pulse shell', () => {
  it('has one of each landmark and a skip link that targets main', () => {
    openPulse('/pulse');
    expect(screen.getAllByRole('banner')).toHaveLength(1);
    expect(screen.getAllByRole('contentinfo')).toHaveLength(1);
    expect(screen.getByRole('navigation', { name: 'Pulse' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', `#${screen.getByRole('main').id}`);
  });

  it('moves focus to main and changes the title on navigation', async () => {
    openPulse('/pulse');
    expect(document.title).toBe('Home · S3T Pulse');
    await userEvent.click(within(screen.getByRole('navigation')).getByRole('link', { name: 'Reels' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Handcam reels' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveFocus();
    await waitFor(() => expect(document.title).toBe('Handcam reels · S3T Pulse'));
  });

  it('exposes the theme as a pressed state', async () => {
    const { container } = openPulse('/pulse');
    const toggle = screen.getByRole('button', { name: 'Dark theme' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(container.querySelector('.pulse')).toHaveAttribute('data-theme', 'dark');
  });

  it('keeps the shell around unknown addresses', () => {
    openPulse('/pulse/nope');
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Pulse' })).toBeInTheDocument();
  });
});
