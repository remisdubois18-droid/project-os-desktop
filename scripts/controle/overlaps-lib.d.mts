// Types de overlaps-lib.mjs (utilisés par les tests TypeScript).

export type Verdict = 'aucun chevauchement trouvé' | 'chevauchement à résoudre' | 'vérification incomplète';
export type Severity = 'bloquant' | 'à examiner' | 'information';

export declare const VERDICTS: Readonly<{ none: Verdict; overlap: Verdict; incomplete: Verdict }>;
export declare const SEVERITIES: readonly Severity[];
export declare const CHANTIER_STATES: readonly string[];
export declare const FUNCTION_STATES: readonly string[];
export declare const KNOWN_STATES: readonly string[];
export declare const COORD: 'COORD';

export interface Finding {
  code: string;
  severity: Severity;
  message: string;
  owners: string[];
  paths: string[];
  functionIds: string[];
  known?: string;
}

export interface MarkdownTable {
  section: string;
  headers: string[];
  rows: { cells: Record<string, string>; line: number }[];
  line: number;
}

export interface RegistryChantier {
  id: string;
  name: string;
  branch: string | null;
  fiche: string | null;
  state: string;
  line: number;
}

export interface RegistryResponsibility {
  id: string;
  ucs: string[];
  fonction: string;
  ownerCell: string;
  owners: string[];
  branch: string | null;
  state: string;
  paths: string[];
  interfaces: string[];
  proof: string;
  line: number;
}

export interface KnownOverlap {
  id: string;
  objet: string;
  paths: string[];
  functionIds: string[];
  codes: string[];
  owners: string[];
  state: string;
  action: string;
  line: number;
}

export interface Registry {
  chantiers: RegistryChantier[];
  responsibilities: RegistryResponsibility[];
  known: KnownOverlap[];
  errors: string[];
}

export interface FichePattern {
  pattern: string;
  line: number;
  conditional: boolean;
}

export interface Fiche {
  ucs: string[];
  hasUcLine: boolean;
  hasAttributions: boolean;
  patterns: FichePattern[];
}

export interface Owner {
  id: string;
  state?: string;
  patterns: FichePattern[];
}

export interface ChangedPath {
  status: string;
  path: string;
  /** Créé puis supprimé dans la série (premier changement `A`, dernier `D`) ; voir `splitTransients`. */
  transient?: boolean;
}

export interface BranchData {
  id: string;
  ref: string;
  sha?: string;
  mergeBase: string;
  ahead: number;
  changed: ChangedPath[];
  /** Chemins créés puis supprimés dans la série, absents de la base commune (constat `CHEMIN_TRANSITOIRE`). */
  transients?: string[];
  baseChanged: ChangedPath[];
  exports?: Map<string, Set<string>>;
  conflicts?: string[];
}

export declare function norm(text: unknown): string;
export declare function plain(text: unknown): string;
export declare function codeTokens(text: unknown): string[];
export declare function isPathLike(token: string): boolean;
export declare function pathTokens(text: unknown): string[];
export declare function splitOwners(text: unknown): string[];
export declare function ownerId(text: unknown): string;
export declare function parseUcList(text: unknown): string[];
export declare function splitRow(line: string): string[];
export declare function parseMarkdownTables(text: unknown): MarkdownTable[];
export declare function parseRegistry(text: unknown): Registry;
export declare function parseFiche(text: unknown): Fiche;
export declare function expandBraces(glob: string): string[];
export declare function globToRegExp(glob: string): RegExp;
export declare function matchesGlob(path: string, glob: string): boolean;
export declare function globsOverlap(a: string, b: string, files?: readonly string[]): boolean;
export declare function ownsPath(patterns: readonly (FichePattern | string)[], path: string): boolean;
export declare function activeOwners(registry: Registry, fiches: Record<string, Fiche>): Owner[];
export declare function detectAttributionOverlaps(owners: Owner[], files?: readonly string[]): Finding[];
export declare function checkRegistry(registry: Registry, fiches: Record<string, Fiche>, files?: readonly string[]): Finding[];
export declare function checkTracking(input: {
  statusText?: string | null;
  readmeText?: string | null;
  trackingDocs?: { name: string; text: string | null }[];
  registry: Registry;
  fiches: Record<string, Fiche>;
  ahead?: Record<string, number>;
}): Finding[];
export declare function isLocalAssemblyBranch(name: string): boolean;
export declare function localBranchChantier(name: string, ids: readonly string[]): string | null;
export declare function aggregateNameStatus(logOutput: string): ChangedPath[];
export declare function splitTransients(changed: ChangedPath[], existsAtBase: (path: string) => boolean): { changed: ChangedPath[]; transients: string[] };
export declare function nameStem(path: string): string;
export declare function exportedNames(source: string): Set<string>;
export declare function detectBranchOverlaps(input: {
  owners: Owner[];
  branches: BranchData[];
  baseExports?: Map<string, Set<string>>;
}): Finding[];
export declare function detectBaseDuplicates(baseExports: Map<string, Set<string>>): Finding[];
export declare function directoryPattern(pattern: string): string;
export declare function knownCovers(entry: KnownOverlap, finding: Finding, files?: readonly string[]): boolean;
export declare function mergeConflictFindings(branchId: string, ref: string, conflicted: readonly string[]): Finding[];
export declare function applyKnown(findings: Finding[], known: KnownOverlap[], files?: readonly string[]): Finding[];
export declare function relaxUntouched(findings: Finding[], branch: BranchData | readonly BranchData[] | undefined, files?: readonly string[]): Finding[];
export declare function inScope(findings: Finding[], scope: string | null | undefined): Finding[];
export declare function computeVerdict(findings: Finding[], incomplete?: readonly string[]): Verdict;
export declare function exitCodeOf(verdict: Verdict): 0 | 1 | 2;
export declare function renderReport(input: {
  verdict: Verdict;
  findings: Finding[];
  incomplete?: readonly string[];
  notes?: readonly string[];
  meta?: Record<string, string>;
}): string;
