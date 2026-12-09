/**
 * Export du dossier complet d'un projet (mandat D-288, tranche s36a1, ligne S36-a ; UC-03, UC-22, UC-27, UC-37 ; décisions
 * D-302 et D-303). Format `project-os/project-dossier` v1 (`docs/formats/DOSSIER.md`) : archive ZIP écrite en flux
 * (`StreamZipWriter`), chiffrée par l'enveloppe POSENC genre `dossier` (`PosencSink`) ou, au choix après un avertissement,
 * en clair. Rien n'est recopié (CH-12) :
 * - tables du projet : `collectProject`, la règle unique du fichier du projet (aucune table propre au poste : ni son, ni
 *   transcriptions, ni brouillon à texte parlé ; citations d'enregistrement neutralisées jusque dans les événements) ;
 * - chemin d'une pièce : `resolveDocumentPath` (dossier partagé de l'entreprise compris) ; état sans suivre de lien :
 *   `lstatOrNull` et `fileStateOf` (règles de x-b1) ; empreinte calculée pendant la copie, jamais relue après coup ;
 * - destination : `prepareExportTarget` (appelant) et `streamExportFile` (temporaire exclusif puis renommage) ;
 * - libellés de l'écran : `documents.list`, `docReview.list`, `projectfile.relays` (appels imbriqués, lecture seule) ;
 * - index, LISEZMOI et journal : code pur `core/backup/dossier.ts`.
 * Aucune écriture dans l'espace : la trace `dossier.exported` est posée par le gestionnaire (`index.ts`).
 */
import { createHash } from 'node:crypto';
import { closeSync, constants as fsConstants, fstatSync, openSync } from 'node:fs';
import type { ProjectDossierResult } from '../../../core/contracts/api/backup';
import type { DocReviewList } from '../../../core/contracts/api/docReviews';
import type { DocumentSummary } from '../../../core/contracts/api/documents';
import type { Change } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { fsErrorMessage } from '../../../core/backup/errors';
import {
  DOSSIER_ENTRIES,
  DOSSIER_FORMAT,
  DOSSIER_FORMAT_VERSION,
  DOSSIER_PHASES,
  dossierIndexHtml,
  dossierJournalCsv,
  dossierNotCarriedLines,
  dossierReadme,
  isDossierEntryName,
  documentFolders,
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
import { CIRCUIT_STATES, type CircuitState } from '../../../core/doc-reviews';
import { lstatOrNull } from '../../util/ancestry';
import { streamExportFile, type ExportTarget } from '../../util/export-target';
import { parseJson } from '../../util/json';
import { DOCUMENTS_FILES_PREFIX, documentsFolderOf, resolveDocumentPath } from '../../workspace/integrity';
import { stateBeforeHash } from '../../workspace/shared-documents-diagnostic';
import type { WorkspaceSession } from '../../workspace/session';
import { collectProject } from '../projectfile/select';
import type { ModuleContext } from '../types';
import { ENTITY_KIND_LABELS } from './audit';
import { PosencEncryptor, PosencSink } from './crypto';
import { throwIfAborted, yieldToLoop, type RunControl } from './operation';
import { StreamZipWriter, type EntrySource } from './stream-zip';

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
  fileName: string;
  relativePath: string;
  absolutePath: string | null;
  size: number;
  sha256: string;
  entry: string;
  /** `null` : à copier (l'empreinte lue pendant la copie dira `copied` ou `altered-copied`). */
  before: DossierPieceState | null;
  /** Racine de la pièce (dossier partagé ou dossier de l'espace) et préfixe de son chemin relatif, pour le relevé juste avant la copie. */
  root: string;
  rootPrefix: string;
  state: DossierPieceState;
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
    // Le module du fichier du projet n'est pas joignable (espace d'équipe, droit) : la situation n'est pas dite, rien n'est refusé.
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
}

/** Fabrique le dossier à la destination contrôlée ; rend le résultat (la trace est posée par l'appelant). */
export async function exportProjectDossier({ ctx, s, projectId, target, password, ctl }: DossierRun): Promise<ProjectDossierResult> {
  const progress = (phase: string, doneBytes: number, totalBytes: number, currentEntry: string | null) => ctl.onProgress?.({ phase, doneBytes, totalBytes, currentEntry });
  progress(DOSSIER_PHASES.data, 0, 0, null);

  // 1. Données du projet : la règle unique du fichier du projet ; les libellés de l'écran par les lectures existantes.
  const detail = await ctx.app.call('projects.get', { id: projectId });
  const project = detail.project;
  if (project.copy) {
    throw new PosError('VALIDATION', 'Ce projet est une copie partielle en lecture seule : son dossier ne s’exporte pas depuis ce poste.', { projectId });
  }
  if (project.deletedAt) {
    throw new PosError('VALIDATION', 'Ce projet est à la corbeille : restaurez-le avant d’exporter son dossier.', { projectId });
  }
  const collected = collectProject(s.db, ctx.app.modules, projectId);
  throwIfAborted(ctl);
  const tables = collected.tables;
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
  const pieces: PlannedPiece[] = [];
  for (const doc of docs) {
    const versions = versionRows.filter((v) => String(v.document_id) === doc.id).sort((a, b) => Number(a.version) - Number(b.version));
    for (const v of versions) {
      const relativePath = String(v.relative_path);
      const size = Number(v.size);
      const inShared = sharedFolder !== null && relativePath.startsWith(DOCUMENTS_FILES_PREFIX);
      const root = inShared ? sharedFolder : workspaceDir;
      if (!readable.has(root)) readable.set(root, rootReadable(root));
      let absolutePath: string | null = null;
      let before: DossierPieceState | null;
      try {
        absolutePath = resolveDocumentPath(s.db, workspaceDir, relativePath);
        before = readable.get(root) ? pieceStateBeforeCopy(root, inShared ? DOCUMENTS_FILES_PREFIX : '', relativePath, absolutePath, size) : 'unverified';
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

  // Visas : la lecture de l'écran (noms de qui a posé ou inscrit, espace d'équipe ou poste seul).
  let team = false;
  const circuitsByDoc = new Map<string, DossierCircuit[]>();
  let visas = 0;
  for (const doc of docs) {
    if (!circuitRows.some((c) => String(c.document_id) === doc.id)) continue;
    const list: DocReviewList = await ctx.app.call('docReview.list', { documentId: doc.id });
    team = list.team;
    const circuits = [...list.circuits]
      .sort((a, b) => a.openedAt.localeCompare(b.openedAt) || a.id.localeCompare(b.id))
      .map((c): DossierCircuit => ({
        version: c.version,
        state: (CIRCUIT_STATES as readonly string[]).includes(c.state) ? (c.state as CircuitState) : 'open',
        openedAt: c.openedAt,
        reviewers: c.reviewers.map((r) => ({ name: r.name, verdict: r.verdict, inscribed: r.inscribed, source: r.source, byName: r.givenByName, givenAt: r.givenAt })),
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

  // Noms des auteurs d'après l'historique du projet (identifiant de compte ou de profil), puis la personne qui exporte.
  const actorNames = new Map<string, string>();
  for (const r of rowsOf(tables, 'events')) if (typeof r.actor_id === 'string' && typeof r.actor_name === 'string') actorNames.set(r.actor_id, r.actor_name);
  if (!actorNames.has(s.actor.id)) actorNames.set(s.actor.id, s.actor.name);

  // Ce qui n'est pas repris, en nombres.
  const notCarried: Record<string, number> = { ...collected.notCarried };
  const cardFiles = rowsOf(tables, 'card_files').length;
  const meetingAttachments = rowsOf(tables, 'meeting_attachments').length;
  if (cardFiles > 0) notCarried.card_files = cardFiles;
  if (meetingAttachments > 0) notCarried.meeting_attachments = meetingAttachments;
  if (templateIds.size > 0) notCarried.document_templates = templateIds.size;

  // 3. Archive en flux : pièces, journal, données, index, LISEZMOI.
  const now = new Date(s.now());
  const generatedAt = now.toISOString();
  const totalBytes = pieces.filter((p) => p.before === null).reduce((n, p) => n + p.size, 0);
  let doneBytes = 0;
  const failure = 'Le dossier du projet n’a pas pu être écrit.';
  const written = await streamExportFile(target, failure, async (temp) => {
    try {
      await writeArchive(temp);
    } catch (e) {
      throw explainDestinationFailure(e, failure);
    }
  });
  async function writeArchive(temp: string): Promise<void> {
    const writer = new StreamZipWriter(temp, password !== null ? { sink: new PosencSink(temp, new PosencEncryptor({ kind: 'dossier', password })) } : {});
    try {
      const drive = async (name: string, source: EntrySource, onChunk?: (c: Buffer) => void) => {
        // Garde de production : jamais une entrée hors de la règle des noms (ASCII, sûre, sans nom réservé, longueur bornée).
        if (!isDossierEntryName(name)) throw new PosError('INTERNAL', 'Le dossier du projet n’a pas été écrit : nom d’entrée non conforme.', { entry: name });
        const gen = writer.add(name, source, now, onChunk);
        for (;;) {
          const r = gen.next();
          if (r.done) return r.value;
          if (source.kind === 'file') {
            doneBytes += r.value.bytes;
            progress(DOSSIER_PHASES.pieces, doneBytes, totalBytes, name);
          }
          await yieldToLoop();
          throwIfAborted(ctl);
        }
      };
      progress(DOSSIER_PHASES.pieces, 0, totalBytes, null);
      for (const p of pieces) {
        // Annulation entre deux pièces : rien de partiel ne reste (le temporaire est retiré par `streamExportFile`).
        throwIfAborted(ctl);
        if (p.before !== null || p.absolutePath === null) continue;
        // Relevé de nouveau juste avant la copie : une pièce retirée, changée ou devenue un lien depuis le premier relevé est dite,
        // sans refus de l'export et sans entrée écrite.
        const again = pieceStateBeforeCopy(p.root, p.rootPrefix, p.relativePath, p.absolutePath, p.size);
        if (again !== null) {
          p.state = again;
          doneBytes += p.size;
          continue;
        }
        const hash = createHash('sha256');
        try {
          await drive(p.entry, { kind: 'file', path: p.absolutePath, size: p.size }, (c) => hash.update(c));
        } catch (e) {
          // Panne de la destination (disque plein, clé retirée) : l'erreur reste celle de l'écriture, dite plus bas.
          if (!isPieceReadError(e)) throw e;
          // Lecture interrompue au milieu d'une pièce (partage coupé, fichier changé pendant la copie) : l'entrée est déjà commencée
          // dans l'archive écrite en flux ; rien n'est gardé, la phrase le dit pour le dossier.
          throw new PosError('VALIDATION', `La pièce « ${p.fileName} » (version ${p.version}) a changé ou est devenue illisible pendant l’écriture du dossier : rien n’a été écrit. Recommencez l’export.`, { entry: p.entry });
        }
        // Même taille, autre empreinte (vue à l'écriture) : copiée, marquée ; ne vaut pas preuve.
        p.state = hash.digest('hex') === p.sha256 ? 'copied' : 'altered-copied';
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
              createdBy: actorNames.get(String(v.created_by)) ?? 'personne inconnue',
              source: String(v.source),
              note: str(v.note),
              fileName: p.fileName,
              size: p.size,
              sha256: p.sha256,
              entry: p.entry,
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
        team,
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
        documents: dossierDocs,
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
    }
  }

  const count = (st: DossierPieceState) => pieces.filter((p) => p.state === st).length;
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
      altered: count('altered') + count('altered-copied'),
      unverified: count('unverified'),
      circuits: circuitRows.length,
      visas,
      events: events.length,
      tables: tables.length,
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
