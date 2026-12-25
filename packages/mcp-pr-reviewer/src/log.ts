/** Diagnostics go to stderr, so stdout stays free for results. */
export const log = (...args: unknown[]) => console.error('[pr-reviewer]', ...args);
