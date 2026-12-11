import { useId } from 'react';
import { z } from 'zod';
import { useStoredState } from '../../hooks/useStoredState';
import { CHECKLIST } from './data';

const STORAGE_KEY = 'lab6.career.self-audit';
const CheckedSchema = z.array(z.string());

/** Personal readiness checklist; progress is kept in this browser only. */
export function SelfAudit() {
  const id = useId();
  const [checked, setChecked] = useStoredState(STORAGE_KEY, CheckedSchema, []);
  const done = CHECKLIST.filter((c) => checked.includes(c.id)).length;
  const percent = Math.round((done / CHECKLIST.length) * 100);

  const toggle = (itemId: string) =>
    setChecked((prev) => (prev.includes(itemId) ? prev.filter((x) => x !== itemId) : [...prev, itemId]));

  return (
    <div className="card self-audit">
      <fieldset>
        <legend>Am I a high-verification engineer?</legend>
        <ul className="plain-list check-list">
          {CHECKLIST.map((item) => {
            const inputId = `${id}-${item.id}`;
            return (
              <li key={item.id}>
                <input id={inputId} type="checkbox" checked={checked.includes(item.id)} onChange={() => toggle(item.id)} />
                <label htmlFor={inputId}>{item.text}</label>
              </li>
            );
          })}
        </ul>
      </fieldset>
      <div className="self-score">
        <p className="mono" aria-live="polite">
          Readiness: {done}/{CHECKLIST.length} ({percent}%)
        </p>
        <meter min={0} max={CHECKLIST.length} low={4} high={8} optimum={10} value={done} aria-label="Readiness score" />
        <button type="button" className="btn btn--ghost btn--small" onClick={() => setChecked([])} disabled={done === 0}>
          Reset
        </button>
      </div>
    </div>
  );
}
