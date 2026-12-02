/// <reference lib="webworker" />
import { aggregateHistory, importFiles, metadataRequestFor, yearsIn } from '@spotless/wrapped-core';
import type { DetectedFile, ImportFile, Play } from '@spotless/wrapped-core';
import type { WorkerIn, WorkerOut } from './worker-protocol';

const post = (msg: WorkerOut) => postMessage(msg);

addEventListener('message', async ({ data }: MessageEvent<WorkerIn>) => {
  try {
    let plays: Play[];
    let detected: DetectedFile[] = [];
    let warnings: string[] = [];

    if (data.type === 'files') {
      const files: ImportFile[] = data.files;
      const res = await importFiles(files, (p) => post({ type: 'progress', stage: 'reading', done: p.done, total: p.total, file: p.file }));
      plays = res.plays;
      detected = res.detected;
      warnings = res.warnings;
    } else {
      plays = data.plays;
    }

    post({ type: 'progress', stage: 'counting', done: 0, total: 1 });
    const years = yearsIn(plays);
    const year = data.year ?? (years.includes(data.preferredYear) ? data.preferredYear : years[0]);
    if (year === undefined) {
      post({ type: 'result', years, year: data.preferredYear, totalPlays: 0, detected, warnings });
      return;
    }
    const { current, previous } = aggregateHistory(plays, year);
    const request = metadataRequestFor(current, previous);
    post({ type: 'result', years, year, totalPlays: current.totalPlays, current, previous, request, detected, warnings });
  } catch (err) {
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
});
