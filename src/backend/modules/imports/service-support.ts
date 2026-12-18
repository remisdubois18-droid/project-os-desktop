/**
 * Imports — constantes, lignes de la base et aides sans état partagées par les couches du service (`service.ts`, US-053).
 */
import { lstatSync, realpathSync, rmdirSync, unlinkSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import type { ImportOutcome, ImportPreview, ImportSettings } from '../../../core/contracts/api/imports';
import { IMPORT_MAX_ROWS } from '../../../core/contracts/api/imports';
import type { FieldValues, Item, MethodVersionRecord, Project } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import type { MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { portableFileName } from '../../../core/domain/archive-paths';
import type { PlannedRow } from '../../../core/imports';
import { removeTreeSync } from '../../util/files';
import { samePlace } from '../../util/place';
import type { AccessResult } from '../../../core/imports/access';
import { WORK_DIRECTORY_LEFT } from './access';
import type { OdbResult } from '../../../core/imports/odb';
import { toErrorData } from '../../util/errors';
import type { AccessComponentIdentity, OdbComponentIdentity, TypedImportDiagnostic } from '../../../core/contracts/api/imports';
import type { ImportApplyParams } from '../../../core/contracts/api/imports';


export const IMPORT_ENTITY = 'import';

/** Motifs d'une ligne non appliquée au rejeu d'un lot (REP-IMP-3) ; le premier est repris par les essais et le guide. */
export const NOT_APPLIED = {
  stale: 'élément modifié depuis l’aperçu (ou supprimé, ou introuvable)',
  duplicate: 'clé externe déjà présente dans le projet',
} as const;

export const normalizeExternalKey = (key: string): string => key.trim().toUpperCase();

export interface BatchRow {
  id: string;
  project_id: string;
  kind: 'items' | 'documents';
  type_key: string;
  file_name: string;
  file_sha256: string | null;
  size: number | null;
  encoding: string | null;
  delimiter: string | null;
  stored_path: string | null;
  settings: string;
  counts: string;
  created_at: string;
  created_by: string;
  reverted_at: string | null;
  reverted_by: string | null;
  revert_reason: string | null;
  decision_confirmation: string | null;
  /** D-424 (`imports.0004_liens`) : bilan des liens et identifiants créés (JSON) ; `NULL` : aucun lien demandé. */
  links?: string | null;
}

export interface RowRecord {
  batch_id: string;
  row_index: number;
  line: number;
  outcome: ImportOutcome;
  item_id: string | null;
  item_ref: string | null;
  item_rev: number | null;
  title: string;
  message: string | null;
  before: string | null;
  /** Numéro de ticket et outil de la ligne appliquée (S28, x-c-connecteurs) ; `null` sans numéro, ou au rejeu d'un lot reçu. */
  external_key?: string | null;
  external_source?: string | null;
}

/** État d'un objet avant sa mise à jour par un import (pour l'annulation du lot). */
export interface BeforeSnapshot {
  title: string;
  fields: FieldValues;
  state: string | null;
  phase: string | null;
  stateChanged: boolean;
}

export type PreparedDatabase = {
  content: Uint8Array;
  size: number;
  /**
   * Avertissements « dossier de travail resté » du lecteur (`WORK_DIRECTORY_LEFT`), mis à part des diagnostics de
   * contenu de `result` : montrés à la personne, jamais dans l'empreinte de l'aperçu ni dans l'historique de l'espace.
   */
  leftover: TypedImportDiagnostic[];
} & (
  { kind: 'access'; result: AccessResult; identity: AccessComponentIdentity } |
  { kind: 'odb'; result: OdbResult; identity: OdbComponentIdentity }
);

export interface Analysis {
  preview: ImportPreview;
  plan: PlannedRow[];
  context: { project: Project | null; method: MethodVersionRecord; def: MethodDefinition; type: ObjectTypeDef };
  content: Uint8Array;
  settings: ImportSettings;
  /** D-424 (`keepLinks`) : liens entre tâches à créer après les lignes (paramètres de `imports.apply`). */
  links?: NonNullable<ImportApplyParams['links']>;
}

/** Résultat de l'écriture d'une ligne. */
export interface Applied {
  item: Item;
  before: BeforeSnapshot | null;
  warnings: string[];
}

export class RollbackSignal extends Error {}

export const OUTCOME_OF_STATUS = { create: 'created', update: 'updated', unchanged: 'unchanged', skip: 'skipped', error: 'error' } as const;


/** Nom de la copie du fichier importé : règle unique des noms portables (`portableFileName`, revue NOUVEAU-C-1). */
export function safeFileName(name: string): string {
  return portableFileName(name, 'fichier', 150);
}

/**
 * Enregistrements lus au plus dans un CSV ou une feuille (EC-58) : la limite d'un import (5 000 lignes de données) plus
 * l'en-tête, doublée pour laisser place aux lignes vides, qui comptent dans `maxRecords`. Choix réversible, à revoir :
 * un fichier de 5 000 lignes suivies de plus de 5 001 lignes vides est refusé.
 */
export const CSV_MAX_RECORDS = 2 * (IMPORT_MAX_ROWS + 1);

/** Nombre d'un message écrit comme ceux de `csv.ts` (« 5 000 », espace fine insécable ; MC18-R-5). */
export const fr = (n: number): string => n.toLocaleString('fr-FR');


export const isLeftover = (d: TypedImportDiagnostic): boolean => d.code === WORK_DIRECTORY_LEFT;

/**
 * Refus (aperçu ou exécution) après une lecture dont le dossier de travail est resté : même contrat que
 * `runInWorkDirectory` (util/files.ts), aucun dossier n'est laissé sans avertissement montré à la personne. Une
 * `PosError` garde son code et ses détails, son message suivi de l'avertissement. Toute autre erreur (SQLite, disque)
 * passe par la traduction de la frontière de l'API (`toErrorData`, inchangée : `IMMUTABLE`, `CONFLICT` d'une valeur déjà
 * utilisée, sinon `INTERNAL` « Erreur interne inattendue… » avec le seul code système en détail), message suivi de
 * l'avertissement ; l'erreur d'origine en `cause`, que la frontière consigne au journal du poste pour `INTERNAL`.
 * Relecture croisée du 2026-10-16 (vérifié avant correction par `app.call`) : l'avertissement n'allait alors que sur la
 * console d'un poste sans journal, la personne ne voyait que « Erreur interne inattendue » et ignorait qu'une copie de
 * sa base restait dans le dossier temporaire (tests/integration/imports-access-leftover-interne.test.ts).
 */
export function withLeftoverNotice(e: unknown, leftover: readonly TypedImportDiagnostic[]): unknown {
  if (!leftover.length) return e;
  const notice = leftover.map((d) => d.message).join(' ');
  if (PosError.is(e)) return new PosError(e.code, `${e.message} ${notice}`, e.details);
  const translated = toErrorData(e);
  return Object.assign(new PosError(translated.code, `${translated.message} ${notice}`, translated.details), { cause: e });
}

/**
 * Supprime un fichier ou un dossier (fichiers en lecture seule compris), sans lever d'erreur. Relevé sans suivre de lien
 * (`lstat`, D229-COPIES-SANS-LIEN (G)) : un lien (symbolique ou jonction) à cet emplacement est retiré lui-même ; un
 * dossier ou un fichier par `removeTreeSync` (relance 2, décision (2) : retrait sans `rmSync` ni `chmod`, lecture seule
 * comprise sous le Node d'Electron, D-226 TECH.retrait-lecture-seule), qui retire un lien du dossier lui-même et ne
 * parcourt jamais un dossier d'un autre volume (jonction de montage que Node ne voit pas comme un lien).
 */
/**
 * Chemin réel et plate-forme pour le contrôle de place du retrait d'un lot (`removeQuietly`) : ceux de Node pour le produit ;
 * un essai les remplace pour jouer une jonction que Node ne voit pas comme un lien.
 */
export const IMPORT_PLACE: { realpath?: (path: string) => string; platform?: NodeJS.Platform; deviceOf?: (path: string) => number | bigint } = {};

/**
 * `path` est-il à sa place ? Même volume que son dossier parent (revue des corrections d'ORCH, I1-a : un point de montage
 * sous Linux ou macOS, ou une jonction vers un volume sans lettre de lecteur sous Windows, dont le chemin réel ne se relève
 * pas, change de volume), et chemin réel égal à celui du dossier parent suivi de son nom (à la casse près sous Windows, à la
 * casse et à la forme Unicode près sous macOS : `samePlace`, D-231). Volume ou chemin réel qui ne se relève pas : à sa place (retrait comme avant).
 */
export function atItsPlace(path: string): boolean {
  const deviceOf = IMPORT_PLACE.deviceOf ?? ((p: string) => lstatSync(p).dev);
  try {
    if (deviceOf(path) !== deviceOf(dirname(path))) return false;
  } catch {
    /* volume illisible : le chemin réel décide */
  }
  const real = IMPORT_PLACE.realpath ?? ((p: string) => realpathSync.native(p));
  let expected: string;
  let actual: string;
  try {
    expected = join(real(dirname(path)), basename(path));
    actual = real(path);
  } catch {
    return true;
  }
  return samePlace(actual, expected, IMPORT_PLACE.platform ?? process.platform);
}

export function removeQuietly(path: string): void {
  try {
    const st = lstatSync(path, { throwIfNoEntry: false });
    if (!st) return;
    if (st.isSymbolicLink()) {
      unlinkSync(path);
      return;
    }
    // Revue de D229-COPIES-SANS-LIEN (I1) : sous Windows, une jonction vers un chemin de volume (« \\??\\Volume{…}\\… »)
    // n'est pas vue comme un lien par Node ; son chemin réel n'est alors pas celui du dossier parent suivi de son nom. Une
    // telle entrée n'est jamais parcourue : seule l'entrée elle-même est retirée (rmdirSync retire une jonction sans
    // toucher à sa cible ; un vrai dossier non vide refuse et reste, sans conséquence). Chemin réel qui ne se relève pas :
    // retrait comme avant (jamais un reliquat de plus pour un dossier sain).
    if (st.isDirectory() && !atItsPlace(path)) {
      try {
        rmdirSync(path);
      } catch {
        /* l'entrée reste : rien n'est parcouru */
      }
      return;
    }
    removeTreeSync(path);
  } catch {
    /* sans conséquence : le fichier orphelin n'est référencé par aucun lot */
  }
}

/** Numéro de ticket et outil de chaque ligne du plan qui en porte un (S28, x-c-connecteurs), par indice de ligne. */
export function planKeysOf(plan: readonly PlannedRow[]): Map<number, { key: string; source: string | null }> {
  return new Map(plan.filter((r) => r.externalKey).map((r) => [r.index, { key: r.externalKey!, source: r.externalSource }]));
}

/** Numéro et outil rangés avec le résultat d'une ligne : ceux du plan (exécution locale), sinon ceux de l'écriture transportée. */
export function keyOfRow(
  planned: { key: string; source: string | null } | undefined,
  write: { externalKey: string | null; externalSource: string | null } | null | undefined,
): { external_key?: string; external_source?: string | null } {
  if (planned) return { external_key: planned.key, external_source: planned.source };
  return write?.externalKey ? { external_key: write.externalKey, external_source: write.externalSource } : {};
}

/** D-337 : nombre de lignes gardées qui portent des dates de référence (aperçu) ; rien sans elles. */
export function referenceRowsOf(rows: readonly PlannedRow[]): { referenceRows?: number } {
  const n = rows.filter((r) => r.reference && (r.status === 'create' || r.status === 'update' || r.status === 'unchanged')).length;
  return n > 0 ? { referenceRows: n } : {};
}

/** D-337 : référence transportée par le lot (lignes gardées qui ont des dates de référence) ; rien sans elles. */
export function referenceOf(rows: readonly PlannedRow[], fileName: string): { reference?: NonNullable<ImportApplyParams['reference']> } {
  const kept = rows.filter((r) => r.reference && (r.status === 'create' || r.status === 'update' || r.status === 'unchanged'));
  if (kept.length === 0) return {};
  const label = `Référence reprise de ${fileName}`.slice(0, 200);
  return { reference: { label, rows: kept.map((r) => ({ index: r.index, start: r.reference!.start, end: r.reference!.end })) } };
}
