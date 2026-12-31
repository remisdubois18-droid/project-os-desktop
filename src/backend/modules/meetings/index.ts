/**
 * Module backend « meetings » — responsable : Chantier C — Réunions et décisions (UC-29 à UC-35), maintenu par la
 * coordination depuis la clôture du chantier.
 * Migrations : identifiants `meetings.NNNN_nom`. Méthodes d'API : `meetings.*` (contrat : src/core/contracts/api/meetings.ts).
 */
import type { MeetingsApi } from '../../../core/contracts/api';
import { MEETING_TYPE_SERVICE, validateMeetingsConfig, type MeetingTypeSetter } from '../../../core/meetings/config';
import { exampleMeetingsConfig } from '../../../core/meetings/examples';
import type { BackendModule, Handlers, ModuleContext, ProjectPath } from '../types';
import { meetingsMigrations } from './migrations';
import { exportBriefing } from './briefing-export';
import { exportMinutes, minutesFile, olderMinutesFiles } from './minutes-export';
import { awaitedRefusal, awaitedState } from '../../workspace/awaited-contents';
import { attachmentPlace, attachmentSource } from '../../workspace/integrity';
import { keptContentsOf } from '../../workspace/kept-contents';
import { onShares, shareRootOf, withShareScope } from '../../workspace/share-run';
import type { WorkspaceSession } from '../../workspace/session';
import { attachFolderSources, folderFileName, projectFoldersOf, whenFolderReady } from '../../workspace/project-folders';
import type { Db } from '../../db/sqlite';
import { type MinutesRow, toVersion } from './service-support';
import { aiTextsOf } from '../../workspace/ai-mark';
import { summaryAiTexts } from './ai-texts';
import { PERSON_NAME_HOLDERS_SERVICE, PersonNameHolders } from '../../../core/people/fields';
import { MeetingPersonNames } from './person-names';
import { MeetingService } from './service';
import { deriveSlideDeckPdf, PreviewStore } from '../documents/conversions';
import { slideEffects } from '../documents/pptx';
import { verifiedPdfOrImage } from '../documents/view';
import { viewKindOf } from '../../../core/documents/view-formats';
import { lstatSync } from '../../util/fs';
import { extname, resolve, sep } from 'node:path';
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

/**
 * Diapositives d'une pièce jointe (D-42) : présentation → PDF dérivé (dossier privé jetable) ; PDF ou image (B-4) → octets
 * de la pièce, sans convertisseur. Ligne et fichier relevés sur ce poste.
 */
async function slideDeck(ctx: ModuleContext, id: string): Promise<SlideDeckResult> {
  const session = ctx.requireSession();
  const row = session.db.get<{ id: string; file_name: string; relative_path: string; sha256: string }>('SELECT id, file_name, relative_path, sha256 FROM meeting_attachments WHERE id = ?', id);
  if (!row) throw new PosError('NOT_FOUND', 'Pièce jointe introuvable.', { id });
  const root = resolve(session.info.directory);
  const source = attachmentSource(session.db, root, { rel: row.relative_path, sha256: row.sha256, by: { source: 'meeting_attachments', owner: row.id } });
  if (source.kept !== undefined) return keptContentsOf(session.db)!.lend({ sha256: source.kept, fileName: row.file_name }, (copy) => deckOf(session, row, copy));
  const path = resolve(source.path);
  // La ligne peut venir d'un fichier de projet : un chemin qui sortirait du dossier de l'espace n'est jamais lu.
  if (!path.startsWith(root + sep) && path !== projectFoldersOf(session.db)?.placeOf(row.relative_path)?.path) throw new PosError('VALIDATION', `Le chemin de « ${row.file_name} » sort du dossier de l’Espace de travail ; rien n’a été lu.`, { id });
  if (shareRootOf(session, path) === null) return deckOf(session, row, path);
  // Contenu absent de l'Espace de travail : le fichier du dossier du projet est apporté sur le poste, puis lu là.
  return withShareScope(session, async () => {
    const local = await onShares(session, () => (isPlain(path) ? path : null), (found, bring) => found && bring(found));
    const deck = await deckOf(session, row, local ?? path, local !== null);
    return deck.path === local ? { ...deck, path } : deck;
  });
}

const isPlain = (path: string): boolean => lstatSync(path, { throwIfNoEntry: false })?.isFile() ?? false;

async function deckOf(session: WorkspaceSession, row: { id: string; file_name: string; sha256: string }, path: string, there = isPlain(path)): Promise<SlideDeckResult> {
  const awaited = there ? null : awaitedState(session.db, row.sha256, { source: 'meeting_attachments', owner: row.id });
  if (awaited) throw awaitedRefusal(`Le fichier de « ${row.file_name} »`, awaited);
  if (!there) throw new PosError('NOT_FOUND', `Le fichier de « ${row.file_name} » n’est pas disponible sur ce poste ; rétablissez la pièce jointe d’abord.`, { id: row.id });
  const kind = viewKindOf(row.file_name);
  if (kind === 'pdf' || kind === 'image') return pdfOrImageDeck(row, path, kind);
  const out = await deriveSlideDeckPdf(session.service('documents.previews', () => new PreviewStore()), { path, fileName: row.file_name, key: row.id });
  const effects = effectsOf(path, row.file_name);
  return { attachmentId: row.id, ...out, ...(effects ? { effects } : {}) };
}

function createMeetingsHandlers(ctx: ModuleContext): Handlers<keyof MeetingsApi & string> {
  // Le service est gardé en cache par session et peut avoir été créé sans contexte de module : `attachDeps` y pose le
  // magasin des fichiers de l'espace.
  const m = () => {
    const svc = ctx.requireSession().service('meetings', (s) => new MeetingService(s));
    svc.attachDeps({
      files: ctx.files,
      call: (p) => ctx.app.call('meetings.addAttachment', p),
      keepsPhotoPlace: () => ctx.app.settings.get().keepPhotoPlace === true,
    });
    return svc;
  };
  return {
    'meetings.config': (p) => m().config(p.projectId),
    'meetings.validateConfig': (p) => ({ issues: validateMeetingsConfig(p.block).issues }),
    'meetings.examples': () => exampleMeetingsConfig(),
    'meetings.list': (p) => m().list(p.projectId),
    'meetings.hours': (p) => m().hours(p.projectId),
    'meetings.get': (p) => onShares(ctx.requireSession(), () => m().get(p.meetingId)),
    'meetings.schedule': (p) => m().schedule(p),
    'meetings.setMeetingType': (p) => m().setMeetingType(p.meetingId, p.meetingType),
    'meetings.updateNotes': (p) => m().updateNotes(p.meetingId, p.generalNotes, p.before),
    'meetings.updateBriefing': (p) => m().updateBriefing(p.meetingId, p.briefing, p.before),
    'meetings.exportBriefing': (p) => exportBriefing(ctx, p),
    'meetings.setAccess': (p) => m().setAccess(p),
    'meetings.savePrivateNotes': (p) => m().savePrivateNotes(p),
    'meetings.privateNotes': (p) => m().privateNotes(p.meetingId),
    'meetings.saveRecovery': (p) => m().saveRecovery(p),
    'meetings.recovery': (p) => m().recovery(p.key),
    'meetings.preparation': (p) => m().preparation(p.meetingId),
    'meetings.addAgendaPoint': (p) => m().addAgendaPoint(p),
    'meetings.updateAgendaPoint': (p) => m().updateAgendaPoint(p),
    'meetings.moveAgendaPoint': (p) => m().moveAgendaPoint(p.id, p.direction),
    'meetings.reorderAgenda': (p) => m().reorderAgenda(p.meetingId, p.ids),
    'meetings.carryOver': (p) => m().carryOver(p.meetingId, p.pointIds),
    'meetings.repeat': (p) => m().repeat(p.meetingId, p.repeat),
    'meetings.updateFollowing': (p) => m().updateFollowing(p),
    'meetings.removeFollowing': (p) => m().removeFollowing(p.meetingId),
    'meetings.followUps': (p) => m().followUps(p.projectId),
    'meetings.names': (p) => m().names(p.projectId),
    'meetings.removeAgendaPoint': (p) => m().removeAgendaPoint(p.id),
    'meetings.addParticipant': (p) => m().enterParticipant(p),
    'meetings.updateParticipant': (p) => m().updateParticipant(p),
    'meetings.removeParticipant': (p) => m().removeParticipant(p.id),
    'meetings.addAttachment': (p) => m().addAttachment(p),
    'meetings.removeAttachment': (p) => m().removeAttachment(p.id, p.unwanted),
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
    // Copies de réunion déjà reçues par ce poste (`sync_copy_documents`, ancien espace partagé).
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
      const listed = JSON.stringify(itemIds);
      db.run(
        `DELETE FROM meeting_proposals WHERE proposal_id IN (SELECT id FROM proposals WHERE target_item_id IN (SELECT value FROM json_each(?)) OR result_item_id IN (SELECT value FROM json_each(?)) OR source_id IN (SELECT value FROM json_each(?)))`,
        listed,
        listed,
        listed,
      );
    }
    return owned(...parts);
  },
  validateMethodBlock: (block) => validateMeetingsConfig(block).issues,
  migrations: meetingsMigrations,
  createHandlers: (ctx) => whenFolderReady(() => ctx.app.currentSession, projectOfCall, createMeetingsHandlers(ctx), WAIT_FOR_FOLDER),
  /** Comptes rendus validés, pour le dossier du projet (D-485) : versions publiées seulement, jamais une réunion supprimée. */
  onSessionOpen: (session) => {
    const { db } = session;
    session.service(PERSON_NAME_HOLDERS_SERVICE, () => new PersonNameHolders()).add('meetings', new MeetingPersonNames(session));
    aiTextsOf(session).add('meetings', () => summaryAiTexts(session));
    session.service<MeetingTypeSetter>(MEETING_TYPE_SERVICE, (s) => (meetingId, meetingType) => void s.service('meetings', (x) => new MeetingService(x)).setMeetingType(meetingId, meetingType));
    attachFolderSources(db, {
      minutes: (projectId) =>
        db
          .all<{ id: string; meetingId: string; version: number; ref: string; title: string }>(
            'SELECT m.id, m.meeting_id AS meetingId, m.version, i.ref, i.title FROM meeting_minutes m JOIN items i ON i.id = m.meeting_id WHERE i.project_id = ? AND i.deleted_at IS NULL ORDER BY m.published_at, m.version',
            projectId,
          )
          .map((m) => ({ id: m.id, meetingId: m.meetingId, wanted: folderFileName(m, `Compte rendu v${m.version}.docx`) })),
      minutesContent: (id) => minutesFile(session, toVersion(db.get<MinutesRow>('SELECT * FROM meeting_minutes WHERE id = ?', id)!)),
      minutesOlderContents: (id) => olderMinutesFiles(session, toVersion(db.get<MinutesRow>('SELECT * FROM meeting_minutes WHERE id = ?', id)!)),
    });
  },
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
   * Portée projet, par la réunion (objet du noyau). `managedFiles` : empreinte, taille et projet (`project_id`, `meetings.0003`)
   * forment la référence du contenu, `relative_path` est son chemin sur ce poste.
   */
  replication: {
    replicatedTables: ['meeting_details', 'meeting_agenda', 'meeting_participants', 'meeting_attachments', 'meeting_proposals', 'meeting_minutes_drafts', 'meeting_minutes'],
    managedFiles: [{ table: 'meeting_attachments', pathColumn: 'relative_path', sha256Column: 'sha256', sizeColumn: 'size', projectColumn: 'project_id', locate: attachmentPlace('meeting_attachments') }],
    // Propres au poste, jamais dans le fichier de projet : choix du compte rendu, repères, journal de séance, notes privées de
    // l'animateur (D-299) et copies de secours des saisies non enregistrées (SAP-01).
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
   * Dossier de fichiers qui suit sa réunion : pièces jointes sous `files/meetings/<réunion>/`, y compris l'orphelin d'une
   * pièce retirée dont l'effacement a échoué (fichier verrouillé), qu'aucune ligne `managedFiles` ne désigne plus.
   */
  objectFileDirs: [{ table: 'meeting_details', idColumn: 'meeting_id', dir: 'meetings' }],
};
