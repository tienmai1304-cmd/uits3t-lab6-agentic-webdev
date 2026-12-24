import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Profiler } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { usePulseDispatch, usePulseState } from './contexts';
import { PulseProvider } from './PulseProvider';

beforeEach(() => localStorage.clear());

function DrawerButton() {
  const dispatch = usePulseDispatch();
  return (
    <button type="button" onClick={() => dispatch({ type: 'drawer/set', open: true })}>
      open
    </button>
  );
}
function DrawerReadout() {
  return <output>{usePulseState().drawerOpen ? 'open' : 'closed'}</output>;
}

describe('PulseProvider', () => {
  it('does not re-render dispatch-only consumers when state changes', async () => {
    const onRender = vi.fn();
    render(
      <PulseProvider>
        <Profiler id="dispatch-only" onRender={onRender}>
          <DrawerButton />
        </Profiler>
        <DrawerReadout />
      </PulseProvider>,
    );
    await act(async () => {}); // let the auth client resolve
    onRender.mockClear();
    await userEvent.click(screen.getByRole('button', { name: 'open' }));
    expect(screen.getByRole('status')).toHaveTextContent('open');
    expect(onRender).not.toHaveBeenCalled();
  });

  it('leaves the theme alone: opening Pulse saves no choice', async () => {
    render(
      <PulseProvider>
        <DrawerReadout />
      </PulseProvider>,
    );
    await act(async () => {});
    expect(localStorage).toHaveLength(0);
  });

  it('throws a helpful error outside the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<DrawerReadout />)).toThrow('usePulseState must be used inside <PulseProvider>');
    vi.restoreAllMocks();
  });
});
