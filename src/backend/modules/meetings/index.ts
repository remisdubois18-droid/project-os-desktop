/**
 * Module backend « meetings » — responsable : Chantier C — Réunions et décisions (UC-29 à UC-35), maintenu par la
 * coordination depuis la clôture du chantier.
 * Migrations : identifiants `meetings.NNNN_nom`. Méthodes d'API : `meetings.*` (contrat : src/core/contracts/api/meetings.ts).
 */
import type { MeetingsApi } from '../../../core/contracts/api';
import { validateMeetingsConfig } from '../../../core/meetings/config';
import { exampleMeetingsConfig } from '../../../core/meetings/examples';
import type { BackendModule, Handlers, ModuleContext, ProjectPath } from '../types';
import { meetingsMigrations } from './migrations';
import { exportMinutes, minutesFile } from './minutes-export';
import { attachmentReadPath } from '../../workspace/integrity';
import { attachFolderSources, folderFileName, projectFoldersOf, whenFolderReady } from '../../workspace/project-folders';
import type { Db } from '../../db/sqlite';
import { type MinutesRow, toVersion } from './service-support';
import { MeetingService } from './service';
import { deriveSlideDeckPdf, PreviewStore } from '../documents/conversions';
import { slideEffects } from '../documents/pptx';
import { verifiedPdfOrImage } from '../documents/view';
import { viewKindOf } from '../../../core/documents/view-formats';
import { copyFileSync, lstatSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import { clearColumnWhere, deleteRowsWhere, owned } from '../../util/purge-rows';

type SlideDeckResult = MeetingsApi['meetings.slideDeck']['result'];

/**
 * Mandat D-288, B-4 (L2bis-D4 ; question ouverte 1 de B-1) : pièce PDF ou image jointe à la réunion, rendue **sans
 * convertisseur**. Mêmes contrôles que la visionneuse des documents (`documents/view.ts`) : lecture bornée et empreinte de
 * la ligne recontrôlée sur les octets lus (`readVerifiedBytes`), en-tête `%PDF-` (`isPdfHeader`), type d'image lu sur les
 * octets et conforme à l'extension (`sniffImage`), plafond de pixels (`IMAGE_MAX_PIXELS`).
 */
function pdfOrImageDeck(row: { id: string; file_name: string; sha256: string }, path: string, kind: 'pdf' | 'image'): SlideDeckResult {
  // Même contrôle que la visionneuse des documents (`verifiedPdfOrImage`, une seule règle) ; seuls les mots du refus d'une image
  // trop grande disent « projetée » et « pièce ».
  const checked = verifiedPdfOrImage(path, row.sha256, row.file_name, kind, (d) => `Cette image est trop grande pour être projetée (plus de 100 millions de pixels : ${d.width} × ${d.height}). La pièce est conservée en entier ; ouvrez-la dans l’éditeur du poste.`);
  const base = { attachmentId: row.id, path, converter: '', pdfBase64: checked.bytes.toString('base64') };
  return checked.kind === 'pdf' ? { ...base, kind: 'pdf' } : { ...base, kind: 'image', imageType: checked.imageType };
}

/** Effets non restitués d'une présentation `.pptx` (L2bis-D10) ; lecture impossible ou autre format : champ absent. */
function effectsOf(path: string, fileName: string): SlideDeckResult['effects'] {
  if (extname(fileName).toLowerCase() !== '.pptx') return undefined;
  try {
    return slideEffects(path);
  } catch {
    return undefined;
  }
}

/** Le contenu gardé par empreinte n'a pas d'extension ; les convertisseurs s'y fient : ils reçoivent une copie, retirée ensuite. */
async function withNamedCopy<T>(path: string, ext: string, work: (copy: string) => Promise<T>): Promise<T> {
  const directory = mkdtempSync(join(tmpdir(), 'project-os-diapositives-'));
  try {
    const copy = join(directory, `source${ext}`);
    copyFileSync(path, copy);
    return await work(copy);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

/**
 * Diapositives d'une pièce jointe (D-42) : présentation → PDF dérivé (dossier privé jetable) ; PDF ou image (B-4) → octets
 * de la pièce, sans convertisseur. Ligne et fichier relevés sur ce poste.
 */
async function slideDeck(ctx: ModuleContext, id: string): Promise<SlideDeckResult> {
  const session = ctx.requireSession();
  const row = session.db.get<{ id: string; file_name: string; relative_path: string; sha256: string }>('SELECT id, file_name, relative_path, sha256 FROM meeting_attachments WHERE id = ?', id);
  if (!row) throw new PosError('NOT_FOUND', 'Pièce jointe introuvable.', { id });
  const root = resolve(session.info.directory);
  const path = resolve(attachmentReadPath(session.db, root, row.relative_path));
  // Ligne répliquée : un chemin qui sortirait du dossier de l'espace n'est jamais lu.
  if (!path.startsWith(root + sep) && path !== projectFoldersOf(session.db)?.placeOf(row.relative_path)?.path) throw new PosError('VALIDATION', `Le chemin de « ${row.file_name} » sort du dossier de l’espace ; rien n’a été lu.`, { id });
  const st = lstatSync(path, { throwIfNoEntry: false });
  if (!st || !st.isFile() || st.isSymbolicLink()) throw new PosError('NOT_FOUND', `Le fichier de « ${row.file_name} » n’est pas disponible sur ce poste ; rétablissez la pièce jointe d’abord.`, { id });
  const kind = viewKindOf(row.file_name);
  if (kind === 'pdf' || kind === 'image') return pdfOrImageDeck(row, path, kind);
  const derive = (source: string) => deriveSlideDeckPdf(session.service('documents.previews', () => new PreviewStore()), { path: source, fileName: row.file_name, key: row.id });
  const out = extname(path) === '' ? await withNamedCopy(path, extname(row.file_name), derive) : await derive(path);
  const effects = effectsOf(path, row.file_name);
  return { attachmentId: row.id, ...out, ...(effects ? { effects } : {}) };
}

function createMeetingsHandlers(ctx: ModuleContext): Handlers<keyof MeetingsApi & string> {
  // Le service est gardé en cache par session ; le port des invités peut l'avoir créé sans contexte de module :
  // `attachDeps` pose le canal contenus (magasin de l'espace + appel capturable) sur l'instance en place.
  const m = () => {
    const svc = ctx.requireSession().service('meetings', (s) => new MeetingService(s));
    svc.attachDeps({
      files: ctx.files,
      call: (p) => ctx.app.call('meetings.addAttachment', p),
      // Méthodes facultatives d'un autre module (`sync.fetchContent`, K) : `invoke` rend `UNSUPPORTED` tant
      // que la méthode n'est pas branchée — consommation défensive, jamais une erreur levée à l'appel.
      invoke: (method, params) => ctx.app.invoke(method, params),
    });
    return svc;
  };
  return {
    'meetings.config': (p) => m().config(p.projectId),
    'meetings.validateConfig': (p) => ({ issues: validateMeetingsConfig(p.block).issues }),
    'meetings.examples': () => exampleMeetingsConfig(),
    'meetings.list': (p) => m().list(p.projectId),
    'meetings.get': (p) => m().get(p.meetingId),
    'meetings.schedule': (p) => m().schedule(p),
    'meetings.setMeetingType': (p) => m().setMeetingType(p.meetingId, p.meetingType),
    'meetings.updateNotes': (p) => m().updateNotes(p.meetingId, p.generalNotes),
    'meetings.setAccess': (p) => m().setAccess(p),
    'meetings.savePrivateNotes': (p) => m().savePrivateNotes(p),
    'meetings.privateNotes': (p) => m().privateNotes(p.meetingId),
    'meetings.saveRecovery': (p) => m().saveRecovery(p),
    'meetings.recovery': (p) => m().recovery(p.key),
    'meetings.preparation': (p) => m().preparation(p.meetingId),
    'meetings.addAgendaPoint': (p) => m().addAgendaPoint(p),
    'meetings.updateAgendaPoint': (p) => m().updateAgendaPoint(p),
    'meetings.moveAgendaPoint': (p) => m().moveAgendaPoint(p.id, p.direction),
    'meetings.removeAgendaPoint': (p) => m().removeAgendaPoint(p.id),
    'meetings.addParticipant': (p) => m().addParticipant(p),
    'meetings.updateParticipant': (p) => m().updateParticipant(p),
    'meetings.removeParticipant': (p) => m().removeParticipant(p.id),
    'meetings.addAttachment': (p) => m().addAttachment(p),
    'meetings.removeAttachment': (p) => m().removeAttachment(p.id),
    'meetings.restoreAttachmentFile': (p) => m().restoreAttachmentFile(p.id),
    'meetings.checkProposal': (p) => m().checkProposal(p),
    'meetings.createProposal': (p) => m().createProposal(p),
    'meetings.acceptProposal': (p) => m().acceptProposal(p),
    'meetings.rejectProposal': (p) => m().rejectProposal(p.id, p.reason),
    'meetings.setMinutesMode': (p) => m().setMinutesMode(p),
    'meetings.setSpokenMark': (p) => m().setSpokenMark(p),
    'meetings.minutesSource': (p) => m().minutesSource(p.meetingId),
    'meetings.logSession': (p) => m().logSession(p),
    'meetings.generateMinutes': (p) => m().generateMinutes(p.meetingId, p),
    'meetings.saveMinutesDraft': (p) => m().saveMinutesDraft(p),
    'meetings.publishMinutes': (p) => m().publishMinutes(p.meetingId, p.reason),
    'meetings.exportMinutes': (p) => exportMinutes(ctx, p),
    'meetings.slideDeck': (p) => slideDeck(ctx, p.id),
    // R-48 (lot L4.1, lecture des copies en L4.5) : réunions invitées remises à ce poste (`sync_copy_documents`).
    'meetings.listInvited': (p) => m().listInvited(p),
    'meetings.getGuestCopy': (p) => m().getGuestCopy(p.meetingId),
  };
}

/** Projet d'un appel sur les réunions : par la réunion, ou par la pièce jointe désignée. */
const projectOfCall = (db: Db, { meetingId, id }: Record<string, unknown>): string | undefined => {
  if (typeof meetingId === 'string') return db.get<{ id: string }>('SELECT project_id AS id FROM items WHERE id = ?', meetingId)?.id;
  return typeof id === 'string' ? db.get<{ id: string }>('SELECT project_id AS id FROM meeting_attachments WHERE id = ?', id)?.id : undefined;
};

/**
 * Seuls appels qui attendent le dossier du projet (D-485) : ceux qui lisent ou écrivent une pièce jointe. Les autres (notes, ordre du
 * jour, journal de séance) s'enregistrent sans l'attendre, même s'il ne répond plus en pleine réunion.
 */
const WAIT_FOR_FOLDER = { 'meetings.get': 'glance', 'meetings.addAttachment': 'ready', 'meetings.restoreAttachmentFile': 'ready', 'meetings.slideDeck': 'ready' } as const;

/** Chemin d'une ligne vers son projet par la réunion (objet du noyau, `items.project_id`). */
const viaMeeting = (column: string): ProjectPath => ({ column, via: [{ table: 'items', key: 'id', column: 'project_id' }] });

export const meetingsModule: BackendModule = {
  id: 'meetings',
  /**
   * Suppression définitive (D-326) : tout ce qui appartient à une réunion effacée (fiche, ordre du jour, participants, pièces et leurs
   * fichiers, propositions, comptes rendus brouillons et publiés, marques, notes) ; un point d'ordre du jour d'une autre réunion qui
   * citait un élément effacé le perd ; liaisons de réunion des propositions effacées avec l'élément retirées.
   */
  purgeItemData: (session, { itemIds }) => {
    const db = session.db;
    const parts = [
      deleteRowsWhere(db, 'meeting_attachments', 'meeting_id', itemIds, { fileColumns: ['relative_path'], sha256Columns: ['sha256'] }),
      deleteRowsWhere(db, 'meeting_session_log', 'meeting_id', itemIds, { sha256Columns: ['sha256'] }),
      ...['meeting_agenda', 'meeting_participants', 'meeting_proposals', 'meeting_minutes_drafts', 'meeting_minutes', 'meeting_minutes_choice', 'meeting_spoken_marks', 'meeting_session_mark_refusals', 'meeting_private_notes', 'meeting_unsaved_copies', 'meeting_details'].map((t) => deleteRowsWhere(db, t, 'meeting_id', itemIds)),
    ];
    clearColumnWhere(db, 'meeting_agenda', 'item_id', itemIds);
    // Les propositions qui visent, ont produit ou proviennent d'un élément effacé sont retirées par le noyau juste après ce crochet :
    // leurs liaisons de réunion partent d'abord (clé étrangère, sans cascade), y compris celles d'une réunion encore vivante.
    if (itemIds.length > 0) {
      const m = itemIds.map(() => '?').join(', ');
      db.run(
        `DELETE FROM meeting_proposals WHERE proposal_id IN (SELECT id FROM proposals WHERE target_item_id IN (${m}) OR result_item_id IN (${m}) OR source_id IN (${m}))`,
        ...itemIds,
        ...itemIds,
        ...itemIds,
      );
    }
    return owned(...parts);
  },
  validateMethodBlock: (block) => validateMeetingsConfig(block).issues,
  migrations: meetingsMigrations,
  createHandlers: (ctx) => whenFolderReady(() => ctx.app.currentSession, projectOfCall, createMeetingsHandlers(ctx), WAIT_FOR_FOLDER),
  /** Comptes rendus validés, pour le dossier du projet (D-485) : versions publiées seulement, jamais une réunion supprimée. */
  onSessionOpen: ({ db }) =>
    attachFolderSources(db, {
      minutes: (projectId) =>
        db
          .all<{ id: string; meetingId: string; version: number; ref: string; title: string }>(
            'SELECT m.id, m.meeting_id AS meetingId, m.version, i.ref, i.title FROM meeting_minutes m JOIN items i ON i.id = m.meeting_id WHERE i.project_id = ? AND i.deleted_at IS NULL ORDER BY m.published_at, m.version',
            projectId,
          )
          .map((m) => ({ id: m.id, meetingId: m.meetingId, wanted: folderFileName(m, `Compte rendu v${m.version}.docx`) })),
      minutesContent: (id) => {
        const row = db.get<MinutesRow>('SELECT * FROM meeting_minutes WHERE id = ?', id)!;
        return minutesFile(db.get<{ ref: string; title: string }>('SELECT ref, title FROM items WHERE id = ?', row.meeting_id)!, toVersion(row));
      },
    }),
  /** Clôture (UC-30, SCR-A2b) : brouillon du compte rendu généré dans la transaction de la transition. */
  afterItemTransition: (session, e) => session.service('meetings', (s) => new MeetingService(s)).generateMinutesOnClosure(e.item.id, e.to),
  /**
   * Clôture (UC-30) : avant `items.transition`, refuse de tenir une réunion dont des présences ne sont pas qualifiées
   * (dérogation motivée possible). Contrôle en lecture seule ; la transition elle-même reste celle du noyau.
   */
  guardApi: (ctx) => (call) => {
    if (call.method !== 'items.transition') return;
    const session = ctx.app.currentSession;
    if (!session || session.isClosed) return;
    const p = call.params as { id: string; to: string; derogation?: { reason: string } };
    session.service('meetings', (s) => new MeetingService(s)).assertClosureAllowed(p.id, p.to, p.derogation?.reason);
  },
  /**
   * Portées (R-48, lot L0) : toutes de portée projet, par la réunion (objet du noyau).
   * Réplication déclarée au lot L4.4 : les sept tables `meeting_*` sont répliquées ; les identifiants des lignes
   * qu'écrivent les opérations captées sont créés par `session.newEntityId()` et imposés au rejeu (`createdIds`) —
   * rejeu idempotent vérifié par les essais. L4.7 : `meetings.addAttachment` est capturée en forme `fileRef` (la
   * forme `sourcePath`, non captée, dépose le contenu au magasin puis appelle la même méthode par `outsideOperation`)
   * ; `meeting_attachments` est déclarée en `managedFiles` — empreinte, taille et **projet** (`project_id`,
   * `meetings.0003`) forment la référence du contenu, `relative_path` son chemin de matérialisation propre au poste.
   */
  replication: {
    replicatedTables: ['meeting_details', 'meeting_agenda', 'meeting_participants', 'meeting_attachments', 'meeting_proposals', 'meeting_minutes_drafts', 'meeting_minutes'],
    managedFiles: [{ table: 'meeting_attachments', pathColumn: 'relative_path', sha256Column: 'sha256', sizeColumn: 'size', projectColumn: 'project_id', locate: (session, rel) => attachmentReadPath(session.db, session.info.directory, rel) }],
    // Réparation propre au poste (REP-20261009-2130) : aucune ligne modifiée ni événement — déclarée pour
    // qu'une écriture future dans ce gestionnaire ne soit jamais captée ni transportée.
    uncapturedMethods: ['meetings.restoreAttachmentFile', 'meetings.setMinutesMode', 'meetings.setSpokenMark', 'meetings.logSession', 'meetings.savePrivateNotes', 'meetings.saveRecovery'],
    // C1 : choix du compte rendu et repères de point, propres au poste (le texte parlé reste sur le poste).
    // Mandat D-288, r2-seance : journal de séance et repères de séance retirés, propres au poste eux aussi.
    // Mandat D-288, r3-avant (D-299) : notes privées de l'animateur, propres au poste (jamais répliquées ni exportées).
    // Constat SAP-01 (audit du 21/12/2026) : copies de secours des saisies non enregistrées, propres au poste elles aussi.
    stationTables: ['meeting_minutes_choice', 'meeting_spoken_marks', 'meeting_session_log', 'meeting_session_mark_refusals', 'meeting_private_notes', 'meeting_unsaved_copies'],
  },
  tableScopes: {
    meeting_details: { kind: 'project', project: { column: 'project_id' } },
    meeting_agenda: { kind: 'project', project: viaMeeting('meeting_id') },
    meeting_participants: { kind: 'project', project: viaMeeting('meeting_id') },
    meeting_attachments: { kind: 'project', project: viaMeeting('meeting_id') },
    meeting_proposals: { kind: 'project', project: viaMeeting('meeting_id') },
    meeting_minutes_drafts: { kind: 'project', project: viaMeeting('meeting_id') },
    meeting_minutes: { kind: 'project', project: viaMeeting('meeting_id') },
  },
  /**
   * Dossier de fichiers qui suit sa réunion (R-48 b, tranche T1 de `sync-documents`, second tour du chantier
   * `sync-fichiers-hors-portee`) : pièces jointes sous `files/meetings/<réunion>/` (`service.ts`, `addAttachment`, qui
   * pose `meeting_details` dans la même transaction que la pièce). Retiré des copies servies avec la ligne de la
   * réunion — y compris l'orphelin d'une pièce retirée dont l'effacement a échoué (`removeAttachment`, fichier
   * verrouillé), qu'aucune ligne `managedFiles` ne désigne plus. Portée des fichiers seulement : la réplication
   * ci-dessus est inchangée.
   */
  objectFileDirs: [{ table: 'meeting_details', idColumn: 'meeting_id', dir: 'meetings' }],
  /** Port des invités (R-48, lot L4.3) : lu par le contrôle d'accès (`projectReach` « invité », permission dérivée). */
};
