import { Suspense } from 'react';
import { useParams } from 'react-router';
import { PageShell } from '../components/PageShell';
import { BONUSES, findBonus, type BonusMeta } from '../data/bonus';
import { NotFoundPage } from './NotFoundPage';

/** /bonus/:slug inside the normal Layout. Unknown slugs and bonuses without a page are a 404. */
export default function BonusRouter({ bonuses = BONUSES }: { bonuses?: readonly BonusMeta[] }) {
  const { slug } = useParams();
  const meta = findBonus(slug, bonuses);
  if (!meta) return <NotFoundPage />;
  const index = bonuses.indexOf(meta);
  const prev = bonuses[index - 1];
  const next = bonuses[index + 1];
  const { Page } = meta;
  return (
    <PageShell
      kicker={meta.code}
      title={meta.title}
      summary={meta.summary}
      pagerLabel="Bonus pagination"
      prev={prev ? { to: `/bonus/${prev.slug}`, label: prev.code } : undefined}
      next={next ? { to: `/bonus/${next.slug}`, label: next.code } : undefined}
    >
      <Suspense fallback={<p className="mono">Loading…</p>}>
        <Page />
      </Suspense>
    </PageShell>
  );
}
