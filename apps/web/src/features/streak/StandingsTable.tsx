import { movementArrow, movementText, ordinal } from './format';
import { goalDifference, rankTable } from './relegation';
import type { StandingRow } from './schemas';

interface Props {
  table: readonly StandingRow[];
  previous?: readonly StandingRow[] | undefined;
  club: string;
  matchday: number;
  relegationSpots: number;
}

/** Full league table: <caption>, scoped headers, drop zone marked in text (not colour only). */
export function StandingsTable({ table, previous, club, matchday, relegationSpots }: Props) {
  const ranked = rankTable(table);
  const before = previous ? rankTable(previous).map((r) => r.club) : null;
  const safe = ranked.length - relegationSpots;
  return (
    <div className="table-wrap" role="region" aria-labelledby="hw3-table-caption" tabIndex={0}>
      <table className="standings">
        <caption id="hw3-table-caption">
          League table after matchday {matchday}. Bottom {relegationSpots} are relegated.
        </caption>
        <thead>
          <tr>
            <th scope="col">
              <abbr title="Position">Pos</abbr>
            </th>
            <th scope="col">Club</th>
            <th scope="col">
              <abbr title="Played">P</abbr>
            </th>
            <th scope="col">
              <abbr title="Won">W</abbr>
            </th>
            <th scope="col">
              <abbr title="Drawn">D</abbr>
            </th>
            <th scope="col">
              <abbr title="Lost">L</abbr>
            </th>
            <th scope="col">
              <abbr title="Goal difference">GD</abbr>
            </th>
            <th scope="col">
              <abbr title="Points">Pts</abbr>
            </th>
            <th scope="col">Move</th>
          </tr>
        </thead>
        <tbody>
          {ranked.map((r, i) => {
            const position = i + 1;
            const prev = before ? before.indexOf(r.club) + 1 : 0;
            const delta = prev > 0 ? prev - position : null;
            const gd = goalDifference(r);
            const classes = [r.club === club ? 'is-club' : '', position > safe ? 'is-drop' : '', position === safe ? 'is-last-safe' : '']
              .filter(Boolean)
              .join(' ');
            return (
              <tr key={r.club} className={classes || undefined}>
                <td>{ordinal(position)}</td>
                <th scope="row">
                  {r.club}
                  {position > safe ? <span className="drop-tag">Relegation zone</span> : null}
                </th>
                <td>{r.played}</td>
                <td>{r.won}</td>
                <td>{r.drawn}</td>
                <td>{r.lost}</td>
                <td>{gd > 0 ? `+${gd}` : gd}</td>
                <td>{r.points}</td>
                <td className={`move move--${delta === null || delta === 0 ? 'same' : delta > 0 ? 'up' : 'down'}`}>
                  <span aria-hidden="true">
                    {movementArrow(delta)}
                    {delta ? Math.abs(delta) : ''}
                  </span>
                  <span className="visually-hidden">{movementText(delta)}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
