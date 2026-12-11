import type { Stat } from './data';

export function StatTile({ stat, dark = false }: { stat: Stat; dark?: boolean }) {
  return (
    <figure className={`stat${dark ? ' stat--dark' : ''}`}>
      <p className="stat-value">{stat.value}</p>
      <figcaption>
        {stat.label}
        <cite className="mono">{stat.source}</cite>
      </figcaption>
    </figure>
  );
}
