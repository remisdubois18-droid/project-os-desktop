/**
 * Regroupement des cartes (T8, UC-16, UC-15) : **une seule règle**, appelée par le Planning (regrouper par) et par la section de
 * répartition du tableau de bord. Fonction pure : elle ne fait que ranger les cartes dans des listes déjà ordonnées par
 * l'appelant (`people` par la règle du filtre, `labels` par `sortLabels`, `columns` par l'assemblage des colonnes visibles) ; elle ne
 * réécrit aucun ordre, ne lit ni l'heure ni la base, ne modifie rien de ce qu'elle reçoit. Un groupe n'existe que s'il a un élément ;
 * le groupe « sans … » vient en dernier. Une carte à plusieurs étiquettes est dans chacun de ses groupes (une fois par groupe) ;
 * le nombre d'éléments distincts se compte à part (`distinctCount`). Les noms sont coupés par `cutColumnName` (idempotente).
 */
import { cutColumnName } from './board';
import type { PeopleGroupKey } from './people-groups';
import { foldText } from './text';

export type CardGroupBy = 'none' | 'assignee' | 'label' | 'column';
export type CardGroupKind = Exclude<CardGroupBy, 'none'>;

/** Regroupement de la frise du Planning : les groupes d'une carte, ou un champ « Plusieurs personnes » (`people-groups.ts`). */
export type TimelineGroupBy = CardGroupBy | PeopleGroupKey;

export interface GroupLabel {
  id: string;
  name: string;
}
export interface GroupColumn {
  id: string;
  label: string;
  /** Cartes rangées dans la colonne telle que le tableau la rend. */
  cardIds: readonly string[];
}

export interface CardGroup {
  key: string;
  /** Nom coupé ; vide pour le groupe « sans … » (`none`), dont le texte vient de l'écran. */
  label: string;
  /** Cartes du groupe, dans l'ordre reçu. */
  ids: string[];
  none: boolean;
}

export interface GroupCardsInput {
  cards: readonly { id: string }[];
  by: CardGroupKind;
  /** Responsable d'une carte (règle `roleOf`), `null` : aucun. */
  personOf?: (id: string) => string | null;
  /** Responsables distincts dans l'ordre voulu (`peopleIn`). */
  people?: readonly string[];
  labelsOf?: (id: string) => readonly GroupLabel[];
  /** Étiquettes du projet dans l'ordre voulu (`sortLabels`). */
  labels?: readonly GroupLabel[];
  columns?: readonly GroupColumn[];
}

const NONE_KEY = '\u0000none';

function finish(order: string[], names: Map<string, string>, members: Map<string, string[]>, none: string[]): CardGroup[] {
  const out: CardGroup[] = [];
  for (const key of new Set(order)) {
    const ids = members.get(key);
    if (ids && ids.length > 0) out.push({ key, label: cutColumnName(names.get(key) ?? ''), ids, none: false });
  }
  if (none.length > 0) out.push({ key: NONE_KEY, label: '', ids: none, none: true });
  return out;
}

export function groupCards(input: GroupCardsInput): CardGroup[] {
  const ids = [...new Set(input.cards.map((c) => c.id))];
  const members = new Map<string, string[]>();
  const names = new Map<string, string>();
  const none: string[] = [];
  const add = (key: string, name: string, id: string) => {
    names.set(key, name);
    const list = members.get(key);
    if (list) {
      if (list[list.length - 1] !== id && !list.includes(id)) list.push(id);
    } else members.set(key, [id]);
  };

  if (input.by === 'assignee') {
    const order = (input.people ?? []).map((p) => p.trim()).filter((p) => p !== '');
    const known = new Set(order);
    const extra: string[] = [];
    for (const id of ids) {
      const person = input.personOf?.(id)?.trim() ?? '';
      if (person === '') {
        none.push(id);
        continue;
      }
      if (!known.has(person)) {
        known.add(person);
        extra.push(person);
      }
      add(person, person, id);
    }
    return finish([...new Set(order), ...extra], names, members, none);
  }

  if (input.by === 'label') {
    const order = (input.labels ?? []).map((l) => l.id);
    const known = new Set(order);
    for (const l of input.labels ?? []) names.set(l.id, l.name);
    for (const id of ids) {
      let placed = false;
      for (const l of input.labelsOf?.(id) ?? []) {
        if (!known.has(l.id)) continue; // pose vers une étiquette inexistante : ignorée
        add(l.id, names.get(l.id) ?? l.name, id);
        placed = true;
      }
      if (!placed) none.push(id);
    }
    return finish(order, names, members, none);
  }

  // Par colonne : chaque carte est dans la première colonne qui la porte ; sinon « dans aucune colonne ».
  const wanted = new Set(ids);
  const seen = new Set<string>();
  const order: string[] = [];
  for (const col of input.columns ?? []) {
    order.push(col.id);
    names.set(col.id, col.label);
    for (const id of col.cardIds) {
      if (!wanted.has(id) || seen.has(id)) continue;
      seen.add(id);
      add(col.id, col.label, id);
    }
  }
  for (const id of ids) if (!seen.has(id)) none.push(id);
  return finish(order, names, members, none);
}

/** Par personne citée : la règle des étiquettes, chaque élément est dans le groupe de chacune ; noms dans l'ordre alphabétique. */
export function groupByPeople<T extends { id: string }>(cards: readonly T[], peopleOf: (card: T) => readonly string[]): CardGroup[] {
  const cited = new Map(cards.map((c) => [c.id, peopleOf(c).map((name) => ({ id: name, name }))]));
  const labels = [...new Map([...cited.values()].flat().map((l) => [l.id, l])).values()].sort((a, b) => foldText(a.name).localeCompare(foldText(b.name)) || a.name.localeCompare(b.name));
  return groupCards({ cards, by: 'label', labels, labelsOf: (id) => cited.get(id) ?? [] });
}

/** Nombre d'éléments distincts dans des groupes (une carte à plusieurs étiquettes ne compte qu'une fois). */
export function distinctCount(groups: readonly CardGroup[]): number {
  return new Set(groups.flatMap((g) => g.ids)).size;
}
