// Types de empreinte-remise.mjs (utilisés par les tests TypeScript, audit du 18/12/2026, chantier S6).
type GitResult = { status: number | null; stdout?: string; error?: unknown };
type ApiResult = { ok: boolean; status?: number; json?: any; erreur?: string };
export declare function installerName(version: string, edition?: 'leger' | 'complet'): string;
export declare function pageOf(version: string): string;
export declare function lineOf(file: string, hash: string): string;
export declare function publishedHashes(body: string | null | undefined): Map<string, string | null>;
export declare function newBody(version: string, file: string, hash: string): string;
export declare function addLine(body: string | null | undefined, file: string, hash: string): { body: string | null; conflict?: undefined } | { conflict: string; body?: undefined };
export declare function publierEmpreinte(fx: {
  edition: 'leger' | 'complet';
  env: Record<string, string | undefined>;
  git: (args: string[]) => GitResult;
  readFile: (path: string) => Buffer;
  writeFile: (path: string, text: string) => void;
  exists: (path: string) => boolean;
  token: () => string | null;
  api: (method: string, url: string, token: string, body?: object) => Promise<ApiResult>;
}): Promise<{ code: number; messages: string[] }>;
