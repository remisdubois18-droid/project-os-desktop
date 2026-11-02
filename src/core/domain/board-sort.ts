/**
 * Trier une colonne du tableau Kanban (T6b, UC-16, UC-37, UC-42) : règle pure, sans accès à la base ni à l'écran, sans texte d'écran
 * (les phrases du Journal sont ici car le service les écrit ; celles de l'écran vivent dans `kanban-sort-messages.ts`).
 *
 * - **Le tri range vraiment les cartes** (D-106) : l'écran calcule l'ordre ici et envoie des rangs **absolus** ; le service ne trie
 *   jamais et ne relit pas l'état du poste qui rejoue (règle de rejeu des tableaux).
 * - **Rangs** : la colonne réutilise **les rangs qu'elle portait déjà** (ordonnés) quand ils sont distincts et non vides ; les cartes
 *   sans rang ou à rang égal reçoivent des rangs ajoutés **à la fin** (`ranksToAppend`). Aucun rang n'est créé « entre deux voisines » :
 *   pas de dépassement de longueur. Une carte archivée, supprimée ou d'une autre colonne ne bouge pas (elle n'est pas dans la liste).
 * - **Critères** : titre, échéance (la plus proche d'abord, sans échéance à la fin), création (récente ou ancienne d'abord). Égalité :
 *   numéro de référence croissant. « Aujourd'hui » n'intervient jamais.
 * - **Annuler** : `planRestore` rend l'ordre relatif d'avant (valeurs absolues) pour les seules cartes encore dans la colonne.
 */
import { ARCHIVE_MAX_CARDS, ranksToAppend } from './board-archive';
import { cutColumnName } from './board';
import { compareItemsByRank, compareRank, RANK_OVERFLOW_MESSAGE } from './rank';

/** Plafond d'un tri (le plafond des opérations groupées du tableau). */
export const SORT_MAX_CARDS = ARCHIVE_MAX_CARDS;

export const SORT_CRITERIA = ['title', 'due', 'newest', 'oldest'] as const;
export type SortKind = (typeof SORT_CRITERIA)[number];
/** `restore` : « Annuler » (l'ordre d'avant, rangs absolus reçus de l'écran). */
export type SortCriterion = SortKind | 'restore';

/** Ce que le tri lit d'une carte de la colonne. `due` : date ISO de l'échéance (rôle `due`, sinon `date`) ou `null`. */
export interface SortCard {
  id: string;
  ref: string;
  typeKey: string;
  title: string;
  rank?: string | undefined;
  createdAt: string;
  due: string | null;
}

const collator = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });

function refNumber(ref: string): number {
  const n = Number(ref.split('-').pop());
  return Number.isFinite(n) ? n : 0;
}

/** Égalité de critère : numéro de référence croissant, puis type et identifiant (ordre total, identique partout). */
function tie(a: SortCard, b: SortCard): number {
  return refNumber(a.ref) - refNumber(b.ref) || compareRank(a.typeKey, b.typeKey) || compareRank(a.id, b.id);
}

function compare(kind: SortKind): (a: SortCard, b: SortCard) => number {
  switch (kind) {
    case 'title':
      return (a, b) => collator.compare(a.title, b.title) || tie(a, b);
    case 'due':
      return (a, b) => {
        if ((a.due === null) !== (b.due === null)) return a.due === null ? 1 : -1;
        if (a.due !== null && b.due !== null && a.due !== b.due) return a.due < b.due ? -1 : 1;
        return tie(a, b);
      };
    case 'newest':
      return (a, b) => (a.createdAt === b.createdAt ? tie(a, b) : a.createdAt < b.createdAt ? 1 : -1);
    case 'oldest':
      return (a, b) => (a.createdAt === b.createdAt ? tie(a, b) : a.createdAt < b.createdAt ? -1 : 1);
  }
}

/** Les cartes d'une colonne dans l'ordre d'affichage du noyau (rang, numéro, type, identifiant ; sans rang en dernier). */
export function displayOrder<T extends SortCard>(cards: readonly T[]): T[] {
  return [...cards].sort((a, b) => compareItemsByRank({ id: a.id, ref: a.ref, typeKey: a.typeKey, rank: a.rank }, { id: b.id, ref: b.ref, typeKey: b.typeKey, rank: b.rank }));
}

/** Identifiants des cartes dans l'ordre du critère. */
export function sortedIds(cards: readonly SortCard[], kind: SortKind): string[] {
  return [...cards].sort(compare(kind)).map((c) => c.id);
}

/** Un critère est-il utile pour cette colonne ? L'échéance n'a de sens que si une carte au moins en porte une. */
export function criterionUsable(cards: readonly SortCard[], kind: SortKind): boolean {
  return kind !== 'due' || cards.some((c) => c.due !== null);
}

const isRanked = (rank: string | undefined): rank is string => rank !== undefined && rank !== '';

/** Rangs de `count` cartes rangées dans l'ordre : les rangs déjà portés (distincts, ordonnés) d'abord, puis des rangs ajoutés à la fin. */
function ranksFor(column: readonly { rank?: string | undefined }[], count: number): string[] {
  const pool = [...new Set(column.filter((c) => isRanked(c.rank)).map((c) => c.rank!))].sort(compareRank);
  const kept = pool.slice(0, count);
  if (kept.length === count) return kept;
  return [...kept, ...ranksToAppend(kept.length > 0 ? kept[kept.length - 1]! : null, count - kept.length)];
}

export interface SortPlan {
  ok: true;
  /** `true` : la colonne est déjà dans cet ordre (aucune écriture). */
  same: boolean;
  /** Rangs absolus à envoyer, dans le nouvel ordre. */
  cards: { itemId: string; rank: string }[];
  /** Ordre d'avant et rangs d'avant (`''` : sans rang), dans l'ordre d'affichage d'avant : c'est « Annuler ». */
  before: { itemId: string; rank: string }[];
}
export type SortRefusal = { ok: false; message: string };

export const SORT_EMPTY_MESSAGE = 'Cette colonne n’a aucune carte à trier.';
export const SORT_TOO_MANY_MESSAGE = `On ne trie pas plus de ${SORT_MAX_CARDS} cartes à la fois : archivez ou déplacez-en d’abord une partie.`;

/**
 * Plan du tri d'une colonne. `column` : **toutes** les cartes affichées de la colonne (cartes masquées par un filtre comprises, cartes
 * archivées exclues). Lève rien : un refus est une phrase.
 */
export function planSort(column: readonly SortCard[], kind: SortKind): SortPlan | SortRefusal {
  if (column.length === 0) return { ok: false, message: SORT_EMPTY_MESSAGE };
  if (column.length > SORT_MAX_CARDS) return { ok: false, message: SORT_TOO_MANY_MESSAGE };
  const current = displayOrder(column);
  const wanted = sortedIds(column, kind);
  const before = current.map((c) => ({ itemId: c.id, rank: c.rank ?? '' }));
  if (wanted.every((id, i) => id === current[i]!.id)) return { ok: true, same: true, cards: [], before };
  let ranks: string[];
  try {
    ranks = ranksFor(column, wanted.length);
  } catch {
    return { ok: false, message: RANK_OVERFLOW_MESSAGE };
  }
  return { ok: true, same: false, cards: wanted.map((itemId, i) => ({ itemId, rank: ranks[i]! })), before };
}

export interface RestorePlan {
  ok: true;
  cards: { itemId: string; rank: string }[];
  /** Cartes de l'ordre d'avant qui ne sont plus dans la colonne : elles ne sont pas remises. */
  skipped: number;
}

/**
 * Plan d'« Annuler » : l'ordre relatif d'avant (`before`, dans l'ordre d'affichage d'avant) pour les cartes encore dans la colonne
 * (`current`, lue de nouveau avant d'envoyer). Les anciens rangs sont renvoyés tels quels quand ils sont distincts, non vides et qu'aucune
 * carte arrivée depuis le tri ne porte le même ; sinon des rangs sont ajoutés à la fin de la colonne (aucun rang en double, ordre relatif
 * conservé). Une carte sans rang d'avant reçoit un rang ajouté (l'absence de rang ne se rétablit pas).
 */
export function planRestore(before: readonly { itemId: string; rank: string }[], current: readonly { id: string; rank?: string | undefined }[]): RestorePlan | SortRefusal {
  const here = new Set(current.map((c) => c.id));
  const kept = before.filter((b) => here.has(b.itemId));
  const skipped = before.length - kept.length;
  if (kept.length === 0) return { ok: false, message: SORT_EMPTY_MESSAGE };
  const ids = new Set(before.map((b) => b.itemId));
  const others = current.filter((c) => !ids.has(c.id));
  const taken = new Set(others.filter((c) => isRanked(c.rank)).map((c) => c.rank!));
  const ranks = kept.map((k) => k.rank);
  const old = ranks.every((r) => r !== '') && new Set(ranks).size === ranks.length && ranks.every((r) => !taken.has(r));
  if (old) return { ok: true, cards: kept.map((k) => ({ itemId: k.itemId, rank: k.rank })), skipped };
  const last = others.filter((c) => isRanked(c.rank)).map((c) => c.rank!).sort(compareRank).pop() ?? null;
  let appended: string[];
  try {
    appended = ranksToAppend(last, kept.length);
  } catch {
    return { ok: false, message: RANK_OVERFLOW_MESSAGE };
  }
  return { ok: true, cards: kept.map((k, i) => ({ itemId: k.itemId, rank: appended[i]! })), skipped };
}

/* ------------------------------------------------------------------------------------------------ Journal */

const KIND_WORDS: Record<SortCriterion, string> = {
  title: 'par titre',
  due: 'par échéance',
  newest: 'par date de création, la plus récente d’abord',
  oldest: 'par date de création, la plus ancienne d’abord',
  restore: '',
};

/** Résumé du Journal : le nom de la colonne et le critère, **jamais** un titre, un nombre de cartes ni une échéance. */
export function columnSortedSummary(label: string, criterion: SortCriterion): string {
  const name = `« ${cutColumnName(label)} »`;
  return criterion === 'restore' ? `Colonne ${name} : ordre d’avant rétabli` : `Colonne ${name} triée ${KIND_WORDS[criterion]}`;
}
