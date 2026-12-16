// Types de build-stamp.mjs (utilisés par les tests TypeScript, OPS-N01).
type GitResult = { status: number | null; stdout?: string; error?: unknown };
export type BuildStamp = { commit: string; dirty: boolean; builtAt: string };
export declare function buildStamp(fx?: { git?: (args: string[]) => GitResult; now?: () => Date }): BuildStamp;
export declare function stampDefines(stamp: BuildStamp): Record<string, string>;
