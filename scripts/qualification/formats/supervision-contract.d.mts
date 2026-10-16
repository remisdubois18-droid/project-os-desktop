// Types de supervision-contract.mjs (utilisés par les tests TypeScript).

export interface SupervisionReceipt {
  schema: 'project-os-excel-supervision/1';
  manifestSha256: string;
  status: 'FAILED' | 'OBSERVATION_COMPLETE';
  reason: string | null;
  excelExecutableSha256: string | null;
  timeoutSeconds: number;
  timedOut: boolean;
  workerExitCode: number | null;
  activationAttempted: boolean;
  excelIdentityVerified: boolean;
  excelAssignedToJob: boolean;
  excelPid: number | null;
  excelCreationTime: string | null;
  workerExited: boolean;
  excelExited: boolean;
  jobEmpty: boolean;
  jobClosed: boolean;
  untrackedActivationPossible: boolean;
  unexpectedExcelPresent: boolean;
  cleanupSucceeded: boolean;
  observationSha256: string | null;
  windowsExecuted: boolean;
  productWindowsQualified: false;
}

export declare const SUPERVISION_FIELDS: readonly string[];
export declare function validateSupervision(value: unknown, manifestSha256: string): SupervisionReceipt;
