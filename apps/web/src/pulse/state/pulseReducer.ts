export type Theme = 'light' | 'dark';

export interface Petition {
  /** Highest count the server has confirmed. Signatures are never withdrawn, so counts only grow. */
  count: number;
  /** Count shown while our own signature is on its way; null when nothing is pending. */
  optimistic: number | null;
  signed: boolean;
  error: string | null;
}

/** UI state shared across /pulse routes. Fetched pages live in useResource; only live counters are here. */
export interface PulseState {
  petitions: Readonly<Record<string, Petition>>;
  theme: Theme;
  /** Evidence drawer on narrow dossier pages. */
  drawerOpen: boolean;
  authOpen: boolean;
  /** Last message for the polite live region in the shell. */
  notice: string;
}

export type PulseAction =
  | { type: 'theme/toggled' }
  | { type: 'drawer/set'; open: boolean }
  | { type: 'auth/set'; open: boolean }
  | { type: 'notice/set'; message: string }
  /** Any count from the server: page load, realtime event or HTTP answer. */
  | { type: 'petition/synced'; id: string; count: number }
  | { type: 'petition/signed'; id: string; count?: number }
  | { type: 'petition/signing'; id: string }
  | { type: 'petition/failed'; id: string; error: string }
  /** Another account: what the previous one signed no longer applies. */
  | { type: 'petition/forgotten' };

const NO_PETITION: Petition = { count: 0, optimistic: null, signed: false, error: null };
export const selectPetition = (state: PulseState, id: string): Petition => state.petitions[id] ?? NO_PETITION;
/** The number to show. Taking the maximum means an echo of our own signature is never added twice. */
export const visibleCount = (p: Petition) => Math.max(p.count, p.optimistic ?? 0);

function patchPetition(state: PulseState, id: string, patch: Partial<Petition>): PulseState {
  const current = selectPetition(state, id);
  const next = { ...current, ...patch };
  const same = (Object.keys(next) as (keyof Petition)[]).every((k) => next[k] === current[k]);
  return same && state.petitions[id] ? state : { ...state, petitions: { ...state.petitions, [id]: next } };
}

export function initPulse(theme: Theme): PulseState {
  return { petitions: {}, theme, drawerOpen: false, authOpen: false, notice: '' };
}

/** Pure. Returns the same reference when nothing changes, so consumers can bail out of rendering. */
export function pulseReducer(state: PulseState, action: PulseAction): PulseState {
  switch (action.type) {
    case 'theme/toggled':
      return { ...state, theme: state.theme === 'light' ? 'dark' : 'light' };
    case 'drawer/set':
      return state.drawerOpen === action.open ? state : { ...state, drawerOpen: action.open };
    case 'auth/set':
      return state.authOpen === action.open ? state : { ...state, authOpen: action.open };
    case 'notice/set':
      return state.notice === action.message ? state : { ...state, notice: action.message };
    case 'petition/synced':
      // Events can arrive out of order; a lower count is an old one.
      return patchPetition(state, action.id, { count: Math.max(selectPetition(state, action.id).count, action.count) });
    case 'petition/signing': {
      const current = selectPetition(state, action.id);
      if (current.signed || current.optimistic !== null) return state;
      return patchPetition(state, action.id, { optimistic: current.count + 1, error: null });
    }
    case 'petition/signed': {
      const count = Math.max(selectPetition(state, action.id).count, action.count ?? 0);
      return patchPetition(state, action.id, { count, signed: true, optimistic: null, error: null });
    }
    case 'petition/failed':
      return patchPetition(state, action.id, { optimistic: null, error: action.error });
    case 'petition/forgotten':
      return {
        ...state,
        petitions: Object.fromEntries(Object.entries(state.petitions).map(([id, p]) => [id, { ...NO_PETITION, count: p.count }])),
      };
  }
}
