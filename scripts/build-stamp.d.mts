// Types de build-stamp.mjs (utilisés par les tests TypeScript, OPS-N01, EFC-01).
type GitResult = { status: number | null; stdout?: string; error?: unknown };
type Git = (args: string[]) => GitResult;
type Env = Record<string, string | undefined>;
export type BuildStamp = { commit: string; dirty: boolean; builtAt: string };
export declare function stampDate(a: { git: Git; now: () => Date; env: Env; clean: boolean }): Date;
export declare function buildStamp(fx?: { git?: Git; now?: () => Date; env?: Env }): BuildStamp;
export declare function stampDefines(stamp: BuildStamp): Record<string, string>;
