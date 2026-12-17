import { useEffect, useEffectEvent, useRef } from 'react';
import { KIND_LABEL, type Evidence } from '../schemas';
import { usePulseDispatch, usePulseState } from '../state/contexts';

const DRAWER_ID = 'evidence-drawer';

/** Opens the drawer on narrow containers; hidden by the container query when the list is always visible. */
export function DrawerToggle({ count }: { count: number }) {
  const { drawerOpen } = usePulseState();
  const dispatch = usePulseDispatch();
  return (
    <button
      type="button"
      className="btn btn--ghost drawer-toggle"
      aria-expanded={drawerOpen}
      aria-controls={DRAWER_ID}
      onClick={() => dispatch({ type: 'drawer/set', open: !drawerOpen })}
    >
      Evidence ({count})
    </button>
  );
}

/**
 * One markup for two layouts, chosen by the width of the dossier container
 * (`@container`), not the viewport: a side column when there is room, a sliding
 * drawer when there is not. The closed drawer is `visibility: hidden`, which also
 * takes its links out of the tab order.
 */
export function EvidenceDrawer({ items }: { items: Evidence[] }) {
  const { drawerOpen } = usePulseState();
  const dispatch = usePulseDispatch();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const close = () => {
    dispatch({ type: 'drawer/set', open: false });
    document.querySelector<HTMLElement>(`[aria-controls="${DRAWER_ID}"]`)?.focus();
  };
  const onEscape = useEffectEvent(close);

  useEffect(() => {
    if (!drawerOpen) return;
    headingRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      // A modal <dialog> on top handles its own Escape.
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) onEscape();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  // The drawer belongs to this page: leaving it closes the drawer for the next one.
  useEffect(() => () => dispatch({ type: 'drawer/set', open: false }), [dispatch]);

  return (
    <aside id={DRAWER_ID} className="drawer" data-open={drawerOpen} aria-labelledby={`${DRAWER_ID}-title`}>
      <div className="drawer-head">
        <h2 id={`${DRAWER_ID}-title`} ref={headingRef} tabIndex={-1}>
          Evidence
        </h2>
        <button type="button" className="btn btn--ghost drawer-close" onClick={close}>
          Close evidence
        </button>
      </div>
      {items.length === 0 ? (
        <p>No evidence has been attached yet.</p>
      ) : (
        <ol className="evidence-list">
          {items.map((e) => (
            <li key={e.id}>
              <h3>{e.label}</h3>
              <p className="dossier-meta">{KIND_LABEL[e.kind]}</p>
              <p>{e.note}</p>
              {e.sourceUrl ? (
                <a className="evidence-source" href={e.sourceUrl} target="_blank" rel="noopener noreferrer">
                  Open source<span className="visually-hidden"> for {e.label} in a new tab</span>
                </a>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </aside>
  );
}
