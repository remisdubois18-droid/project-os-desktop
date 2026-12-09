/**
 * Diagnostic des pièces du « Dossier des documents » partagé après une restauration (mandat D-288, tranche x-b1, EXT-B1).
 *
 * Pièces = fichiers des versions de documents et de modèles (`requiredFiles`, tables `document_versions` et
 * `document_template_versions`). Trois classes :
 * 1. restaurées depuis la sauvegarde : pièces absentes de la liste des documents exclus ;
 * 2. présentes dans le dossier partagé : pièces de la liste trouvées (`folderHoldsDocument`), lues en entier, avec
 *    l'empreinte enregistrée dans la base (`sha256File`) ;
 * 3. manquantes ou différentes : `missing` (introuvable), `altered` (autre contenu), `unverified` (lecture impossible).
 *
 * Informatif seulement : il ne refuse rien et ne change rien à ce qui est restauré. Une lecture impossible ne fait jamais
 * échouer la restauration ; seule l'annulation (`checkAborted`) interrompt le calcul. Hors des modules backend (aucun
 * import de `src/backend/modules/**`) : progression et annulation sont passées en fonctions.
 */
import { lstatSync } from 'node:fs';
import { join } from 'node:path';
import type { RestoredDocumentsDiagnostic, SharedDocumentProblem, SharedDocumentState } from '../../core/contracts/api/backup';
import { quoteIdent, type Db } from '../db/sqlite';
import { sha256File } from '../util/hash';
import { DOCUMENTS_FILES_PREFIX, requiredFiles } from './integrity';
import { folderHoldsDocument } from './station-folder';

/** Nombre maximal de lignes de la liste rendue (le total est toujours donné). */
export const DIAGNOSTIC_LIST_MAX = 50;
/** Phase de progression affichée pendant la lecture des pièces du dossier partagé. */
export const DIAGNOSTIC_PHASE = 'Contrôle des pièces du dossier partagé';

const PIECE_TABLES: readonly string[] = ['document_versions', 'document_template_versions'];

export interface DiagnosticControl {
  /** Octets lus sur octets attendus (somme des tailles enregistrées des pièces du dossier partagé). */
  onProgress?: (doneBytes: number, totalBytes: number) => void;
  /** Lève pour annuler (appelé avant chaque pièce). */
  checkAborted?: () => void;
  /** Lecture de l'empreinte ; par défaut `sha256File` (remplaçable par les essais). */
  hashFile?: (path: string) => Promise<string>;
  /** Examen d'un chemin sans suivre les liens ; par défaut `lstatSync` (remplaçable par les essais : accès refusé). */
  lstatPath?: (path: string) => unknown;
}

/** Absence prouvée : le chemin ou un de ses dossiers n'existe pas. Toute autre erreur (accès refusé, entrée-sortie) ne prouve rien. */
const provesAbsence = (e: unknown) => ['ENOENT', 'ENOTDIR'].includes(String((e as { code?: unknown } | null)?.code));

/**
 * Pièce non trouvée par `folderHoldsDocument` : « introuvable » seulement si l'absence est prouvée (ENOENT, ENOTDIR, lien
 * refusé, autre chose qu'un fichier) ; un accès refusé ou une erreur d'entrée-sortie en chemin la laisse « non vérifiée ».
 */
function whyNotHeld(folder: string, relativePath: string, lstat: (path: string) => unknown): 'missing' | 'unverified' {
  let path = folder;
  for (const segment of relativePath.slice(DOCUMENTS_FILES_PREFIX.length).split('/')) {
    path = join(path, segment);
    try {
      lstat(path);
    } catch (e) {
      return provesAbsence(e) ? 'missing' : 'unverified';
    }
  }
  return 'missing';
}

type Label = Omit<SharedDocumentProblem, 'state'>;

const hasTable = (db: Db, name: string) => !!db.get(`SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?`, name);
const columnsOf = (db: Db, table: string) => new Set(db.all<{ name: string }>(`PRAGMA table_info(${quoteIdent(table)})`).map((r) => r.name));

/** Libellés lisibles des pièces, par chemin relatif (jamais montré). */
function labels(db: Db): Map<string, Label> {
  const out = new Map<string, Label>();
  if (hasTable(db, 'document_versions')) {
    const withItems = hasTable(db, 'items');
    const withProjects = withItems && hasTable(db, 'projects');
    const rows = db.all<{ path: string; version: number; reference: string | null; title: string | null; project: string | null }>(
      `SELECT v.relative_path AS path, v.version AS version, ${withItems ? 'i.ref' : 'NULL'} AS reference, ${withItems ? 'i.title' : 'NULL'} AS title, ${withProjects ? 'p.name' : 'NULL'} AS project
         FROM document_versions v
         ${withItems ? 'LEFT JOIN items i ON i.id = v.document_id' : ''}
         ${withProjects ? 'LEFT JOIN projects p ON p.id = i.project_id' : ''}`,
    );
    for (const r of rows) out.set(r.path, { kind: 'document', project: r.project, reference: r.reference, title: r.title ?? 'Document sans titre', version: Number(r.version) });
  }
  if (hasTable(db, 'document_template_versions')) {
    const withTemplates = hasTable(db, 'document_templates') && columnsOf(db, 'document_templates').has('name');
    const rows = db.all<{ path: string; version: number; name: string | null }>(
      `SELECT v.relative_path AS path, v.version AS version, ${withTemplates ? 't.name' : 'NULL'} AS name
         FROM document_template_versions v
         ${withTemplates ? 'LEFT JOIN document_templates t ON t.id = v.template_id' : ''}`,
    );
    for (const r of rows) out.set(r.path, { kind: 'template', project: null, reference: null, title: r.name ?? 'Modèle sans nom', version: Number(r.version) });
  }
  return out;
}

const collator = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });
/** Tri : projet (modèles de l'espace en dernier), document (référence puis titre), version. */
export function compareProblems(a: SharedDocumentProblem, b: SharedDocumentProblem): number {
  if ((a.project === null) !== (b.project === null)) return a.project === null ? 1 : -1;
  return (
    collator.compare(a.project ?? '', b.project ?? '') ||
    collator.compare(a.reference ?? '', b.reference ?? '') ||
    collator.compare(a.title, b.title) ||
    a.version - b.version
  );
}

/**
 * Calcule le diagnostic sur la base `db` (préparation de la restauration, en lecture), la liste `excluded` des chemins de
 * documents non inclus dans la sauvegarde (`excludedDocuments`) et le dossier partagé réglé pour l'espace (`null` : aucun).
 */
export async function diagnoseSharedDocuments(db: Db, excluded: readonly string[], folder: string | null, ctl: DiagnosticControl = {}): Promise<RestoredDocumentsDiagnostic> {
  const hashFile = ctl.hashFile ?? sha256File;
  const lstat = ctl.lstatPath ?? lstatSync;
  const outside = new Set(excluded);
  const pieces = requiredFiles(db).filter((f) => PIECE_TABLES.includes(f.table));
  const shared = pieces.filter((f) => outside.has(f.path));
  const restored = pieces.length - shared.length;
  const names = labels(db);
  const totalBytes = shared.reduce((n, f) => n + Math.max(0, f.size ?? 0), 0);
  let doneBytes = 0;
  let present = 0;
  const problems: SharedDocumentProblem[] = [];
  if (shared.length > 0) ctl.onProgress?.(0, totalBytes);
  // Racine du dossier partagé injoignable (lecteur réseau déconnecté, accès refusé) : rien n'est prouvé absent, toutes les
  // pièces sont « non vérifiées » (jamais « introuvables » à tort).
  let rootReadable = folder !== null;
  if (folder !== null) {
    try {
      lstat(folder);
    } catch {
      rootReadable = false;
    }
  }
  for (const file of shared) {
    ctl.checkAborted?.();
    let state: SharedDocumentState | null;
    if (folder === null) {
      state = 'missing';
    } else if (!rootReadable) {
      state = 'unverified';
    } else if (!folderHoldsDocument(folder, file.path)) {
      state = whyNotHeld(folder, file.path, lstat);
    } else {
      try {
        const actual = await hashFile(join(folder, ...file.path.slice(DOCUMENTS_FILES_PREFIX.length).split('/')));
        state = file.sha256 === null || actual === file.sha256 ? null : 'altered';
      } catch {
        // Accès refusé, erreur d'entrée-sortie, fichier retiré entre-temps : jamais un échec de la restauration.
        state = 'unverified';
      }
    }
    doneBytes += Math.max(0, file.size ?? 0);
    ctl.onProgress?.(doneBytes, totalBytes);
    if (state === null) {
      present++;
      continue;
    }
    const label = names.get(file.path) ?? { kind: file.table === 'document_template_versions' ? 'template' : 'document', project: null, reference: null, title: 'Document sans titre', version: 0 };
    problems.push({ ...label, state });
  }
  ctl.checkAborted?.();
  problems.sort(compareProblems);
  const count = (s: SharedDocumentState) => problems.filter((p) => p.state === s).length;
  return {
    restored,
    present,
    problems: problems.length,
    missing: count('missing'),
    altered: count('altered'),
    unverified: count('unverified'),
    list: problems.slice(0, DIAGNOSTIC_LIST_MAX),
    total: problems.length,
  };
}
