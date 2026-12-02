import type { DetectedFile, ImportFile, MetadataRequest, Play, PlayAggregates } from '@spotless/wrapped-core';

export type WorkerIn =
  | { type: 'files'; files: ImportFile[]; year?: number; preferredYear: number }
  | { type: 'plays'; plays: Play[]; year?: number; preferredYear: number };

export type WorkerOut =
  | { type: 'progress'; stage: 'reading' | 'counting'; done: number; total: number; file?: string }
  | {
      type: 'result';
      years: number[];
      year: number;
      totalPlays: number;
      current?: PlayAggregates;
      previous?: PlayAggregates[];
      request?: MetadataRequest;
      detected: DetectedFile[];
      warnings: string[];
    }
  | { type: 'error'; message: string };
