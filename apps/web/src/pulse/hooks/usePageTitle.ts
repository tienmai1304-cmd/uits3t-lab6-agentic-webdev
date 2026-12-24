import { useEffect } from 'react';

/** WCAG 2.4.2: every route has its own title. Restores the app title when leaving Pulse. */
export function usePageTitle(title: string) {
  useEffect(() => {
    const before = document.title;
    document.title = `${title} · S3T Pulse`;
    return () => {
      document.title = before;
    };
  }, [title]);
}
