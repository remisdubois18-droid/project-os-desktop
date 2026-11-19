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
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { resolveFinanceConfig } from '../finance/config';
import { stateCategory } from './method-model';
import { planningSpan } from './workday-spans';
import type { WbsNode } from './wbs-tree';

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

export interface WbsRollups {
  /** Un cumul par parent (élément qui a au moins un sous-élément dans l'arbre). */
  byId: Map<string, WbsRollup>;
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
        return { load: sum ?? own, start, end, done, total, loadDone, loadTotal };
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
    };
  };
  for (const r of roots) visit(r);
  return { byId, loadUnit: workload?.unit ?? null, loadNote: workload ? null : WBS_NO_LOAD_TEXT };
}
