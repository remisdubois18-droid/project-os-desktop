/**
 * Libellés et logique pure de l'écran « Demander une absence et la faire valider » — chantier BAO-27 (D-259, « Sans motif, sur un poste »).
 * Aucun motif n'est demandé ni montré ; un refus est sans texte. Aucun appel, aucune lecture de l'horloge.
 */
import type { WorkcalLeave, WorkcalLeaves, WorkcalPart } from '../../../../core/contracts/api/workcal';
import { toIsoDate } from '../../../../core/domain/dates';
import { leaveSpanProblem, leaveStage, type LeaveStage } from '../../../../core/domain/leave';
import { frDate, spanText } from '../people-workdays-messages';

export const LEAVE_TITLE = 'Demander une absence et la faire valider';
export const LEAVE_OPTIONAL_NOTE =
  'La validation est une aide ; elle n’est pas exigée. Vous pouvez toujours écrire vos jours non travaillés directement, ci-dessus, sans rien demander.';
export const LEAVE_STATION_NOTE =
  'Cette demande reste sur ce poste : elle n’est pas envoyée aux autres postes par la synchronisation, et la personne qui valide doit ouvrir son compte sur ce poste. Seule la sauvegarde complète de ce poste la contient (dates et états, sans motif). Seule l’absence validée, une fois inscrite dans vos jours, est copiée comme toute autre absence.';
export const LEAVE_NO_REASON_NOTE = 'Aucun motif n’est demandé ni gardé : seulement les dates et la partie de journée. Un refus est donné sans commentaire.';
export const LEAVE_WHO_NOTE =
  'Une demande est validée ou refusée par un Administrateur ou par votre responsable (N+1), jamais par vous-même, et jamais automatiquement. Tant qu’une absence validée n’est pas inscrite dans les jours de la personne, elle ne compte dans aucun calcul.';
export const LEAVE_NOBODY_NOTE =
  'Vous êtes Administrateur et n’avez pas de responsable (N+1) : si aucun autre compte n’est Administrateur, personne ne peut valider votre demande. Écrivez alors vos jours directement, ci-dessus.';

export const NEW_REQUEST_TITLE = 'Nouvelle demande';
export const FROM_LABEL = 'Demande d’absence : premier jour';
export const TO_LABEL = 'Demande d’absence : dernier jour';
export const PART_LABEL = 'Demande d’absence : partie de journée';
export const ASK_BUTTON = 'Demander';
export const MINE_TITLE = 'Mes demandes';
export const NO_MINE = 'Aucune demande.';
export const TO_DECIDE_TITLE = 'Demandes à valider';
export const WITHDRAW_BUTTON = 'Retirer la demande';
export const APPROVE_BUTTON = 'Valider';
export const REFUSE_BUTTON = 'Refuser';
export const RECORD_MINE_BUTTON = 'Inscrire dans mes jours';
export const RECORD_OTHER_BUTTON = 'Inscrire dans ses jours';

export const ASKED_MESSAGE = 'Demande enregistrée sur ce poste. Elle ne change aucun calcul tant qu’elle n’est pas validée et inscrite.';
export const WITHDRAWN_MESSAGE = 'Demande retirée. Elle reste gardée, marquée « retirée ».';
export const REFUSED_MESSAGE = 'Demande refusée.';
export const APPROVED_RECORDED_MESSAGE = 'Demande validée et absence inscrite dans les jours de la personne.';
export const APPROVED_TO_RECORD_MESSAGE = 'Demande validée. La personne inscrit maintenant l’absence dans ses jours : vous ne pouvez pas écrire ses jours à sa place.';
export const APPROVED_NOT_RECORDED_MESSAGE = 'Demande validée, mais l’absence n’a pas été inscrite : elle reste « à inscrire ».';
export const RECORDED_MESSAGE = 'Absence inscrite dans les jours.';

export const PART_OPTIONS: readonly { value: WorkcalPart; label: string }[] = [
  { value: 'day', label: 'Journée entière' },
  { value: 'am', label: 'Matin' },
  { value: 'pm', label: 'Après-midi' },
];

export interface LeaveDraft {
  from: string;
  to: string;
  part: WorkcalPart;
}
export const emptyLeaveDraft = (): LeaveDraft => ({ from: '', to: '', part: 'day' });

/** Dates de la demande : un dernier jour laissé vide vaut le premier (une seule journée). */
export function spanOfDraft(d: LeaveDraft): { from: string; to: string; part: WorkcalPart } {
  return { from: d.from, to: d.to || d.from, part: d.part };
}

/** Phrase du refus avant tout appel, ou `null` ; mêmes bornes que le serveur (qui rejuge). */
export function leaveDraftProblem(d: LeaveDraft): string | null {
  if (!d.from) return 'Indiquez le premier jour de l’absence.';
  return leaveSpanProblem(spanOfDraft(d));
}

/** Jour local d'un horodatage (« le 20 novembre 2026 »). */
const dayOf = (timestamp: string | null): string => {
  if (!timestamp) return '';
  const d = new Date(timestamp);
  return Number.isNaN(d.getTime()) ? '' : ` le ${frDate(toIsoDate(d))}`;
};
const by = (r: WorkcalLeave): string => `${r.decidedByName ? ` par ${r.decidedByName}` : ''}${dayOf(r.decidedAt)}`;

export const stageOf = (r: WorkcalLeave): LeaveStage => leaveStage(r.status, r.recorded);

/** État d'une demande, en clair : jamais un motif, jamais un commentaire. */
export function stageText(r: WorkcalLeave): string {
  switch (stageOf(r)) {
    case 'pending':
      return 'en attente de validation';
    case 'to-record':
      return `validée${by(r)} — à inscrire dans ${r.mine ? 'mes' : 'ses'} jours (elle ne compte pas encore)`;
    case 'recorded':
      return `validée${by(r)} et inscrite`;
    case 'refused':
      return `refusée${by(r)}`;
    case 'withdrawn':
      return 'retirée';
  }
}

/** « du 10 mars 2031 au 14 mars 2031 : en attente de validation » ; pour qui valide, le nom de la personne d'abord. */
export function requestText(r: WorkcalLeave): string {
  const dates = spanText({ from: r.from, to: r.to, part: r.part });
  return `${r.mine ? '' : `${r.accountName} — `}${dates} : ${stageText(r)}`;
}

export interface LeaveActions {
  withdraw: boolean;
  decide: boolean;
  record: boolean;
}

/**
 * Gestes offerts au compte qui lit (le serveur rejuge chacun) : la personne retire tant que rien n'est décidé ; qui valide décide une demande
 * en attente ; l'absence validée et pas encore inscrite est inscrite par la personne elle-même, ou par l'Administrateur (lui seul écrit les
 * jours d'autrui : un responsable non administrateur n'a pas ce bouton).
 */
export function actionsOf(r: WorkcalLeave, leaves: Pick<WorkcalLeaves, 'admin'>): LeaveActions {
  const stage = stageOf(r);
  return { withdraw: r.mine && stage === 'pending', decide: r.canDecide, record: stage === 'to-record' && (r.mine || leaves.admin) };
}

export const mineOf = (leaves: WorkcalLeaves): WorkcalLeave[] => leaves.requests.filter((r) => r.mine);
export const othersOf = (leaves: WorkcalLeaves): WorkcalLeave[] => leaves.requests.filter((r) => !r.mine);
export const pendingCount = (list: readonly WorkcalLeave[]): number => list.filter((r) => r.status === 'pending').length;
export function pendingText(n: number): string {
  return n === 0 ? 'Aucune demande en attente.' : n === 1 ? '1 demande en attente.' : `${n} demandes en attente.`;
}
