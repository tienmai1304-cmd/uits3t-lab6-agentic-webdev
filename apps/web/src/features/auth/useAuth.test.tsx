import { act, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { AuthClient } from './authClient';
import { useAuth } from './useAuth';

function fakeClient() {
  let listener: ((u: { uid: string; email: string; displayName: string | null } | null) => void) | null = null;
  const unsubscribe = vi.fn();
  const client: AuthClient = {
    mode: 'demo',
    onChange: vi.fn((l) => {
      listener = l;
      return unsubscribe;
    }),
    signIn: vi.fn(),
    register: vi.fn(),
    signOut: vi.fn(),
    getIdToken: vi.fn(),
  };
  return { client, unsubscribe, push: (u: Parameters<NonNullable<typeof listener>>[0]) => listener?.(u) };
}

function Harness({ client }: { client: AuthClient }) {
  const [username, setUsername] = useState('');
  const { user } = useAuth(client);
  return (
    <>
      <label htmlFor="u">Username</label>
      <input id="u" value={username} onChange={(e) => setUsername(e.target.value)} />
      <p>{user ? user.email : 'signed out'}</p>
    </>
  );
}

describe('useAuth', () => {
  it('subscribes once even while the user types (no keystroke storm)', async () => {
    const { client } = fakeClient();
    render(<Harness client={client} />);
    const input = screen.getByLabelText('Username');
    const { fireEvent } = await import('@testing-library/react');
    for (const ch of 'tien') fireEvent.change(input, { target: { value: ch } });
    expect(client.onChange).toHaveBeenCalledTimes(1);
  });

  it('reflects pushed auth state and unsubscribes on unmount', () => {
    const { client, unsubscribe, push } = fakeClient();
    const { unmount } = render(<Harness client={client} />);
    act(() => push({ uid: '1', email: 'a@uit.edu.vn', displayName: null }));
    expect(screen.getByText('a@uit.edu.vn')).toBeInTheDocument();
    unmount();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});
