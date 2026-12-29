/** Inscrire des personnes et noter les présences (D-802) : chaque geste forme un seul lot, l'appelant passe l'appel de ce lot. */
import type { ApiParams, ApiResult } from '../contracts/api';
import type { Item } from '../contracts/entities';
import { PosError } from '../contracts/errors';
import type { MethodDefinition } from '../contracts/method';
import { deliverableMove } from '../deliverables/follow-up';
import { findWorkflow } from '../domain/method-model';
import type { TrainingConfig } from './config';
import { registrationFields, registrationTitle, type RegistrationPlan } from './compute';

export type TrainingCall = <M extends 'items.create' | 'items.update' | 'items.transition'>(method: M, params: ApiParams<M>) => Promise<ApiResult<M>>;

const revOf = (items: readonly Item[], id: string): Item => {
  const item = items.find((i) => i.id === id);
  if (!item) throw new PosError('NOT_FOUND', 'Une inscription n’existe plus : rouvrez la rubrique.');
  return item;
};

export async function enroll(call: TrainingCall, config: TrainingConfig, items: readonly Item[], plan: RegistrationPlan, course: { id: string; title: string }, sessionId: string | null, projectId: string): Promise<{ registered: number; waiting: number }> {
  const rc = config.registrations;
  for (const p of plan.place) {
    const item = revOf(items, p.registrationId);
    const email = plan.emails?.get(p.person);
    // Une convocation déjà partie disait une autre session.
    await call('items.update', { id: item.id, rev: item.rev, fields: { [rc.sessionField]: sessionId, ...(email && rc.emailField ? { [rc.emailField]: email } : {}), ...(rc.calledField && item.fields[rc.calledField] ? { [rc.calledField]: null } : {}) } });
  }
  for (const p of plan.create) {
    await call('items.create', { projectId, typeKey: rc.typeKey, title: registrationTitle(course.title), fields: registrationFields(config, course.id, p.placed ? sessionId : null, p.person, plan.emails?.get(p.person)) });
  }
  const placed = plan.create.filter((p) => p.placed).length;
  return { registered: plan.place.length + placed, waiting: plan.create.length - placed };
}

/** Ce que la feuille peut noter d'un clic. Le reste (commentaire, condition, passage réservé, passage non prévu) se fait dans la fiche. */
export function presenceAllowed(def: MethodDefinition, config: TrainingConfig, item: Item, mark: Presence, date: string): boolean {
  const rc = config.registrations;
  const to = targetState(config)[mark];
  if (item.state === to) return true;
  const fields = rc.trainedOnField ? { ...item.fields, [rc.trainedOnField]: mark === 'present' ? date : null } : item.fields;
  if (deliverableMove(def, { ...item, fields }, to) !== 'direct') return false;
  return !findWorkflow(def, item.typeKey)?.transitions?.some((t) => t.to === to && (t.roles?.length || t.otherPerson));
}

export type Presence = 'present' | 'absent' | 'unknown';

const targetState = ({ registrations: rc }: TrainingConfig): Record<Presence, string> => ({ present: rc.trainedState, absent: rc.absentState, unknown: rc.registeredState });

/** Feuille de présence : seules les lignes changées sont écrites. `date` : jour noté pour les personnes présentes. */
export async function recordAttendance(call: TrainingCall, config: TrainingConfig, items: readonly Item[], marks: ReadonlyMap<string, Presence>, date: string): Promise<{ present: number; absent: number }> {
  const rc = config.registrations;
  const target = targetState(config);
  for (const [id, mark] of marks) {
    let item = revOf(items, id);
    const day = rc.trainedOnField;
    const wanted = mark === 'present' ? date : null;
    if (day && (item.fields[day] ?? null) !== wanted) item = await call('items.update', { id, rev: item.rev, fields: { [day]: wanted } });
    if (item.state !== target[mark]) await call('items.transition', { id, rev: item.rev, to: target[mark] });
  }
  const n = (m: Presence) => [...marks.values()].filter((x) => x === m).length;
  return { present: n('present'), absent: n('absent') };
}
