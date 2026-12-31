/**
 * Cumuls du découpage du projet (BAO-2, D-259, UC-18 en lecture) : charge, dates et avancement de chaque parent, calculés
 * sur le poste à partir des éléments lus ; jamais écrits dans un champ ni au serveur.
 *
 * Règles (propositions appliquées en attendant les réponses du propriétaire, questions 1 à 3 de la fiche BAO-2) :
 * - **Charge** : somme des sous-éléments ; un sous-élément qui a lui-même des sous-éléments compte pour leur somme (sa valeur
 *   propre est montrée à côté, jamais ajoutée), ou pour sa valeur propre si aucun de ses sous-éléments n'a de charge (de même
 *   pour les dates). La valeur propre du parent est rendue à part, avec un drapeau d'écart. Le
 *   champ de charge vient de la méthode (`resolveFinanceConfig(def).config.workload.types[].loadField`, une seule unité) ;
 *   sans configuration : aucun cumul de charge, et une phrase le dit.
 * - **Dates** : début le plus tôt, fin la plus tardive des sous-éléments (même règle que la frise et le Gantt :
 *   `planningSpan`) ; drapeau quand les dates propres du parent ne couvrent pas les sous-éléments.
 * - **Avancement** : part des sous-éléments sans enfants (feuilles) terminés, en nombre ; feuilles sans statut hors du
 *   compte ; si la méthode suit la charge, part pondérée par la charge en plus.
 * - Éléments **annulés** et **supprimés** : hors des cumuls (chacun pour lui-même ; ses sous-éléments vivants comptent).
 * - **Projet** (mandat D-288, lot 3, point 7) : la même accumulation sur toutes les racines donne l'avancement du projet entier
 *   (`project`) : nombre de feuilles terminées, et part de la charge prévue portée par les éléments terminés. La base de cette part
 *   suit la règle de la **charge** ci-dessus : un parent dont des sous-éléments sont chargés compte pour eux (sa charge propre n'est
 *   jamais ajoutée) ; un parent compté dont **aucun** sous-élément n'est chargé apporte sa charge propre, comme une feuille (son état
 *   dit si elle est terminée), et ses sous-éléments non chargés, couverts par elle, ne sont pas dits « sans charge ». La charge prévue
 *   est celle de l'onglet « Temps » (`plannedLoad` : nombre strictement positif ; 0 ou négatif : « sans charge prévue »). La part
 *   pondérée **par parent** (`byId`) garde la règle BAO-2 (feuilles chargées seulement) : elle n'est pas changée ici.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition, ViewDef } from '../contracts/method';
import { resolveFinanceConfig } from '../finance/config';
import { plannedLoad } from '../timesheets/summary';
import { halvesOf, halvesOver, type DayHalves } from './day-halves';
import { isMilestoneType } from './link-timing';
import { stateCategory } from './method-model';
import { planningSpan } from './workday-spans';
import { buildWbsTree, type WbsNode } from './wbs-tree';

export const WBS_NO_LOAD_TEXT = 'La méthode ne suit pas la charge : pas de cumul de charge.';

export interface WbsLoadRollup {
  /** Somme des sous-éléments ; `null` si aucun n'a de charge. */
  sum: number | null;
  /** Valeur propre du parent ; `null` sans valeur. */
  own: number | null;
  /** Vrai quand la valeur propre existe et diffère de la somme. */
  differs: boolean;
}

export interface WbsDatesRollup {
  start: string;
  end: string;
  /** Vrai quand les dates propres du parent existent et ne couvrent pas les sous-éléments. */
  ownOutside: boolean;
}

export interface WbsProgressRollup {
  /** Feuilles terminées et feuilles comptées (annulées, supprimées et sans statut exclues). */
  done: number;
  total: number;
  ratio: number | null;
  /** Part pondérée par la charge (méthode qui suit la charge, feuilles chargées seulement) ; `null` sinon. */
  weighted: number | null;
}

export interface WbsRollup {
  /** Sous-éléments directs comptés (hors annulés et supprimés). */
  childCount: number;
  load: WbsLoadRollup | null;
  dates: WbsDatesRollup | null;
  progress: WbsProgressRollup;
}

/** Avancement du projet entier : la même accumulation que pour un parent, sur toutes les racines. */
export interface WbsProjectProgress extends WbsProgressRollup {
  /**
   * Charge prévue des éléments terminés, et charge prévue de tous les éléments comptés (unité de la méthode ; 0 sans configuration) :
   * feuilles chargées, plus la charge propre des parents dont aucun sous-élément n'est chargé.
   */
  loadDone: number;
  loadTotal: number;
  /** Feuilles comptées d'un type qui porte une charge, sans charge prévue ni parent chargé qui les couvre : hors de la part (0 sans configuration). */
  unloaded: number;
}

export interface WbsRollups {
  /** Un cumul par parent (élément qui a au moins un sous-élément dans l'arbre). */
  byId: Map<string, WbsRollup>;
  /** Avancement du projet entier (mandat D-288, lot 3, point 7). */
  project: WbsProjectProgress;
  /** Unité de la charge de la méthode, `null` sans configuration. */
  loadUnit: string | null;
  /** Phrase à afficher quand la méthode ne suit pas la charge. */
  loadNote: string | null;
}

type ItemNode = WbsNode<Item>;

interface Acc {
  load: number | null;
  start: string | null;
  end: string | null;
  done: number;
  total: number;
  loadDone: number;
  loadTotal: number;
  /** Base de la part de la charge du projet (`project`) : voir l'en-tête. */
  share: Share;
}

/** Part de la charge prévue du projet : charge des éléments terminés, charge comptée, éléments sans charge prévue. */
interface Share {
  done: number;
  total: number;
  unloaded: number;
}

/** Calcule les cumuls de chaque parent d'un arbre (`buildWbsTree`) d'éléments. */
export function computeWbsRollups(def: MethodDefinition, roots: readonly ItemNode[]): WbsRollups {
  const workload = resolveFinanceConfig(def).config?.workload ?? null;
  const loadFieldOf = new Map((workload?.types ?? []).map((t) => [t.typeKey, t.loadField]));
  const counted = (i: Item): boolean => !i.deletedAt && stateCategory(def, i.typeKey, i.state) !== 'cancelled';
  const ownLoad = (i: Item): number | null => {
    const key = loadFieldOf.get(i.typeKey);
    const v = key ? i.fields[key] : undefined;
    return typeof v === 'number' && Number.isFinite(v) ? v : null;
  };
  /** Ce qu'un élément apporte, seul, à la base de la part du projet (`null` hors statut : rien). */
  const ownShare = (i: Item): Share => {
    const category = stateCategory(def, i.typeKey, i.state);
    const key = loadFieldOf.get(i.typeKey);
    const planned = key ? plannedLoad(i.fields[key]) : null;
    if (category === null) return { done: 0, total: 0, unloaded: 0 };
    return { done: category === 'done' && planned !== null ? planned : 0, total: planned ?? 0, unloaded: key && planned === null ? 1 : 0 };
  };
  const byId = new Map<string, WbsRollup>();
  const add = (a: number | null, b: number | null): number | null => (a === null ? b : b === null ? a : a + b);

  /** Ce qu'un nœud apporte à son parent (`null` : hors des cumuls), et le cumul du nœud s'il a des sous-éléments. */
  const visit = (node: ItemNode): Acc | null => {
    const parts = node.children.map(visit).filter((x): x is Acc => x !== null);
    if (node.children.length) {
      const sum = parts.reduce<number | null>((s, p) => add(s, p.load), null);
      const own = workload ? ownLoad(node.item) : null;
      const starts = parts.map((p) => p.start).filter((x): x is string => x !== null).sort();
      const ends = parts.map((p) => p.end).filter((x): x is string => x !== null).sort();
      const span = starts.length && ends.length ? { start: starts[0]!, end: ends[ends.length - 1]! } : null;
      const ownSpan = planningSpan(def, node.item);
      const done = parts.reduce((s, p) => s + p.done, 0);
      const total = parts.reduce((s, p) => s + p.total, 0);
      const loadTotal = parts.reduce((s, p) => s + p.loadTotal, 0);
      const loadDone = parts.reduce((s, p) => s + p.loadDone, 0);
      const childShare: Share = {
        done: parts.reduce((s, p) => s + p.share.done, 0),
        total: parts.reduce((s, p) => s + p.share.total, 0),
        unloaded: parts.reduce((s, p) => s + p.share.unloaded, 0),
      };
      byId.set(node.item.id, {
        childCount: node.children.filter((c) => counted(c.item)).length,
        load: workload ? { sum, own, differs: own !== null && sum !== null && own !== sum } : null,
        dates: span ? { ...span, ownOutside: ownSpan !== null && (ownSpan.start > span.start || ownSpan.end < span.end) } : null,
        progress: { done, total, ratio: total > 0 ? done / total : null, weighted: workload && loadTotal > 0 ? loadDone / loadTotal : null },
      });
      if (!counted(node.item)) return null;
      // Un parent compté sans aucun sous-élément compté se comporte comme une feuille. Avec des sous-éléments sans charge (ou
      // sans dates), il apporte sa valeur propre (ou ses dates propres) à son propre parent : rien n'est perdu ni compté deux fois.
      if (parts.length) {
        const start = span?.start ?? ownSpan?.start ?? null;
        const end = span?.end ?? ownSpan?.end ?? null;
        // Base de la part du projet : aucun sous-élément chargé, le parent apporte sa charge propre (comme pour la charge, `sum ?? own`).
        const mine = childShare.total > 0 ? null : ownShare(node.item);
        const share = mine && mine.total > 0 ? mine : childShare;
        return { load: sum ?? own, start, end, done, total, loadDone, loadTotal, share };
      }
    }
    if (!counted(node.item)) return null;
    const category = stateCategory(def, node.item.typeKey, node.item.state);
    const span = planningSpan(def, node.item);
    const load = workload ? ownLoad(node.item) : null;
    const isDone = category === 'done' ? 1 : 0;
    const inProgress = category !== null ? 1 : 0;
    return {
      load,
      start: span?.start ?? null,
      end: span?.end ?? null,
      done: inProgress ? isDone : 0,
      total: inProgress,
      loadDone: inProgress && isDone && load !== null ? load : 0,
      loadTotal: inProgress && load !== null ? load : 0,
      share: ownShare(node.item),
    };
  };
  const top = roots.map(visit).filter((x): x is Acc => x !== null);
  const done = top.reduce((s, p) => s + p.done, 0);
  const count = top.reduce((s, p) => s + p.total, 0);
  const loadDone = top.reduce((s, p) => s + p.share.done, 0);
  const loadTotal = top.reduce((s, p) => s + p.share.total, 0);
  const project: WbsProjectProgress = {
    done,
    total: count,
    ratio: count > 0 ? done / count : null,
    weighted: workload && loadTotal > 0 ? loadDone / loadTotal : null,
    loadDone,
    loadTotal,
    unloaded: top.reduce((s, p) => s + p.share.unloaded, 0),
  };
  return { byId, project, loadUnit: workload?.unit ?? null, loadNote: workload ? null : WBS_NO_LOAD_TEXT };
}

/** Période montrée des éléments d'un Planning (D-557). */
export interface ShownSpans {
  /** Du premier au dernier jour montré, compris ; `null` : sans date. */
  of: (item: Item) => { start: string; end: string } | null;
  /** Dates tirées des sous-éléments ; `null` : aucun n'est daté, l'élément garde ses dates propres. */
  rolled: (item: Item) => { start: string; end: string } | null;
  /** Demi-journées de cette période (D-1368) ; `undefined` : des journées entières. */
  halves: (item: Item) => DayHalves | undefined;
  /** Éléments qui ont des sous-éléments : leur barre suit les leurs, elle ne se déplace pas. */
  parentIds: ReadonlySet<string>;
}

/** Demi-journées montrées avec une période (D-1368) : les siennes, ou celles de ses sous-éléments aux deux bouts de la barre d'un parent. */
export function shownHalves(def: MethodDefinition, node: WbsNode<Item> | undefined, item: Item, span: { start: string; end: string }): DayHalves | undefined {
  if (!node?.children.length) return halvesOf(item);
  const below = (n: WbsNode<Item>): Item[] => n.children.flatMap((c) => (c.children.length > 0 ? below(c) : [c.item]));
  const spans = below(node).flatMap((i) => {
    const s = stateCategory(def, i.typeKey, i.state) === 'cancelled' ? null : planningSpan(def, i);
    return s ? [{ ...s, milestone: isMilestoneType(def, i.typeKey), halves: halvesOf(i) }] : [];
  });
  return halvesOver(spans, span);
}

/**
 * Règle unique de la période montrée, celle du Gantt : un parent va du début le plus tôt à la fin la plus tardive de ses sous-éléments ; sans
 * sous-élément daté, et pour tout autre élément, ses dates propres (`planningSpan`). L'arbre est fait des types du Planning (`typeKeys`) ; un
 * élément d'un autre type garde ses dates propres. `items` : tous les éléments du projet, jamais ceux que le filtre retient (cacher un
 * sous-élément ne change pas les dates de son parent). Un seul calcul pour toute la liste : à mémoriser par l'écran.
 */
export function shownSpans(def: MethodDefinition, items: readonly Item[], typeKeys: readonly string[]): ShownSpans {
  const tree = buildWbsTree(items.filter((i) => !i.deletedAt && typeKeys.includes(i.typeKey)));
  const parentIds = new Set([...tree.byId.values()].filter((n) => n.children.length > 0).map((n) => n.item.id));
  const rollups = parentIds.size > 0 ? computeWbsRollups(def, tree.roots).byId : null;
  const rolled: ShownSpans['rolled'] = (item) => {
    const dates = rollups?.get(item.id)?.dates;
    return dates ? { start: dates.start, end: dates.end } : null;
  };
  const of: ShownSpans['of'] = (item) => rolled(item) ?? planningSpan(def, item);
  const halves: ShownSpans['halves'] = (item) => {
    const span = of(item);
    return span ? shownHalves(def, tree.byId.get(item.id), item, span) : undefined;
  };
  return { parentIds, rolled, of, halves };
}

/** Dernier jour du planning, la fin que montre le Gantt : la barre la plus tardive (`shownSpans`), annulés exclus ; `null` : rien de daté. Types au choix, tous par défaut. */
export function plannedFinish(def: MethodDefinition, items: readonly Item[], typeKeys: readonly string[] = def.objectTypes.map((t) => t.key)): string | null {
  const spans = shownSpans(def, items, typeKeys);
  let end: string | null = null;
  for (const i of items) {
    if (i.deletedAt || !typeKeys.includes(i.typeKey) || stateCategory(def, i.typeKey, i.state) === 'cancelled') continue;
    const span = spans.of(i);
    if (span && (end === null || span.end > end)) end = span.end;
  }
  return end;
}

/**
 * Périodes d'un projet comme son Gantt les montre, pour un écran qui n'est pas une vue du projet (Dépendances, feuille de route, « Toutes les tâches ») :
 * l'arbre de son premier Planning ; sans Planning, celui de tous ses types (D-1466).
 */
export const projectSpans = (def: MethodDefinition, items: readonly Item[]): ShownSpans =>
  shownSpans(def, items, ((def.views as ViewDef[] | undefined) ?? []).find((v) => v.kind === 'timeline')?.typeKeys ?? def.objectTypes.map((t) => t.key));

/** Types de l'arbre qui donne ses dates à une vue : le Planning a les siens, une autre vue suit le premier Planning de la méthode. */
export function spanTypeKeys(def: MethodDefinition, view: ViewDef): readonly string[] {
  return (view.kind === 'timeline' ? view : (def.views.find((v) => v.kind === 'timeline') ?? view)).typeKeys;
}
