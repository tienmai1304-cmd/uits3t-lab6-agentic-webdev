import { CHALLENGES } from './data';

/** Live-defense practice: try first, then reveal the reference answer. */
export function ChallengeBank() {
  return (
    <ul className="challenge-grid plain-list">
      {CHALLENGES.map((c, i) => (
        <li key={c.id} className={`card${i === 1 || i === 2 ? ' card--dark' : ''}`}>
          <h3>
            <span className={`tag${i === 1 || i === 2 ? ' tag--light' : ''}`}>Challenge {c.id}</span> {c.title}
          </h3>
          <p>{c.context}</p>
          <details>
            <summary>Show reference answer</summary>
            <p>{c.answer}</p>
          </details>
        </li>
      ))}
    </ul>
  );
}
