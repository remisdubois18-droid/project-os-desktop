// Types de check-overlaps.mjs (utilisés par les tests TypeScript).
import type { Finding, Verdict } from './overlaps-lib.mjs';

export interface RunResult {
  code: 0 | 1 | 2;
  output: string;
  verdict?: Verdict;
  findings?: Finding[];
  incomplete?: string[];
  notes?: string[];
}

export declare function run(argv: string[]): RunResult;
