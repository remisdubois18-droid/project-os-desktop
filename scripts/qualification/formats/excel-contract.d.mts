// Types de excel-contract.mjs (utilisés par les tests TypeScript).

export interface ExcelCase { readonly id: string; readonly date1904: boolean; readonly template: boolean }
export interface ManifestCase { id: string; file: string; sourceSha256: string; sha256: string; bytes: number }
export interface ExcelManifest {
  schema: 'project-os-excel-input/1';
  sourceSha: string;
  fixtureBlob: string;
  engineSha256: string;
  workerSha256: string;
  cases: ManifestCase[];
}
export type CellKind = 'blank' | 'text' | 'number' | 'boolean';
export interface ExpectedCell { address: string; kind: CellKind; value: string | number | boolean | null; hasFormula: boolean; numberFormat: string }
export interface ExpectedSheet { name: string; visibility: 'visible' | 'hidden' | 'veryHidden'; usedRange: string; merges: string[]; cells: ExpectedCell[] }
export interface ExpectedWorkbook { date1904: boolean; sheets: ExpectedSheet[] }
export type ComparisonStatus = 'OBSERVED_MATCH' | 'MISMATCH' | 'NOT_TESTED';
export interface ExcelComparison {
  schema: 'project-os-excel-comparison/1';
  status: ComparisonStatus;
  sourceSha: string;
  casesCompared: number;
  observationReason: string | null;
  differences: { case: string; code: string }[];
  standardAccountQualified: false;
  productWindowsQualified: false;
  applicationUiQualified: false;
  authenticityAttested: false;
}

export declare const ENGINE_SHA256: string;
export declare const WORKER_SHA256: string;
export declare const FIXTURE_BLOB: string;
export declare const CASES: readonly ExcelCase[];
/** Cas attendus identiques à l'octet : cas → cas de référence. */
export declare const SAME_BYTES: Readonly<Record<string, string>>;
export declare function digest(bytes: Uint8Array | string): string;
export declare function gitBlob(bytes: Uint8Array): string;
export declare function readEvidence(path: string, max?: number): Buffer;
export declare function decodeEvidence(bytes: Buffer): unknown;
export declare function validateManifest(value: unknown): ExcelManifest;
export declare function expectedWorkbook(id: string): ExpectedWorkbook;
export declare function compareExcel(manifest: unknown, observation: unknown, expectedManifestHash: string): ExcelComparison;
