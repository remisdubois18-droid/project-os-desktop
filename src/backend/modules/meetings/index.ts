/**
 * Module backend « meetings » — responsable : Chantier C — Réunions et décisions (UC-29 à UC-35), maintenu par la
 * coordination depuis la clôture du chantier.
 * Migrations : identifiants `meetings.NNNN_nom`. Méthodes d'API : `meetings.*` (contrat : src/core/contracts/api/meetings.ts).
 */
import type { MeetingsApi } from '../../../core/contracts/api';
import { validateMeetingsConfig } from '../../../core/meetings/config';
import { exampleMeetingsConfig } from '../../../core/meetings/examples';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { resolveMeetingsAccessTarget } from './access';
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
  };
}

export const meetingsModule: BackendModule = {
  id: 'meetings',
  validateMethodBlock: (block) => validateMeetingsConfig(block).issues,
  migrations: meetingsMigrations,
  createHandlers: createMeetingsHandlers,
  resolveAccessTarget: resolveMeetingsAccessTarget,
};
