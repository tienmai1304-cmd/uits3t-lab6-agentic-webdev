export type Theme = 'light' | 'dark';

/** UI state shared across /pulse routes. Server data lives in useResource, not here. */
export interface PulseState {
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
  | { type: 'notice/set'; message: string };

export function initPulse(theme: Theme): PulseState {
  return { theme, drawerOpen: false, authOpen: false, notice: '' };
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
  }
}
