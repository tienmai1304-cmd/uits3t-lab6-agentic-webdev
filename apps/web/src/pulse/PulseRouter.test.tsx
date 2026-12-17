import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PulseRouter from './PulseRouter';

beforeEach(() => {
  localStorage.clear();
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
});

function renderPulse(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="pulse/*" element={<PulseRouter />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('/pulse shell', () => {
  it('has one of each landmark and a skip link that targets main', () => {
    renderPulse('/pulse');
    expect(screen.getAllByRole('banner')).toHaveLength(1);
    expect(screen.getAllByRole('contentinfo')).toHaveLength(1);
    expect(screen.getByRole('navigation', { name: 'Pulse' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', `#${screen.getByRole('main').id}`);
  });

  it('moves focus to main and changes the title on navigation', async () => {
    renderPulse('/pulse');
    expect(document.title).toBe('Home · S3T Pulse');
    await userEvent.click(within(screen.getByRole('navigation')).getByRole('link', { name: 'Reels' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Handcam reels' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveFocus();
    await waitFor(() => expect(document.title).toBe('Handcam reels · S3T Pulse'));
  });

  it('exposes the theme as a pressed state', async () => {
    const { container } = renderPulse('/pulse');
    const toggle = screen.getByRole('button', { name: 'Dark theme' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(container.querySelector('.pulse')).toHaveAttribute('data-theme', 'dark');
  });

  it('keeps the shell around unknown addresses', () => {
    renderPulse('/pulse/nope');
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Pulse' })).toBeInTheDocument();
  });
});
