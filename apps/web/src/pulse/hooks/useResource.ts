import { useCallback, useEffect, useEffectEvent, useState } from 'react';

export type Resource<T> =
  | { status: 'loading'; data: null; error: null }
  | { status: 'ready'; data: T; error: null }
  | { status: 'error'; data: null; error: string };

interface Settled<T> {
  token: string;
  result: Resource<T>;
}

const LOADING = { status: 'loading', data: null, error: null } as const;

/**
 * Loads data for `key`. A new key or an unmount aborts the running request, and
 * a response that arrives for an old key is dropped, so fast navigation between
 * dossiers can never show the wrong one.
 */
export function useResource<T>(key: string, load: (signal: AbortSignal) => Promise<T>) {
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<Settled<T> | null>(null);
  const token = `${key}#${attempt}`;
  const run = useEffectEvent(load);

  useEffect(() => {
    const ctrl = new AbortController();
    const settle = (result: Resource<T>) => {
      if (!ctrl.signal.aborted) setSettled({ token, result });
    };
    run(ctrl.signal).then(
      (data) => settle({ status: 'ready', data, error: null }),
      (err: unknown) => settle({ status: 'error', data: null, error: err instanceof Error ? err.message : 'Request failed' }),
    );
    return () => ctrl.abort();
  }, [token]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  /** Replaces the loaded data after a successful write, without another request. */
  const replace = useCallback((data: T) => setSettled({ token, result: { status: 'ready', data, error: null } }), [token]);

  const resource: Resource<T> = settled?.token === token ? settled.result : LOADING;
  return { resource, reload, replace };
}
