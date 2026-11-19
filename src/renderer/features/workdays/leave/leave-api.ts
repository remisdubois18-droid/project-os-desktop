/**
 * Appels de l'écran des demandes d'absence — chantier BAO-27 (D-259). Tous **épinglés au compte lu** (`callFor`, D-116) : un appel préparé sous un
 * compte et arrivé après un changement de compte est refusé par le noyau. Aucune lecture « pour voir » : les quatre méthodes `workcal.leave*`
 * sont toujours permises à un compte, et c'est le serveur qui ne rend que ses demandes et celles qu'il peut valider.
 *
 * L'inscription de l'absence validée est un **second temps**, par l'écrivain d'aujourd'hui : l'état est relu juste avant (`workcal.get`), l'absence
 * y est ajoutée, puis l'ordinaire `workcal.setPerson` écrit la liste entière. La décision, elle, n'écrit jamais aucun jour.
 */
import type { WorkcalLeave, WorkcalLeaves, WorkcalPart } from '../../../../core/contracts/api/workcal';
import { leaveRecordBlocked, recordParamsWithLeave } from '../../../../core/domain/leave';
import { accountOfStatus, ApiError, call, callFor, type AccountPin } from '../../../api/client';

export const NAME_LINE_PROBLEM =
  'Des jours de travail ont été saisis au nom de cette personne avant son compte : inscrire l’absence ici les masquerait. L’absence n’a pas été inscrite ; la demande reste « validée, à inscrire ». Si vous n’êtes pas Administrateur, demandez à un Administrateur de reporter d’abord ces jours sur le compte de la personne, dans « Mes jours de travail » ; l’absence pourra ensuite être inscrite.';

export interface LeaveView {
  /** Compte sous lequel la lecture a été faite ; les gestes partent sous ce même compte. */
  account: AccountPin;
  /** `null` : espace individuel, ou aucun compte choisi sur ce poste : ni demande ni validation, rien n'est montré ni appelé. */
  leaves: WorkcalLeaves | null;
}

export async function loadLeaves(): Promise<LeaveView> {
  const status = await call('access.status');
  const account = accountOfStatus(status);
  if (typeof account !== 'string') return { account, leaves: null };
  return { account, leaves: await callFor(account, 'workcal.leaves') };
}

export const askLeave = (view: LeaveView, span: { from: string; to: string; part: WorkcalPart }): Promise<WorkcalLeaves> => callFor(view.account, 'workcal.leaveRequest', span);
export const withdrawLeave = (view: LeaveView, r: Pick<WorkcalLeave, 'id' | 'rev'>): Promise<WorkcalLeaves> => callFor(view.account, 'workcal.leaveWithdraw', { id: r.id, rev: r.rev });
export const decideLeave = (view: LeaveView, r: Pick<WorkcalLeave, 'id' | 'rev'>, decision: 'approve' | 'refuse'): Promise<WorkcalLeaves> =>
  callFor(view.account, 'workcal.leaveDecide', { id: r.id, rev: r.rev, decision });

/**
 * Inscrit l'absence validée dans les jours de la personne : relit l'état, ajoute l'absence à ce qui est déjà saisi, écrit par `workcal.setPerson`.
 * Le serveur refuse tout compte qui n'est ni la personne ni l'Administrateur (inchangé) ; puis les demandes sont relues (« inscrite » se calcule).
 */
export async function recordLeave(view: LeaveView, r: Pick<WorkcalLeave, 'account' | 'accountName' | 'from' | 'to' | 'part' | 'nameLine'>): Promise<WorkcalLeaves> {
  const state = await callFor(view.account, 'workcal.get');
  const person = state.people.find((p) => p.account === r.account) ?? null;
  // Des jours saisis par le nom de la personne seraient masqués par la ligne de son compte : ne rien inscrire d'office, le dire. Un compte non
  // administrateur ne lit pas cette ligne (`workcal.get` ne lui rend que la sienne) : c'est le service qui dit qu'elle existe (`nameLine`).
  if (leaveRecordBlocked(r, state.people)) throw new ApiError('VALIDATION', NAME_LINE_PROBLEM);
  await callFor(view.account, 'workcal.setPerson', recordParamsWithLeave(r.account, person, { from: r.from, to: r.to, part: r.part }));
  return callFor(view.account, 'workcal.leaves');
}
