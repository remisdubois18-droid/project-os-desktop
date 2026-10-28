/**
 * Module backend « meetings » — responsable : Chantier C — Réunions et décisions (UC-29 à UC-35), maintenu par la
 * coordination depuis la clôture du chantier.
 * Migrations : identifiants `meetings.NNNN_nom`. Méthodes d'API : `meetings.*` (contrat : src/core/contracts/api/meetings.ts).
 */
import type { MeetingsApi } from '../../../core/contracts/api';
import { validateMeetingsConfig } from '../../../core/meetings/config';
import { exampleMeetingsConfig } from '../../../core/meetings/examples';
import type { BackendModule, Handlers, ModuleContext, ProjectPath } from '../types';
import { resolveMeetingsAccessTarget } from './access';
import { meetingGuestPorts } from './guests';
import { meetingsMigrations } from './migrations';
import { exportMinutes } from './minutes-export';
import { MeetingService } from './service';
import { deriveSlideDeckPdf, PreviewStore } from '../documents/conversions';
import { lstatSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { PosError } from '../../../core/contracts/errors';

/** Dérivation du PDF d'une présentation jointe (D-42) : dossier privé jetable, ligne et fichier relevés sur ce poste. */
async function slideDeck(ctx: ModuleContext, id: string): Promise<MeetingsApi['meetings.slideDeck']['result']> {
  const session = ctx.requireSession();
  const row = session.db.get<{ id: string; file_name: string; relative_path: string }>('SELECT id, file_name, relative_path FROM meeting_attachments WHERE id = ?', id);
  if (!row) throw new PosError('NOT_FOUND', 'Pièce jointe introuvable.', { id });
  const root = resolve(session.info.directory);
  const path = resolve(root, ...row.relative_path.split('/'));
  // Ligne répliquée : un chemin qui sortirait du dossier de l'espace n'est jamais lu.
  if (!path.startsWith(root + sep)) throw new PosError('VALIDATION', `Le chemin de « ${row.file_name} » sort du dossier de l’espace ; rien n’a été lu.`, { id });
  const st = lstatSync(path, { throwIfNoEntry: false });
  if (!st || !st.isFile() || st.isSymbolicLink()) throw new PosError('NOT_FOUND', `Le fichier de « ${row.file_name} » n’est pas disponible sur ce poste ; rétablissez la pièce jointe d’abord.`, { id });
  const out = await deriveSlideDeckPdf(session.service('documents.previews', () => new PreviewStore()), { path, fileName: row.file_name, key: row.id });
  return { attachmentId: row.id, ...out };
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
    'meetings.generateMinutes': (p) => m().generateMinutes(p.meetingId),
    'meetings.saveMinutesDraft': (p) => m().saveMinutesDraft(p),
    'meetings.publishMinutes': (p) => m().publishMinutes(p.meetingId, p.reason),
    'meetings.exportMinutes': (p) => exportMinutes(ctx, p),
    'meetings.slideDeck': (p) => slideDeck(ctx, p.id),
    // R-48 (lot L4.1, lecture des copies en L4.5) : réunions invitées remises à ce poste (`sync_copy_documents`).
    'meetings.listInvited': (p) => m().listInvited(p),
    'meetings.getGuestCopy': (p) => m().getGuestCopy(p.meetingId),
  };
}

/** Chemin d'une ligne vers son projet par la réunion (objet du noyau, `items.project_id`). */
const viaMeeting = (column: string): ProjectPath => ({ column, via: [{ table: 'items', key: 'id', column: 'project_id' }] });

export const meetingsModule: BackendModule = {
  id: 'meetings',
  validateMethodBlock: (block) => validateMeetingsConfig(block).issues,
  migrations: meetingsMigrations,
  createHandlers: createMeetingsHandlers,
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
  resolveAccessTarget: resolveMeetingsAccessTarget,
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
    managedFiles: [{ table: 'meeting_attachments', pathColumn: 'relative_path', sha256Column: 'sha256', sizeColumn: 'size', projectColumn: 'project_id' }],
    // Réparation propre au poste (REP-20261009-2130) : aucune ligne modifiée ni événement — déclarée pour
    // qu'une écriture future dans ce gestionnaire ne soit jamais captée ni transportée.
    uncapturedMethods: ['meetings.restoreAttachmentFile', 'meetings.setMinutesMode', 'meetings.setSpokenMark'],
    // C1 : choix du compte rendu et repères de point, propres au poste (le texte parlé reste sur le poste).
    stationTables: ['meeting_minutes_choice', 'meeting_spoken_marks'],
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
  meetingGuests: meetingGuestPorts,
};
