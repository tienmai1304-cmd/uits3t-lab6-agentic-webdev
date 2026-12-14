import type { Streak } from './computeStreak';
import { OUTCOME_WORD, plural } from './format';

interface Props {
  club: string;
  streak: Streak;
}

/** The big number. aria-live="polite" + aria-atomic so a new defeat is announced as one sentence. */
export function StreakCounter({ club, streak }: Props) {
  const formWords = streak.recent.map((r) => OUTCOME_WORD[r.outcome]).join(', ');
  return (
    <div className="card card--dark streak-card">
      <p className="streak-count" aria-live="polite" aria-atomic="true">
        <span className="streak-num">{streak.current}</span>{' '}
        <span className="streak-label">
          {streak.current === 1 ? 'league defeat in a row' : 'league defeats in a row'} for {club}
        </span>
      </p>
      <p className="mono streak-meta">
        Longest this season: {plural(streak.longest, 'defeat')} · {plural(streak.played, 'match', 'matches')} played
      </p>
      <div className="streak-form">
        <span className="mono">Form</span>
        <ol className="form-list" aria-label={`Last ${streak.recent.length} results, oldest first`}>
          {streak.recent.map((r) => (
            <li key={r.id} className={`form-chip form-chip--${r.outcome}`}>
              <span aria-hidden="true">{r.outcome}</span>
              <span className="visually-hidden">{OUTCOME_WORD[r.outcome]}</span>
            </li>
          ))}
        </ol>
        <span className="visually-hidden">{formWords ? `Recent form: ${formWords}.` : 'No matches played yet.'}</span>
      </div>
    </div>
  );
}
