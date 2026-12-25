/**
 * Gestes sur une ou plusieurs tâches, hors de leur fiche (D-560, D-561, UC-16) : changer une information, un statut, une étiquette, le
 * parent, supprimer. Sans React ; l'écran passe `withBatch`. Un geste s'écrit en entier ou pas du tout, dans un lot (D-314) ; les éléments
 * que le geste ne peut pas toucher sont laissés de côté **avant** d'écrire, et la raison est rendue. « Annuler » relit chaque élément et ne
 * remet que ce qui porte encore la valeur écrite.
 */
import type { FieldValue, FieldValues, Item, TransitionOption } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { isEmpty } from '../../../../core/domain/empty';
import { findState, findType, findWorkflow } from '../../../../core/domain/method-model';
import type { Atomic, CallFn } from '../../../api/atomic';
import { refusalText } from '../../../api/refusal';

export interface Skipped {
  ref: string;
  why: string;
}

/** Ce qui a été écrit, et de quoi le défaire. */
export interface GestureResult {
  changed: Item[];
  skipped: Skipped[];
  undo: TaskUndo | null;
}

/** Valeurs d'un élément qu'un geste change : des champs, l'étape. */
export interface TaskPatch {
  fields?: Record<string, FieldValue>;
  phase?: string | null;
}

export type TaskUndo =
  | { kind: 'values'; rows: { id: string; ref: string; before: TaskPatch; after: TaskPatch }[] }
  | { kind: 'status'; rows: { id: string; ref: string; from: string; /** Statut où l'élément est arrivé : un automatisme l'a peut-être emmené plus loin (D-603). */ to: string; /** Champs changés par le passage (D-596) : réponses, mises à jour automatiques, choix dépendants vidés. */ values?: { before: FieldValues; after: FieldValues } }[] }
  | { kind: 'parent'; rows: { id: string; ref: string; before: string | null; after: string | null }[] }
  | { kind: 'deleted'; rows: { id: string; ref: string }[] }
  | { kind: 'label'; projectId: string; labelId: string; rows: { id: string; ref: string }[]; attached: boolean };

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const pick = (item: Item, keys: readonly string[]): FieldValues => Object.fromEntries(keys.map((k) => [k, item.fields[k] ?? null]));
/** Refus propre à un élément (règle de la méthode, champ obligatoire, niveaux) : le lot continue sans lui, chaque appel s'annule seul. */
const ITEM_REFUSALS = new Set(['VALIDATION', 'FORBIDDEN', 'NOT_FOUND', 'TRANSITION_BLOCKED']);
async function attempt<T>(skipped: Skipped[], ref: string, write: () => Promise<T>): Promise<T | null> {
  try {
    return await write();
  } catch (e) {
    // Erreur de l'écran (`ApiError` : `issues`, `reasons`) ou du service (le détail est la liste des problèmes) : la raison précise est dite.
    const { code, message, details, issues, reasons } = e as { code?: string; message?: string; details?: { batch?: string } | { message: string }[]; issues?: { message: string }[]; reasons?: string[] };
    if (!code || !ITEM_REFUSALS.has(code) || (details && 'batch' in details && details.batch)) throw e;
    skipped.push({ ref, why: refusalText({ message: message ?? 'refusé', issues: issues ?? (Array.isArray(details) ? details : []), reasons: reasons ?? [] }) });
    return null;
  }
}
const NO_CHANGE = 'a déjà cette valeur';
export const CHANGED_SINCE = 'a changé depuis';
const IN_BIN = 'est dans la corbeille';
export const ERASED = 'est supprimé définitivement';

/** Écrit `patchOf(élément)` sur chaque élément ; `null` ou une valeur déjà en place : l'élément n'est pas touché. */
export async function changeValues(atomic: Atomic<CallFn>, items: readonly Item[], patchOf: (item: Item) => TaskPatch | { why: string }, def?: MethodDefinition): Promise<GestureResult> {
  return atomic(async (call) => {
    const changed: Item[] = [];
    const skipped: Skipped[] = [];
    const rows: Extract<TaskUndo, { kind: 'values' }>['rows'] = [];
    for (const { id } of items) {
      const item = await call('items.get', { id });
      const wanted = item.deletedAt ? { why: IN_BIN } : patchOf(item);
      if ('why' in wanted) {
        skipped.push({ ref: item.ref, why: wanted.why });
        continue;
      }
      const fields = Object.fromEntries(Object.entries(wanted.fields ?? {}).filter(([k, v]) => !same(item.fields[k], v)));
      const after: TaskPatch = { ...(Object.keys(fields).length > 0 ? { fields } : {}), ...(wanted.phase !== undefined && !same(item.phase, wanted.phase) ? { phase: wanted.phase } : {}) };
      if (Object.keys(after).length === 0) {
        skipped.push({ ref: item.ref, why: NO_CHANGE });
        continue;
      }
      const before: TaskPatch = {
        ...(after.fields ? { fields: pick(item, Object.keys(after.fields)) } : {}),
        ...(after.phase !== undefined ? { phase: item.phase ?? null } : {}),
      };
      const saved = await attempt(skipped, item.ref, () => call('items.update', { id, rev: item.rev, ...after }));
      if (!saved) continue;
      changed.push(saved);
      // Ce qui est gardé, pas ce qui est demandé : une espace retirée ou un nom corrigé n'empêchent pas « Annuler ».
      // Un choix qui dépendait du champ changé (D-595) a été vidé avec lui : « Annuler » le remet aussi.
      const cleared = def ? (findType(def, item.typeKey)?.fields ?? []).filter((f) => f.optionsFrom && !(after.fields && f.key in after.fields) && !same(item.fields[f.key], saved.fields[f.key])).map((f) => f.key) : [];
      if (cleared.length > 0) before.fields = { ...before.fields, ...pick(item, cleared) };
      const kept: TaskPatch = {
        ...(after.fields ? { fields: pick(saved, [...Object.keys(after.fields), ...cleared]) } : {}),
        ...(after.phase !== undefined ? { phase: saved.phase ?? null } : {}),
      };
      rows.push({ id, ref: item.ref, before, after: kept });
    }
    return { changed, skipped, undo: rows.length > 0 ? { kind: 'values', rows } : null };
  });
}

/** Un statut demande un motif, ou des champs (D-596) : rien n'est écrit, l'écran les demande puis recommence avec les réponses. */
export interface NeedsAnswers {
  waiting: string[];
  /** Un seul élément, et des champs demandés : ce qu'il faut pour les saisir. À plusieurs, chacun a ses réponses : la fiche les demande. */
  one: { item: Item; option: TransitionOption } | null;
}

export interface StatusAnswers {
  comment?: string | undefined;
  fields?: FieldValues | undefined;
}

/** À plusieurs, aucune réponse commune : l'élément à qui il manque un champ exigé attend d'être changé seul. */
const asksInSheet = (def: MethodDefinition, item: Item, asks: NonNullable<TransitionOption['ask']>): string | null => {
  const fields = findType(def, item.typeKey)?.fields ?? [];
  const names = asks.filter((a) => a.required && isEmpty(item.fields[a.field])).map((a) => `« ${fields.find((f) => f.key === a.field)?.label ?? a.field} »`);
  return names.length === 0 ? null : `ce statut demande ${names.join(', ')} : changez-le seul`;
};

const reasonOf = (o: TransitionOption | undefined): string => (o ? o.reasons.join(' ') || 'conditions non remplies' : 'ce passage n’est pas prévu par la méthode');

/** Statut choisi par son mot : deux types peuvent avoir le même mot avec des clés à eux. */
export async function changeStatus(atomic: Atomic<CallFn>, def: MethodDefinition, items: readonly Item[], target: (item: Item, options: readonly TransitionOption[]) => string | { why: string } | null, answers?: StatusAnswers): Promise<GestureResult | NeedsAnswers> {
  const waiting: string[] = [];
  let one: NeedsAnswers['one'] = null;
  const stop = new Error('motif demandé');
  try {
    return await atomic(async (call) => {
      const changed: Item[] = [];
      const skipped: Skipped[] = [];
      const rows: Extract<TaskUndo, { kind: 'status' }>['rows'] = [];
      for (const { id } of items) {
        const item = await call('items.get', { id });
        const options = findWorkflow(def, item.typeKey) ? await call('items.availableTransitions', { id }) : [];
        const to = item.deletedAt ? { why: IN_BIN } : target(item, options);
        if (to !== null && typeof to === 'object') {
          skipped.push({ ref: item.ref, why: to.why });
          continue;
        }
        if (to === null || to === item.state) {
          skipped.push({ ref: item.ref, why: to === null ? 'ce passage n’est pas prévu par la méthode' : NO_CHANGE });
          continue;
        }
        const option = options.find((o) => o.to === to);
        if (!option?.allowed) {
          skipped.push({ ref: item.ref, why: reasonOf(option) });
          continue;
        }
        const asks = option.ask ?? [];
        if (asks.length > 0 && items.length === 1 && !answers) {
          one = { item, option };
          waiting.push(item.ref);
          continue;
        }
        const alone = items.length > 1 ? asksInSheet(def, item, asks) : null;
        if (alone) {
          skipped.push({ ref: item.ref, why: alone });
          continue;
        }
        if (option.commentRequired && !answers?.comment) {
          waiting.push(item.ref);
          continue;
        }
        const { comment, fields } = answers ?? {};
        const saved = await attempt(skipped, item.ref, () => call('items.transition', { id, rev: item.rev, to, ...(comment ? { comment } : {}), ...(fields ? { fields } : {}) }));
        if (!saved) continue;
        changed.push(saved);
        const written = (findType(def, item.typeKey)?.fields ?? []).filter((f) => !f.formula && !same(item.fields[f.key], saved.fields[f.key])).map((f) => f.key);
        rows.push({ id, ref: item.ref, from: item.state!, to: saved.state!, ...(written.length > 0 ? { values: { before: pick(item, written), after: pick(saved, written) } } : {}) });
      }
      if (waiting.length > 0) throw stop;
      return { changed, skipped, undo: rows.length > 0 ? { kind: 'status', rows } : null };
    });
  } catch (e) {
    if (e === stop) return { waiting, one };
    throw e;
  }
}

/** Clé du statut qui porte ce mot pour le type de l'élément ; `null` : ce type ne l'a pas. */
export const stateByLabel =
  (def: MethodDefinition, label: string, from?: string) =>
  (item: Item): string | { why: string } | null => {
    const flow = findWorkflow(def, item.typeKey);
    // `from` : statut montré à l'ouverture de la case ; changé ailleurs entre-temps, il n'est pas écrasé.
    if (from !== undefined && findState(flow, item.state)?.label !== from) return { why: CHANGED_SINCE };
    return flow?.states.find((s) => s.label === label)?.key ?? null;
  };

/**
 * Statut atteint quand on coche (« terminé ») ou décoche une tâche. Coché : un passage permis vers un statut terminé, sinon le premier prévu
 * (sa raison est dite). Décoché : le statut de départ s'il est atteignable, sinon le premier statut ouvert.
 */
export function doneTarget(def: MethodDefinition, item: Item, options: readonly TransitionOption[], done: boolean): string | null {
  const flow = findWorkflow(def, item.typeKey);
  const category = (key: string) => findState(flow, key)?.category;
  if (done) {
    const ends = options.filter((o) => category(o.to) === 'done');
    return (ends.find((o) => o.allowed && !o.commentRequired) ?? ends.find((o) => o.allowed) ?? ends[0])?.to ?? null;
  }
  const open = options.filter((o) => category(o.to) === 'todo' || (category(o.to) === 'active' && !findState(flow, o.to)?.blocked));
  return (open.find((o) => o.to === flow?.initial && o.allowed) ?? open.find((o) => o.allowed) ?? open[0])?.to ?? null;
}

/** La case « terminée » a un sens pour cet élément : son type a des statuts, dont un qui termine. */
export const canCheck = (def: MethodDefinition, item: Pick<Item, 'typeKey'>): boolean => !!findWorkflow(def, item.typeKey)?.states.some((s) => s.category === 'done');
export const isChecked = (def: MethodDefinition, item: Pick<Item, 'typeKey' | 'state'>): boolean => findState(findWorkflow(def, item.typeKey), item.state)?.category === 'done';

export async function changeParent(atomic: Atomic<CallFn>, items: readonly Item[], parentId: string | null): Promise<GestureResult> {
  return atomic(async (call) => {
    const changed: Item[] = [];
    const skipped: Skipped[] = [];
    const rows: Extract<TaskUndo, { kind: 'parent' }>['rows'] = [];
    for (const { id } of items) {
      const item = await call('items.get', { id });
      if (item.deletedAt) {
        skipped.push({ ref: item.ref, why: IN_BIN });
        continue;
      }
      if (id === parentId || (item.parentId ?? null) === parentId) {
        skipped.push({ ref: item.ref, why: id === parentId ? 'est le parent choisi' : NO_CHANGE });
        continue;
      }
      const saved = await attempt(skipped, item.ref, () => call('items.setParent', { id, parentId }));
      if (!saved) continue;
      changed.push(saved);
      rows.push({ id, ref: item.ref, before: item.parentId ?? null, after: parentId });
    }
    return { changed, skipped, undo: rows.length > 0 ? { kind: 'parent', rows } : null };
  });
}

export async function deleteItems(atomic: Atomic<CallFn>, items: readonly Item[]): Promise<GestureResult> {
  return atomic(async (call) => {
    const changed: Item[] = [];
    const skipped: Skipped[] = [];
    for (const { id } of items) {
      const item = await call('items.get', { id });
      if (item.deletedAt) {
        skipped.push({ ref: item.ref, why: IN_BIN });
        continue;
      }
      const saved = await attempt(skipped, item.ref, () => call('items.delete', { id, rev: item.rev }));
      if (saved) changed.push(saved);
    }
    return { changed, skipped, undo: changed.length === 0 ? null : { kind: 'deleted', rows: changed.map((i) => ({ id: i.id, ref: i.ref })) } };
  });
}

/** Une pose porte 500 éléments au plus (contrat) : au-delà, plusieurs poses dans le même lot. */
const LABEL_LOT = 500;
export async function setLabel(call: CallFn, projectId: string, labelId: string, ids: readonly string[], attached: boolean): Promise<string[]> {
  const changed: string[] = [];
  for (let at = 0; at < ids.length; at += LABEL_LOT) changed.push(...(await call('label.setOnCards', { projectId, labelId, itemIds: ids.slice(at, at + LABEL_LOT), attached })).changedIds);
  return changed;
}

/** Le type de l'élément a cette information, et elle se saisit (une formule se calcule). */
export const typeHasField = (def: MethodDefinition, item: Item, key: string): boolean => !!findType(def, item.typeKey)?.fields.some((f) => f.key === key && !f.formula);

/**
 * Annule le passage lui-même (D-605) : le motif et l'ancienneté d'un blocage reviennent avec le statut, et aucune mesure ne compte l'aller
 * et le retour. `false` : ce passage ne s'annule pas ainsi (trop ancien, document ou réunion, champ ou statut changé depuis), rien n'est écrit.
 */
async function undoneTransition(call: CallFn, item: Item, from: string): Promise<boolean> {
  try {
    await call('items.undoTransition', { id: item.id, rev: item.rev, to: from });
    return true;
  } catch (e) {
    const { code, details } = e as { code?: string; details?: { batch?: string } };
    if ((code === 'FORBIDDEN' || code === 'CONFLICT') && !details?.batch) return false;
    throw e;
  }
}
/** Éléments qu'un geste défait toucherait. */
export const undoneIds = (undo: TaskUndo): string[] => undo.rows.map((r) => r.id);

/** Défait un geste, dans un lot. Rend ce qui n'a pas pu l'être, avec la raison. */
export async function undoGesture(atomic: Atomic<CallFn>, undo: TaskUndo): Promise<{ restored: number; skipped: Skipped[]; restoredIds: string[] }> {
  return atomic(async (call) => {
    const skipped: Skipped[] = [];
    // Effacé pour de bon entre-temps (corbeille vidée) : dit, et les autres sont rendus.
    const read = (id: string) =>
      call('items.get', { id }).catch((e: unknown) => {
        if ((e as { code?: string }).code !== 'NOT_FOUND') throw e;
        return null;
      });
    if (undo.kind === 'label') {
      const left: string[] = [];
      for (const { id, ref } of undo.rows) {
        const item = await read(id);
        if (item && !item.deletedAt) left.push(id);
        else skipped.push({ ref, why: item ? IN_BIN : ERASED });
      }
      const ids = await setLabel(call, undo.projectId, undo.labelId, left, !undo.attached);
      return { restored: ids.length, skipped, restoredIds: ids };
    }
    const restoredIds: string[] = [];
    // À rebours : un parent déplacé puis son enfant se défont dans l'autre sens.
    for (const row of [...undo.rows].reverse()) {
      const keep = (why: string) => void skipped.push({ ref: row.ref, why });
      const item = await read(row.id);
      if (!item) {
        keep(ERASED);
        continue;
      }
      const put = async (write: () => Promise<Item>) => void ((await attempt(skipped, row.ref, write)) && restoredIds.push(item.id));
      if (undo.kind === 'deleted') {
        if (!item.deletedAt) keep('est déjà restauré');
        else await put(() => call('items.restore', { id: item.id, rev: item.rev }));
        continue;
      }
      if (item.deletedAt) {
        keep(IN_BIN);
        continue;
      }
      if (undo.kind === 'values') {
        const { before, after } = row as (typeof undo.rows)[number];
        const intact = Object.entries(after.fields ?? {}).every(([k, v]) => same(item.fields[k], v)) && (after.phase === undefined || same(item.phase, after.phase));
        if (!intact) keep(CHANGED_SINCE);
        else await put(() => call('items.update', { id: item.id, rev: item.rev, ...before, undo: true }));
      } else if (undo.kind === 'parent') {
        const { before, after } = row as (typeof undo.rows)[number];
        if ((item.parentId ?? null) !== after) keep(CHANGED_SINCE);
        else await put(() => call('items.setParent', { id: item.id, parentId: before }));
      } else {
        const { from, to, values } = row as (typeof undo.rows)[number];
        if (item.state !== to) {
          keep(CHANGED_SINCE);
          continue;
        }
        if (await undoneTransition(call, item, from)) {
          restoredIds.push(item.id);
          continue;
        }
        const back = (await call('items.availableTransitions', { id: item.id })).find((o) => o.to === from);
        if (!back?.allowed) keep(reasonOf(back));
        else {
          const done = await attempt(skipped, row.ref, () => call('items.transition', { id: item.id, rev: item.rev, to: from, undo: true, ...(back.commentRequired ? { comment: 'Annulation du geste précédent.' } : {}) }));
          if (!done) continue;
          restoredIds.push(item.id);
          // Ce que le passage avait changé revient aussi, sauf ce qui a été changé depuis.
          const mine = values ? Object.keys(values.before).filter((k) => same(item.fields[k], values.after[k]) && !same(done.fields[k], values.before[k])) : [];
          if (mine.length === 0) continue;
          const refused: Skipped[] = [];
          await attempt(refused, row.ref, () => call('items.update', { id: done.id, rev: done.rev, fields: Object.fromEntries(mine.map((k) => [k, values!.before[k] ?? null])), undo: true }));
          for (const r of refused) keep(`son statut est remis, mais pas les champs changés avec lui : ${r.why}`);
        }
      }
    }
    return { restored: restoredIds.length, skipped, restoredIds };
  });
}
