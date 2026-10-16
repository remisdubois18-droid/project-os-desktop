// Types de export-publication.mjs (utilisés par les tests TypeScript).

export interface SourceSnapshot { sourceSha: string; tree: string; lockSha256: string }

export declare function assertOrdinaryAncestors(path: string, expectFile: boolean): string;
export declare function attestSource(root: string, expected: string): SourceSnapshot;
export declare function outsideOutput(root: string, requested: string): string;
export declare function publishPreparedCases(stage: string, output: string, manifest: unknown, recheckSource?: () => unknown): { manifestSha256: string; cases: number };
