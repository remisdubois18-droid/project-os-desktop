/**
 * Diagnostic des pièces du « Dossier des documents » partagé après une restauration (mandat D-288, tranche x-b1, EXT-B1).
 *
 * Pièces = fichiers des versions de documents et de modèles (`requiredFiles`, tables `document_versions` et
 * `document_template_versions`). Trois classes :
 * 1. restaurées depuis la sauvegarde : pièces absentes de la liste des documents exclus ;
 * 2. présentes dans le dossier partagé : pièces de la liste trouvées (chemin par `resolveDocumentPath`, état par `lstatOrNull` et
 *    `fileStateOf`), de la taille enregistrée, puis lues en entier avec l'empreinte enregistrée dans la base (`sha256File`) ;
 * 3. manquantes ou différentes : `missing` (absence prouvée), `altered` (autre taille ou autre contenu), `unverified` (lecture
 *    impossible, lien ou jonction en chemin).
 *
 * Rejeu sur l'espace ouvert (tranche x-b4, EXT-B4 partie sans Q9) : `replayDocumentsDiagnostic`, même calcul, entrée = base de
 * la session, dossier rattaché par l'ouverture ; pièces du partage = `sharedFolderPieces` (règle de la sauvegarde). Date de la
 * sauvegarde du partage à demander : `requestFrom`, création de la plus récente pièce introuvable ou d'un autre contenu.
 *
 * Informatif seulement : il ne refuse rien et ne change rien à ce qui est restauré. Une lecture impossible ne fait jamais
 * échouer la restauration ; seule l'annulation (`checkAborted`) interrompt le calcul. Hors des modules backend (aucun
 * import de `src/backend/modules/**`) : progression et annulation sont passées en fonctions.
 */
import { keptDocument } from './document-contents';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import type { DocumentsReplayFolder, RestoredDocumentsDiagnostic, SharedDocumentProblem, SharedDocumentState } from '../../core/contracts/api/backup';
import type { Db } from '../db/sqlite';
import { lstatOrNull } from '../util/ancestry';
import { sha256File } from '../util/hash';
import { fileStateOf } from '../util/managed-file';
import { SharedPieces } from './shared-pieces';
import { DOCUMENTS_FILES_PREFIX, attachDocumentsFolder, documentsFolderOf, requiredFiles, resolveDocumentPath } from './integrity';

/** Nombre maximal de lignes de la liste rendue (le total est toujours donné). */
export const DIAGNOSTIC_LIST_MAX = 50;
/** Phase de progression affichée pendant la lecture des pièces du dossier partagé. */
export const DIAGNOSTIC_PHASE = 'Contrôle des pièces du dossier partagé';
/** La boucle rend la main (`pause`) toutes les `DIAGNOSTIC_PAUSE_EVERY` pièces : progression et annulation restent servies. */
export const DIAGNOSTIC_PAUSE_EVERY = 16;

const PIECE_TABLES: readonly string[] = ['document_versions', 'document_template_versions'];

export interface DiagnosticControl {
  /** Octets lus sur octets attendus (somme des tailles enregistrées des pièces du dossier partagé), pièce par pièce. */
  onProgress?: (doneBytes: number, totalBytes: number) => void;
  /** Lève pour annuler (appelé avant chaque pièce). */
  checkAborted?: () => void;
  /** Rend la main à la boucle d'événements (passée par l'appelant : ce fichier n'importe aucun module). */
  pause?: () => Promise<void>;
  /** Lecture de l'empreinte ; par défaut `sha256File` (remplaçable par les essais). */
  hashFile?: (path: string) => Promise<string>;
  /** Arrêt demandé : la lecture d'un serveur en cours cesse aussitôt. */
  signal?: AbortSignal | undefined;
}

/**
 * État d'une pièce rangée sous le dossier partagé, sans la lire :
 * - un dossier en chemin absent (`lstatOrNull` rend `null`) : `missing` ;
 * - un dossier en chemin illisible (`lstatOrNull` lève : accès refusé, entrée-sortie), ou qui est un lien (jonction) : `unverified`
 *   — un fichier existe peut-être derrière, rien n'est prouvé ;
 * - la pièce elle-même, par `fileStateOf` (sans suivre de lien) : absente → `missing` ; lien, autre chose qu'un fichier, accès
 *   refusé → `unverified` ; taille différente de celle enregistrée → `altered` (sans lire le fichier) ; sinon `null`, à comparer
 *   par l'empreinte.
 * Exportée pour le dossier d'un projet (mandat D-288, s36a1, CH-350, export seul) : `prefix` est la partie du chemin relatif
 * qui désigne la racine `folder` (`files/documents/` par défaut, comportement d'avant ; `''` quand la racine est l'espace).
 */
export function stateBeforeHash(folder: string, relativePath: string, absolutePath: string, size: number, prefix: string = DOCUMENTS_FILES_PREFIX): SharedDocumentState | null {
  const segments = relativePath.slice(prefix.length).split('/');
  let dir = folder;
  for (const segment of segments.slice(0, -1)) {
    dir = join(dir, segment);
    let st;
    try {
      st = lstatOrNull(dir);
    } catch {
      return 'unverified';
    }
    if (st === null) return 'missing';
    if (st.isSymbolicLink()) return 'unverified';
  }
  const { state } = fileStateOf(size, absolutePath);
  return state === 'missing' ? 'missing' : state === 'inaccessible' ? 'unverified' : state === 'modified' ? 'altered' : null;
}

type Label = Omit<SharedDocumentProblem, 'state'>;

/**
 * Libellés lisibles des pièces, par chemin relatif (jamais montré). Seulement pour les tables dont `requiredFiles` a rendu des
 * pièces : `items`, `projects` (noyau, `core.0001`) et `document_templates.name` (`documents.0001`) existent alors toujours.
 */
function labels(db: Db, tables: ReadonlySet<string>): Map<string, Label> {
  const out = new Map<string, Label>();
  if (tables.has('document_versions')) {
    const rows = db.all<{ path: string; version: number; reference: string | null; title: string | null; project: string | null }>(
      `SELECT v.relative_path AS path, v.version AS version, i.ref AS reference, i.title AS title, p.name AS project
         FROM document_versions v
         LEFT JOIN items i ON i.id = v.document_id
         LEFT JOIN projects p ON p.id = i.project_id`,
    );
    for (const r of rows) out.set(r.path, { kind: 'document', project: r.project, reference: r.reference, title: r.title ?? 'Document sans titre', version: Number(r.version) });
  }
  if (tables.has('document_template_versions')) {
    const rows = db.all<{ path: string; version: number; name: string | null }>(
      `SELECT v.relative_path AS path, v.version AS version, t.name AS name
         FROM document_template_versions v
         LEFT JOIN document_templates t ON t.id = v.template_id`,
    );
    for (const r of rows) out.set(r.path, { kind: 'template', project: null, reference: null, title: r.name ?? 'Modèle sans titre', version: Number(r.version) });
  }
  return out;
}

/**
 * Date de création (`created_at`) des versions, par chemin relatif, pour la date de la sauvegarde du partage à demander
 * (x-b4). Une table sans cette colonne (base ancienne ou réduite) ne donne aucune date : jamais un échec.
 */
function creationDates(db: Db, tables: ReadonlySet<string>): Map<string, string> {
  const out = new Map<string, string>();
  for (const table of PIECE_TABLES) {
    if (!tables.has(table)) continue;
    try {
      for (const r of db.all<{ path: string; at: string | null }>(`SELECT relative_path AS path, created_at AS at FROM ${table}`)) {
        if (typeof r.at === 'string' && r.at !== '') out.set(r.path, r.at);
      }
    } catch {
      // Colonne absente : pas de date pour cette table.
    }
  }
  return out;
}

/**
 * Racine du dossier partagé lisible : elle existe (`lstatOrNull`) et mène à un dossier (`statSync`, lien ou jonction suivi :
 * une jonction vers un partage absent, un lien cassé ou un fichier ne sont pas joignables). Jamais une exception.
 */
export function folderReadable(folder: string): boolean {
  try {
    return lstatOrNull(folder) !== null && statSync(folder).isDirectory();
  } catch {
    return false;
  }
}

/**
 * Pièces rangées dans le dossier partagé rattaché à `db` : chemins sous `files/documents/` des tables de documents, triés et
 * sans doublon, hors de ceux que l'Espace de travail garde dans son magasin (D-500). Même règle que la liste notée par la sauvegarde (`createArchive`, `documents_hors_sauvegarde`) ; aucun dossier
 * rattaché : aucune.
 */
export function sharedFolderPieces(db: Db): string[] {
  if (documentsFolderOf(db) === null) return [];
  return [...new Set(requiredFiles(db).filter((f) => f.path.startsWith(DOCUMENTS_FILES_PREFIX) && f.table.startsWith('document_') && keptDocument(db, { rel: f.path, sha256: f.sha256 ?? '' }) === null).map((f) => f.path))].sort();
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
 * Calcule le diagnostic sur la base `db` (préparation de la restauration, en lecture), placée dans `workspaceDir`, la liste
 * `excluded` des chemins de documents non inclus dans la sauvegarde (`excludedDocuments`) et le dossier partagé réglé pour
 * l'espace (`null` : aucun). Le chemin d'une pièce est celui de `resolveDocumentPath` (fonction unique) : le dossier est rattaché
 * à `db` le temps du calcul, puis le rattachement d'avant est remis.
 */
export async function diagnoseSharedDocuments(db: Db, workspaceDir: string, excluded: readonly string[], folder: string | null, ctl: DiagnosticControl = {}): Promise<RestoredDocumentsDiagnostic> {
  const hashFile = ctl.hashFile ?? sha256File;
  const outside = new Set(excluded);
  const pieces = requiredFiles(db).filter((f) => PIECE_TABLES.includes(f.table));
  const shared = pieces.filter((f) => outside.has(f.path));
  const restored = pieces.length - shared.length;
  const names = labels(db, new Set(shared.map((f) => f.table)));
  const totalBytes = shared.reduce((n, f) => n + Math.max(0, f.size ?? 0), 0);
  let doneBytes = 0;
  let present = 0;
  const problems: SharedDocumentProblem[] = [];
  if (shared.length > 0) ctl.onProgress?.(0, totalBytes);
  // Racine du dossier partagé absente ou illisible (lecteur réseau déconnecté, accès refusé) : rien n'est prouvé absent, toutes
  // les pièces sont « non vérifiées » (jamais « introuvables » à tort).
  const away = shared.length > 0 ? SharedPieces.of(folder, workspaceDir, ctl.signal) : null;
  const rootReadable = folder !== null && (away === null ? folderReadable(folder) : await away.readable());
  const seen = rootReadable ? await away?.states(shared.map((f) => ({ path: f.path, size: Math.max(0, f.size ?? 0) })), ctl.checkAborted) : undefined;
  if (away !== null) ctl.checkAborted?.();
  const dates = creationDates(db, new Set(shared.map((f) => f.table)));
  let requestFrom: string | null = null;
  let requestFromTime = Number.NEGATIVE_INFINITY;
  // Rattachement le temps du calcul, seulement s'il diffère : sur l'espace ouvert (rejeu), celui de la session n'est jamais
  // touché, même si le dossier est changé pendant le calcul.
  const before = documentsFolderOf(db);
  const swap = before !== folder;
  if (swap) attachDocumentsFolder(db, folder);
  try {
    for (const [i, file] of shared.entries()) {
      if (i > 0 && i % DIAGNOSTIC_PAUSE_EVERY === 0) await ctl.pause?.();
      ctl.checkAborted?.();
      let state: SharedDocumentState | null;
      if (folder === null) {
        state = 'missing';
      } else if (!rootReadable) {
        state = 'unverified';
      } else if (away !== null) {
        state = seen?.get(file.path) ?? null;
        if (state === null && file.sha256 !== null) {
          const read = await away.read(file.path, null);
          state = typeof read === 'string' ? read : read.sha256 === file.sha256 ? null : 'altered';
        }
      } else {
        const absolute = resolveDocumentPath(db, workspaceDir, file.path);
        state = stateBeforeHash(folder, file.path, absolute, Math.max(0, file.size ?? 0));
        if (state === null && file.sha256 !== null) {
          try {
            state = (await hashFile(absolute)) === file.sha256 ? null : 'altered';
          } catch {
            // Accès refusé, erreur d'entrée-sortie, fichier retiré entre-temps : jamais un échec de la restauration.
            state = 'unverified';
          }
        }
      }
      doneBytes += Math.max(0, file.size ?? 0);
      ctl.onProgress?.(doneBytes, totalBytes);
      if (state === null) {
        present++;
        continue;
      }
      // Date à demander (x-b4) : pièce à faire revenir par la DSI (introuvable ou autre contenu) ; une pièce non vérifiée est
      // peut-être intacte et ne déplace pas la date.
      const at = dates.get(file.path);
      // Comparaison par l'instant (`Date.parse`), jamais par le texte : deux décalages horaires se comparent juste ; une date
      // illisible est ignorée.
      const time = at === undefined ? Number.NaN : Date.parse(at);
      if (state !== 'unverified' && !Number.isNaN(time) && time > requestFromTime) {
        requestFromTime = time;
        requestFrom = at!;
      }
      const label = names.get(file.path) ?? (file.table === 'document_template_versions'
        ? { kind: 'template' as const, project: null, reference: null, title: 'Modèle sans titre', version: 0 }
        : { kind: 'document' as const, project: null, reference: null, title: 'Document sans titre', version: 0 });
      problems.push({ ...label, state });
    }
  } finally {
    if (swap) attachDocumentsFolder(db, before);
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
    ...(requestFrom !== null ? { requestFrom } : {}),
  };
}

/**
 * Rejeu du diagnostic sur l'espace ouvert (x-b4) : base de la session `db`, dossier rattaché à l'ouverture (`documentsFolderOf`).
 * - aucun dossier rattaché : `none`, toutes les pièces sont dans l'espace (classe 1), rien n'est lu ;
 * - dossier rattaché mais injoignable : `unreachable`, rien d'autre (aucune pièce lue, aucune liste) ;
 * - sinon `reachable` : les pièces de `sharedFolderPieces` sont contrôlées par `diagnoseSharedDocuments`.
 * Lecture seule : ni la base, ni le dossier partagé, ni le rattachement ne changent.
 */
export async function replayDocumentsDiagnostic(
  db: Db,
  workspaceDir: string,
  ctl: DiagnosticControl = {},
): Promise<{ folder: DocumentsReplayFolder; documents: RestoredDocumentsDiagnostic | null }> {
  const folder = documentsFolderOf(db);
  if (folder === null) return { folder: 'none', documents: await diagnoseSharedDocuments(db, workspaceDir, [], null, ctl) };
  const away = SharedPieces.of(folder, workspaceDir, ctl.signal);
  if (!(away === null ? folderReadable(folder) : await away.readable())) return { folder: 'unreachable', documents: null };
  const documents = await diagnoseSharedDocuments(db, workspaceDir, sharedFolderPieces(db), folder, ctl);
  // Dossier changé pendant le calcul (réglage du poste) : le résultat mêlerait deux dossiers ; il n'est pas rendu.
  if (documentsFolderOf(db) !== folder) {
    throw new PosError('CONFLICT', 'Le dossier des documents a changé pendant le contrôle des pièces : rejouez le diagnostic.');
  }
  return { folder: 'reachable', documents };
}
