/**
 * Écritures de la vue Gantt et leur annulation (BAO-3 ; GANTT-LIENS, D-258), par les méthodes du noyau : `items.get`, `items.update` (avec `rev`),
 * `links.list`, `links.create`, `links.update` (GANTT-LIENS, CH-128), `links.delete`. L'historique du projet inscrit déjà chaque écriture. Sans React,
 * `call` injecté, ne lève jamais : un échec revient en texte.
 *
 * GANTT-LIENS : un lien simple est envoyé **sans** `dependencyType` ni `lagDays` (lisible et rejouable par une version ancienne, B2) ; un geste qui
 * repousse des successeurs s'écrit élément par élément (la tâche du geste d'abord) et s'annule en **un seul** « Annuler » (`ShiftUndo`), à rebours,
 * chaque élément relu : un élément changé depuis n'est pas touché et la phrase le dit. Avec `atomic` (lot de l'écran, audit du 2026-12-11, DATA-01,
 * D-314), le geste s'écrit en entier ou pas du tout : un échec en cours, ou l'application fermée, n'écrit rien. Sans `atomic` (essais, appels
 * isolés), un échec en cours arrête l'écriture, dit ce qui est écrit, et garde « Annuler » pour la partie écrite.
 *
 * Annulation (modèle de `views/automation-undo.ts`) : relire l'élément, comparer chaque champ à la valeur écrite, et réécrire l'ancienne valeur avec le
 * `rev` frais ; si un champ a changé depuis, rien n'est réécrit et la raison est dite. Un lien créé s'annule en le retirant ; un lien retiré s'annule en
 * le recréant (le serveur refuse toujours un cycle).
 */
import type { FieldValue, Item, Link } from '../../../../core/contracts/entities';
import { progressOf, type ActualProgress } from '../../../../core/domain/actual-progress';
import { effectiveTiming, type DependencyType } from '../../../../core/domain/link-timing';
import { DEPENDENCY_KIND } from '../../../../core/portfolio/dependencies';
import type { Atomic } from '../../../api/atomic';
import { refusalText } from '../../../api/refusal';
import { CHANGED_BY_HAND, CHANGED_SINCE, LINK_CHANGED_SINCE, LINK_EXISTS, LINK_GONE, LINK_REPLACED_UNDONE, LINK_SAME } from './gantt-messages';

export type { Atomic };

/** Sous-ensemble de `call` employé ici (essais : un faux). */
export type GanttCall = {
  (method: 'items.get', params: { id: string }): Promise<Item>;
  (method: 'items.update', params: { id: string; rev: number; fields: Record<string, string | null>; undo?: true }): Promise<Item>;
  (method: 'items.create', params: { projectId: string; typeKey: string; title: string; fields: Record<string, FieldValue> }): Promise<Item>;
  (method: 'items.delete', params: { id: string; rev: number }): Promise<unknown>;
  (method: 'links.create', params: { projectId: string; fromId: string; toId: string; kind: string; dependencyType?: DependencyType; lagDays?: number }): Promise<Link>;
  (method: 'links.delete', params: { id: string }): Promise<null>;
  (method: 'links.update', params: { id: string; dependencyType?: DependencyType; lagDays?: number }): Promise<Link>;
  (method: 'links.list', params: { projectId: string; kind: string }): Promise<Link[]>;
  (method: 'items.setProgress', params: { id: string; percentComplete: number; actualStart: string | null; actualEnd: string | null }): Promise<Item>;
};

/** Type et décalage d'un lien du Gantt (absents = « fin → début, 0 jour »). */
export interface Timing {
  type: DependencyType;
  lag: number;
}

/** Paramètres d'un type et d'un décalage : rien pour le défaut (B2 : un lien simple garde les paramètres d'avant). */
const timingParams = (t: Partial<Timing> | undefined): { dependencyType?: DependencyType; lagDays?: number } => {
  const e = effectiveTiming({ type: t?.type, lag: t?.lag });
  return { ...(e.type !== 'fs' ? { dependencyType: e.type } : {}), ...(e.lag !== 0 ? { lagDays: e.lag } : {}) };
};

export type Outcome<T> = { ok: true; value: T } | { ok: false; why: string };

const why = (e: unknown): string => {
  const refused = e as { message?: unknown; issues?: readonly { message: string }[] } | null | undefined;
  return typeof refused?.message === 'string' ? refusalText({ message: refused.message, issues: refused.issues ?? [] }) : 'échec inattendu.';
};

/** Ce qu'il faut pour annuler un changement de dates. */
export interface DatesUndo {
  kind: 'dates';
  itemId: string;
  written: Record<string, string | null>;
  before: Record<string, string | null>;
}
export interface LinkCreatedUndo {
  kind: 'link-created';
  linkId: string;
  /** Relance 2 : la paire du lien, pour retrouver le lien qui l'a remplacé (même lien posé sur un autre poste, plus petit identifiant). */
  pair?: { projectId: string; pred: string; succ: string };
}
export interface LinkDeletedUndo {
  kind: 'link-deleted';
  projectId: string;
  pred: string;
  succ: string;
  /** GANTT-LIENS : un lien typé retiré se recrée avec son type (absents pour « fin → début, 0 jour »). */
  dependencyType?: DependencyType;
  lagDays?: number;
}
/** GANTT-LIENS : type ou décalage changé ; l'annulation relit le lien et ne remet l'avant que s'il porte encore l'après. */
export interface LinkUpdatedUndo {
  kind: 'link-updated';
  projectId: string;
  linkId: string;
  before: Timing;
  after: Timing;
}
/** GANTT-LIENS : un geste (ou un lien ajouté ou changé) et les dates repoussées, annulés en un seul « Annuler » ; `steps` dans l'ordre d'écriture. */
export interface ShiftUndo {
  kind: 'shift';
  link?: LinkCreatedUndo | LinkUpdatedUndo;
  steps: DatesUndo[];
}
/** D-333 : avancement réel saisi ; l'annulation relit l'élément et ne remet l'avant que s'il porte encore l'après. */
export interface ProgressUndo {
  kind: 'progress';
  itemId: string;
  before: ActualProgress;
  after: ActualProgress;
}
/** D-555 : élément ajouté depuis le planning ; l'annulation le met à la corbeille, s'il n'a pas changé depuis. */
export interface CreatedUndo {
  kind: 'created';
  itemId: string;
  rev: number;
}
export type GanttUndo = CreatedUndo | DatesUndo | LinkCreatedUndo | LinkDeletedUndo | LinkUpdatedUndo | ShiftUndo | ProgressUndo;

/** Compte rendu d'une annulation composée : éléments remis, éléments gardés (changés depuis) et pourquoi. */
export interface UndoReport {
  restored: number;
  kept: { itemId: string; why: string }[];
  /** Le lien du geste n'a pas pu être remis (relance 1) : la raison ; le compte des dates reste dit. */
  linkWhy?: string;
  /** Relance 2 : ce qui s'est passé pour le lien (par exemple remplacé par le même lien d'un autre poste, et c'est lui qui est retiré). */
  linkNote?: string;
}

/**
 * Écrit les dates d'un élément avec son `rev` (le serveur refuse un `rev` dépassé). `onSaved` reçoit l'élément rendu par `items.update` (son `rev` neuf) :
 * la vue le garde pour qu'un second geste rapide parte du bon `rev` avant que la liste des éléments soit relue (I1, relance 1).
 */
export async function writeDates(
  call: GanttCall,
  item: Pick<Item, 'id' | 'rev'>,
  fields: Record<string, string | null>,
  before: Record<string, string | null>,
  onSaved?: (saved: Item) => void,
): Promise<Outcome<DatesUndo>> {
  try {
    const saved = await call('items.update', { id: item.id, rev: item.rev, fields });
    if (saved && onSaved) onSaved(saved);
    return { ok: true, value: { kind: 'dates', itemId: item.id, written: { ...fields }, before: { ...before } } };
  } catch (e) {
    return { ok: false, why: why(e) };
  }
}

/** Crée le lien « `succ` dépend de `pred` » (fin → début, 0 jour par défaut ; GANTT-LIENS : type et décalage envoyés seulement hors défaut). */
export async function createLink(
  call: GanttCall,
  a: { projectId: string; pred: string; succ: string; existing: readonly { pred: string; succ: string }[]; timing?: Partial<Timing> },
): Promise<Outcome<LinkCreatedUndo & { link: Link }>> {
  if (a.pred === a.succ) return { ok: false, why: LINK_SAME };
  if (a.existing.some((l) => l.pred === a.pred && l.succ === a.succ)) return { ok: false, why: LINK_EXISTS };
  try {
    const link = await call('links.create', { projectId: a.projectId, fromId: a.succ, toId: a.pred, kind: DEPENDENCY_KIND, ...timingParams(a.timing) });
    return { ok: true, value: { kind: 'link-created', linkId: link.id, pair: { projectId: a.projectId, pred: a.pred, succ: a.succ }, link } };
  } catch (e) {
    return { ok: false, why: why(e) };
  }
}

/** Retire un lien de dépendance (GANTT-LIENS : son type et son décalage sont gardés pour l'annulation). */
export async function deleteLink(call: GanttCall, a: { projectId: string; linkId: string; pred: string; succ: string; timing?: Partial<Timing> }): Promise<Outcome<LinkDeletedUndo>> {
  try {
    await call('links.delete', { id: a.linkId });
    return { ok: true, value: { kind: 'link-deleted', projectId: a.projectId, pred: a.pred, succ: a.succ, ...timingParams(a.timing) } };
  } catch (e) {
    return { ok: false, why: why(e) };
  }
}

/** Change le type ou le décalage d'un lien (GANTT-LIENS, `links.update`) : seuls les champs changés sont envoyés. */
export async function updateLink(call: GanttCall, a: { projectId: string; linkId: string; before: Timing; after: Timing }): Promise<Outcome<LinkUpdatedUndo & { link: Link }>> {
  const params = { ...(a.after.type !== a.before.type ? { dependencyType: a.after.type } : {}), ...(a.after.lag !== a.before.lag ? { lagDays: a.after.lag } : {}) };
  if (Object.keys(params).length === 0) return { ok: false, why: 'rien à changer' };
  try {
    const link = await call('links.update', { id: a.linkId, ...params });
    return { ok: true, value: { kind: 'link-updated', projectId: a.projectId, linkId: a.linkId, before: { ...a.before }, after: { ...a.after }, link } };
  } catch (e) {
    return { ok: false, why: why(e) };
  }
}

/** Une écriture de dates d'un geste composé (la tâche du geste, puis chaque successeur repoussé). */
export interface ShiftWrite {
  item: Pick<Item, 'id' | 'rev'>;
  fields: Record<string, string>;
  before: Record<string, string | null>;
}

/**
 * Écrit les dates d'un geste composé, un élément à la fois, dans l'ordre donné ; s'arrête au premier échec. Rend les écritures faites (pour un seul
 * « Annuler ») et, en cas d'arrêt, l'élément en échec et la raison.
 */
export async function writeShift(
  call: GanttCall,
  writes: readonly ShiftWrite[],
  onSaved?: (saved: Item) => void,
  atomic?: Atomic<GanttCall>,
): Promise<{ steps: DatesUndo[]; failed: { itemId: string; why: string } | null; rolledBack?: true }> {
  if (atomic) {
    // Lot (D-314) : le premier échec annule tout ; les éléments rendus ne sont remis à la vue qu'une fois le lot validé (leur `rev` n'existe qu'alors).
    const saved: Item[] = [];
    let stop: { itemId: string; why: string } | null = null;
    try {
      const steps = await atomic(async (inBatch) => {
        const done: DatesUndo[] = [];
        for (const w of writes) {
          const r = await writeDates(inBatch, w.item, w.fields, w.before, (s) => saved.push(s));
          if (!r.ok) {
            stop = { itemId: w.item.id, why: r.why };
            throw new Error(r.why);
          }
          done.push(r.value);
        }
        return done;
      });
      if (onSaved) for (const s of saved) onSaved(s);
      return { steps, failed: null };
    } catch (e) {
      return { steps: [], failed: stop ?? { itemId: writes[0]?.item.id ?? '', why: why(e) }, rolledBack: true };
    }
  }
  const steps: DatesUndo[] = [];
  for (const w of writes) {
    const r = await writeDates(call, w.item, w.fields, w.before, onSaved);
    if (!r.ok) return { steps, failed: { itemId: w.item.id, why: r.why } };
    steps.push(r.value);
  }
  return { steps, failed: null };
}

/** Remet les dates d'un élément si elles portent encore ce qui a été écrit ; sinon rien et la raison. */
async function undoDates(call: GanttCall, undo: DatesUndo, onSaved?: (saved: Item) => void): Promise<Outcome<null>> {
  const fresh = await call('items.get', { id: undo.itemId });
  if (fresh.deletedAt) return { ok: false, why: 'l’élément est supprimé' };
  for (const [key, value] of Object.entries(undo.written)) {
    const now = fresh.fields[key];
    if ((typeof now === 'string' ? now : null) !== value) return { ok: false, why: CHANGED_SINCE };
  }
  const saved = await call('items.update', { id: undo.itemId, rev: fresh.rev, fields: { ...undo.before }, undo: true });
  if (saved && onSaved) onSaved(saved);
  return { ok: true, value: null };
}

/** Remet l'avant d'un lien changé, seulement s'il porte encore l'après. */
async function undoLinkUpdate(call: GanttCall, undo: LinkUpdatedUndo): Promise<Outcome<null>> {
  const links = await call('links.list', { projectId: undo.projectId, kind: DEPENDENCY_KIND });
  const link = links.find((l) => l.id === undo.linkId);
  if (!link) return { ok: false, why: LINK_GONE };
  const now = effectiveTiming({ type: link.dependencyType, lag: link.lagDays });
  if (now.type !== undo.after.type || now.lag !== undo.after.lag) return { ok: false, why: LINK_CHANGED_SINCE };
  await call('links.update', {
    id: undo.linkId,
    ...(undo.before.type !== undo.after.type ? { dependencyType: undo.before.type } : {}),
    ...(undo.before.lag !== undo.after.lag ? { lagDays: undo.before.lag } : {}),
  });
  return { ok: true, value: null };
}

/**
 * Retire le lien ajouté (relance 2) : s'il a été remplacé par le même lien posé sur un autre poste (même paire, autre identifiant, règle du rejeu), c'est
 * ce lien qui est retiré, et la note le dit ; sans lien de la paire : « le lien n'existe plus ».
 */
async function undoLinkCreated(call: GanttCall, undo: LinkCreatedUndo): Promise<Outcome<string | null>> {
  if (undo.pair) {
    const links = await call('links.list', { projectId: undo.pair.projectId, kind: DEPENDENCY_KIND });
    if (!links.some((l) => l.id === undo.linkId)) {
      const same = links.find((l) => l.fromId === undo.pair!.succ && l.toId === undo.pair!.pred);
      if (!same) return { ok: false, why: LINK_GONE };
      await call('links.delete', { id: same.id });
      return { ok: true, value: LINK_REPLACED_UNDONE };
    }
  }
  await call('links.delete', { id: undo.linkId });
  return { ok: true, value: null };
}

/**
 * Annule un geste composé (GANTT-LIENS) : à rebours, chaque élément relu et remis s'il porte encore ce qui a été écrit (sinon gardé, et dit) ; puis le
 * lien (retiré s'il a été créé, remis à l'avant s'il a été changé). Ne lève jamais.
 */
async function undoShift(call: GanttCall, undo: ShiftUndo, onSaved?: (saved: Item) => void): Promise<Outcome<UndoReport>> {
  const report: UndoReport = { restored: 0, kept: [] };
  for (const step of [...undo.steps].reverse()) {
    try {
      const r = await undoDates(call, step, onSaved);
      if (r.ok) report.restored += 1;
      else report.kept.push({ itemId: step.itemId, why: r.why === CHANGED_SINCE ? CHANGED_BY_HAND : r.why });
    } catch (e) {
      report.kept.push({ itemId: step.itemId, why: why(e) });
    }
  }
  if (undo.link) {
    // Le lien qui ne revient pas ne fait pas perdre le compte des dates remises et gardées (relance 1) : la raison s'ajoute au compte rendu.
    const r = undo.link.kind === 'link-created' ? await undoLinkCreated(call, undo.link).catch((e: unknown) => ({ ok: false as const, why: linkWhyOf(e) })) : await undoChange(call, undo.link);
    if (!r.ok) report.linkWhy = r.why;
    else if (typeof r.value === 'string') report.linkNote = r.value;
  }
  return { ok: true, value: report };
}

/**
 * Annule le dernier changement ; `ok: false` avec la raison si l'annulation n'est pas possible ou échoue. `onSaved` : comme pour `writeDates`. Un geste
 * composé (`shift`) rend son compte rendu (éléments remis, éléments gardés) ; les autres rendent `null`.
 */
export async function undoChange(call: GanttCall, undo: GanttUndo, onSaved?: (saved: Item) => void): Promise<Outcome<UndoReport | null>> {
  try {
    if (undo.kind === 'shift') return await undoShift(call, undo, onSaved);
    if (undo.kind === 'dates') return await undoDates(call, undo, onSaved);
    if (undo.kind === 'link-created') {
      const r = await undoLinkCreated(call, undo);
      return r.ok ? { ok: true, value: r.value ? { restored: 0, kept: [], linkNote: r.value } : null } : r;
    }
    if (undo.kind === 'link-updated') return await undoLinkUpdate(call, undo);
    if (undo.kind === 'created') {
      const now = await call('items.get', { id: undo.itemId });
      if (now.rev !== undo.rev) return { ok: false, why: CHANGED_BY_HAND };
      await call('items.delete', { id: undo.itemId, rev: undo.rev });
      return { ok: true, value: null };
    }
    if (undo.kind === 'progress') {
      const now = progressOf(await call('items.get', { id: undo.itemId }));
      if (!sameProgress(now, undo.after)) return { ok: false, why: CHANGED_SINCE };
      await call('items.setProgress', { id: undo.itemId, ...undo.before });
      return { ok: true, value: null };
    }
    await call('links.create', {
      projectId: undo.projectId,
      fromId: undo.succ,
      toId: undo.pred,
      kind: DEPENDENCY_KIND,
      ...timingParams({ ...(undo.dependencyType ? { type: undo.dependencyType } : {}), ...(undo.lagDays !== undefined ? { lag: undo.lagDays } : {}) }),
    });
    return { ok: true, value: null };
  } catch (e) {
    return { ok: false, why: undo.kind === 'link-created' ? linkWhyOf(e) : why(e) };
  }
}

const sameProgress = (a: ActualProgress, b: ActualProgress): boolean => a.percentComplete === b.percentComplete && a.actualStart === b.actualStart && a.actualEnd === b.actualEnd;

/** Ajoute un élément daté au planning (D-555). */
export async function createItem(call: GanttCall, a: { projectId: string; typeKey: string; title: string; fields: Record<string, FieldValue> }): Promise<Outcome<{ item: Item; undo: CreatedUndo }>> {
  try {
    const item = await call('items.create', a);
    return { ok: true, value: { item, undo: { kind: 'created', itemId: item.id, rev: item.rev } } };
  } catch (e) {
    return { ok: false, why: why(e) };
  }
}

/** Écrit l'avancement réel d'un élément (D-333) ; rend l'annulation, ou la raison du refus (règle du noyau, élément supprimé, projet en lecture). */
export async function writeProgress(call: GanttCall, item: Item, after: ActualProgress): Promise<Outcome<ProgressUndo>> {
  try {
    const before = progressOf(await call('items.get', { id: item.id }));
    await call('items.setProgress', { id: item.id, ...after });
    return { ok: true, value: { kind: 'progress', itemId: item.id, before, after } };
  } catch (e) {
    return { ok: false, why: why(e) };
  }
}

const linkWhyOf = (e: unknown): string => {
  const message = why(e);
  return /introuvable|not.?found/i.test(message) ? LINK_GONE : message;
};
