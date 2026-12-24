/** E11000: a unique index refused the write. */
export const isDuplicateKey = (err: unknown) => (err as { code?: unknown } | null)?.code === 11000;
