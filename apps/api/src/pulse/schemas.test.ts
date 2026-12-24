import { describe, expect, it } from 'vitest';
import { CreateDossierSchema, DossierId, EvidenceSchema, ListDossiersQuery, UpdateDossierSchema } from './schemas.js';

const valid = { title: 'Round 12 review', summary: 'Handcam footage compared with telemetry.' };
const evidence = { id: 'e1', kind: 'handcam', label: 'POV', note: 'Desk camera.' } as const;

describe('dossier contract', () => {
  it('fills defaults for optional collections', () => {
    expect(CreateDossierSchema.parse(valid)).toEqual({ ...valid, tags: [], evidence: [], petitionGoal: 1000 });
  });

  it('refuses server-owned fields in the create body', () => {
    for (const extra of [{ status: 'verified' }, { petitionCount: 9999 }, { authorUid: 'someone-else' }]) {
      expect(CreateDossierSchema.safeParse({ ...valid, ...extra }).success, JSON.stringify(extra)).toBe(false);
    }
  });

  it('refuses petitionCount in a patch and empty patches', () => {
    expect(UpdateDossierSchema.safeParse({ petitionCount: 5 }).success).toBe(false);
    expect(UpdateDossierSchema.safeParse({}).success).toBe(false);
    expect(UpdateDossierSchema.parse({ status: 'under-review' })).toEqual({ status: 'under-review' });
  });

  it('accepts only http(s) evidence links', () => {
    expect(EvidenceSchema.safeParse({ ...evidence, sourceUrl: 'https://example.com/log' }).success).toBe(true);
    for (const sourceUrl of ['javascript:alert(1)', 'data:text/html,x', 'ftp://example.com']) {
      expect(EvidenceSchema.safeParse({ ...evidence, sourceUrl }).success, sourceUrl).toBe(false);
    }
  });

  it('refuses duplicate evidence ids', () => {
    expect(CreateDossierSchema.safeParse({ ...valid, evidence: [evidence, evidence] }).success).toBe(false);
  });

  it('validates ids and list limits', () => {
    expect(DossierId.safeParse('64b000000000000000000001').success).toBe(true);
    expect(DossierId.safeParse('../etc/passwd').success).toBe(false);
    expect(ListDossiersQuery.parse({})).toEqual({ limit: 20 });
    expect(ListDossiersQuery.safeParse({ limit: '51' }).success).toBe(false);
  });
});
