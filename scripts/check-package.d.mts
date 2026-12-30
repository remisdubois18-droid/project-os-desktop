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
export function inspectFormatResources(dir: string): Promise<string[]>;
export function inspectSheetjsComponent(dir: string, required?: boolean): string[];
/** Répertoire du composant Access ; absence permise sauf required=true. */
export function inspectAccessComponent(dir: string, required?: boolean): string[];
/** Module SQLite chiffrant (D-315) : `resources/sqlite` ne contient que `expected`, identique au module du paquet npm. */
export function inspectSqliteComponent(root: string, expected: string, required: boolean): string[];
export function inspectKoffiComponent(root: string, required: boolean): string[];
/** Ressources ODB ; source=true lit la passerelle canonique sous scripts/odb, absence permise sauf required=true. */
export function inspectOdbComponent(dir: string, opts?: { required?: boolean; source?: boolean }): string[];
/** Runtime Java livré (D-341) : exécutable, machine virtuelle, modules exacts, manifeste, licence. */
export function inspectJavaComponent(dir: string, opts: { win: boolean; required?: boolean }): string[];
export const JAVA_RUNTIME_MODULES: string;
/** Lecteur .mpp livré (D-341) : fichiers exacts, empreintes, LGPL et notice de remplacement. */
export function inspectMppComponent(dir: string, required?: boolean): string[];
export const MPP_LIBRARY_HASHES: Readonly<Record<string, string>>;
export const MPP_PINNED_FILES: Readonly<Record<string, string>>;
/** Avis des logiciels libres livré à la racine de `resources` (D-361). */
export const FREE_SOFTWARE_NOTICE: string;
export function inspectFreeSoftwareNotice(resourcesDir: string, required?: boolean): string[];
/** Licence de Project OS livrée à la racine de `resources`, au contenu de `LICENSE` (D-1252). */
export const PRODUCT_LICENCE: string;
export function inspectProductLicence(resourcesDir: string, required?: boolean): string[];
/** Avis de licence et liste des composants livrés (EFC-06, EFC-13) : présents, au contenu de `built` (dist/ par défaut), aucun fichier hors liste. */
export function inspectComponentsList(dir: string, built?: string): string[];
/** Java et moteur de transcription du paquet, comparés au relevé d'empreintes de son app.asar (V-21). */
export function inspectShippedPins(dir: string): string[];
/** Bibliothèque sherpa-onnx livrée sous Windows : construction sans synthèse de la parole, à l'octet. */
export function inspectSherpaLibrary(engine: string, library?: { name: string; sha256: string }): string[];
/** Options de `inspectExtraResources` (garde SEC-H-3) : `win` paquet Windows (sherpa-onnx exigé), `required` moteur
 *  obligatoire (paquet réel), `model` : modèle absent (installateur léger, défaut) ou exigé avec ses empreintes (complet), `max` borne de taille de
 *  `resources/engine` en octets (défaut : 128 Mio sans modèle, 512 Mio avec — D-334). */
export function inspectExtraResources(dir: string, opts?: { win?: boolean; required?: boolean; model?: 'absent' | 'required'; max?: number }): string[];
/** Vrai si la construction est l'installateur complet, modèle de transcription inclus (`POS_DIST_COMPLET=1`, D-334). */
export function isCompleteBuild(env?: Record<string, string | undefined>): boolean;
/** Vrai si `moduleUrl` est le point d'entrée de `node <fichier>`, appelé directement ou par un lien (`argv1` : `process.argv[1]`). */
export function isEntryPoint(moduleUrl: string, argv1?: string): boolean;
/** Fusibles Electron attendus du paquet (décision 3B) : [nom, position dans le fil V1, état « 1 » actif / « 0 » coupé]. */
export const EXPECTED_FUSES: readonly (readonly [string, number, '0' | '1'])[];
/** Fusibles attendus d'un paquet de recette (SEC-02) : ceux du paquet diffusé, débogueur de Node actif en plus. */
export const RECETTE_FUSES: readonly (readonly [string, number, '0' | '1'])[];
/** Vrai si la construction est un paquet de recette (`POS_DIST_RECETTE=1`). */
export function isRecetteBuild(env?: Record<string, string | undefined>): boolean;
/** Fil de fusibles de l'exécutable du paquet comparé à `expected` (défaut : `EXPECTED_FUSES`, ou `RECETTE_FUSES` en recette) ; `required` : paquet réel (`*-unpacked`). */
export function inspectFuses(dir: string, required?: boolean, expected?: readonly (readonly [string, number, '0' | '1'])[]): string[];
