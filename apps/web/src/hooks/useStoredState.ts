import { useEffect, useState } from 'react';
import type { z } from 'zod';

/**
 * localStorage-backed state. Stored data is untrusted (users and extensions
 * can edit it), so it is parsed with a Zod schema and falls back on mismatch.
 */
export function readStored<T>(key: string, schema: z.ZodType<T>, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const parsed = schema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : fallback;
  } catch {
    return fallback;
  }
}

export function useStoredState<T>(key: string, schema: z.ZodType<T>, fallback: T) {
  const [value, setValue] = useState<T>(() => readStored(key, schema, fallback));
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Storage full or disabled (private mode): keep in-memory state only.
    }
  }, [key, value]);
  return [value, setValue] as const;
}
