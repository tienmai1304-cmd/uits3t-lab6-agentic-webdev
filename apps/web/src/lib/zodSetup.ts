import { z } from 'zod';

/**
 * Zod compiles object parsers with `new Function` when it can, and finds out by trying.
 * Our CSP has no 'unsafe-eval', so that attempt is reported as a violation on every page
 * load. Must be imported before any module that parses something while loading.
 */
z.config({ jitless: true });
