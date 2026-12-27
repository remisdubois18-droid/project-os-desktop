/**
 * Clore un sprint (D-710 ; UC-16), sans React : terminer le sprint et reporter ce qui n'est pas fini, dans un seul lot, en entier ou pas du tout.
 * « Annuler » remet les éléments, puis le statut du sprint, puis retire le sprint créé s'il est resté vide.
 */
import type { AgileConfig } from '../../../core/agile/config';
import { carrierOf, sprintOf, unfinishedIn } from '../../../core/agile/plan';
import type { FieldValues, Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { stateCategory } from '../../../core/domain/method-model';
import type { Atomic, CallFn } from '../../api/atomic';
import { CHANGED_SINCE, changeStatus, changeValues, undoGesture, type Skipped, type StatusAnswers, type TaskPatch, type TaskUndo } from '../projects/tasks/task-gestures';

/** Où vont les éléments non finis. */
export type Destination = { kind: 'backlog' } | { kind: 'sprint'; id: string } | { kind: 'new'; title: string; fields: FieldValues };

export interface CloseRequest {
  projectId: string;
  sprintId: string;
  /** Éléments non finis que la fenêtre montrait : s'ils ont changé entre-temps, rien n'est écrit. */
  shownIds: readonly string[];
  /** Statut terminé à atteindre ; `null` : reporter seulement (sprint déjà terminé, ou qui ne peut pas l'être encore). */
  to: string | null;
  answers?: StatusAnswers | undefined;
  destination: Destination;
}

export interface CloseDone {
  sprint: Item;
  moved: Item[];
  created: Item | null;
  /** Gestes à défaire, dans l'ordre où ils ont été faits. */
  undo: { sprintRef: string; steps: TaskUndo[]; created: { id: string; ref: string; rev: number } | null };
}

/** Range un élément dans ce sprint (`null` : au carnet). `from` : où la personne le voyait ; s'il a bougé depuis, rien n'est écrit. */
export const moveToSprint =
  (config: AgileConfig, to: string | null, from: string | null) =>
  (item: Item): TaskPatch | { why: string } => {
    const key = carrierOf(config, item)?.sprintField;
    if (key === undefined) return { why: 'ne se range pas dans un sprint' };
    return sprintOf(config, item) === from ? { fields: { [key]: to } } : { why: CHANGED_SINCE };
  };

const refuse = (message: string): never => {
  throw Object.assign(new Error(message), { code: 'CONFLICT' });
};
export const SPRINT_CHANGED = 'Ce sprint vient de changer. Relisez la liste, puis recommencez';

export async function closeSprint(atomic: Atomic<CallFn>, def: MethodDefinition, config: AgileConfig, r: CloseRequest): Promise<CloseDone> {
  return atomic(async (call) => {
    const inLot: Atomic<CallFn> = (fn) => fn(call);
    const items = await call('items.list', { projectId: r.projectId });
    const open = unfinishedIn(def, config, items, r.sprintId);
    if (open.length !== r.shownIds.length || open.some((i) => !r.shownIds.includes(i.id))) refuse(SPRINT_CHANGED);
    const steps: TaskUndo[] = [];
    // Le sprint d'abord : l'historique dit ainsi que les éléments sont partis à sa clôture (`carriedOver`).
    if (r.to !== null) {
      const { to } = r;
      const done = await changeStatus(inLot, def, [await call('items.get', { id: r.sprintId })], () => to, r.answers ?? {});
      if ('waiting' in done) return refuse('Ce statut demande un motif');
      if (done.changed.length === 0) refuse(done.skipped[0]?.why ?? 'Le statut du sprint n’a pas changé');
      if (done.undo) steps.push(done.undo);
    }
    let created: Item | null = null;
    let target: string | null = null;
    if (open.length > 0 && r.destination.kind === 'new') {
      created = await call('items.create', { projectId: r.projectId, typeKey: config.sprintType, title: r.destination.title, fields: r.destination.fields });
      target = created.id;
    } else if (r.destination.kind === 'sprint') {
      const { id } = r.destination;
      const sprint = items.find((i) => i.id === id);
      const category = sprint && stateCategory(def, sprint.typeKey, sprint.state);
      if (open.length > 0 && (!sprint || category === 'done' || category === 'cancelled')) refuse('Le sprint choisi n’est plus ouvert');
      target = id;
    }
    const moves = open.length > 0 ? await changeValues(inLot, open, moveToSprint(config, target, r.sprintId), def) : { changed: [], skipped: [], undo: null };
    // Tout ou rien : un seul élément qui ne peut pas partir, et le sprint ne se clôt pas en le laissant derrière lui.
    const stuck = moves.skipped[0];
    if (stuck) refuse(`${stuck.ref} ne peut pas être reporté : ${stuck.why}`);
    if (r.to === null && moves.changed.length === 0) refuse('Aucun élément à reporter');
    if (moves.undo) steps.push(moves.undo);
    const sprint = await call('items.get', { id: r.sprintId });
    return { sprint, moved: moves.changed, created, undo: { sprintRef: sprint.ref, steps, created: created && { id: created.id, ref: created.ref, rev: created.rev } } };
  });
}

export async function undoClose(atomic: Atomic<CallFn>, config: AgileConfig, projectId: string, undo: CloseDone['undo']): Promise<{ restored: number; restoredIds: string[]; skipped: Skipped[] }> {
  return atomic(async (call) => {
    const out = { restored: 0, restoredIds: [] as string[], skipped: [] as Skipped[] };
    for (const step of [...undo.steps].reverse()) {
      const r = await undoGesture((fn) => fn(call), step);
      out.restored += r.restored;
      out.restoredIds.push(...r.restoredIds);
      out.skipped.push(...r.skipped);
      // Des éléments remis dans un sprint resté terminé n'annuleraient rien : tout reste alors comme après la clôture.
      if (r.skipped.some((s) => s.ref === undo.sprintRef)) refuse('Le sprint a changé depuis sa clôture');
    }
    if (undo.created) {
      const { id, ref, rev } = undo.created;
      const items = await call('items.list', { projectId });
      const sprint = items.find((i) => i.id === id);
      const used = items.some((i) => sprintOf(config, i) === id);
      // Un sprint où quelque chose est resté, ou modifié depuis, est gardé.
      if (sprint && (used || sprint.rev !== rev)) out.skipped.push({ ref, why: used ? 'garde des éléments' : CHANGED_SINCE });
      else if (sprint) await call('items.delete', { id, rev });
    }
    return out;
  });
}
