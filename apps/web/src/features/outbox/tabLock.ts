/**
 * Runs `task` while holding a lock that all tabs of this browser share.
 * With `wait: false` it gives up at once when another holder is busy. Resolves to whether the task ran.
 */
export type RunLocked = (name: string, wait: boolean, task: () => Promise<void>) => Promise<boolean>;

/** Same rules inside one tab, for browsers without Web Locks (there the unique index still prevents a second post). */
export function createLocalLock(): RunLocked {
  const tails = new Map<string, Promise<void>>();
  return async (name, wait, task) => {
    const before = tails.get(name);
    if (before && !wait) return false;
    const run = (before ?? Promise.resolve()).then(task);
    const tail = run.catch(() => {});
    tails.set(name, tail);
    try {
      await run;
      return true;
    } finally {
      if (tails.get(name) === tail) tails.delete(name);
    }
  };
}

const webLock: RunLocked = async (name, wait, task) =>
  await navigator.locks.request(name, { ifAvailable: !wait }, async (lock) => {
    if (!lock) return false;
    await task();
    return true;
  });

export const tabLock: RunLocked = typeof navigator !== 'undefined' && 'locks' in navigator ? webLock : createLocalLock();
