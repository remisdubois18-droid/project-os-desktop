/**
 * Gestes sur les lignes d'un déploiement (D-780), sans React : noter une étape, changer de vague, signaler ou lever un blocage, terminer une
 * vague. Un geste s'écrit dans un seul lot. Une ligne qui ne peut pas changer est laissée de côté, avec sa raison ; « Annuler » défait tout.
 */
import type { FieldValues, Item, TransitionOption } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { isEmpty } from '../../../core/domain/empty';
import { findState, findType, findWorkflow } from '../../../core/domain/method-model';
import { searchFold } from '../../../core/domain/search-text';
import { rolloutRow, skippedSteps } from '../../../core/rollout/compute';
import type { RolloutGrid } from '../../../core/rollout/config';
import type { Atomic, CallFn } from '../../api/atomic';
import { changeStatus, changeValues, doneTarget, undoGesture, type Skipped, type TaskPatch, type TaskUndo } from '../projects/tasks/task-gestures';

export type StepChange = { kind: 'done'; date: string } | { kind: 'undone' } | { kind: 'planned'; date: string | null } | { kind: 'skipped' } | { kind: 'needed' };

export interface RolloutResult {
  changed: Item[];
  skipped: Skipped[];
  /** Lignes dont le statut aurait dû suivre, et pourquoi il est resté. */
  kept: Skipped[];
  /** Lignes dont le statut a changé avec le geste. */
  moved: Item[];
  /** Gestes à défaire, dans l'ordre où ils ont été faits. */
  undo: TaskUndo[];
}

const inLot =
  (call: CallFn): Atomic<CallFn> =>
  (fn) =>
    fn(call);

/** Ce qu'il faut écrire dans une ligne pour ce geste sur cette étape. */
export function stepPatch(grid: RolloutGrid, item: Item, stepKey: string, change: StepChange): TaskPatch | { why: string } {
  const step = grid.steps.find((s) => s.key === stepKey);
  if (!step) return { why: 'cette étape n’existe plus' };
  const skipped = skippedSteps(grid, item);
  const without = (): FieldValues => (grid.skippedField !== undefined && skipped.includes(stepKey) ? { [grid.skippedField]: skipped.filter((k) => k !== stepKey) } : {});
  switch (change.kind) {
    case 'done':
      return { fields: { [step.doneField]: change.date, ...without() } };
    case 'undone':
      return { fields: { [step.doneField]: null } };
    case 'planned':
      return { fields: { [step.plannedField]: change.date, ...(change.date === null ? {} : without()) } };
    case 'needed':
      return { fields: without() };
    case 'skipped':
      if (grid.skippedField === undefined) return { why: 'cette grille n’a pas d’étape sans objet' };
      if (!isEmpty(item.fields[step.doneField])) return { why: 'l’étape est déjà faite' };
      return { fields: { [grid.skippedField]: skipped.includes(stepKey) ? skipped : [...skipped, stepKey] } };
  }
}

type Pick = (item: Item, options: readonly TransitionOption[]) => string | { why: string } | null;
const category = (def: MethodDefinition, item: Item, key: string) => findState(findWorkflow(def, item.typeKey), key);

/** Un statut choisi pour la personne : jamais celui qui demande un motif ou une information que la fiche seule sait demander. */
function plain(def: MethodDefinition, item: Item, options: readonly TransitionOption[], to: string | null, given: FieldValues = {}): string | { why: string } | null {
  const option = options.find((o) => o.to === to);
  if (to === null || !option) return to;
  const fields = findType(def, item.typeKey)?.fields ?? [];
  const missing = (option.ask ?? []).filter((a) => a.required && isEmpty(given[a.field] ?? item.fields[a.field])).map((a) => `« ${fields.find((f) => f.key === a.field)?.label ?? a.field} »`);
  if (missing.length > 0) return { why: `ce statut demande ${missing.join(', ')} : changez-le depuis la fiche` };
  return option.commentRequired ? { why: 'ce statut demande un motif : changez-le depuis la fiche' } : to;
}

/** Statut en cours, non bloqué, le premier permis. */
const activeTarget = (def: MethodDefinition, item: Item, options: readonly TransitionOption[]): string | null => {
  const on = options.filter((o) => category(def, item, o.to)?.category === 'active' && !category(def, item, o.to)?.blocked);
  return (on.find((o) => o.allowed) ?? on[0])?.to ?? null;
};

/** Le statut que les étapes appellent ; `null` : il convient déjà. Une ligne bloquée ne se débloque pas toute seule. */
export function followingStatus(def: MethodDefinition, grid: RolloutGrid, today: string): Pick {
  return (item, options) => {
    const row = rolloutRow(def, grid, item, today);
    if (row.cancelled || row.category === 'done') return null;
    if (row.stepsDone) return plain(def, item, options, doneTarget(def, item, options, true));
    return row.started && row.category === 'todo' ? plain(def, item, options, activeTarget(def, item, options)) : null;
  };
}

/** Passe chaque ligne au statut que `pick` choisit, une à une : chacune a ses conditions. */
async function moveEach(call: CallFn, def: MethodDefinition, items: readonly Item[], pick: Pick, answers: FieldValues = {}): Promise<{ changed: Item[]; skipped: Skipped[]; undo: TaskUndo | null }> {
  const changed: Item[] = [];
  const skipped: Skipped[] = [];
  const rows: Extract<TaskUndo, { kind: 'status' }>['rows'] = [];
  for (const item of items) {
    let nothing = false;
    const r = await changeStatus(
      inLot(call),
      def,
      [item],
      (now, options) => {
        const to = pick(now, options);
        nothing = to === null;
        return to;
      },
      { fields: answers },
    );
    if (nothing || 'waiting' in r) continue;
    changed.push(...r.changed);
    skipped.push(...r.skipped);
    if (r.undo?.kind === 'status') rows.push(...r.undo.rows);
  }
  return { changed, skipped, undo: rows.length > 0 ? { kind: 'status', rows } : null };
}

const steps = (...undos: (TaskUndo | null)[]): TaskUndo[] => undos.filter((u): u is TaskUndo => u !== null);

/** Écrit la même chose sur une étape de plusieurs lignes ; `follow` : le statut suit quand les étapes le disent. */
export const noteStep = (atomic: Atomic<CallFn>, def: MethodDefinition, grid: RolloutGrid, items: readonly Item[], stepKey: string, change: StepChange, follow: boolean, today: string): Promise<RolloutResult> =>
  atomic(async (call) => {
    const values = await changeValues(inLot(call), items, (item) => stepPatch(grid, item, stepKey, change), def);
    const moves = follow ? await moveEach(call, def, values.changed, followingStatus(def, grid, today)) : { changed: [], skipped: [], undo: null };
    return { changed: values.changed, skipped: values.skipped, kept: moves.skipped, moved: moves.changed, undo: steps(values.undo, moves.undo) };
  });

export const setWave = (atomic: Atomic<CallFn>, def: MethodDefinition, grid: RolloutGrid, items: readonly Item[], waveId: string | null): Promise<RolloutResult> =>
  atomic(async (call) => {
    const r = await changeValues(inLot(call), items, () => (grid.waveField === undefined ? { why: 'cette grille n’a pas de vagues' } : { fields: { [grid.waveField]: waveId } }), def);
    return { changed: r.changed, skipped: r.skipped, kept: [], moved: [], undo: steps(r.undo) };
  });

const isBlocked = (def: MethodDefinition, item: Item) => findState(findWorkflow(def, item.typeKey), item.state)?.blocked === true;
const isOpen = (def: MethodDefinition, item: Item) => !['done', 'cancelled'].includes(findState(findWorkflow(def, item.typeKey), item.state)?.category ?? '');

/** Signale le même blocage sur plusieurs lignes, avec sa raison ; une ligne déjà bloquée change seulement de raison. */
export const blockRows = (atomic: Atomic<CallFn>, def: MethodDefinition, grid: RolloutGrid, items: readonly Item[], reason: string): Promise<RolloutResult> =>
  atomic(async (call) => {
    const out: RolloutResult = { changed: [], skipped: [], kept: [], moved: [], undo: [] };
    const key = grid.reasonField;
    const write = (list: readonly Item[]) => changeValues(inLot(call), list, () => ({ fields: { [key!]: reason } }), def);
    for (const { id } of items) {
      const item = await call('items.get', { id });
      if (!item.deletedAt && !isOpen(def, item)) {
        out.skipped.push({ ref: item.ref, why: 'est déjà terminée ou annulée' });
        continue;
      }
      if (!isBlocked(def, item)) {
        const option = (await call('items.availableTransitions', { id })).find((o) => category(def, item, o.to)?.blocked);
        // La raison part avec le statut quand la méthode la demande ; sinon elle s'écrit juste après.
        const asked = key !== undefined && option?.ask?.some((a) => a.field === key) === true;
        const given: FieldValues = asked ? { [key]: reason } : {};
        const r = await moveEach(call, def, [item], (now, options) => plain(def, now, options, option?.to ?? null, given) ?? { why: 'sa méthode n’a pas de statut bloqué' }, given);
        out.skipped.push(...r.skipped);
        if (r.changed.length === 0) continue;
        out.undo.push(...steps(r.undo));
        out.moved.push(...r.changed);
        if (asked || key === undefined) {
          out.changed.push(...r.changed);
          continue;
        }
      } else if (key === undefined) {
        out.skipped.push({ ref: item.ref, why: 'est déjà bloquée' });
        continue;
      }
      const r = await write([item]);
      if (r.undo) out.undo.push(r.undo);
      if (r.changed.length > 0 || !isBlocked(def, item)) out.changed.push(r.changed[0] ?? item);
      else out.skipped.push(...r.skipped);
    }
    return out;
  });

/** Lève le blocage : terminée si toutes ses étapes sont faites, en cours si l'une l'est, sinon à faire. */
export const unblockRows = (atomic: Atomic<CallFn>, def: MethodDefinition, grid: RolloutGrid, items: readonly Item[], today: string): Promise<RolloutResult> =>
  atomic(async (call) => {
    const r = await moveEach(call, def, items, (item, options) => {
      if (!isBlocked(def, item)) return { why: 'n’est pas bloquée' };
      const row = rolloutRow(def, grid, item, today);
      const open = doneTarget(def, item, options, false);
      return plain(def, item, options, row.stepsDone ? doneTarget(def, item, options, true) : row.started ? (activeTarget(def, item, options) ?? open) : open) ?? { why: 'la méthode ne prévoit pas ce passage' };
    });
    return { changed: r.changed, skipped: r.skipped, kept: [], moved: r.changed, undo: steps(r.undo) };
  });

/** Termine des lignes ou une vague dont tout est fait. */
export const finishItems = (atomic: Atomic<CallFn>, def: MethodDefinition, items: readonly Item[]): Promise<RolloutResult> =>
  atomic(async (call) => {
    const r = await moveEach(call, def, items, (item, options) => plain(def, item, options, doneTarget(def, item, options, true)) ?? { why: 'la méthode ne prévoit pas ce passage' });
    return { changed: r.changed, skipped: r.skipped, kept: [], moved: r.changed, undo: steps(r.undo) };
  });

/** Défait les gestes, du dernier au premier. */
export async function undoRollout(call: CallFn, undo: readonly TaskUndo[]): Promise<{ restoredIds: string[]; skipped: Skipped[] }> {
  const restored = new Set<string>();
  const skipped: Skipped[] = [];
  for (const step of [...undo].reverse()) {
    const r = await undoGesture(inLot(call), step);
    for (const id of r.restoredIds) restored.add(id);
    skipped.push(...r.skipped);
  }
  return { restoredIds: [...restored], skipped };
}

/* ------------------------------------------------------------------------------------------------ Ajouter des lignes */

export const ROWS_MAX = 500;
const NAME_MAX = 500;

export interface NewRow {
  title: string;
  place: string | null;
}

/** Une ligne de texte par nom ; une seconde colonne collée d'un tableur donne le lieu. Les noms déjà suivis ou écrits deux fois sont mis à part. */
export function readRows(text: string, known: readonly string[], withPlace: boolean): { rows: NewRow[]; already: string[]; tooLong: number } {
  const seen = new Set(known.map(searchFold));
  const out = { rows: [] as NewRow[], already: [] as string[], tooLong: 0 };
  for (const line of text.split(/\r\n|\r|\n/)) {
    const [name = '', ...rest] = line.split('\t').map((c) => c.trim());
    const place = rest.find((c) => c !== '') ?? null;
    if (name === '') continue;
    if (name.length > NAME_MAX) out.tooLong += 1;
    else if (seen.has(searchFold(name))) out.already.push(name);
    else {
      seen.add(searchFold(name));
      out.rows.push({ title: name, place: withPlace ? place : null });
    }
  }
  return out;
}

/** Crée les lignes, toutes ou aucune. */
export const addRows = (atomic: Atomic<CallFn>, projectId: string, grid: RolloutGrid, rows: readonly NewRow[], fields: FieldValues): Promise<Item[]> =>
  atomic(async (call) => {
    const made: Item[] = [];
    for (const row of rows) made.push(await call('items.create', { projectId, typeKey: grid.typeKey, title: row.title, fields: { ...fields, ...(row.place !== null && grid.placeField ? { [grid.placeField]: row.place } : {}) } }));
    return made;
  });
