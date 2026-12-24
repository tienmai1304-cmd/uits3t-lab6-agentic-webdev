import { expect, it } from 'vitest';
import { parseRoleArgs } from './roleArgs.js';

it('reads grants and revokes in order', () => {
  expect(parseRoleArgs(['--grant', 'abc=admin', '--revoke', 'def=moderator'])).toEqual([
    { kind: 'grant', uid: 'abc', role: 'admin' },
    { kind: 'revoke', uid: 'def', role: 'moderator' },
  ]);
  expect(parseRoleArgs([])).toEqual([]);
});

it.each([[['--grant']], [['--grant', 'abc']], [['--grant', 'abc=owner']], [['--promote', 'abc=admin']], [['--grant', '=admin']]])('refuses %j', (args) => {
  expect(() => parseRoleArgs(args)).toThrow(/UID=ROLE/);
});
