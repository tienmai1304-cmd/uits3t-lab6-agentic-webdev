import { createContext, use, type Dispatch } from 'react';
import type { AuthSession } from '../../features/auth/useAuthSession';
import type { League } from '../../features/streak/useMatchday';
import type { PulseAction, PulseState } from './pulseReducer';

/**
 * Split context: components that only dispatch never re-render when state
 * changes, because `dispatch` keeps one identity for the provider's lifetime.
 */
export const PulseStateContext = createContext<PulseState | null>(null);
export const PulseDispatchContext = createContext<Dispatch<PulseAction> | null>(null);
export const SessionContext = createContext<AuthSession | null>(null);
/** Lives in the shell, so the streak keeps counting while another Pulse page is open. */
export const LeagueContext = createContext<League | null>(null);

function required<T>(value: T | null, hook: string): T {
  if (value === null) throw new Error(`${hook} must be used inside <PulseProvider>`);
  return value;
}

export const usePulseState = () => required(use(PulseStateContext), 'usePulseState');
export const usePulseDispatch = () => required(use(PulseDispatchContext), 'usePulseDispatch');
export const useSession = () => required(use(SessionContext), 'useSession');
export const useLeague = () => required(use(LeagueContext), 'useLeague');
