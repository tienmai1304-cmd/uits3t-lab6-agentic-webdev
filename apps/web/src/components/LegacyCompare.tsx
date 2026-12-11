interface LegacyCompareProps {
  legacy: readonly string[];
  modern: readonly string[];
}

/** Two-column "removed legacy bug" vs "production standard" panel. */
export function LegacyCompare({ legacy, modern }: LegacyCompareProps) {
  return (
    <div className="compare">
      <div className="card">
        <h3>
          <span className="badge badge--bad">Eliminated</span> Legacy anti-patterns
        </h3>
        <ul>
          {legacy.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </div>
      <div className="card card--dark">
        <h3>
          <span className="tag">Production standard</span>
        </h3>
        <ul>
          {modern.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
