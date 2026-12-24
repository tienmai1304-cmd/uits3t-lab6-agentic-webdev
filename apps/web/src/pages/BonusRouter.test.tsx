import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import { BONUSES, defineBonus, findBonus, type BonusMeta } from '../data/bonus';
import BonusRouter from './BonusRouter';
import { HomePage } from './HomePage';

const fake = (slug: string, text: string): BonusMeta =>
  defineBonus({
    slug,
    code: `Bonus A${slug}`,
    title: `Fake bonus ${slug}`,
    summary: `Summary ${slug}`,
    load: () => Promise.resolve({ default: () => <p>{text}</p> }),
  });
const FAKES = [fake('8', 'page eight'), fake('9', 'page nine')];

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="bonus/:slug" element={<BonusRouter bonuses={FAKES} />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('/bonus/:slug', () => {
  it('renders the page of a listed bonus in the shared shell', async () => {
    renderAt('/bonus/8');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Fake bonus 8');
    expect(await screen.findByText('page eight')).toBeInTheDocument();
    const pager = screen.getByRole('navigation', { name: 'Bonus pagination' });
    expect(within(pager).getByRole('link', { name: 'Bonus A9 →' })).toHaveAttribute('href', '/bonus/9');
  });

  it('answers 404 for a bonus that has no page', () => {
    renderAt('/bonus/1');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('404');
  });
});

describe('home page Bonus section', () => {
  const renderHome = (bonuses: readonly BonusMeta[]) =>
    render(
      <MemoryRouter>
        <HomePage bonuses={bonuses} />
      </MemoryRouter>,
    );

  it('is left out while no bonus exists', () => {
    renderHome([]);
    expect(screen.queryByRole('heading', { name: 'Bonus' })).toBeNull();
  });

  it('links every listed bonus and nothing else', () => {
    renderHome(FAKES);
    expect(screen.getByRole('heading', { name: 'Bonus' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /^Open Bonus/ }).map((a) => a.getAttribute('href'))).toEqual(['/bonus/8', '/bonus/9']);
  });
});

describe('bonus registry', () => {
  it('has unique slugs and lists only bonuses whose page loads', async () => {
    expect(new Set(BONUSES.map((b) => b.slug)).size).toBe(BONUSES.length);
    for (const b of BONUSES) expect(typeof (await b.load()).default).toBe('function');
  });

  it('finds by slug', () => {
    expect(findBonus('9', FAKES)?.title).toBe('Fake bonus 9');
    expect(findBonus(undefined, FAKES)).toBeUndefined();
  });
});
