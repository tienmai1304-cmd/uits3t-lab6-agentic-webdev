import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { computeStreak } from './computeStreak';
import { ordinal } from './format';
import { relegationDelta, tableBefore } from './relegation';
import { RelegationSummary } from './RelegationSummary';
import { CLUB, RELEGATION_SPOTS, SEED_MATCHES, SEED_TABLE } from './seed';
import { StandingsTable } from './StandingsTable';
import { StreakCounter } from './StreakCounter';

const previous = tableBefore(SEED_TABLE, SEED_MATCHES, 11);

describe('tracker UI', () => {
  it('streak counter is a polite, atomic live region with a text form guide', () => {
    render(<StreakCounter club={CLUB} streak={computeStreak(SEED_MATCHES, CLUB)} />);
    const live = screen.getByText(/league defeats in a row/).closest('[aria-live]');
    expect(live).toHaveAttribute('aria-live', 'polite');
    expect(live).toHaveAttribute('aria-atomic', 'true');
    expect(live).toHaveTextContent('5 league defeats in a row for Man Dan FC');
    expect(within(screen.getByRole('list', { name: 'Last 5 results, oldest first' })).getAllByText('lost')).toHaveLength(5);
  });

  it('standings table has a caption, scoped headers and text alternatives for arrows', () => {
    render(<StandingsTable table={SEED_TABLE} previous={previous} club={CLUB} matchday={11} relegationSpots={RELEGATION_SPOTS} />);
    const table = screen.getByRole('table', { name: /League table after matchday 11/ });
    expect(within(table).getAllByRole('columnheader')).toHaveLength(9);
    expect(within(table).getAllByRole('columnheader').every((h) => h.getAttribute('scope') === 'col')).toBe(true);
    const ours = within(table).getByRole('rowheader', { name: /Man Dan FC/ }).closest('tr')!;
    expect(ours).toHaveTextContent('9th');
    expect(ours).toHaveTextContent('Relegation zone');
    expect(within(ours).getByText('down 1 place')).toHaveClass('visually-hidden');
    const kingsfield = within(table).getByRole('rowheader', { name: /Kingsfield Albion/ }).closest('tr')!;
    expect(within(kingsfield).getByText('up 1 place')).toBeInTheDocument();
    expect(within(table).getAllByText('Relegation zone')).toHaveLength(3);
  });

  it('summary states position, gap and movement in words', () => {
    render(<RelegationSummary delta={relegationDelta(SEED_TABLE, CLUB, { previous })} sinceMatchday={10} />);
    expect(screen.getByText('9th of 10')).toBeInTheDocument();
    expect(screen.getByText('Behind safety').nextElementSibling).toHaveTextContent('4 points');
    expect(screen.getByText(/down 1 place/)).toBeInTheDocument();
  });

  it('ordinal handles teens', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 103].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '103rd']);
  });
});
