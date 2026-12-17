/** Publication en ligne des sources des logiciels libres livrés (D-382). */
import type { SourceTierce } from './prepare-sources-tierces.mjs';
export const SOURCES_REPO: string;
export const MAX_ASSET_BYTES: number;
export function sourcesKey(sources?: ReadonlyArray<SourceTierce>, text?: string): string;
export function releaseTag(key?: string): string;
export function releaseUrl(key?: string): string;
export function archiveOf(path: string): string;
export function assetNames(sources?: ReadonlyArray<Pick<SourceTierce, 'path'>>): string[];
export function releaseNotes(key?: string): string;
export function buildAssets(
  dir: string,
  out: string,
  options?: {
    sources?: ReadonlyArray<Pick<SourceTierce, 'path' | 'sha256' | 'contentSha256'>>;
    expectedIndex?: string | null;
    run?: (cmd: string, args: string[], options?: object) => { status: number | null; error?: unknown };
    maxBytes?: number;
  },
): Promise<string[]>;
