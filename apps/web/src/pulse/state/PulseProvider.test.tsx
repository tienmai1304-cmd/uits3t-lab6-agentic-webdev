import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Profiler } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { usePulseDispatch, usePulseState } from './contexts';
import { PulseProvider, THEME_KEY } from './PulseProvider';

beforeEach(() => localStorage.clear());

function ThemeButton() {
  const dispatch = usePulseDispatch();
  return (
    <button type="button" onClick={() => dispatch({ type: 'theme/toggled' })}>
      toggle
    </button>
  );
}
function ThemeReadout() {
  return <output>{usePulseState().theme}</output>;
}

describe('PulseProvider', () => {
  it('does not re-render dispatch-only consumers when state changes, and persists the theme', async () => {
    const onRender = vi.fn();
    render(
      <PulseProvider>
        <Profiler id="dispatch-only" onRender={onRender}>
          <ThemeButton />
        </Profiler>
        <ThemeReadout />
      </PulseProvider>,
    );
    await act(async () => {}); // let the auth client resolve
    onRender.mockClear();
    await userEvent.click(screen.getByRole('button', { name: 'toggle' }));
    expect(screen.getByRole('status')).toHaveTextContent('dark');
    expect(onRender).not.toHaveBeenCalled();
    expect(localStorage.getItem(THEME_KEY)).toBe('"dark"');
  });

  it('ignores a corrupted stored theme', () => {
    localStorage.setItem(THEME_KEY, '"<script>"');
    render(
      <PulseProvider>
        <ThemeReadout />
      </PulseProvider>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('light');
  });

  it('throws a helpful error outside the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<ThemeReadout />)).toThrow('usePulseState must be used inside <PulseProvider>');
    vi.restoreAllMocks();
  });
});
