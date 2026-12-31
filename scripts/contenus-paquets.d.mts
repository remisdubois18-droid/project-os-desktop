// Types de contenus-paquets.mjs (utilisés par les tests TypeScript, D-1520).
export interface PackageContent {
  mark: string;
  name: string;
  version: string;
  license: string;
  notice: string;
  role: string;
}
export declare const PACKAGE_CONTENTS: Readonly<Record<string, { at: string; parts: PackageContent[]; elsewhere: string[] }>>;
export declare function contentsOf(name: string, version: string): PackageContent[];
export declare function contentMark(source: string): string | null;
export declare function undeclaredContents(sources: Iterable<string>, bundled: Iterable<string>): string[];
