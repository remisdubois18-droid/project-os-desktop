// Types de version-remise.mjs (utilisés par les tests TypeScript, OPS-N01).
type GitResult = { status: number | null; stdout?: string; error?: unknown };
type Fx = { git: (args: string[]) => GitResult; readFile: (path: string) => string; env: Record<string, string | undefined> };
export declare const CHANGELOG: string;
export declare function tagOf(version: string): string;
export declare function hasChangelogEntry(text: string, version: string): boolean;
export declare function verifier(fx: Fx): { problems: string[]; warnings: string[] };
export declare function etiqueter(fx: Fx): { code: number; messages: string[] };
export declare function remoteTag(fx: Fx, tag: string): string | null | undefined;
type FetchResult = { ok: boolean; status?: number; json?: unknown; erreur?: string };
export declare const PARCOURS: string;
export declare const RECETTE_WINDOWS: string;
export declare const VERIFICATIONS: string;
export declare const SECURITE: string;
export declare function verifierEnLigne(fx: Fx & { fetchJson: (url: string) => Promise<FetchResult> }): Promise<{ problems: string[]; warnings: string[]; infos: string[]; aConfirmer: string | null }>;
