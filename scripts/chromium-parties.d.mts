// Types de chromium-parties.mjs (utilisés par les essais TypeScript, D-1434).
export interface ChromiumPart {
  name: string;
  titles: readonly string[];
  license: string;
  role: string;
  version?: string;
  source: string;
}
export declare const REVIEWED_CHROMIUM: string;
export declare const CHROMIUM_WINDOWS_PARTS: readonly ChromiumPart[];
export declare const CHROMIUM_NAMED_ELSEWHERE: readonly string[];
export declare const CHROMIUM_NOT_IN_WINDOWS: Readonly<Record<string, readonly string[]>>;
export declare const CHROMIUM_MENTIONS_ONLY: readonly string[];
export declare function reciprocalTitles(html: string): string[];
