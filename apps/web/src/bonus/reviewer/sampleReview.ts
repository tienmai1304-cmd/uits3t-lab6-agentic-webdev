import { z } from 'zod';
import raw from './sampleReview.json';

/** Written by `npm run record:demo -w @lab6/mcp-pr-reviewer`; a test there fails when the reviewer writes something else. */
const SampleReview = z.object({
  title: z.string(),
  rows: z.array(z.object({ result: z.enum(['Problem', 'Look', 'No data', 'OK', 'Note']), check: z.string(), where: z.string(), details: z.string() })).min(1),
});

export const SAMPLE_REVIEW = SampleReview.parse(raw);
