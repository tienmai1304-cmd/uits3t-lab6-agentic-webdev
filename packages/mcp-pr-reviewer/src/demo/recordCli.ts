/** Writes the example of /bonus/3 again: `npm run record:demo -w @lab6/mcp-pr-reviewer`. */
import { writeFile } from 'node:fs/promises';
import { log } from '../log.ts';
import { RECORDING, sampleReview } from './sampleReview.ts';

const sample = await sampleReview();
await writeFile(RECORDING, `${JSON.stringify(sample, null, 2)}\n`);
log(`wrote ${sample.rows.length} rows`);
