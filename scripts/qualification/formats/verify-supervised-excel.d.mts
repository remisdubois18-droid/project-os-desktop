// Types de verify-supervised-excel.mjs (utilisés par les tests TypeScript).

export interface SupervisedReport {
  schema: 'project-os-excel-supervised-comparison/1';
  status: 'OBSERVED_MATCH' | 'MISMATCH' | 'NOT_TESTED' | 'SUPERVISION_FAILED';
  productWindowsQualified: false;
  authenticityAttested: false;
  [key: string]: unknown;
}

export declare function verifySupervised(args: string[]): { code: 0 | 1 | 2 | 3; report: SupervisedReport };
