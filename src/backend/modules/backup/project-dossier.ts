/**
 * Export du dossier complet d'un projet (mandat D-288, tranche s36a1, ligne S36-a ; UC-03, UC-22, UC-27, UC-37 ; décisions
 * D-302 et D-303). Format `project-os/project-dossier` v1 (`docs/formats/DOSSIER.md`) : archive ZIP écrite en flux
 * (`StreamZipWriter`), chiffrée par l'enveloppe POSENC genre `dossier` (`PosencSink`) ou, au choix après un avertissement,
 * en clair. Rien n'est recopié (CH-12) :
 * - tables du projet : `collectProject`, la règle unique du fichier du projet (aucune table propre au poste : ni son, ni
 *   transcriptions, ni brouillon à texte parlé ; citations d'enregistrement neutralisées jusque dans les événements) ;
 * - chemin d'une pièce : `documentPath` (dossier partagé de l'entreprise compris) ; état sans suivre de lien :
 *   `lstatOrNull` et `fileStateOf` (règles de x-b1) ; empreinte calculée pendant la copie, jamais relue après coup ;
 * - destination : `prepareExportTarget` (appelant) et `streamExportFile` (temporaire exclusif puis renommage) ;
 * - libellés de l'écran : `documents.list`, `docReview.list`, `projectfile.relays` (appels imbriqués, lecture seule) ;
 * - index, LISEZMOI et journal : code pur `core/backup/dossier.ts`.
 * Aucune écriture dans l'espace : la trace `dossier.exported` est posée par le gestionnaire (`index.ts`).
 */
import { createHash, randomUUID } from 'node:crypto';
import { closeSync, constants as fsConstants, existsSync, fstatSync, fsyncSync, mkdirSync, openSync, readdirSync, renameSync, rmdirSync, rmSync, writeSync } from 'node:fs';
import { basename, dirname, join, relative, sep } from 'node:path';
import type { ProjectDossierCheck, ProjectDossierResult } from '../../../core/contracts/api/backup';
import type { DocReviewList } from '../../../core/contracts/api/docReviews';
import type { DocumentSummary } from '../../../core/contracts/api/documents';
import type { Change } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { fsErrorMessage } from '../../../core/backup/errors';
import {
  DOSSIER_CHECK_PHASES,
  DOSSIER_ENTRIES,
  DOSSIER_FORMAT,
  DOSSIER_FORMAT_VERSION,
  DOSSIER_PHASES,
  dossierIndexHtml,
  dossierJournalCsv,
  dossierNotCarriedLines,
  dossierReadme,
  NOT_A_DOSSIER,
  WITHHELD_NOT_CARRIED_KEY,
  attachmentEntryName,
  withholdColumns,
  type DossierAttachmentKind,
  checkDossierPieces,
  dossierCheckText,
  isDossierEntryName,
  documentFolders,
  dossierSizeRefusal,
  DOSSIER_DATA_TOO_BIG,
  readDossierManifest,
  unexpectedDossierEntries,
  pieceCopied,
  pieceEntryName,
  relayText,
  type DossierCircuit,
  type DossierDocument,
  type DossierEvent,
  type DossierIndexInput,
  type DossierPieceState,
  type DossierVersion,
} from '../../../core/backup/dossier';
import { dossierElements } from '../../../core/backup/dossier-elements';
import { dossierTracking } from '../../../core/backup/dossier-tracking';
import { toIsoDate } from '../../../core/domain/dates';
import { DIAGRAM_DRAWING_EXTENSION, DIAGRAM_FILE_EXTENSION, DIAGRAM_LIMITS, isDiagramFileName, readableDrawing } from '../../../core/diagrams';
import { folderPaths, folderTree } from '../../../core/documents/shelves';
import { CIRCUIT_STATES, type CircuitState } from '../../../core/doc-reviews';
import { lstatOrNull } from '../../util/ancestry';
import { prepareExportTarget, streamExportFile, type ExportTarget } from '../../util/export-target';
import { TEMP_SUFFIX } from '../../util/files';
import { isWithinDirectory, realPathOf, requireAbsolute } from '../../util/paths';
import { isSafeArchivePath } from '../../../core/domain/archive-paths';
import { UUID_PATTERN } from '../../../core/domain/ids';
import { isUnproven } from '../../workspace/awaited-contents';
import { MANIFEST_FILE } from '../../workspace/layout';
import { parseJson } from '../../util/json';
import { attachmentSource, DOCUMENTS_FILES_PREFIX, documentPath, documentsFolderOf, insideWorkspace } from '../../workspace/integrity';
import { keptDocument } from '../../workspace/document-contents';
import { isWhole, keptContentsOf, type KeptContents } from '../../workspace/kept-contents';
import { SharedPieces } from '../../workspace/shared-pieces';
import { stateBeforeHash } from '../../workspace/shared-documents-diagnostic';
import type { WorkspaceSession } from '../../workspace/session';
import { collectProject } from '../projectfile/select';
import type { ModuleContext } from '../types';
import { ENTITY_KIND_LABELS } from './audit';
import { BACKUP_MAX_TOTAL_BYTES } from './archive';
import { FREE_SPACE_MARGIN_BYTES, freeSpace } from './room';
import { PosencEncryptor, PosencReader, PosencSink, peekPosencHeader } from './crypto';
import { newStationWork, requireOpen } from './away';
import { cancelledError, finishTemp, throwIfAborted, yieldToLoop, type RunControl } from './operation';
import { StreamZipReader, StreamZipWriter, type EntrySource, type StreamZipEntry } from './stream-zip';

/** Table collectée (forme rendue par `collectProject`). */
type CollectedTable = ReturnType<typeof collectProject>['tables'][number];
/** Ligne d'une table collectée, colonne → valeur. */
type Row = Record<string, string | number | null>;

const rowsOf = (tables: readonly CollectedTable[], name: string): Row[] => {
  const t = tables.find((x) => x.name === name);
  if (!t) return [];
  return t.rows.map((r) => Object.fromEntries(t.columns.map((c, i) => [c, r[i] ?? null])) as Row);
};
const str = (v: unknown): string | null => (typeof v === 'string' ? v : v === null || v === undefined ? null : String(v));

/** Pièce prévue : version enregistrée, chemin résolu, état relevé avant la copie. */
interface PlannedPiece {
  documentId: string;
  versionId: string;
  version: number;
  /** s36a2 : pièce jointe d'une carte ou d'une réunion (`documentId` = élément, `versionId` = pièce jointe, `version` = rang). */
  attachment?: { kind: DossierAttachmentKind; itemRef: string | null; item: string; addedAt: string; addedBy: string };
  fileName: string;
  relativePath: string;
  absolutePath: string | null;
  /** Contenu gardé par l'application (D-500) : son empreinte ; `absolutePath` est alors nul. */
  kept?: string;
  size: number;
  sha256: string;
  entry: string;
  /** Dans le dossier des documents d'un serveur : apportée sur le poste au moment de la copie. */
  away?: boolean;
  /** `null` : à copier (l'empreinte lue pendant la copie dira `copied` ou `altered-copied`). */
  before: DossierPieceState | null;
  /** Racine de la pièce (dossier partagé ou dossier de l'espace) et préfixe de son chemin relatif, pour le relevé juste avant la copie. */
  root: string;
  rootPrefix: string;
  state: DossierPieceState;
  /** s36a2 : empreinte du contenu écrit dans l'archive (égale à `sha256` pour `copied`, autre pour `altered-copied`). */
  archiveSha256?: string;
  /** Dessin d'un schéma, écrit à côté de lui (D-658). */
  drawing?: { entry: string; size: number; sha256: string };
}

/**
 * État d'une pièce **avant** sa lecture, sans suivre de lien : la règle de x-b1 (`stateBeforeHash`, diagnostic des pièces après
 * restauration), avec la racine de la pièce (dossier partagé, ou dossier de l'espace avec le préfixe vide). Puis une ouverture
 * d'essai : `unverified` si elle échoue, `altered` si la taille relue sur le descripteur diffère ; sinon la pièce est à copier
 * (`null`).
 */
function pieceStateBeforeCopy(root: string, rootPrefix: string, relativePath: string, absolutePath: string, size: number): DossierPieceState | null {
  const before = stateBeforeHash(root, relativePath, absolutePath, size, rootPrefix);
  if (before !== null) return before;
  // Ouverture d'essai sans suivre de lien là où le système l'offre (`O_NOFOLLOW`, absent sous Windows) : un lien posé depuis le
  // relevé est refusé ; le descripteur doit désigner un fichier ordinaire de la taille enregistrée.
  let fd: number;
  try {
    fd = openSync(absolutePath, fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW ?? 0));
  } catch {
    return 'unverified';
  }
  try {
    const st = fstatSync(fd);
    if (!st.isFile()) return 'unverified';
    if (st.size !== size) return 'altered';
  } catch {
    return 'unverified';
  } finally {
    closeSync(fd);
  }
  return null;
}

/** Même relevé pour un contenu gardé par l'application, relu en entier : abîmé ou illisible, il n'est jamais copié. */
async function keptStateBeforeCopy(contents: KeptContents, sha256: string, size: number): Promise<DossierPieceState | null> {
  try {
    return (await isWhole(contents, sha256)) && contents.find(sha256)?.size === size ? null : 'altered';
  } catch (e) {
    return PosError.is(e) && e.code === 'NOT_FOUND' ? 'missing' : 'unverified';
  }
}

/** Racine lisible (dossier partagé ou dossier de l'espace) : sinon, rien n'est prouvé absent et tout y est « non vérifié ». */
function rootReadable(root: string): boolean {
  try {
    // Même règle que le diagnostic des pièces de x-b1 : une racine présente (dossier, ou lien ou jonction réglés comme dossier
    // partagé) est lue ; absente ou illisible, rien n'est prouvé absent.
    return lstatOrNull(root) !== null;
  } catch {
    return false;
  }
}

/** Phrase de la situation d'un projet prêté ou donné (relais ouvert de ce poste), ou `null`. */
async function relayOf(ctx: ModuleContext, projectId: string): Promise<string | null> {
  try {
    const relays = await ctx.app.call('projectfile.relays', {});
    const open = relays.filter((r) => r.projectId === projectId && r.state === 'open').sort((a, b) => b.openedAt.localeCompare(a.openedAt))[0];
    return open ? relayText(open) : null;
  } catch {
    // Relais illisibles : la situation n'est pas dite, rien n'est refusé.
    return null;
  }
}

export interface DossierRun {
  ctx: ModuleContext;
  s: WorkspaceSession;
  projectId: string;
  target: ExportTarget;
  /** `null` : dossier en clair (choisi après l'avertissement). */
  password: string | null;
  ctl: RunControl;
  /** Dossier préparé sur le poste pour un serveur : refuse ce qu'il n'a pas la place de préparer. */
  requireRoom?: ((bytes: number) => void) | undefined;
}

/** Fabrique le dossier à la destination contrôlée ; rend le résultat (la trace est posée par l'appelant). */
export async function exportProjectDossier({ ctx, s, projectId, target, password, ctl, requireRoom }: DossierRun): Promise<ProjectDossierResult> {
  const progress = (phase: string, doneBytes: number, totalBytes: number, currentEntry: string | null) => ctl.onProgress?.({ phase, doneBytes, totalBytes, currentEntry });
  progress(DOSSIER_PHASES.data, 0, 0, null);

  // 1. Données du projet : la règle unique du fichier du projet ; les libellés de l'écran par les lectures existantes.
  const detail = await ctx.app.call('projects.get', { id: projectId });
  const project = detail.project;
  if (project.copy) {
    throw new PosError('VALIDATION', 'Ce projet est une copie partielle en lecture seule : son archive ne s’exporte pas depuis ce poste.', { projectId });
  }
  if (project.deletedAt) {
    throw new PosError('VALIDATION', 'Ce projet est à la corbeille : restaurez-le avant d’exporter son archive.', { projectId });
  }
  const collected = collectProject(s.db, ctx.app.modules, projectId);
  throwIfAborted(ctl);
  // Colonnes retenues (s36a2, règle croisée des réunions) : jamais le lien d'accès d'une réunion, ni dans le JSON ni dans l'index.
  const withheld = withholdColumns(collected.tables);
  const tables = withheld.tables;
  const items = new Map(rowsOf(tables, 'items').map((r) => [String(r.id), r]));
  const details = rowsOf(tables, 'document_details');
  const versionRows = rowsOf(tables, 'document_versions');
  const circuitRows = rowsOf(tables, 'doc_review_circuits');
  const summaries = new Map<string, DocumentSummary>();
  try {
    for (const d of await ctx.app.call('documents.list', { projectId, includeArchived: true })) summaries.set(d.item.id, d);
  } catch {
    // Méthode sans documents : les libellés manquent, les données restent celles de la collecte.
  }
  const templateNames = new Map<string, string>();
  const templateIds = new Set(details.map((d) => str(d.template_id)).filter((x): x is string => x !== null));
  for (const id of templateIds) {
    const t = s.db.get<{ name: string }>('SELECT name FROM document_templates WHERE id = ?', id);
    if (t) templateNames.set(id, t.name);
  }
  const relay = await relayOf(ctx, projectId);
  throwIfAborted(ctl);

  // Documents dans l'ordre de leur référence (numéro croissant), puis leur dossier dans l'archive.
  const collator = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });
  const docs = details
    .map((d) => {
      const id = String(d.document_id);
      const item = items.get(id);
      return { id, reference: str(item?.ref), title: str(item?.title) ?? 'Document sans titre', deleted: item?.deleted_at != null, archived: d.archived_at != null, templateId: str(d.template_id) };
    })
    .sort((a, b) => collator.compare(a.reference ?? '', b.reference ?? '') || collator.compare(a.title, b.title));
  const folders = documentFolders(docs);

  // 2. Pièces : toutes les versions, chemin unique, état relevé sans suivre de lien.
  const sharedFolder = documentsFolderOf(s.db);
  const workspaceDir = s.info.directory;
  const readable = new Map<string, boolean>();
  const away = SharedPieces.of(sharedFolder, workspaceDir, ctl.signal);
  const pieces: PlannedPiece[] = [];
  for (const doc of docs) {
    const versions = versionRows.filter((v) => String(v.document_id) === doc.id).sort((a, b) => Number(a.version) - Number(b.version));
    for (const v of versions) {
      const relativePath = String(v.relative_path);
      const size = Number(v.size);
      const content = { rel: relativePath, sha256: String(v.sha256), by: { source: 'document_versions', owner: String(v.id) } } as const;
      const kept = keptDocument(s.db, content) !== null;
      let inShared = sharedFolder !== null && relativePath.startsWith(DOCUMENTS_FILES_PREFIX);
      let absolutePath: string | null = null;
      let before: DossierPieceState | null;
      let root = inShared ? sharedFolder! : workspaceDir;
      let onServer = false;
      if (kept) before = null;
      // Son fichier n'est pas arrivé de l'équipe : le chemin que porte la ligne peut être celui d'un autre fichier, jamais lu (D-538).
      else if (isUnproven(s.db, content)) before = 'awaited';
      else try {
        absolutePath = documentPath(s.db, workspaceDir, content);
        // Espace de travail restauré : le fichier est revenu dans l'Espace de travail, pas dans le dossier commun.
        if (inShared && absolutePath === insideWorkspace(workspaceDir, relativePath)) [inShared, root] = [false, workspaceDir];
        onServer = inShared && away !== null;
        if (!onServer && !readable.has(root)) readable.set(root, rootReadable(root));
        if (onServer) before = null;
        else before = readable.get(root) ? pieceStateBeforeCopy(root, inShared ? DOCUMENTS_FILES_PREFIX : '', relativePath, absolutePath, size) : 'unverified';
      } catch {
        // Chemin enregistré qui sort de son dossier (`confined`) : jamais lu.
        before = 'unverified';
      }
      pieces.push({
        documentId: doc.id,
        versionId: String(v.id),
        version: Number(v.version),
        fileName: String(v.file_name),
        relativePath,
        absolutePath,
        ...(kept ? { kept: String(v.sha256) } : {}),
        ...(onServer ? { away: true } : {}),
        size,
        sha256: String(v.sha256),
        entry: pieceEntryName(folders.get(doc.id)!, Number(v.version), String(v.file_name)),
        before,
        root,
        rootPrefix: inShared ? DOCUMENTS_FILES_PREFIX : '',
        state: before ?? 'copied',
      });
    }
  }

  const onServer = pieces.filter((p) => p.away === true);
  if (away !== null && onServer.length > 0) {
    const states = (await away.readable()) ? await away.states(onServer.map((p) => ({ path: p.relativePath, size: p.size })), () => throwIfAborted(ctl)) : null;
    throwIfAborted(ctl);
    requireOpen(s);
    for (const p of onServer) p.before = states === null ? 'unverified' : (states.get(p.relativePath) ?? null);
    for (const p of onServer) p.state = p.before ?? 'copied';
  }

  // Pièces jointes des cartes et des réunions (s36a2) : même traitement que les versions (chemin unique confiné à l'espace,
  // état relevé sans suivre de lien, taille d'abord, empreinte pendant la copie). Ordre : élément (référence), puis ajout.
  const attachmentPieces: PlannedPiece[] = [];
  const attachmentSources = [
    { kind: 'card', table: 'card_files', itemColumn: 'item_id', prefix: 'files/cards/' },
    { kind: 'meeting', table: 'meeting_attachments', itemColumn: 'meeting_id', prefix: 'files/meetings/' },
  ] as const;
  for (const src of attachmentSources) {
    const rows = rowsOf(tables, src.table);
    const itemIds = [...new Set(rows.map((r) => String(r[src.itemColumn])))]
      .map((id) => ({ id, reference: str(items.get(id)?.ref) ?? 'element', title: str(items.get(id)?.title) ?? '' }))
      .sort((a, b) => collator.compare(a.reference ?? '', b.reference ?? '') || collator.compare(a.title, b.title));
    const itemFolders = documentFolders(itemIds);
    for (const it of itemIds) {
      const own = rows
        .filter((r) => String(r[src.itemColumn]) === it.id)
        .sort((a, b) => String(a.added_at).localeCompare(String(b.added_at)) || String(a.id).localeCompare(String(b.id)));
      own.forEach((r, i) => {
        const relativePath = String(r.relative_path);
        const size = Number(r.size);
        const fileName = String(r.file_name);
        if (!readable.has(workspaceDir)) readable.set(workspaceDir, rootReadable(workspaceDir));
        let absolutePath: string | null = null;
        let readPath = relativePath;
        let kept: string | undefined;
        let before: DossierPieceState | null;
        try {
          // Chemin d'une pièce jointe : toujours dans l'espace, sous le dossier de son genre ; sinon jamais lu.
          // Garde de confinement (pas une seconde dérivation : celle-ci reste dans le module de l'élément, passage CH-12 demandé) :
          // chemin sûr (aucun « .. », « . » ni segment vide), sous `files/cards/<carte>/` ou `files/meetings/<réunion>/`.
          if (!isSafeArchivePath(relativePath, 4096) || !relativePath.startsWith(`${src.prefix}${it.id}/`)) {
            throw new PosError('WORKSPACE_INVALID', 'chemin hors du dossier des pièces jointes de l’élément');
          }
          // Pièce rangée dans le dossier de son projet (D-485) : lue dans le contenu gardé par l'Espace de travail.
          const content = { rel: relativePath, sha256: String(r.sha256), by: { source: src.table, owner: String(r.id) } } as const;
          const source = attachmentSource(s.db, workspaceDir, content);
          if (isUnproven(s.db, content)) before = 'awaited';
          else if (source.kept !== undefined) {
            kept = source.kept;
            before = null;
          } else {
            absolutePath = source.path;
            readPath = relative(workspaceDir, absolutePath).split(sep).join('/');
            before = readable.get(workspaceDir) ? pieceStateBeforeCopy(workspaceDir, '', readPath, absolutePath, size) : 'unverified';
          }
        } catch {
          absolutePath = null;
          before = 'unverified';
        }
        attachmentPieces.push({
          documentId: it.id,
          versionId: String(r.id),
          version: i + 1,
          attachment: { kind: src.kind, itemRef: str(items.get(it.id)?.ref), item: `${str(items.get(it.id)?.ref) ?? ''} ${it.title}`.trim() || 'Élément sans titre', addedAt: String(r.added_at), addedBy: str(r.added_by) ?? 'personne inconnue' },
          fileName,
          relativePath: readPath,
          absolutePath,
          ...(kept === undefined ? {} : { kept }),
          size,
          sha256: String(r.sha256),
          entry: attachmentEntryName(src.kind, itemFolders.get(it.id)!, i + 1, fileName),
          before,
          root: workspaceDir,
          rootPrefix: '',
          state: before ?? 'copied',
        });
      });
    }
  }

  // Visas : la lecture de l'écran (noms de qui a inscrit).
  const circuitsByDoc = new Map<string, DossierCircuit[]>();
  let visas = 0;
  for (const doc of docs) {
    if (!circuitRows.some((c) => String(c.document_id) === doc.id)) continue;
    const list: DocReviewList = await ctx.app.call('docReview.list', { documentId: doc.id });
    const circuits = [...list.circuits]
      .sort((a, b) => a.openedAt.localeCompare(b.openedAt) || a.id.localeCompare(b.id))
      .map((c): DossierCircuit => ({
        version: c.version,
        state: (CIRCUIT_STATES as readonly string[]).includes(c.state) ? (c.state as CircuitState) : 'open',
        openedAt: c.openedAt,
        reviewers: c.reviewers.map((r) => ({ name: r.name, verdict: r.verdict, inscribed: r.inscribed, source: r.source, byName: r.givenByName, givenAt: r.givenAt, receivedOn: r.receivedOn ?? null, givenAs: r.givenAs ?? null, ...(list.members ? { shared: true } : {}) })),
      }));
    visas += circuits.reduce((n, c) => n + c.reviewers.filter((r) => r.verdict !== null).length, 0);
    circuitsByDoc.set(doc.id, circuits);
  }

  // Événements collectés (citations déjà neutralisées), pour le journal et l'index.
  const events: DossierEvent[] = rowsOf(tables, 'events').map((r) => ({
    at: String(r.at),
    actorName: str(r.actor_name),
    entityKind: String(r.entity_kind),
    entityId: String(r.entity_id),
    action: String(r.action),
    changes: parseJson<Change[]>(str(r.changes) ?? '[]', []),
    data: parseJson<unknown>(str(r.data) ?? 'null', null),
  }));

  // Noms des auteurs d'après l'historique du projet (identifiant du profil), puis la personne qui exporte.
  const actorNames = new Map<string, string>();
  for (const r of rowsOf(tables, 'events')) if (typeof r.actor_id === 'string' && typeof r.actor_name === 'string') actorNames.set(r.actor_id, r.actor_name);
  if (!actorNames.has(s.actor.id)) actorNames.set(s.actor.id, s.actor.name);

  // Ce qui n'est pas repris, en nombres.
  const notCarried: Record<string, number> = { ...collected.notCarried };
  // Anon-v2 (R1) : la clé ne compte que les liens d'accès des réunions, jamais la liste cachée des intervenants, aussi retenue.
  const accessLinks = withholdColumns(collected.tables, { meeting_details: ['access_link'] }).withheld;
  if (accessLinks > 0) notCarried[WITHHELD_NOT_CARRIED_KEY] = accessLinks;
  if (templateIds.size > 0) notCarried.document_templates = templateIds.size;

  // 3. Archive en flux : pièces, journal, données, index, LISEZMOI.
  const now = new Date(s.now());
  const generatedAt = now.toISOString();
  const allPieces = [...pieces, ...attachmentPieces];
  // La taille du contenu gardé, pas celle qu'annonce une ligne reçue d'un collègue.
  const totalBytes = allPieces.filter((p) => p.before === null).reduce((n, p) => n + (p.kept === undefined ? p.size : (keptContentsOf(s.db)?.find(p.kept)?.size ?? 0)), 0);
  // Le dessin d'un schéma reprend ses images : à peu près sa taille, comptée double.
  const drawingBytes = pieces.filter((p) => isDiagramFileName(p.fileName)).reduce((n, p) => n + 2 * p.size, 0);
  requireRoom?.(totalBytes + drawingBytes);
  let doneBytes = 0;
  const failure = 'L’archive du projet n’a pas pu être écrite.';
  const written = await streamExportFile(target, failure, async (temp) => {
    try {
      await writeArchive(temp);
    } catch (e) {
      throw explainDestinationFailure(e, failure);
    }
  });
  async function writeArchive(temp: string): Promise<void> {
    let work: string | null = null;
    const writer = new StreamZipWriter(temp, password !== null ? { sink: new PosencSink(temp, new PosencEncryptor({ kind: 'dossier', password })) } : {});
    try {
      const contents = keptContentsOf(s.db);
      const drive = async (name: string, source: EntrySource, onChunk?: (c: Buffer) => void) => {
        // Garde de production : jamais une entrée hors de la règle des noms (ASCII, sûre, sans nom réservé, longueur bornée).
        if (!isDossierEntryName(name)) throw new PosError('INTERNAL', 'L’archive du projet n’a pas été écrite : nom d’entrée non conforme.', { entry: name });
        const gen = writer.add(name, source, now, onChunk);
        for (;;) {
          const r = gen.next();
          if (r.done) return r.value;
          if (source.kind !== 'buffer') {
            doneBytes += r.value.bytes;
            progress(DOSSIER_PHASES.pieces, doneBytes, totalBytes, name);
          }
          await yieldToLoop();
          throwIfAborted(ctl);
        }
      };
      progress(DOSSIER_PHASES.pieces, 0, totalBytes, null);
      for (const p of allPieces) {
        // Annulation entre deux pièces : rien de partiel ne reste (le temporaire est retiré par `streamExportFile`).
        throwIfAborted(ctl);
        if (p.before !== null || (p.absolutePath === null && p.kept === undefined)) continue;
        // Relevé de nouveau juste avant la copie : une pièce retirée, changée ou devenue un lien depuis le premier relevé est dite,
        // sans refus de l'export et sans entrée écrite.
        let from = p.absolutePath;
        let again: DossierPieceState | null;
        if (p.away === true && away !== null) {
          from = join((work ??= newStationWork('pièces d’un dossier de projet')), randomUUID());
          const read = await away.read(p.relativePath, from);
          throwIfAborted(ctl);
          again = typeof read === 'string' ? read : read.size === p.size ? null : 'altered';
        } else again = p.kept === undefined ? pieceStateBeforeCopy(p.root, p.rootPrefix, p.relativePath, p.absolutePath!, p.size) : await keptStateBeforeCopy(contents!, p.kept, p.size);
        if (again !== null) {
          if (p.away === true) rmSync(from!, { force: true });
          p.state = again;
          doneBytes += p.size;
          continue;
        }
        const hash = createHash('sha256');
        const diagram: Buffer[] | null = p.attachment === undefined && isDiagramFileName(p.fileName) && p.size <= DIAGRAM_LIMITS.maxBytes ? [] : null;
        try {
          const source: EntrySource = p.kept === undefined ? { kind: 'file', path: from!, size: p.size } : { kind: 'blocks', size: p.size, read: () => contents!.blocks(p.kept!) };
          await drive(p.entry, source, (c) => {
            hash.update(c);
            diagram?.push(Buffer.from(c));
          });
        } catch (e) {
          // Panne de la destination (disque plein, clé retirée) : l'erreur reste celle de l'écriture, dite plus bas.
          if (!isPieceReadError(e)) throw e;
          // Lecture interrompue au milieu d'une pièce (partage coupé, fichier changé pendant la copie) : l'entrée est déjà commencée
          // dans l'archive écrite en flux ; rien n'est gardé, la phrase le dit pour le dossier.
          const what = p.attachment ? `La pièce jointe « ${p.fileName} » (${p.attachment.item})` : `La pièce « ${p.fileName} » (version ${p.version})`;
          throw new PosError('VALIDATION', `${what} a changé ou est devenue illisible pendant l’écriture de l’archive : rien n’a été écrit. Recommencez l’export.`, { entry: p.entry });
        }
        // Une pièce à la fois sur le poste : elle y est en clair.
        if (p.away === true) rmSync(from!, { force: true });
        // Même taille, autre empreinte (vue à l'écriture) : copiée, marquée ; ne vaut pas preuve.
        p.archiveSha256 = hash.digest('hex');
        p.state = p.archiveSha256 === p.sha256 ? 'copied' : 'altered-copied';
        const drawing = diagram && p.state === 'copied' ? readableDrawing(Buffer.concat(diagram), str(items.get(p.documentId)?.title) ?? p.fileName) : null;
        if (drawing) {
          const entry = p.entry.slice(0, -DIAGRAM_FILE_EXTENSION.length) + DIAGRAM_DRAWING_EXTENSION;
          await drive(entry, { kind: 'buffer', data: Buffer.from(drawing) });
          p.drawing = { entry, size: drawing.length, sha256: createHash('sha256').update(drawing).digest('hex') };
        }
      }
      throwIfAborted(ctl);

      progress(DOSSIER_PHASES.journal, 0, 0, DOSSIER_ENTRIES.journal);
      // Genre inconnu de cette version : un mot, jamais la clé technique (le code de l'action reste dans sa colonne).
      const kindLabel = (k: string) => ENTITY_KIND_LABELS[k] ?? 'Autre élément';
      // Élément d'un événement : référence et titre de l'objet collecté (« A-3 Réserver le camion »), sinon rien.
      const subject = (ev: DossierEvent) => {
        const it = items.get(ev.entityId);
        return it ? `${str(it.ref) ?? ''} ${str(it.title) ?? ''}`.trim() : '';
      };
      await drive(DOSSIER_ENTRIES.journal, { kind: 'buffer', data: Buffer.from(dossierJournalCsv(events, kindLabel, subject), 'utf8') });
      throwIfAborted(ctl);

      progress(DOSSIER_PHASES.index, 0, 0, DOSSIER_ENTRIES.index);
      const pieceOf = new Map(pieces.map((p) => [p.versionId, p]));
      const shelves = rowsOf(tables, 'document_folders').map((f) => ({ id: String(f.id), projectId, parentId: str(f.parent_id), name: String(f.name) }));
      const shelfPaths = new Map(folderPaths(folderTree(shelves)).map((f) => [f.id, f.path]));
      const shelfOf = new Map(rowsOf(tables, 'document_shelves').map((r) => [String(r.document_id), String(r.folder_id)]));
      const dossierDocs: DossierDocument[] = docs.map((d) => {
        const summary = summaries.get(d.id);
        const versions: DossierVersion[] = versionRows
          .filter((v) => String(v.document_id) === d.id)
          .sort((a, b) => Number(a.version) - Number(b.version))
          .map((v) => {
            const p = pieceOf.get(String(v.id))!;
            return {
              version: p.version,
              createdAt: String(v.created_at),
              // La version garde le nom de son auteur ; une ligne ancienne peut porter un identifiant, traduit par l'historique, jamais montré.
              createdBy: actorNames.get(String(v.created_by)) ?? (UUID_PATTERN.test(String(v.created_by)) ? null : str(v.created_by)) ?? 'personne inconnue',
              source: String(v.source),
              note: str(v.note),
              fileName: p.fileName,
              size: p.size,
              sha256: p.sha256,
              entry: p.entry,
              ...(p.drawing ? { drawing: p.drawing.entry } : {}),
              state: p.state,
            };
          });
        return {
          reference: d.reference,
          title: d.title,
          typeLabel: summary?.typeLabel ?? null,
          stateLabel: summary?.stateLabel ?? null,
          archived: d.archived,
          deleted: d.deleted,
          folder: shelfPaths.get(shelfOf.get(d.id) ?? '') ?? null,
          templateName: d.templateId ? (templateNames.get(d.templateId) ?? null) : null,
          versions,
          circuits: circuitsByDoc.get(d.id) ?? [],
        };
      });
      const indexInput: DossierIndexInput = {
        generatedAt,
        generatedBy: s.actor.name,
        appVersion: s.appVersion,
        encrypted: password !== null,
        project: {
          name: project.name,
          code: project.code,
          methodName: detail.method.definition.name ?? null,
          methodKey: project.methodKey,
          methodVersion: project.methodVersion,
          status: project.status,
          createdAt: project.createdAt,
          relay,
        },
        elements: dossierElements({
          def: detail.method.definition,
          items: [...items.values()],
          elsewhere: new Set(docs.map((d) => d.id)),
          meetings: rowsOf(tables, 'meeting_details'),
          agenda: rowsOf(tables, 'meeting_agenda'),
          participants: rowsOf(tables, 'meeting_participants'),
          minutes: rowsOf(tables, 'meeting_minutes'),
        }),
        tracking: dossierTracking({
          day: toIsoDate(now),
          analyses: rowsOf(tables, 'analyses'),
          reports: rowsOf(tables, 'progress_reports'),
          communications: rowsOf(tables, 'communications'),
          surveys: rowsOf(tables, 'survey_defs'),
          responses: rowsOf(tables, 'survey_responses'),
          runsheets: rowsOf(tables, 'runsheets'),
          steps: rowsOf(tables, 'runsheet_steps'),
          now: now.getTime(),
        }),
        documents: dossierDocs,
        attachments: attachmentPieces.map((p) => ({
          kind: p.attachment!.kind,
          item: p.attachment!.item,
          fileName: p.fileName,
          addedAt: p.attachment!.addedAt,
          addedBy: p.attachment!.addedBy,
          size: p.size,
          sha256: p.sha256,
          entry: p.entry,
          state: p.state,
        })),
        events: events.length,
        notCarried: dossierNotCarriedLines(notCarried),
      };
      const data = {
        format: DOSSIER_FORMAT,
        formatVersion: DOSSIER_FORMAT_VERSION,
        generatedAt,
        generatedBy: { id: s.actor.id, name: s.actor.name },
        appVersion: s.appVersion,
        encrypted: password !== null,
        workspace: { id: s.info.id, name: s.info.name },
        project: { id: project.id, name: project.name, code: project.code, methodKey: project.methodKey, methodVersion: project.methodVersion, status: project.status, relay },
        method: { key: detail.method.key, version: detail.method.version, definition: detail.method.definition },
        pieces: pieces.map((p) => ({
          documentId: p.documentId,
          versionId: p.versionId,
          version: p.version,
          fileName: p.fileName,
          entry: pieceCopied(p.state) ? p.entry : null,
          size: p.size,
          sha256: p.sha256,
          // s36a2 : empreinte de ce qui est dans l'archive, contrôlée à la relecture (« autre contenu » dès l'export compris).
          ...(pieceCopied(p.state) ? { archiveSha256: p.archiveSha256 } : {}),
          state: p.state,
        })),
        // D-658 : dessins des schémas, lisibles sans Project OS, contrôlés à la relecture comme les pièces.
        drawings: pieces.flatMap((p) => (p.drawing ? [{ versionId: p.versionId, version: p.version, fileName: p.fileName, ...p.drawing }] : [])),
        // s36a2 : pièces jointes des cartes et des réunions, mêmes champs et mêmes états que les versions.
        attachments: attachmentPieces.map((p) => ({
          kind: p.attachment!.kind,
          itemId: p.documentId,
          itemRef: p.attachment!.itemRef,
          attachmentId: p.versionId,
          fileName: p.fileName,
          entry: pieceCopied(p.state) ? p.entry : null,
          size: p.size,
          sha256: p.sha256,
          // s36a2 : empreinte de ce qui est dans l'archive, contrôlée à la relecture (« autre contenu » dès l'export compris).
          ...(pieceCopied(p.state) ? { archiveSha256: p.archiveSha256 } : {}),
          state: p.state,
        })),
        notCarried,
        tables: tables.map((t) => ({ name: t.name, columns: t.columns, rows: t.rows })),
      };
      await drive(DOSSIER_ENTRIES.data, { kind: 'buffer', data: Buffer.from(JSON.stringify(data, null, 2), 'utf8') });
      await drive(DOSSIER_ENTRIES.index, { kind: 'buffer', data: Buffer.from(dossierIndexHtml(indexInput), 'utf8') });
      await drive(DOSSIER_ENTRIES.readme, { kind: 'buffer', data: Buffer.from(dossierReadme(indexInput), 'utf8') });
      throwIfAborted(ctl);
      writer.finish();
    } finally {
      writer.close();
      if (work !== null) finishTemp(work);
    }
  }

  const count = (st: DossierPieceState) => allPieces.filter((p) => p.state === st).length;
  return {
    path: written.path,
    size: written.size,
    encrypted: password !== null,
    replaced: written.replaced,
    project: { id: project.id, name: project.name },
    counts: {
      documents: docs.length,
      versions: pieces.length,
      pieces: pieces.filter((p) => pieceCopied(p.state)).length,
      missing: count('missing'),
      ...(count('awaited') > 0 ? { awaited: count('awaited') } : {}),
      altered: count('altered') + count('altered-copied'),
      unverified: count('unverified'),
      circuits: circuitRows.length,
      visas,
      events: events.length,
      tables: tables.length,
      attachments: attachmentPieces.filter((p) => pieceCopied(p.state)).length,
    },
    notCarried,
  };
}

/**
 * Vrai pour une erreur de **lecture d'une pièce** pendant sa copie : refus de `StreamZipWriter` (fichier changé pendant la lecture)
 * ou erreur du système à l'ouverture ou à la lecture du fichier source. Une erreur d'écriture de l'archive (`write`, `fsync`) n'en
 * est pas une : elle concerne la destination.
 */
function isPieceReadError(e: unknown): boolean {
  if (PosError.is(e)) return e.code !== 'CANCELLED';
  const syscall = (e as { syscall?: unknown } | null)?.syscall;
  return syscall === 'open' || syscall === 'read' || syscall === 'fstat';
}

/**
 * Panne de la destination (disque plein, quota, support en lecture seule, clé retirée) : message de l'échec suivi de la cause
 * connue (`fsErrorMessage`), comme l'export des données ; autre erreur : inchangée (`streamExportFile` la rend avec `failure`).
 */
function explainDestinationFailure(e: unknown, failure: string): unknown {
  if (PosError.is(e)) return e;
  const code = (e as NodeJS.ErrnoException | undefined)?.code;
  const known = fsErrorMessage(code);
  return known ? new PosError('VALIDATION', `${failure} ${known}`, { code, message: e instanceof Error ? e.message : String(e) }) : e;
}

/* =================================================================== s36a2 : ouvrir et vérifier un dossier exporté */

/** Au plus tant de pièces non conformes dans la réponse (`total` dit leur nombre). */
const CHECK_PROBLEMS_MAX = 50;

export interface DossierCheckRun {
  path: string;
  password?: string | undefined;
  output?: { kind: 'zip'; destination: string; overwrite?: boolean | undefined } | { kind: 'directory'; destination: string } | undefined;
  /** Dossier de l'espace ouvert, ou `null` (aucun espace : la relecture se fait sans). */
  workspaceDir: string | null;
  ctl: RunControl;
}

export const INSIDE_ANY_WORKSPACE = 'La destination est dans le dossier d’un Espace de travail Project OS : choisissez un emplacement hors de tout Espace de travail. Rien n’a été écrit.';
export const INSIDE_OPEN_WORKSPACE = 'La copie de l’archive doit être écrite en dehors du dossier de l’Espace de travail ouvert. Rien n’a été écrit.';
export const OVER_READ_DOSSIER = 'La copie déchiffrée ne peut pas remplacer l’archive lue : choisissez un autre nom. Rien n’a été écrit.';

/**
 * Refuse une destination située dans le dossier d'un espace Project OS, **ouvert ou non** : un dossier qui porte le manifeste
 * d'un espace (`MANIFEST_FILE`), sur le chemin réel de la destination ou de l'un de ses dossiers parents existants.
 */
export function refuseInsideAnyWorkspace(target: string): void {
  let dir = realPathOf(target);
  for (;;) {
    const st = lstatOrNull(dir);
    if (st?.isDirectory() && existsSync(join(dir, MANIFEST_FILE))) {
      throw new PosError('VALIDATION', INSIDE_ANY_WORKSPACE, { path: target });
    }
    const parent = dirname(dir);
    if (parent === dir) return;
    dir = parent;
  }
}

/** Panne du disque de destination traduite (`explainDestinationFailure`) ; une erreur déjà expliquée reste telle quelle. */
function writeFailure(e: unknown, failure: string): PosError {
  const explained = explainDestinationFailure(e, failure);
  if (PosError.is(explained)) return explained;
  return new PosError('INTERNAL', failure, { message: e instanceof Error ? e.message : String(e), code: (e as NodeJS.ErrnoException | undefined)?.code });
}

/** Refus d'une destination dans l'espace ouvert (règle commune `isWithinDirectory`, chemin réel), sans « (e) » dans la phrase. */
function refuseInsideOpenWorkspace(workspaceDir: string | null, target: string): void {
  if (workspaceDir && isWithinDirectory(workspaceDir, target)) {
    throw new PosError('VALIDATION', INSIDE_OPEN_WORKSPACE, { path: target });
  }
}

/** Contrôle d'un dossier de destination : chemin complet, hors de tout espace, jamais un lien, inexistant ou vide, parent présent. */
function prepareDirectoryTarget(destination: string, workspaceDir: string | null): { path: string; existed: boolean } {
  // Règle commune du chemin complet (`requireAbsolute`) ; sa phrase dit « fichier », celle-ci dit « dossier ».
  let path: string;
  try {
    path = requireAbsolute(destination, 'C:\\Users\\vous\\Documents\\Archive du projet');
  } catch {
    throw new PosError('VALIDATION', 'Indiquez le chemin complet du dossier (par exemple C:\\Users\\vous\\Documents\\Archive du projet). Rien n’a été écrit.');
  }
  refuseInsideOpenWorkspace(workspaceDir, path);
  refuseInsideAnyWorkspace(path);
  const st = lstatOrNull(path);
  if (st?.isSymbolicLink()) throw new PosError('VALIDATION', `« ${basename(path)} » est un lien : il n’est jamais suivi. Choisissez un autre dossier. Rien n’a été écrit.`, { path });
  if (st && !st.isDirectory()) throw new PosError('CONFLICT', `« ${basename(path)} » existe déjà et n’est pas un dossier : rien n’a été écrit. Choisissez un autre nom.`, { path });
  let entries = 0;
  try {
    entries = st ? readdirSync(path).length : 0;
  } catch (e) {
    throw writeFailure(e, `Le dossier « ${basename(path)} » ne peut pas être lu.`);
  }
  if (entries > 0) throw new PosError('CONFLICT', `Le dossier « ${basename(path)} » existe déjà et n’est pas vide : rien n’a été écrit. Choisissez un dossier vide ou un nouveau nom.`, { path });
  const parent = dirname(path);
  const pst = lstatOrNull(parent);
  if (pst?.isSymbolicLink()) throw new PosError('VALIDATION', `Le dossier « ${basename(parent)} » qui recevrait la copie est un lien : il n’est jamais suivi. Choisissez un dossier ordinaire. Rien n’a été écrit.`, { path: parent });
  if (!pst || !pst.isDirectory()) throw new PosError('NOT_FOUND', `Le dossier de destination n’existe pas : ${parent}`, { path: parent });
  return { path, existed: st !== null };
}

/** Ouvre le dossier : enveloppe POSENC du genre `dossier` (mot de passe) ou archive ZIP en clair. Rien n'est écrit. */
async function openDossier(path: string, password: string | undefined): Promise<{ reader: StreamZipReader; source: PosencReader | null; encrypted: boolean }> {
  let header;
  try {
    header = peekPosencHeader(path);
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw new PosError('NOT_FOUND', 'Le fichier de l’archive est introuvable ou illisible.', { path, message: e instanceof Error ? e.message : String(e) });
  }
  const notDossier = (e: unknown) => (PosError.is(e) && e.code === 'WORKSPACE_INVALID' ? new PosError('VALIDATION', NOT_A_DOSSIER, { path, detail: e.message }) : e);
  if (header === null) {
    try {
      return { reader: StreamZipReader.open(path), source: null, encrypted: false };
    } catch (e) {
      throw notDossier(e);
    }
  }
  if (header.kind !== 'dossier') {
    throw new PosError('VALIDATION', 'Ce fichier chiffré n’est pas l’archive d’un projet (sauvegarde, export, coffre ou journal chiffré) : rien n’a été lu.', { path, kind: header.kind });
  }
  const source = await PosencReader.open(path, password !== undefined ? { password } : {});
  try {
    return { reader: StreamZipReader.fromSource(path, source), source, encrypted: true };
  } catch (e) {
    source.close();
    throw notDossier(e);
  }
}

/**
 * Relecture d'un dossier exporté (s36a2) : déchiffre s'il le faut, contrôle chaque pièce contre l'empreinte de `dossier.json`
 * (`readDossierManifest`, `checkDossierPieces` : règles pures du noyau), et écrit au choix une copie (`.zip` déchiffré ou dossier
 * extrait). Jamais d'écriture dans un espace ; jamais un lien suivi ; rien de partiel (temporaire exclusif puis renommage).
 */
export async function verifyProjectDossier(run: DossierCheckRun): Promise<ProjectDossierCheck> {
  const { ctl } = run;
  const progress = (phase: string, doneBytes: number, totalBytes: number, currentEntry: string | null) => ctl.onProgress?.({ phase, doneBytes, totalBytes, currentEntry });
  progress(DOSSIER_CHECK_PHASES.open, 0, 0, null);
  const path = requireAbsolute(run.path, 'C:\\Users\\vous\\Documents\\dossier.posdossier');
  const st = lstatOrNull(path);
  if (!st) throw new PosError('NOT_FOUND', 'Le fichier de l’archive est introuvable.', { path });
  if (st.isSymbolicLink()) throw new PosError('VALIDATION', 'Le fichier choisi est un lien : il n’est jamais suivi. Choisissez le fichier de l’archive lui-même. Rien n’a été lu.', { path });
  if (!st.isFile()) throw new PosError('VALIDATION', 'Le chemin choisi n’est pas un fichier : choisissez le fichier de l’archive (.posdossier ou .zip).', { path });

  const opened = await openDossier(path, run.password);
  try {
    const { reader, source, encrypted } = opened;
    // Destination contrôlée avant toute écriture (le mot de passe est déjà éprouvé par la lecture du répertoire de l'archive).
    let zipTarget: ExportTarget | null = null;
    let dirTarget: { path: string; existed: boolean } | null = null;
    if (run.output?.kind === 'zip') {
      if (!encrypted) throw new PosError('VALIDATION', 'Cette archive est déjà en clair : extrayez-la dans un dossier, ou vérifiez-la sans copie.', { path });
      if (!basename(run.output.destination).toLowerCase().endsWith('.zip')) {
        throw new PosError('VALIDATION', 'La copie déchiffrée est une archive ZIP en clair : choisissez un nom en « .zip ».', { path: run.output.destination });
      }
      const wanted = requireAbsolute(run.output.destination, 'C:\\Users\\vous\\Documents\\dossier.zip');
      refuseInsideOpenWorkspace(run.workspaceDir, wanted);
      // Jamais par-dessus le fichier lu (R3).
      if (realPathOf(wanted) === realPathOf(path)) throw new PosError('VALIDATION', OVER_READ_DOSSIER, { path: wanted });
      zipTarget = prepareExportTarget(run.output.destination, { workspaceDir: run.workspaceDir, overwrite: run.output.overwrite, what: 'La copie de l’archive', example: 'C:\\Users\\vous\\Documents\\dossier.zip' });
      refuseInsideAnyWorkspace(zipTarget.path);
    } else if (run.output?.kind === 'directory') {
      dirTarget = prepareDirectoryTarget(run.output.destination, run.workspaceDir);
    }

    // Noms d'entrée : règle des noms du dossier (`isDossierEntryName`), sans doublon ; sinon rien n'est écrit.
    // Entrées de dossier (« documents/ », ajoutées par un outil qui recompresse) ignorées ; un nom hors de la règle des noms
    // (`isDossierEntryName`) n'est jamais extrait : il est compté comme inattendu. Deux noms qui se confondent sans tenir compte
    // de la casse (Windows) font refuser l'archive.
    const isDirEntry = (x: StreamZipEntry) => x.name.endsWith('/') && x.size === 0;
    const files = reader.entries.filter((x) => !isDirEntry(x));
    // Entrées de dossier (relance 2, R1) : leur nom, sans la barre finale, suit la même règle (`isDossierEntryName`) ; une entrée
    // hors règle (`../evade/`, `/abs/`, `C:/x/`) est comptée comme inattendue, fait refuser la copie `.zip`, et n'est jamais
    // créée à l'extraction (seules les entrées fixes et les pièces attendues sont extraites).
    const badDirs = reader.entries.filter((x) => isDirEntry(x) && !isDossierEntryName(x.name.slice(0, -1))).map((x) => x.name);
    const names = files.map((x) => x.name);
    if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) {
      throw new PosError('VALIDATION', 'Deux fichiers de cette archive portent le même nom (à la casse près) : elle ne peut pas être extraite sous Windows. L’archive est non conforme ; rien n’a été écrit.', { path });
    }
    const dataEntry = reader.find(DOSSIER_ENTRIES.data);
    if (!dataEntry) throw new PosError('VALIDATION', NOT_A_DOSSIER, { path });
    let parsed: unknown;
    try {
      // Taille d'abord : `readSmall` refuse avant toute lecture une entrée au-delà de sa borne (règle unique, non recopiée ici).
      parsed = JSON.parse((await reader.readSmall(dataEntry)).toString('utf8'));
    } catch (e) {
      if (PosError.is(e) && e.code === 'WORKSPACE_INVALID' && /trop volumineux/.test(String((e.details as { detail?: unknown } | undefined)?.detail ?? ''))) {
        throw new PosError('VALIDATION', DOSSIER_DATA_TOO_BIG, { size: dataEntry.size });
      }
      if (PosError.is(e) && e.code !== 'WORKSPACE_INVALID') throw e;
      throw new PosError('VALIDATION', 'L’archive de ce projet est endommagée ou non conforme (données de l’archive illisibles) : rien n’a été écrit.', { path });
    }
    const manifest = readDossierManifest(parsed);
    const expectedEntries = new Set(manifest.expected.map((p) => p.entry));
    const unexpected = [...unexpectedDossierEntries(names, manifest), ...badDirs];
    const fixed = files.filter((x) => (Object.values(DOSSIER_ENTRIES) as string[]).includes(x.name));
    const found = new Map<string, string | null>();
    // Taille d'abord (règle de x-b1 et s36a1) : une pièce dont la taille déclarée par l'archive diffère de celle de `dossier.json`
    // est altérée sans être lue ni extraite.
    const sizeOf = new Map(manifest.expected.map((p) => [p.entry, p.size]));
    const pieceEntries: StreamZipEntry[] = [];
    for (const x of files.filter((f) => expectedEntries.has(f.name))) {
      if (x.size !== sizeOf.get(x.name)) found.set(x.name, null);
      else pieceEntries.push(x);
    }
    const totalBytes = pieceEntries.reduce((n, x) => n + x.size, 0);
    // Bornes avant toute lecture ou écriture (R1) : total déclaré (entrées fixes et pièces) borné comme une sauvegarde ; place
    // libre suffisante pour la copie (règle `freeSpace` de la restauration ; illisible : tentée, chaque entrée reste bornée).
    const declared = totalBytes + fixed.reduce((n, x) => n + x.size, 0);
    const needed = dirTarget !== null ? declared : zipTarget !== null && source !== null ? source.size : 0;
    const where = dirTarget !== null ? dirname(dirTarget.path) : zipTarget !== null ? dirname(zipTarget.path) : null;
    const free = where !== null ? freeSpace(where) : null;
    const refusal = dossierSizeRefusal({ declared, max: BACKUP_MAX_TOTAL_BYTES, free, needed, margin: FREE_SPACE_MARGIN_BYTES });
    if (refusal) throw new PosError('VALIDATION', refusal, { declared, required: needed, available: free });
    // Copie déchiffrée en `.zip` (R3) : jamais d'une archive qui porte des entrées hors de sa structure (elles seraient recopiées
    // telles quelles).
    if (zipTarget !== null && unexpected.some((n) => !isDossierEntryName(n))) {
      throw new PosError('VALIDATION', 'Cette archive contient des fichiers hors de sa structure : elle n’est pas recopiée. Utilisez « L’extraire dans un dossier ». Rien n’a été écrit.', { path });
    }
    let doneBytes = 0;

    /** Lit une entrée en flux : empreinte, et copie dans `file` s'il est donné. `null` : contenu illisible (somme, taille). */
    const readOne = async (entry: StreamZipEntry, file: string | null): Promise<string | null> => {
      throwIfAborted(ctl);
      const hash = createHash('sha256');
      let fd = file !== null ? openSync(file, 'wx') : null;
      try {
        await reader.readEntry(
          entry,
          (c) => {
            hash.update(c);
            if (fd !== null) {
              let w = 0;
              while (w < c.length) w += writeSync(fd, c, w, c.length - w);
            }
            if (expectedEntries.has(entry.name)) {
              doneBytes += c.length;
              progress(DOSSIER_CHECK_PHASES.pieces, doneBytes, totalBytes, entry.name);
            }
          },
          ctl.signal,
        );
        if (fd !== null) fsyncSync(fd);
        return hash.digest('hex');
      } catch (e) {
        if ((e as { name?: string }).name === 'AbortError' || ctl.signal?.aborted) throw cancelledError();
        // Somme de contrôle ou taille fausses : l'entrée est altérée (copie partielle retirée) ; tout autre échec remonte.
        if (PosError.is(e) && e.code === 'WORKSPACE_INVALID') {
          if (fd !== null) {
            closeSync(fd);
            fd = null;
            rmSync(file!, { force: true });
          }
          return null;
        }
        throw e;
      } finally {
        if (fd !== null) closeSync(fd);
      }
    };

    progress(DOSSIER_CHECK_PHASES.pieces, 0, totalBytes, null);
    if (dirTarget !== null) {
      // Dossier extrait : temporaire exclusif à côté de la destination, renommé à la fin ; retiré en cas d'erreur ou d'annulation.
      const temp = `${dirTarget.path}.${randomUUID()}${TEMP_SUFFIX}`;
      let made = false;
      try {
        mkdirSync(temp);
        made = true;
        for (const entry of [...fixed, ...pieceEntries]) {
          const file = join(temp, ...entry.name.split('/'));
          mkdirSync(dirname(file), { recursive: true });
          const digest = await readOne(entry, file);
          if (expectedEntries.has(entry.name)) found.set(entry.name, digest);
          else if (digest === null) throw new PosError('VALIDATION', `L’archive de ce projet est endommagée (« ${entry.name} » illisible) : rien n’a été écrit.`, { entry: entry.name });
          await yieldToLoop();
        }
        throwIfAborted(ctl);
        if (dirTarget.existed) rmdirSync(dirTarget.path);
        renameSync(temp, dirTarget.path);
      } catch (e) {
        if (made) rmSync(temp, { recursive: true, force: true });
        throw writeFailure(e, 'Le dossier extrait n’a pas pu être écrit : rien n’a été gardé.');
      }
    } else {
      for (const entry of pieceEntries) {
        found.set(entry.name, await readOne(entry, null));
        await yieldToLoop();
      }
      throwIfAborted(ctl);
    }

    let output: ProjectDossierCheck['output'] = null;
    if (zipTarget !== null && source !== null) {
      // Copie déchiffrée : le texte de l'enveloppe, octet pour octet, écrit en flux (temporaire exclusif puis renommage).
      progress(DOSSIER_CHECK_PHASES.write, 0, source.size, null);
      const written = await streamExportFile(zipTarget, 'La copie déchiffrée de l’archive n’a pas pu être écrite.', async (temp) => {
        const fd = openSync(temp, 'wx');
        try {
          let done = 0;
          for (const c of source.chunks(0, source.size)) {
            let w = 0;
            while (w < c.length) w += writeSync(fd, c, w, c.length - w);
            done += c.length;
            progress(DOSSIER_CHECK_PHASES.write, done, source.size, null);
            await yieldToLoop();
            throwIfAborted(ctl);
          }
          fsyncSync(fd);
        } finally {
          closeSync(fd);
        }
      });
      output = { kind: 'zip', path: written.path };
    } else if (dirTarget !== null) {
      output = { kind: 'directory', path: dirTarget.path };
    }

    const checked = checkDossierPieces(manifest.expected, found);
    const problems = checked.lines.filter((l) => l.state !== 'conforming');
    return {
      path,
      encrypted,
      project: manifest.project,
      generatedAt: manifest.generatedAt,
      generatedBy: manifest.generatedBy,
      appVersion: manifest.appVersion,
      counts: { ...checked.counts, notCopied: manifest.notCopied, unexpected: unexpected.length },
      summary: dossierCheckText(checked.counts),
      problems: problems.slice(0, CHECK_PROBLEMS_MAX).map((l) => ({ entry: l.entry, label: l.label, state: l.state as 'altered' | 'missing' })),
      total: problems.length,
      output,
      index: dirTarget !== null && reader.find(DOSSIER_ENTRIES.index) ? join(dirTarget.path, DOSSIER_ENTRIES.index) : null,
    };
  } finally {
    opened.reader.close();
  }
}
