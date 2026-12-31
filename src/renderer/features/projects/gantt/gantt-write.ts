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
import { halvesOf, sameHalves, type DayHalves, type HalvesChange } from '../../../../core/domain/day-halves';
import { isEmptyProgress, progressOf, type ActualProgress } from '../../../../core/domain/actual-progress';
import { hasScheduling, schedulingOf } from '../../../../core/domain/task-constraint';
import { samePauses, type PausesChange, type TaskPause } from '../../../../core/domain/task-pauses';
import { effectiveTiming, type DependencyType } from '../../../../core/domain/link-timing';
import { DEPENDENCY_KIND } from '../../../../core/portfolio/dependencies';
import type { RowPlace, RowStep } from '../views/plan-rows';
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
  (method: 'items.restore', params: { id: string; rev: number }): Promise<Item>;
  (method: 'links.create', params: { projectId: string; fromId: string; toId: string; kind: string; dependencyType?: DependencyType; lagDays?: number }): Promise<Link>;
  (method: 'links.delete', params: { id: string }): Promise<null>;
  (method: 'links.update', params: { id: string; dependencyType?: DependencyType; lagDays?: number }): Promise<Link>;
  (method: 'links.list', params: { projectId: string; kind: string }): Promise<Link[]>;
  (method: 'items.setPlanPlace', params: { id: string; parentId?: string | null; planRank: string | null }): Promise<Item>;
  (method: 'items.setScheduling', params: { id: string; halves?: DayHalves; pauses?: TaskPause[] }): Promise<Item>;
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
  /** Demi-journées écrites avec les dates (D-1368). */
  halves?: HalvesChange;
  /** Arrêts écrits avec les dates (D-1555). */
  pauses?: PausesChange;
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
  /** D-940 : identifiant qu'avait le lien ; recréé, il en reçoit un autre, et les gestes plus anciens de la suite doivent le suivre. */
  linkId?: string;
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
  link?: LinkUndo;
  /** D-1392 : plusieurs liens changés d'une seule saisie, dans l'ordre d'écriture. */
  links?: readonly LinkUndo[];
  steps: DatesUndo[];
}
export type LinkUndo = LinkCreatedUndo | LinkUpdatedUndo | LinkDeletedUndo;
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
/** D-940 : ajout annulé ; « Rétablir » ressort l'élément de la corbeille, s'il n'y a pas été changé. */
export interface RemovedUndo {
  kind: 'removed';
  itemId: string;
  rev: number;
}
/** D-945 : lignes rangées ; chacune ne revient à sa place que si elle est encore là où ce geste l'a mise. */
export interface PlacedUndo {
  kind: 'placed';
  steps: RowStep[];
}
export type GanttUndo = PlacedUndo | CreatedUndo | RemovedUndo | DatesUndo | LinkCreatedUndo | LinkDeletedUndo | LinkUpdatedUndo | ShiftUndo | ProgressUndo;

/** Compte rendu d'une annulation composée : éléments remis, éléments gardés (changés depuis) et pourquoi. */
export interface UndoReport {
  restored: number;
  kept: { itemId: string; why: string }[];
  /** Le lien du geste n'a pas pu être remis (relance 1) : la raison ; le compte des dates reste dit. */
  linkWhy?: string;
  /** Relance 2 : ce qui s'est passé pour le lien (par exemple remplacé par le même lien d'un autre poste, et c'est lui qui est retiré). */
  linkNote?: string;
}

const sameDates = (a: Record<string, string | null>, b: Record<string, string | null>): boolean => Object.entries(a).every(([k, v]) => b[k] === v);

/** Ce qui s'écrit à côté des dates ; `null` : rien. */
const marksOf = (halves: DayHalves | undefined, pauses: TaskPause[] | undefined): { halves?: DayHalves; pauses?: TaskPause[] } | null => (halves || pauses ? { ...(halves ? { halves } : {}), ...(pauses ? { pauses } : {}) } : null);

/**
 * Écrit les dates d'un élément avec son `rev` (le serveur refuse un `rev` dépassé). `onSaved` reçoit l'élément rendu par `items.update` (son `rev` neuf) :
 * la vue le garde pour qu'un second geste rapide parte du bon `rev` avant que la liste des éléments soit relue (I1, relance 1). `halves` (D-1368) et
 * `pauses` (D-1555) : ses demi-journées et ses arrêts, écrits avec les dates ; à passer par un lot, qui écrit les deux ou rien.
 */
export async function writeDates(
  call: GanttCall,
  item: Pick<Item, 'id' | 'rev'>,
  fields: Record<string, string | null>,
  before: Record<string, string | null>,
  onSaved?: (saved: Item) => void,
  halves?: HalvesChange,
  pauses?: PausesChange,
): Promise<Outcome<DatesUndo>> {
  try {
    const marks = marksOf(halves?.after, pauses?.after);
    let saved = marks && sameDates(fields, before) ? null : await call('items.update', { id: item.id, rev: item.rev, fields });
    if (marks) saved = await call('items.setScheduling', { id: item.id, ...marks });
    if (saved && onSaved) onSaved(saved);
    return { ok: true, value: { kind: 'dates', itemId: item.id, written: { ...fields }, before: { ...before }, ...(halves ? { halves } : {}), ...(pauses ? { pauses } : {}) } };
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
  halves?: HalvesChange;
  pauses?: PausesChange;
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
          const r = await writeDates(inBatch, w.item, w.fields, w.before, (s) => saved.push(s), w.halves, w.pauses);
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
    const r = await writeDates(call, w.item, w.fields, w.before, onSaved, w.halves, w.pauses);
    if (!r.ok) return { steps, failed: { itemId: w.item.id, why: r.why } };
    steps.push(r.value);
  }
  return { steps, failed: null };
}

/**
 * Ce que rend une annulation (D-940) : son compte rendu, le geste inverse (« Rétablir », ou « Annuler » après « Rétablir ») et, pour un lien recréé,
 * son nouvel identifiant, à reporter sur les gestes plus anciens de la suite.
 */
export type Reverted =
  | { ok: true; report: UndoReport | null; inverse: GanttUndo | null; relinked?: { from: string; to: string }; /** Autres liens recréés du même geste. */ relinks?: readonly { from: string; to: string }[]; again?: boolean; /** Part du geste qu'un refus passager a empêché de remettre. */ rest?: ShiftUndo }
  /** `again` : rien n'a été remis et le refus peut être passager, le geste reste dans la suite. */
  | { ok: false; why: string; again: boolean };

export interface RevertOptions {
  onSaved?: ((saved: Item) => void) | undefined;
  /** Place d'une ligne remise (D-945) : elle ne change pas la révision, la vue la garde à part. */
  onPlaced?: ((saved: Item) => void) | undefined;
  /** Lot de l'écran : un geste composé, ou les lignes rangées, reviennent en une seule écriture. */
  atomic?: Atomic<GanttCall> | undefined;
  /** « Rétablir » refait le geste : le service le reçoit comme un geste, pas comme une annulation (les automatismes repartent). */
  redo?: boolean | undefined;
}

const no = (text: string): Reverted => ({ ok: false, why: text, again: false });
/**
 * Refus définitifs : recommencer donnerait la même réponse, le geste quitte la suite pour laisser passer les plus anciens. Le reste (disque, espace
 * fermé, coffre à ouvrir, panne) peut réussir plus tard.
 */
const FINAL: readonly unknown[] = ['FORBIDDEN', 'CONFLICT', 'NOT_FOUND', 'VALIDATION', 'IMMUTABLE', 'UNSUPPORTED'];
const refusedBy = (e: unknown, text = why(e)): Reverted => {
  const { code, details } = (e ?? {}) as { code?: unknown; details?: { vaultLocked?: unknown } };
  return { ok: false, why: text, again: !FINAL.includes(code) || details?.vaultLocked === true };
};

/** Remet les dates d'un élément si elles portent encore ce qui a été écrit ; sinon rien et la raison. */
async function revertDates(call: GanttCall, undo: DatesUndo, o: RevertOptions): Promise<Reverted> {
  const fresh = await call('items.get', { id: undo.itemId });
  if (fresh.deletedAt) return no('l’élément est supprimé');
  for (const [key, value] of Object.entries(undo.written)) {
    const now = fresh.fields[key];
    if ((typeof now === 'string' ? now : null) !== value) return no(CHANGED_SINCE);
  }
  const { halves, pauses } = undo;
  if (halves && !sameHalves(halvesOf(fresh), halves.after)) return no(CHANGED_SINCE);
  if (pauses && !samePauses(fresh.pauses, pauses.after)) return no(CHANGED_SINCE);
  const marks = marksOf(halves?.before, pauses?.before);
  const write = async (c: GanttCall): Promise<Item | null> => {
    const dated = marks && sameDates(undo.written, undo.before) ? null : await c('items.update', { id: undo.itemId, rev: fresh.rev, fields: { ...undo.before }, ...(o.redo ? {} : { undo: true as const }) });
    return marks ? await c('items.setScheduling', { id: undo.itemId, ...marks }) : dated;
  };
  const saved = marks && o.atomic ? await o.atomic(write) : await write(call);
  if (saved && o.onSaved) o.onSaved(saved);
  return { ok: true, report: null, inverse: { kind: 'dates', itemId: undo.itemId, written: undo.before, before: undo.written, ...(halves ? { halves: { before: halves.after, after: halves.before } } : {}), ...(pauses ? { pauses: { before: pauses.after, after: pauses.before } } : {}) } };
}

/** Remet l'avant d'un lien changé, seulement s'il porte encore l'après. */
async function revertLinkUpdate(call: GanttCall, undo: LinkUpdatedUndo): Promise<Reverted> {
  const links = await call('links.list', { projectId: undo.projectId, kind: DEPENDENCY_KIND });
  const link = links.find((l) => l.id === undo.linkId);
  if (!link) return no(LINK_GONE);
  const now = effectiveTiming({ type: link.dependencyType, lag: link.lagDays });
  if (now.type !== undo.after.type || now.lag !== undo.after.lag) return no(LINK_CHANGED_SINCE);
  await call('links.update', {
    id: undo.linkId,
    ...(undo.before.type !== undo.after.type ? { dependencyType: undo.before.type } : {}),
    ...(undo.before.lag !== undo.after.lag ? { lagDays: undo.before.lag } : {}),
  });
  return { ok: true, report: null, inverse: { ...undo, before: undo.after, after: undo.before } };
}

/**
 * Retire le lien ajouté (relance 2) : s'il a été remplacé par le même lien posé sur un autre poste (même paire, autre identifiant, règle du rejeu), c'est
 * ce lien qui est retiré, et la note le dit ; sans lien de la paire : « le lien n'existe plus ».
 */
async function revertLinkCreated(call: GanttCall, undo: LinkCreatedUndo): Promise<Reverted> {
  const { pair } = undo;
  try {
    const links = pair ? await call('links.list', { projectId: pair.projectId, kind: DEPENDENCY_KIND }) : [];
    const own = links.find((l) => l.id === undo.linkId);
    const found = own ?? (pair && links.find((l) => l.fromId === pair.succ && l.toId === pair.pred));
    if (pair && !found) return no(LINK_GONE);
    const linkId = found?.id ?? undo.linkId;
    await call('links.delete', { id: linkId });
    const timing = timingParams(effectiveTiming({ type: found?.dependencyType, lag: found?.lagDays }));
    return {
      ok: true,
      report: pair && !own ? { restored: 0, kept: [], linkNote: LINK_REPLACED_UNDONE } : null,
      inverse: pair ? { kind: 'link-deleted', ...pair, ...timing, linkId } : null,
    };
  } catch (e) {
    return refusedBy(e, linkWhyOf(e));
  }
}

/** Recrée un lien retiré, avec son type et son décalage. */
async function revertLinkDeleted(call: GanttCall, undo: LinkDeletedUndo): Promise<Reverted> {
  const { projectId, pred, succ, linkId, dependencyType, lagDays } = undo;
  const timing = timingParams({ ...(dependencyType ? { type: dependencyType } : {}), ...(lagDays !== undefined ? { lag: lagDays } : {}) });
  const link = await call('links.create', { projectId, fromId: succ, toId: pred, kind: DEPENDENCY_KIND, ...timing });
  const id = link?.id;
  return {
    ok: true,
    report: null,
    inverse: id ? { kind: 'link-created', linkId: id, pair: { projectId, pred, succ } } : null,
    ...(id && linkId ? { relinked: { from: linkId, to: id } } : {}),
  };
}

/**
 * Annule un geste composé (GANTT-LIENS) : à rebours, chaque élément relu et remis s'il porte encore ce qui a été écrit (sinon gardé, et dit) ; puis le
 * lien (retiré s'il a été créé, remis à l'avant s'il a été changé). Ne lève jamais. L'inverse ne porte que ce qui a vraiment été remis.
 *
 * Avec le lot de l'écran, tout part en une fois (D-1366) : un grand geste écrit tâche après tâche relisait le planning à chacune, et fermer l'application en
 * laissait la moitié. Le lot perdu, rien n'est remis et le geste reste à annuler ; les éléments rendus ne servent qu'une fois le lot validé.
 */
async function revertShift(call: GanttCall, undo: ShiftUndo, o: RevertOptions): Promise<Reverted> {
  if (!o.atomic || undo.steps.length < 2) return revertSteps(call, undo, o);
  const saved: Item[] = [];
  let r: Reverted;
  try {
    r = await o.atomic((inBatch) => revertSteps(inBatch, undo, { ...o, atomic: undefined, onSaved: (item) => saved.push(item) }));
  } catch (e) {
    return { ok: false, why: why(e), again: true };
  }
  if (o.onSaved) for (const item of saved) o.onSaved(item);
  return r;
}

async function revertSteps(call: GanttCall, undo: ShiftUndo, o: RevertOptions): Promise<Reverted> {
  const report: UndoReport = { restored: 0, kept: [] };
  const steps: DatesUndo[] = [];
  const waiting: DatesUndo[] = [];
  const links = undo.links ?? (undo.link ? [undo.link] : []);
  let again = undo.steps.length > 0 || links.length > 0;
  for (const step of [...undo.steps].reverse()) {
    const r = await revertDates(call, step, o).catch((e: unknown) => refusedBy(e));
    if (r.ok) {
      report.restored += 1;
      steps.push(r.inverse as DatesUndo);
    } else report.kept.push({ itemId: step.itemId, why: r.why === CHANGED_SINCE ? CHANGED_BY_HAND : r.why });
    if (!r.ok && r.again) waiting.unshift(step);
    again &&= !r.ok && r.again;
  }
  const back: LinkUndo[] = [];
  const late: LinkUndo[] = [];
  const relinks: { from: string; to: string }[] = [];
  for (const link of [...links].reverse()) {
    // Le lien qui ne revient pas ne fait pas perdre le compte des dates remises et gardées (relance 1) : la raison s'ajoute au compte rendu.
    const r = await revertGesture(call, link, o);
    if (!r.ok) report.linkWhy = r.why;
    else {
      if (r.inverse) back.push(r.inverse as LinkUndo);
      if (r.relinked) relinks.push(r.relinked);
      if (r.report?.linkNote) report.linkNote = r.report.linkNote;
    }
    if (!r.ok && r.again) late.unshift(link);
    again &&= !r.ok && r.again;
  }
  const some = (list: readonly LinkUndo[]): Pick<ShiftUndo, 'link' | 'links'> => (list.length === 0 ? {} : undo.links ? { links: list } : { link: list[0]! });
  const rest: ShiftUndo | null = !again && waiting.length + late.length > 0 ? { kind: 'shift', steps: waiting, ...some(late) } : null;
  const inverse: ShiftUndo | null = steps.length + back.length > 0 ? { kind: 'shift', steps, ...some(back) } : null;
  const [relinked, ...others] = relinks;
  return { ok: true, report, inverse, ...(relinked ? { relinked } : {}), ...(others.length > 0 ? { relinks: others } : {}), ...(again ? { again } : {}), ...(rest ? { rest } : {}) };
}

const isAt = (item: Item, place: RowPlace): boolean => (item.planRank ?? null) === place.planRank && (place.parentId === undefined || (item.parentId ?? null) === place.parentId);

/** `onSaved` reçoit chaque élément une fois le lot validé. */
async function placeAll(steps: readonly RowStep[], atomic: Atomic<GanttCall>, onSaved?: (saved: Item) => void): Promise<PlacedUndo> {
  const saved = await atomic(async (inBatch) => {
    const out: Item[] = [];
    for (const s of steps) out.push(await inBatch('items.setPlanPlace', { id: s.itemId, ...s.after }));
    return out;
  });
  if (onSaved) for (const s of saved) if (s) onSaved(s);
  return { kind: 'placed', steps: [...steps] };
}

/** Écrit la place de chaque ligne, toutes ou aucune (D-945). */
export async function writePlaces(...a: Parameters<typeof placeAll>): Promise<Outcome<PlacedUndo>> {
  try {
    return { ok: true, value: await placeAll(...a) };
  } catch (e) {
    return { ok: false, why: why(e) };
  }
}

/** Remet chaque ligne à sa place d'avant, à rebours ; aucune si l'une d'elles a été rangée ailleurs depuis. */
async function revertPlaces(call: GanttCall, undo: PlacedUndo, o: RevertOptions): Promise<Reverted> {
  const back = [...undo.steps].reverse();
  for (const s of back) {
    const now = await call('items.get', { id: s.itemId });
    if (now.deletedAt) return no('l’élément est supprimé');
    if (!isAt(now, s.after)) return no(CHANGED_SINCE);
  }
  const steps = back.map((s) => ({ itemId: s.itemId, before: s.after, after: s.before }));
  return { ok: true, report: null, inverse: await placeAll(steps, o.atomic ?? ((work) => work(call)), o.onPlaced) };
}

/** Annule un geste et rend son inverse (D-940) ; `ok: false` avec la raison si rien n'a pu être remis. Ne lève jamais. */
export async function revertGesture(call: GanttCall, undo: GanttUndo, o: RevertOptions = {}): Promise<Reverted> {
  try {
    if (undo.kind === 'shift') return await revertShift(call, undo, o);
    if (undo.kind === 'dates') return await revertDates(call, undo, o);
    if (undo.kind === 'placed') return await revertPlaces(call, undo, o);
    if (undo.kind === 'link-created') return await revertLinkCreated(call, undo);
    if (undo.kind === 'link-updated') return await revertLinkUpdate(call, undo);
    if (undo.kind === 'link-deleted') return await revertLinkDeleted(call, undo);
    if (undo.kind === 'created') {
      const now = await call('items.get', { id: undo.itemId });
      // L'avancement et les contraintes de date ne changent pas la révision : les nôtres sont déjà annulés à ce point de la suite, ceux qui restent
      // viennent d'ailleurs.
      if (now.rev !== undo.rev || !isEmptyProgress(progressOf(now)) || hasScheduling(schedulingOf(now))) return no(CHANGED_BY_HAND);
      const gone = (await call('items.delete', { id: undo.itemId, rev: undo.rev })) as Item | null;
      return { ok: true, report: null, inverse: gone ? { kind: 'removed', itemId: undo.itemId, rev: gone.rev } : null };
    }
    if (undo.kind === 'removed') {
      const back = await call('items.restore', { id: undo.itemId, rev: undo.rev });
      if (o.onSaved) o.onSaved(back);
      return { ok: true, report: null, inverse: { kind: 'created', itemId: undo.itemId, rev: back.rev } };
    }
    const now = progressOf(await call('items.get', { id: undo.itemId }));
    if (!sameProgress(now, undo.after)) return no(CHANGED_SINCE);
    await call('items.setProgress', { id: undo.itemId, ...undo.before });
    return { ok: true, report: null, inverse: { ...undo, before: undo.after, after: undo.before } };
  } catch (e) {
    return refusedBy(e);
  }
}

/**
 * Annule le dernier changement ; `ok: false` avec la raison si l'annulation n'est pas possible ou échoue. `onSaved` : comme pour `writeDates`. Un geste
 * composé (`shift`) rend son compte rendu (éléments remis, éléments gardés) ; les autres rendent `null`.
 */
export async function undoChange(call: GanttCall, undo: GanttUndo, onSaved?: (saved: Item) => void, atomic?: Atomic<GanttCall>): Promise<Outcome<UndoReport | null>> {
  const r = await revertGesture(call, undo, { onSaved, atomic });
  return r.ok ? { ok: true, value: r.report } : { ok: false, why: r.why };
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
