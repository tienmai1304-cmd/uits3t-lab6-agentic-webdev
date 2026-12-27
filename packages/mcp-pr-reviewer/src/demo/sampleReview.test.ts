import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { RECORDING, sampleReview } from './sampleReview.ts';

describe('the example on /bonus/3', () => {
  it('is what the reviewer writes today (else run `npm run record:demo -w @lab6/mcp-pr-reviewer`)', async () => {
    expect(JSON.parse(await readFile(RECORDING, 'utf8'))).toEqual(await sampleReview());
  });

  it('shows one finding of every kind and no secret', async () => {
    const { title, rows } = await sampleReview();
    expect(title).toBe('Automated review: 3 problems, 3 to look at');
    expect(rows.map((r) => r.check)).toEqual(expect.arrayContaining(['secret', 'forbidden-code', 'missing-tests', 'sensitive-file', 'Accessibility', 'Web vitals']));
    expect(JSON.stringify(rows)).not.toContain('r2-plantedSecretValue-0123456789');
  });
});
