/** Types de `check-package.mjs` (inspection du paquet construit, MC25-L-1), pour les tests. */
export interface AsarFile {
  path: string;
  size: number;
  /** Position des données dans l'archive ; null pour un fichier dépaqueté (`app.asar.unpacked`). */
  offset: number | null;
}
export function readAsarHeader(path: string): { header: { files?: Record<string, unknown> }; dataStart: number };
export function listAsar(path: string): { root: string[]; files: AsarFile[] };
export function testFingerprints(testsDir: string): Map<string, string>;
export function inspectUnpacked(dir: string, prints: Map<string, string>): string[];
/** Vrai si `moduleUrl` est le point d'entrée de `node <fichier>`, appelé directement ou par un lien (`argv1` : `process.argv[1]`). */
export function isEntryPoint(moduleUrl: string, argv1?: string): boolean;
