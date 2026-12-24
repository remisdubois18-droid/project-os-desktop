/**
 * Dates réelles de fin (BAO-15, étape 2 ; question 4 de la fiche : déduites de l'historique, en lecture seule).
 * Fonction pure : pour chaque élément **actuellement** dans un état de catégorie `done`, la date (jour civil local) de la
 * dernière **transition** (`action: 'transitioned'`, geste de la personne) qui a fait passer son état d'un état non
 * terminé à un état terminé. Un passage d'état écrit par une migration de méthode (`migrated`) ou par son retour arrière
 * (`migration_reverted`) n'est pas une fin réelle : il est ignoré, comme un passage annulé (D-605). « Dernière » : l'instant de l'événement (`at`) le plus
 * tardif, puis, à instant égal, le numéro d'ordre (`seq`) le plus grand ; le numéro d'ordre est local au poste (une
 * opération rejouée depuis un autre poste garde l'heure de son origine sous un numéro plus tardif). Limite : l'instant est
 * l'horloge du poste qui a fait la transition. Élément rouvert et non terminé :
 * aucune date. Élément terminé sans telle entrée dans l'historique lu (créé terminé, par exemple à l'import) : « date
 * réelle inconnue ». Un élément absent de `items` est ignoré. Limite écrite : un élément marqué terminé en retard montre la date du marquage.
 * Jour tiré de l'instant de l'événement par la même conversion que `doneDateSentence` (`board-done.ts`).
 */
import type { Change, HistoryEvent, Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { isIsoDate, toIsoDate } from '../domain/dates';
import { isStrictIsoInstant } from '../domain/board-done';
import { transferTypeKey } from '../finance/budget-transfers';
import { findType, roleDate, stateCategory } from '../domain/method-model';
import { withoutUndoneMoves } from '../domain/undone-moves';

export type ActualEnd = { kind: 'date'; date: string } | { kind: 'unknown' };

export type ActualEndEvent = Pick<HistoryEvent, 'seq' | 'at' | 'action' | 'entityKind' | 'entityId' | 'changes'> & Partial<Pick<HistoryEvent, 'data'>>;

/** Seule action de l'historique qui marque une fin réelle : la transition d'état faite par une personne. */
export const TRANSITION_ACTION = 'transitioned';

/** Instant comparable d'un événement ; un instant illisible passe après tous les autres. */
function instantOf(at: string): number {
  const t = isStrictIsoInstant(at) ? Date.parse(at) : NaN;
  return Number.isFinite(t) ? t : -Infinity;
}

/** `true` si `a` est plus tardif que `b` : instant d'abord, numéro d'ordre local ensuite. */
function later(a: { seq: number; at: string }, b: { seq: number; at: string }): boolean {
  const ta = instantOf(a.at);
  const tb = instantOf(b.at);
  return ta !== tb ? ta > tb : a.seq > b.seq;
}

function stateChange(changes: readonly Change[] | null | undefined): Change | undefined {
  return Array.isArray(changes) ? changes.find((c) => c.field === 'state') : undefined;
}

/** Dates réelles de fin des éléments terminés de `items`, d'après les événements lus (dans n'importe quel ordre). */
export function actualEnds(def: MethodDefinition, items: readonly Pick<Item, 'id' | 'typeKey' | 'state'>[], events: readonly ActualEndEvent[]): Map<string, ActualEnd> {
  const done = new Map<string, Pick<Item, 'id' | 'typeKey' | 'state'>>();
  for (const i of items) if (stateCategory(def, i.typeKey, i.state) === 'done') done.set(i.id, i);
  const last = new Map<string, { seq: number; at: string }>();
  for (const e of withoutUndoneMoves(events)) {
    if (e.entityKind !== 'item' || e.action !== TRANSITION_ACTION) continue;
    const item = done.get(e.entityId);
    if (!item) continue;
    const ch = stateChange(e.changes);
    if (!ch || typeof ch.after !== 'string') continue;
    const before = typeof ch.before === 'string' ? stateCategory(def, item.typeKey, ch.before) : null;
    if (stateCategory(def, item.typeKey, ch.after) !== 'done' || before === 'done') continue;
    const prev = last.get(e.entityId);
    if (!prev || later(e, prev)) last.set(e.entityId, { seq: e.seq, at: e.at });
  }
  const out = new Map<string, ActualEnd>();
  for (const id of done.keys()) {
    const hit = last.get(id);
    out.set(id, hit && isStrictIsoInstant(hit.at) ? { kind: 'date', date: toIsoDate(new Date(hit.at)) } : { kind: 'unknown' });
  }
  return out;
}

/** Ligne de comparaison « prévu (référence) / prévu (actuel) / réel » d'un élément terminé. */
export interface ActualEndRow {
  id: string;
  ref: string;
  title: string;
  /** Échéance prévue à la dernière référence ; `null` : pas de référence, élément absent de la référence ou sans date. */
  baselineDue: string | null;
  /** `false` : aucune référence lue (colonne vide), `true` sinon. */
  hasBaseline: boolean;
  /** L'élément a été ajouté depuis la référence. */
  addedSinceBaseline: boolean;
  /** Échéance prévue actuelle (rôle `due`, sinon `date`). */
  currentDue: string | null;
  /** Date réelle ; `undefined` : l'historique n'est pas lu (pas de colonne). */
  actual: ActualEnd | undefined;
  /** Écarts du réel en jours de travail (`workdayGap`) ; `undefined` : incalculable (date manquante, jours non lus). */
  gapToBaseline: number | undefined;
  gapToCurrent: number | undefined;
}

/** Ce que la comparaison avec la dernière référence dit d'un élément (sous-ensemble de `BaselineComparison`). */
export interface ComparisonView {
  added: readonly { id: string }[];
  changed: readonly { id: string; changes: readonly { field: string; baseline: unknown }[] }[];
}

/**
 * Lignes des éléments terminés (hors demandes de changement), dans l'ordre de `items`. Échéance à la référence : la
 * valeur d'avant si la comparaison signale un changement de l'échéance, sinon l'échéance actuelle (inchangée), et rien
 * pour un élément ajouté depuis. `gap` : la règle unique `workdayGap`, appliquée par l'appelant avec son calendrier.
 */
export function actualEndRows(
  def: MethodDefinition,
  items: readonly Pick<Item, 'id' | 'ref' | 'title' | 'typeKey' | 'state' | 'fields'>[],
  ends: Map<string, ActualEnd> | null,
  comparison: ComparisonView | null,
  gap: ((from: string, to: string) => number | undefined) | null,
): ActualEndRow[] {
  // Ni les demandes de changement, ni les virements de budget : ce ne sont pas des travaux.
  const transferType = transferTypeKey(def);
  const skipped = new Set(def.objectTypes.filter((t) => t.traits.includes('change') || t.key === transferType).map((t) => t.key));
  const added = new Set(comparison?.added.map((a) => a.id) ?? []);
  const rows: ActualEndRow[] = [];
  for (const i of items) {
    if (skipped.has(i.typeKey) || stateCategory(def, i.typeKey, i.state) !== 'done') continue;
    const currentDue = roleDate(findType(def, i.typeKey), i.fields, 'due', 'date');
    let baselineDue: string | null = null;
    const isAdded = added.has(i.id);
    if (comparison && !isAdded) {
      const due = comparison.changed.find((c) => c.id === i.id)?.changes.find((c) => c.field === 'due');
      baselineDue = due ? (isIsoDate(due.baseline) ? due.baseline : null) : currentDue;
    }
    const actual = ends ? (ends.get(i.id) ?? { kind: 'unknown' as const }) : undefined;
    const real = actual?.kind === 'date' ? actual.date : null;
    rows.push({
      id: i.id,
      ref: i.ref,
      title: i.title,
      baselineDue,
      hasBaseline: comparison !== null,
      addedSinceBaseline: isAdded,
      currentDue,
      actual,
      gapToBaseline: gap && real && baselineDue ? gap(baselineDue, real) : undefined,
      gapToCurrent: gap && real && currentDue ? gap(currentDue, real) : undefined,
    });
  }
  return rows;
}
