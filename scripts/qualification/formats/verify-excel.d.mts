// Types de verify-excel.mjs (utilisés par les tests TypeScript).
import type { ExcelComparison } from './excel-contract.mjs';

export interface PreflightReport {
  schema: 'project-os-excel-preflight/1';
  status: 'INPUTS_MATCH_MANIFEST';
  sourceSha: string;
  manifestSha256: string;
  productWindowsQualified: false;
  authenticityAttested: false;
}

export declare function run(args: string[]): { code: 0 | 1 | 2; report: PreflightReport | ExcelComparison };
