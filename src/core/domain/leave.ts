/**
 * Demande d'absence et sa validation — chantier BAO-27 (D-259, « Sans motif, sur un poste »). Règles **pures** : bornes de la demande, états,
 * qui peut décider, et le lien avec l'absence inscrite. Aucun motif, sous aucune forme (D-136 Q2 et Q6 gardées) : une demande n'est que des
 * dates et une partie de journée. Aucune lecture de l'horloge, aucun délai : rien ici ne valide une demande à la place d'une personne.
 *
 * Une demande ne compte dans aucun calcul : seule l'absence **inscrite** par `workcal.setPerson` (l'écrivain d'aujourd'hui, inchangé) compte.
 * « Inscrite » se calcule en relisant les jours non travaillés de la personne (`leaveRecorded`), jamais par une marque à part.
 */
import type { WorkcalPart, WorkcalPerson, WorkcalRhythmPeriod, WorkcalSpan } from '../contracts/api/workcal';
import { isIsoDate } from './dates';
import { sameName } from './workcal-resolve';

/** États gardés d'une demande. Rien n'est supprimé (D-64) : une demande retirée ou refusée reste, marquée par son état. */
export const LEAVE_STATUSES = ['pending', 'approved', 'refused', 'withdrawn'] as const;
export type LeaveStatus = (typeof LEAVE_STATUSES)[number];

/** Parties de journée d'une demande : journée, matin, après-midi (celles des jours de travail). */
export const LEAVE_PARTS = ['day', 'am', 'pm'] as const satisfies readonly WorkcalPart[];

/** Demandes en attente au plus par compte : borne technique (rien de métier). */
export const LEAVE_PENDING_MAX = 100;

/**
 * Demandes **décidées ou retirées** rendues au plus par lecture, les plus récentes d'abord : borne technique (rien de métier). Les demandes en
 * attente ne passent jamais par cette borne : elles sont lues à part, d'abord (`LEAVE_PENDING_LIST_MAX`), pour qu'aucune ne soit cachée par des
 * demandes décidées plus récentes.
 */
export const LEAVE_LIST_MAX = 500;

/** Demandes en attente rendues au plus par lecture (toutes personnes lues confondues), les plus récentes d'abord : borne technique à part. */
export const LEAVE_PENDING_LIST_MAX = 1000;

/** Gestes possibles : la personne retire ; qui valide accepte ou refuse. */
export type LeaveAction = 'withdraw' | 'approve' | 'refuse';

/** Ce que la personne lit de sa demande : `to-record` = « validée, à inscrire » ; `recorded` = « validée et inscrite ». */
export type LeaveStage = 'pending' | 'to-record' | 'recorded' | 'refused' | 'withdrawn';

const validDay = (d: string): boolean => {
  if (!isIsoDate(d) || d < '2000-01-01' || d > '2999-12-31') return false;
  const t = new Date(`${d}T00:00:00.000Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
};

/** Phrase du refus d'une demande impossible (dates hors de 2000 à 2999, intervalle à l'envers), sinon `null`. Mêmes bornes que les jours de travail. */
export function leaveSpanProblem(span: { from: string; to: string; part: string }): string | null {
  if (!validDay(span.from) || !validDay(span.to)) return 'Indiquez des dates réelles, entre 2000 et 2999.';
  if (span.to < span.from) return 'La fin de l’absence ne peut pas précéder son début.';
  if (!(LEAVE_PARTS as readonly string[]).includes(span.part)) return 'Indiquez la journée, le matin ou l’après-midi.';
  return null;
}

/**
 * Ce compte peut-il valider ou refuser la demande de `requester` ? Un Administrateur, ou le responsable (N+1) **direct** du compte ; jamais la
 * personne elle-même (Administrateur compris). Le responsable et le droit d'administrer sont lus à chaque appel par le service, jamais gardés
 * dans la demande.
 */
export function mayDecideLeave(i: { actor: string; requester: string; admin: boolean; managerOfRequester: string | null }): boolean {
  if (i.actor === i.requester) return false;
  return i.admin || (i.managerOfRequester !== null && i.managerOfRequester === i.actor);
}

/** État suivant d'une demande pour un geste, ou la phrase du refus : seule une demande en attente se retire ou se décide, une seule fois. */
export function leaveTransition(status: LeaveStatus, action: LeaveAction): { next: LeaveStatus } | { problem: string } {
  if (status !== 'pending') {
    const done: Record<Exclude<LeaveStatus, 'pending'>, string> = {
      approved: 'Cette demande est déjà validée.',
      refused: 'Cette demande est déjà refusée.',
      withdrawn: 'Cette demande a été retirée par la personne : elle ne se décide plus.',
    };
    return { problem: done[status] };
  }
  return { next: action === 'withdraw' ? 'withdrawn' : action === 'approve' ? 'approved' : 'refused' };
}

/** L'absence demandée est-elle inscrite ? Vrai quand un jour non travaillé **actif** de la personne a les mêmes dates et la même partie de journée. */
export function leaveRecorded(span: WorkcalSpan, off: readonly WorkcalSpan[]): boolean {
  return off.some((o) => o.from === span.from && o.to === span.to && o.part === span.part);
}

export function leaveStage(status: LeaveStatus, recorded: boolean): LeaveStage {
  if (status === 'approved') return recorded ? 'recorded' : 'to-record';
  return status;
}

/** Paramètres de `workcal.setPerson` (valeurs absolues) pour inscrire l'absence validée. */
export interface LeaveRecordParams {
  account: string;
  name: null;
  rhythms: WorkcalRhythmPeriod[];
  off: WorkcalSpan[];
  worked: WorkcalSpan[];
}

/**
 * Jours de la personne **tels qu'ils viennent d'être relus**, plus l'absence validée : `workcal.setPerson` écrit la liste entière, donc rien de
 * ce qui a été saisi entre-temps n'est retiré. `person` : la ligne de ce compte dans l'état relu (`null` si elle n'a encore aucun jour).
 * L'absence déjà présente n'est pas ajoutée deux fois.
 */
export function recordParamsWithLeave(account: string, person: Pick<WorkcalPerson, 'rhythms' | 'off' | 'worked'> | null, span: WorkcalSpan): LeaveRecordParams {
  const off = (person?.off ?? []).map((o) => ({ from: o.from, to: o.to, part: o.part }));
  if (!leaveRecorded(span, off)) off.push({ from: span.from, to: span.to, part: span.part });
  return {
    account,
    name: null,
    rhythms: (person?.rhythms ?? []).map((r) => ({ from: r.from, rhythm: r.rhythm })),
    off,
    worked: (person?.worked ?? []).map((w) => ({ from: w.from, to: w.to, part: w.part })),
  };
}

/**
 * Des jours ont-ils été saisis **par le nom** de cette personne, avant que son compte ait une ligne ? Inscrire l'absence créerait alors la ligne
 * du compte, qui prend le pas sur la ligne par nom : son rythme et ses absences ne compteraient plus, bien au-delà de l'absence validée.
 * Dans ce cas l'écran n'inscrit pas d'office : il le dit, et l'Administrateur règle d'abord les jours de la personne.
 */
export function leaveRecordHidesNameLine(account: string, accountName: string, people: readonly Pick<WorkcalPerson, 'name' | 'account'>[]): boolean {
  if (people.some((p) => p.account === account)) return false;
  return people.some((p) => p.account === null && sameName(p.name, accountName));
}

/**
 * L'inscription de l'absence validée doit-elle être refusée par l'écran ? Oui dès que des jours sont saisis par le nom de la personne sans ligne
 * de son compte. Deux sources, la plus stricte gagne : ce que le **service** en dit (`nameLine` : il lit toutes les lignes, et ne rend que le oui
 * ou non), et ce que le compte lit lui-même (`people`). Un compte non administrateur ne lit que la ligne de son compte : sans le signal du
 * service, il ne verrait rien et masquerait la ligne saisie par l'Administrateur.
 */
export function leaveRecordBlocked(r: { account: string; accountName: string; nameLine: boolean }, people: readonly Pick<WorkcalPerson, 'name' | 'account'>[]): boolean {
  return r.nameLine || leaveRecordHidesNameLine(r.account, r.accountName, people);
}
