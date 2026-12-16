/** Sources des logiciels libres livrés, publiées avec l'installateur (D-361). */
export type SourceTierce = { path: string; url: string; size?: number | null; sha256?: string; contentSha256?: string };
export const SOURCES_TIERCES: ReadonlyArray<SourceTierce>;
export const LO_SOURCE_TARBALL: string;
export const INDEX_FILE: string;
export const SUMS_FILE: string;
export function externalsFromDownloadList(text: string): { file: string; sha256: string; url: string }[];
export function readDownloadList(tarball: string): string;
export function fileSha256(path: string): Promise<string>;
export function tarContentDigest(path: string): Promise<string>;
export function index(): string;
export function checkSourcesTierces(dir: string, options?: { required?: ReadonlyArray<{ path: string; sha256?: string; contentSha256?: string }>; expectedIndex?: string | null }): Promise<string[]>;
export const ELECTRON_VERSION: string;
export const CHROMIUM_VERSION: string;
