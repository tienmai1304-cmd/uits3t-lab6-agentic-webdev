import { readFileSync } from 'node:fs';

/** A small image written by a real encoder, see fixtures/make_fixtures.py. */
export const fixture = (name: string): Buffer => readFileSync(new URL(`./fixtures/${name}`, import.meta.url));
