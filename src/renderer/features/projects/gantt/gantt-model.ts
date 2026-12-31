/**
 * Modèle de la vue Gantt (BAO-3), sans React : lignes à partir des éléments du Planning, jalons de phase en lecture, dépendances `depends_on`, entrée du
 * calcul du noyau (`criticalPath`) et plans d'écriture des dates. Aucune règle nouvelle de période : `planningSpan` (la même que la frise).
 *
 * - Jalon : un type du trait `milestone`, ou un type qui n'a ni début ni échéance mais une date (rôle `date`). Sa date est la fin de sa période.
 * - Dépendance : `fromId` dépend de `toId` (`entities.ts`) ; pour le calcul et SVAR, `toId` est le prédécesseur et `fromId` le successeur. Type et
 *   décalage (GANTT-LIENS) : portés par la vue du lien et l'entrée du calcul **seulement s'ils diffèrent** de « fin → début, 0 jour ».
 * - Écriture : clés réelles des rôles (`startKeyOf`, `dueKeyOf`) et valeurs réellement écrites, jamais la période complétée par `planningSpan`
 *   (qui remplace un rôle absent par l'autre et remet dans l'ordre deux dates inversées).
 * - Arbre (FINITIONS-D280 F2, BAO-2 demande 6) : seulement si un élément du Planning a un sous-élément du Planning (`buildWbsTree`) ; sinon les
 *   lignes sont exactement celles d'avant. Chaque parent est suivi de ses sous-éléments (même ordre des frères qu'avant : numéro de la référence) ;
 *   sa barre est **calculée** par `computeWbsRollups` (début le plus tôt, fin la plus tardive des sous-éléments), jamais écrite, et ne se déplace
 *   pas (proposition de la question 2 de BAO-2, ouverte chez le propriétaire). Un élément retenu par le filtre garde ses ancêtres, « hors filtre ».
 *   Le calcul du chemin critique prend la barre calculée d'un parent et les liens posés sur lui valent pour ses sous-éléments (D-329 (2),
 *   `parent-links.ts`) ; le plan de repoussement d'un geste reste sur les dates propres de chaque élément.
 */
import type { Item, Link, PhaseState } from '../../../../core/contracts/entities';
import type { DependencyEnd } from '../../../../core/contracts/api/portfolio';
import type { MethodDefinition, StateCategory } from '../../../../core/contracts/method';
import { dueKeyOf, startKeyOf } from '../../../../core/domain/automation-dates';
import type { CriticalPathLink, CriticalPathTask } from '../../../../core/domain/critical-path';
import { isMilestoneType, type DependencyType } from '../../../../core/domain/link-timing';
import { isIsoDate } from '../../../../core/domain/dates';
import { halvesChange, halvesOf, shownOn, WHOLE_DAYS, type DayHalves, type HalvesChange } from '../../../../core/domain/day-halves';
import { findType, stateCategory } from '../../../../core/domain/method-model';
import { DEPENDENCY_KIND } from '../../../../core/portfolio/dependencies';
import { assigneeOf } from '../../../../core/reminders/compute';
import { schedulingOf, type TaskConstraint } from '../../../../core/domain/task-constraint';
import { pausesIn, type PausesChange, type TaskPause } from '../../../../core/domain/task-pauses';
import { planningSpan } from '../../../../core/domain/workday-spans';
import { lineRef } from '../../../../core/domain/qualified-ref';
import { computeWbsRollups, shownHalves } from '../../../../core/domain/wbs-rollup';
import { comparePlanOrder } from '../../../../core/domain/rank';
import { buildWbsTree, type WbsNode } from '../../../../core/domain/wbs-tree';
import { withParentLinks } from '../../../../core/domain/parent-links';
import { ABSENT_END, END_BEFORE_START, NO_DATE_ROLE, NO_START_ROLE, NO_START_VALUE, OTHER_PROJECT_END, type ExternalWhy, type UnseenWhy } from './gantt-messages';

export interface GanttRow {
  id: string;
  ref: string;
  title: string;
  /** Période lue par `planningSpan` (fin comprise). */
  start: string;
  end: string;
  milestone: boolean;
  /** Jalon de phase (`phases.overview`) : en lecture. */
  phase: boolean;
  category: StateCategory | null;
  /** Personne en charge (rôle « responsable », `assigneeOf`) ; `null` : l'équipe. */
  assignee: string | null;
  /** Arbre seulement (champs absents d'un projet sans sous-élément) : niveau, 1 à la racine. */
  level?: number;
  /** Arbre : ligne du parent affiché, `null` à la racine. */
  parentRow?: string | null;
  /** Arbre : parent (élément qui a des sous-éléments) — barre calculée, jamais déplacée ni redimensionnée. */
  hasChildren?: boolean;
  /** Arbre : parent dont des sous-éléments sont dans le diagramme — déplié (vrai) ou plié (faux) ; absent sinon. */
  expanded?: boolean;
  /** Arbre, parent : dates propres (`planningSpan`), `null` sans date ; et mention de `wbs-rollup` quand elles ne couvrent pas les sous-éléments. */
  own?: { start: string; end: string } | null;
  ownOutside?: boolean;
  /** Arbre : ancêtre gardé pour un élément retenu par le filtre. */
  outOfFilter?: boolean;
  /** Commence l'après-midi, finit à midi (D-1368) ; absent : des journées entières. */
  halves?: DayHalves;
  /** Arrêts qui coupent la barre (D-1555) ; absent : aucun. */
  pauses?: TaskPause[];
}

/** Jalon de phase : identifiant de ligne réservé, jamais celui d'un élément. */
export const phaseRowId = (key: string): string => `phase:${key}`;
export const isPhaseRow = (id: string): boolean => id.startsWith('phase:');

/** Jalon : une seule définition, celle du noyau (`link-timing.ts`), partagée avec le portefeuille (MANDAT-AUTONOMIE L1-A). */
export { isMilestoneType };

export interface GanttLinkView {
  id: string;
  pred: string;
  succ: string;
  /** GANTT-LIENS : absent = fin → début. */
  type?: DependencyType;
  /** GANTT-LIENS : absent = 0 jour. */
  lag?: number;
}

export interface GanttModel {
  rows: GanttRow[];
  /** Éléments sans date, gardés par le filtre. */
  unplanned: Item[];
  /** Liens dont les deux extrémités sont des lignes montrées (flèches). */
  links: GanttLinkView[];
  /** Liens dont un bout n'est pas dans le projet : mention, hors du calcul. `why` : où est ce bout (`null` : pas encore lu). */
  external: { id: string; itemId: string; otherRef: string | null; direction: 'pred' | 'succ'; why: ExternalWhy | null }[];
  /** Nom de chaque bout absent du projet (lignes montrées ou non), pour les phrases d'un geste. */
  otherRefs: ReadonlyMap<string, string>;
  /** Prédécesseurs du projet, comptés dans le calcul, qui n'ont pas de ligne ici : la liste les nomme avec la raison. */
  unseen: (GanttLinkView & { why: UnseenWhy })[];
  /** Entrée du calcul : tous les éléments datés du Planning (indépendamment du filtre d'affichage), annulés exclus. */
  cpmTasks: (CriticalPathTask & { assignee: string | null; /** Arrêts (D-1555), jamais ceux d'un parent. */ pauses?: TaskPause[] })[];
  /** Liens écrits (recalcul, repoussement d'un geste). */
  cpmLinks: CriticalPathLink[];
  /** Entrée du chemin critique : liens écrits, plus ceux qu'un lien posé sur un parent vaut pour ses sous-éléments (D-329 (2)). */
  cpmTreeLinks: CriticalPathLink[];
  /** Éléments annulés, hors du calcul. */
  cancelled: Set<string>;
  /**
   * GANTT-LIENS : entrée du plan de repoussement — tous les éléments du Planning (annulés compris, avec leur catégorie : le plan ne déplace ni un
   * terminé ni un annulé), leur période (`planningSpan`) et s'ils sont des jalons.
   */
  planTasks: { id: string; start: string | null; end: string | null; milestone: boolean; category: StateCategory | null; started: boolean; constraint?: TaskConstraint; halves?: DayHalves }[];
  /** Éléments qui ont des sous-éléments dans le Planning (tâches récapitulatives : jamais déplacées par le recalcul, D-323). */
  parentIds: ReadonlySet<string>;
}

export interface GanttModelInput {
  def: MethodDefinition;
  /** Éléments du Planning (types de la vue), tous. */
  viewItems: readonly Item[];
  /** Éléments retenus par le filtre commun (affichés). */
  kept: readonly Item[];
  /** Tous les éléments du projet (pour reconnaître un lien interne au projet). */
  projectItems: readonly Item[];
  links: readonly Link[] | null;
  /** Bouts des liens absents du projet, lus par `portfolio.dependencies` ; sans eux, le modèle ne dit que ce que le lien prouve. */
  ends?: ReadonlyMap<string, DependencyEnd> | null | undefined;
  /** Éléments archivés du tableau (T4a) : sans ligne, mais toujours dans le calcul. */
  archived?: ReadonlySet<string>;
  phases: readonly PhaseState[] | null;
  /** Parents pliés (état de l'écran, rien d'enregistré) : leurs sous-éléments ne sont pas montrés. */
  collapsed?: ReadonlySet<string>;
}


/**
 * Bout d'un lien absent du projet : supprimé (corbeille), d'un autre projet lisible, ou hors de ce poste. Un lien appartient au projet de son successeur :
 * un successeur absent de son propre projet est donc supprimé, même sans lecture.
 */
function externalEnd(l: Link, id: string, projectId: string | undefined, ends: GanttModelInput['ends']): { why: ExternalWhy | null; ref: string | null } {
  const end = ends?.get(id);
  if (l.toEnd && id === l.toId) return { why: l.toEnd.deleted ? 'deleted' : 'unreadable', ref: l.toEnd.ref };
  if (end) return { why: end.deleted ? 'deleted' : 'other_project', ref: end.projectId === projectId ? end.ref : lineRef(end, end.ref) };
  return { why: id === l.fromId && l.projectId === projectId ? 'deleted' : null, ref: null };
}

export function buildGanttModel(a: GanttModelInput): GanttModel {
  const rows: GanttRow[] = [];
  const unplanned: Item[] = [];
  const marked = a.viewItems.some((i) => halvesOf(i) !== undefined);
  const halvesAt = (item: Item, span: { start: string; end: string }): { halves?: DayHalves } => {
    const h = marked ? shownOn(span, shownHalves(a.def, tree.byId.get(item.id), item, span)) : undefined;
    return h ? { halves: h } : {};
  };
  const pausesAt = (item: Item, span: { start: string; end: string }, milestone: boolean): { pauses?: TaskPause[] } => {
    const cut = milestone || !item.pauses || tree.byId.get(item.id)?.children.length ? [] : pausesIn(span, item.pauses);
    return cut.length > 0 ? { pauses: cut } : {};
  };
  const rowOf = (item: Item, span: { start: string; end: string }, milestone: boolean): GanttRow => ({
    id: item.id,
    ref: item.ref,
    title: item.title,
    start: milestone ? span.end : span.start,
    end: span.end,
    milestone,
    phase: false,
    category: stateCategory(a.def, item.typeKey, item.state),
    assignee: assigneeOf(a.def, item),
    ...halvesAt(item, span),
    ...pausesAt(item, span, milestone),
  });
  const viewIds = new Set(a.viewItems.map((i) => i.id));
  const tree = buildWbsTree(a.viewItems, { outsideIds: new Set(a.projectItems.filter((i) => !viewIds.has(i.id)).map((i) => i.id)) });
  let rollups: ReturnType<typeof computeWbsRollups> | null = null;
  if (![...tree.byId.values()].some((n) => n.children.length > 0)) {
    // Aucun sous-élément : exactement les lignes d'avant.
    for (const item of [...a.kept].sort(comparePlanOrder)) {
      const span = planningSpan(a.def, item);
      if (!span) {
        unplanned.push(item);
        continue;
      }
      rows.push(rowOf(item, span, isMilestoneType(a.def, item.typeKey)));
    }
  } else {
    const roll = computeWbsRollups(a.def, tree.roots);
    rollups = roll;
    const keptIds = new Set(a.kept.map((i) => i.id));
    const collapsed = a.collapsed ?? new Set<string>();
    const keepNode = (n: WbsNode<Item>): boolean => keptIds.has(n.item.id) || n.children.some(keepNode);
    /** Période montrée : celle des sous-éléments pour un parent (sinon ses dates propres), `planningSpan` pour une feuille. */
    const spanOf = (n: WbsNode<Item>): { start: string; end: string } | null => {
      const computed = n.children.length > 0 ? roll.byId.get(n.item.id)?.dates : undefined;
      return computed ? { start: computed.start, end: computed.end } : planningSpan(a.def, n.item);
    };
    const hasRows = (n: WbsNode<Item>): boolean => n.children.some((c) => keepNode(c) && (spanOf(c) !== null || hasRows(c)));
    const walk = (nodes: readonly WbsNode<Item>[], level: number, parentRow: string | null) => {
      for (const n of nodes.filter(keepNode).sort((x, y) => comparePlanOrder(x.item, y.item))) {
        const span = spanOf(n);
        if (!span) {
          // Sans période (ni propre ni calculée) : non planifié ; ses sous-éléments datés restent sous le parent affiché le plus proche.
          if (keptIds.has(n.item.id)) unplanned.push(n.item);
          walk(n.children, level, parentRow);
          continue;
        }
        const hasKids = n.children.length > 0;
        const row = rowOf(n.item, span, !hasKids && isMilestoneType(a.def, n.item.typeKey));
        row.level = level;
        row.parentRow = parentRow;
        if (hasKids) {
          row.hasChildren = true;
          row.own = planningSpan(a.def, n.item);
          row.ownOutside = roll.byId.get(n.item.id)?.dates?.ownOutside ?? false;
          if (hasRows(n)) row.expanded = !collapsed.has(n.item.id);
        }
        if (!keptIds.has(n.item.id)) row.outOfFilter = true;
        rows.push(row);
        if (hasKids && !collapsed.has(n.item.id)) walk(n.children, level + 1, n.item.id);
      }
    };
    walk(tree.roots, 1, null);
  }
  for (const p of a.phases ?? []) {
    if (!p.plannedEnd || !isIsoDate(p.plannedEnd)) continue;
    rows.push({ id: phaseRowId(p.key), ref: p.label, title: '', start: p.plannedEnd, end: p.plannedEnd, milestone: true, phase: true, category: null, assignee: null });
  }

  const shown = new Set(rows.map((r) => r.id));
  const inProject = new Map(a.projectItems.map((i) => [i.id, i]));
  const links: GanttLinkView[] = [];
  const external: GanttModel['external'] = [];
  const otherRefs = new Map<string, string>();
  const unseen: GanttModel['unseen'] = [];
  const cpmLinks: CriticalPathLink[] = [];
  const unseenWhy = (id: string): UnseenWhy =>
    a.archived?.has(id) ? 'archived' : !viewIds.has(id) ? 'outside_view' : unplanned.some((i) => i.id === id) ? 'no_dates' : 'hidden';
  for (const l of a.links ?? []) {
    if (l.kind !== DEPENDENCY_KIND) continue;
    const pred = l.toId;
    const succ = l.fromId;
    const timing = { ...(l.dependencyType && l.dependencyType !== 'fs' ? { type: l.dependencyType } : {}), ...(l.lagDays ? { lag: l.lagDays } : {}) };
    const predIn = inProject.get(pred);
    const succIn = inProject.get(succ);
    if (!predIn || !succIn) {
      const other = predIn ? succ : pred;
      const { why, ref } = externalEnd(l, other, (predIn ?? succIn)?.projectId, a.ends);
      otherRefs.set(other, ref ?? (why === 'deleted' ? ABSENT_END : OTHER_PROJECT_END));
      if (succIn && shown.has(succ)) external.push({ id: l.id, itemId: succ, otherRef: ref, direction: 'pred', why });
      if (predIn && shown.has(pred)) external.push({ id: l.id, itemId: pred, otherRef: ref, direction: 'succ', why });
      // Un élément supprimé n'est ni à repousser ni « dans un autre projet » : son lien n'entre dans aucun calcul.
      if (why !== 'deleted') cpmLinks.push({ pred, succ, external: true });
      continue;
    }
    cpmLinks.push({ pred, succ, ...timing });
    if (!shown.has(succ)) continue;
    if (shown.has(pred)) links.push({ id: l.id, pred, succ, ...timing });
    else unseen.push({ id: l.id, pred, succ, ...timing, why: unseenWhy(pred) });
  }

  const cancelled = new Set<string>();
  const planTasks: GanttModel['planTasks'] = [];
  const cpmTasks: GanttModel['cpmTasks'] = [];
  for (const item of a.viewItems) {
    const span0 = planningSpan(a.def, item);
    planTasks.push({ id: item.id, start: span0?.start ?? null, end: span0?.end ?? null, milestone: isMilestoneType(a.def, item.typeKey), category: stateCategory(a.def, item.typeKey, item.state), started: !!item.actualStart, // Un parent suit ses sous-éléments : sa contrainte, posée avant qu'il en ait, n'agit plus.
      ...(item.constraintType && !tree.byId.get(item.id)?.children.length ? { constraint: schedulingOf(item).constraint! } : {}),
      ...(marked && !tree.byId.get(item.id)?.children.length && halvesOf(item) ? { halves: halvesOf(item)! } : {}) });
    if (stateCategory(a.def, item.typeKey, item.state) === 'cancelled') {
      cancelled.add(item.id);
      continue;
    }
    // Parent (D-329 (2)) : sa barre calculée (début le plus tôt, fin la plus tardive de ses sous-éléments), comme la ligne ; sinon ses dates propres.
    const roll = tree.byId.get(item.id)?.children.length ? rollups?.byId.get(item.id)?.dates : undefined;
    const span = roll ? { start: roll.start, end: roll.end } : planningSpan(a.def, item);
    const parent = !!roll;
    // Contrainte qui borne la marge (D-1238) : pas celle d'une tâche finie, ni d'un parent, qui suit ses sous-éléments.
    const holds = item.constraintType && !item.actualEnd && !tree.byId.get(item.id)?.children.length && stateCategory(a.def, item.typeKey, item.state) !== 'done';
    cpmTasks.push({ id: item.id, start: span?.start ?? null, end: span?.end ?? null, milestone: !parent && isMilestoneType(a.def, item.typeKey), assignee: assigneeOf(a.def, item), ...(item.deadline ? { deadline: item.deadline } : {}), ...(holds ? { constraint: schedulingOf(item).constraint } : {}), ...(span ? halvesAt(item, span) : {}), ...(item.pauses && !tree.byId.get(item.id)?.children.length ? { pauses: item.pauses } : {}) });
  }
  const parentIds = new Set([...tree.byId.values()].filter((n) => n.children.length > 0).map((n) => n.item.id));
  // Liens posés sur un parent : valent pour ses sous-éléments dans le calcul (D-329 (2), `parent-links.ts`).
  const parentOf = new Map<string, string | null>(a.viewItems.map((i) => [i.id, i.parentId && viewIds.has(i.parentId) ? i.parentId : null]));
  const startOf = new Map(cpmTasks.map((t) => [t.id, t.start]));
  const cpmTreeLinks = parentIds.size > 0 ? withParentLinks(parentOf, cpmLinks, new Set(cpmTasks.map((t) => t.id)), (id) => startOf.get(id) ?? null) : cpmLinks;
  return { rows, unplanned, links, external, otherRefs, unseen, cpmTasks, cpmLinks, cpmTreeLinks, cancelled, planTasks, parentIds };
}

/* -------------------------------------------------------------------------------------------------- Plans d'écriture des dates */

export type DatePlan =
  | { ok: true; fields: Record<string, string>; before: Record<string, string | null>; start: string; end: string; /** Demi-journées à changer avec les dates (D-1368). */ halves?: HalvesChange; /** Arrêts à changer avec elles (D-1555). */ pauses?: PausesChange }
  | { ok: false; why: string };

const written = (v: unknown): string | null => (typeof v === 'string' && isIsoDate(v) ? v : null);

function keysOf(def: MethodDefinition, item: Item) {
  const type = findType(def, item.typeKey);
  const startKey = startKeyOf(type);
  // Décision : la date montrée est la sienne, sinon sa date limite ; on déplace celle qu'on voit.
  const own = type?.traits.includes('decision') && !startKey ? type.roles?.date : undefined;
  const endKey = own && written(item.fields[own]) ? own : dueKeyOf(type);
  return { startKey, endKey, realStart: startKey ? written(item.fields[startKey]) : null, realEnd: endKey ? written(item.fields[endKey]) : null };
}

/**
 * Donner à l'élément la période `to` : son début va sur la clé de début, sa fin sur la clé de fin, jamais d'après l'ancienne valeur (début et fin
 * peuvent être le même jour). Une date absente reste absente ; deux dates écrites à l'envers le restent. `to` nul : hors bornes.
 */
export function planSpan(def: MethodDefinition, item: Item, to: { start: string; end: string } | null): DatePlan {
  const { startKey, endKey, realStart, realEnd } = keysOf(def, item);
  if (realStart === null && realEnd === null) return { ok: false, why: NO_DATE_ROLE };
  if (to === null) return { ok: false, why: 'date hors de 2000 à 2999' };
  const reversed = realStart !== null && realEnd !== null && realStart > realEnd;
  const fields: Record<string, string> = {};
  const before: Record<string, string | null> = {};
  if (startKey && realStart !== null) {
    fields[startKey] = reversed ? to.end : to.start;
    before[startKey] = realStart;
  }
  if (endKey && realEnd !== null) {
    fields[endKey] = reversed ? to.start : to.end;
    before[endKey] = realEnd;
  }
  // Une seule date écrite : la période se réduit à elle.
  const one = realEnd === null ? to.start : realStart === null ? to.end : null;
  return { ok: true, fields, before, start: one ?? to.start, end: one ?? to.end };
}

/** Ramené à un seul jour, un élément qui commençait l'après-midi et finissait à midi le prend en entier : ses deux marques n'y laisseraient rien. */
const wholeDay = (item: Item, span: { start: string; end: string }): { halves?: HalvesChange } => (halvesOf(item) && !shownOn(span, halvesOf(item)) ? halvesChange(item, WHOLE_DAYS) : {});

/** Allonger ou raccourcir par la fin : le type doit avoir un début, et le début doit être écrit. La fin ne passe jamais avant le début. */
export function planResizeEnd(def: MethodDefinition, item: Item, shownEnd: string, shift: (iso: string) => string | null): DatePlan {
  const { startKey, endKey, realStart, realEnd } = keysOf(def, item);
  if (!startKey) return { ok: false, why: NO_START_ROLE };
  if (!endKey) return { ok: false, why: NO_DATE_ROLE };
  if (realStart === null) return { ok: false, why: NO_START_VALUE };
  const next = shift(shownEnd);
  if (next === null) return { ok: false, why: 'date hors de 2000 à 2999' };
  if (next < realStart) return { ok: false, why: END_BEFORE_START };
  return { ok: true, fields: { [endKey]: next }, before: { [endKey]: realEnd }, start: realStart, end: next, ...wholeDay(item, { start: realStart, end: next }) };
}

/** Changer le début (bord gauche à la souris) : le type doit avoir un début ; le début ne passe jamais après la fin. */
export function planResizeStart(def: MethodDefinition, item: Item, shownStart: string, shownEnd: string, shift: (iso: string) => string | null): DatePlan {
  const { startKey, realStart } = keysOf(def, item);
  if (!startKey) return { ok: false, why: NO_START_ROLE };
  const next = shift(shownStart);
  if (next === null) return { ok: false, why: 'date hors de 2000 à 2999' };
  if (next > shownEnd) return { ok: false, why: END_BEFORE_START };
  return { ok: true, fields: { [startKey]: next }, before: { [startKey]: realStart }, start: next, end: shownEnd, ...wholeDay(item, { start: next, end: shownEnd }) };
}
