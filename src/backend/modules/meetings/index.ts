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
import { MeetingService } from './service';

function createMeetingsHandlers(ctx: ModuleContext): Handlers<keyof MeetingsApi & string> {
  const m = () => ctx.requireSession().service('meetings', (s) => new MeetingService(s));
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
    'meetings.addAttachment': (p) => m().addAttachment(p.meetingId, p.sourcePath),
    'meetings.removeAttachment': (p) => m().removeAttachment(p.id),
    'meetings.checkProposal': (p) => m().checkProposal(p),
    'meetings.createProposal': (p) => m().createProposal(p),
    'meetings.acceptProposal': (p) => m().acceptProposal(p),
    'meetings.rejectProposal': (p) => m().rejectProposal(p.id, p.reason),
    'meetings.generateMinutes': (p) => m().generateMinutes(p.meetingId),
    'meetings.saveMinutesDraft': (p) => m().saveMinutesDraft(p),
    'meetings.publishMinutes': (p) => m().publishMinutes(p.meetingId, p.reason),
    // R-48 (lot L4.1) : méthodes branchées ; les copies remises viendront en L4.4+ et leur lecture en L4.8 —
    // jusqu'au lot L4.8 elles rendent une réponse propre (refus lisible), jamais une liste ni un document faux.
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
  resolveAccessTarget: resolveMeetingsAccessTarget,
  /**
   * Portées (R-48, lot L0) : toutes de portée projet, par la réunion (objet du noyau). Déclarer une portée n'active pas
   * la capture : le module ne déclare pas encore sa réplication (lot L4.4, avec la vérification du rejeu de ses
   * écritures — la déclaration `managedFiles` de `meeting_attachments` viendra avec : colonnes `relative_path`,
   * `sha256`, `size` déjà en place depuis `meetings.0001`, aucune colonne nouvelle n'était nécessaire en L4.1).
   */
  tableScopes: {
    meeting_details: { kind: 'project', project: { column: 'project_id' } },
    meeting_agenda: { kind: 'project', project: viaMeeting('meeting_id') },
    meeting_participants: { kind: 'project', project: viaMeeting('meeting_id') },
    meeting_attachments: { kind: 'project', project: viaMeeting('meeting_id') },
    meeting_proposals: { kind: 'project', project: viaMeeting('meeting_id') },
    meeting_minutes_drafts: { kind: 'project', project: viaMeeting('meeting_id') },
    meeting_minutes: { kind: 'project', project: viaMeeting('meeting_id') },
  },
  /** Port des invités (R-48, lot L4.3) : lu par le contrôle d'accès (`projectReach` « invité », permission dérivée). */
  meetingGuests: meetingGuestPorts,
};
