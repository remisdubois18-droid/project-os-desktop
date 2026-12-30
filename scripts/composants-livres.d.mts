// Types de composants-livres.mjs (utilisés par les tests TypeScript, EFC-06 et EFC-13).
export declare const COMPONENTS_FILE: 'composants.cdx.json';
export declare const NOTICES_FILE: 'THIRD_PARTY_NOTICES.txt';
export declare const PATH_PROPERTY: string;
export declare const NODE_VERSION: string;
export declare const SQLITE_VERSION: string;
export declare const SQLITE3MC_VERSION: string;
export declare const SHERPA_VERSION: string;
export declare const ONNXRUNTIME_VERSION: string;
export declare const NSIS_VERSION: string;
export declare const NSIS_RESOURCES_VERSION: string;
/** Programmes attendus à l'intérieur de l'installateur (RGL-06), relus par `check-installer.mjs`. */
export declare const INSTALLER_PROGRAMS: readonly { file: string; sha256: string }[];
/** Paquet npm regroupé, tel que le rend `shippedClosure` (`licences-lib.mjs`). */
export interface BundledPackage {
  name: string;
  version: string;
  license: string;
  dir: string;
}
/** Composant au format CycloneDX 1.6 (champs employés ici). */
export interface CycloneDxComponent {
  type: string;
  'bom-ref': string;
  name: string;
  version?: string;
  description?: string;
  hashes?: { alg: string; content: string }[];
  licenses?: ({ expression: string } | { license: { name: string } })[];
  cpe?: string;
  purl?: string;
  externalReferences?: { type: string; url: string; hashes?: { alg: string; content: string }[] }[];
  components?: CycloneDxComponent[];
  properties?: { name: string; value: string }[];
}
export interface CycloneDxList {
  bomFormat: string;
  specVersion: string;
  serialNumber: string;
  version: number;
  metadata: { timestamp: string; component: { name: string; version: string; properties: { name: string; value: string }[] } };
  components: CycloneDxComponent[];
  dependencies: { ref: string; dependsOn: string[] }[];
}
export declare function componentsList(a: {
  version: string;
  stamp: { commit: string; dirty: boolean; builtAt: string };
  bundled: Iterable<BundledPackage>;
  complet?: boolean;
  root?: string;
}): CycloneDxList;
export declare function componentsListProblems(list: unknown): string[];
export declare function declaredPaths(list: CycloneDxList): string[];
export declare function nativeNotices(opts?: { complet?: boolean; root?: string }): string;
