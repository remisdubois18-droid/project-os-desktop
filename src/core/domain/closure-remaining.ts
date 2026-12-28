/**
 * Ce qui reste ouvert au moment de clôturer (audit du 2026-12-16, FUN-N29) — calcul pur, pour information seulement.
 *
 * La fenêtre « Clôturer le projet » le rappelle avant la décision : éléments encore ouverts par type (statut « à faire » ou « en
 * cours », éléments supprimés exclus), dont ceux en retard (règle unique du tableau de bord, `computeCockpit`). La décision reste
 * humaine : rien n'est bloqué, rien n'est fermé à la place de la personne. Une fois le projet clôturé, ces éléments ne sont plus suivis
 * par « Mon travail » ni signalés à leur échéance : c'est pourquoi ils sont nommés ici. Un rappel à date fixe, lui, sonne toujours (D-602).
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { followupType } from '../followups/config';
import { computeCockpit } from './cockpit';
import { findState, findWorkflow } from './method-model';
import { plural } from './text';
import { isClosedItem } from './work-due';

export interface ClosureRemainingType {
  typeKey: string;
  /** « Actions (5) », « Carnet de produit (3) » : le nom d'une liste ne s'écrit pas toujours après un nombre. */
  label: string;
  open: number;
}

export interface ClosureRemaining {
  /** Éléments ouverts (types à statuts seulement), par type, dans l'ordre des types de la méthode. */
  byType: ClosureRemainingType[];
  open: number;
  /** Éléments ouverts dont l'échéance est passée. */
  overdue: number;
  /** Références des éléments en retard (dix au plus, les plus anciens d'abord). */
  overdueRefs: string[];
  /** Suites encore à suivre (D-794) : elles restent vivantes après la clôture, donc hors des nombres ci-dessus. */
  followups: number;
}

export function closureRemaining(def: MethodDefinition, items: readonly Item[], today: string): ClosureRemaining {
  const kept = followupType(def);
  const present = items.filter((i) => !i.deletedAt && i.copy !== true);
  const live = present.filter((i) => i.typeKey !== kept);
  const byType: ClosureRemainingType[] = [];
  for (const t of def.objectTypes) {
    const workflow = findWorkflow(def, t.key);
    if (!workflow) continue;
    const open = live.filter((i) => {
      if (i.typeKey !== t.key) return false;
      const c = findState(workflow, i.state)?.category ?? null;
      return c === 'todo' || c === 'active' || c === null;
    }).length;
    if (open > 0) byType.push({ typeKey: t.key, label: `${t.pluralLabel} (${open})`, open });
  }
  const overdue = computeCockpit(def, [...live], today).overdue;
  const followups = present.filter((i) => i.typeKey === kept && !isClosedItem(def, i, false)).length;
  return { byType, followups, open: byType.reduce((n, t) => n + t.open, 0), overdue: overdue.length, overdueRefs: overdue.slice(0, 10).map((e) => e.ref) };
}

/** Phrases de la fenêtre de clôture ; vide quand rien ne reste ouvert. */
export function closureRemainingLines(r: ClosureRemaining): string[] {
  const kept = r.followups > 0 ? [`${plural(r.followups, 'suite du projet reste suivie', 'suites du projet restent suivies')} dans « Rappels » après la clôture.`] : [];
  if (r.open === 0) return kept;
  const lines = [`Éléments encore ouverts : ${r.byType.map((t) => t.label).join(', ')}.`];
  if (r.overdue > 0) lines.push(`Dont ${plural(r.overdue, 'élément en retard', 'éléments en retard')} : ${r.overdueRefs.join(', ')}${r.overdue > r.overdueRefs.length ? '…' : ''}.`);
  lines.push('Après la clôture, ils ne figurent plus dans « Mon travail » ni parmi les retards et les échéances de « Rappels ». Vous pouvez clôturer quand même : la décision vous appartient.');
  return [...lines, ...kept];
}

/** Vos rappels à date fixe dans ce projet, posés par vous ou par un automatisme : la clôture ne les retire pas (D-602) ; vide sans rappel. */
export function closureReminderLines(count: number): string[] {
  if (count === 0) return [];
  return [count === 1 ? 'Votre rappel à date fixe dans ce projet reste dans « Rappels » jusqu’à « Fait ».' : `Vos ${count} rappels à date fixe dans ce projet restent dans « Rappels » jusqu’à « Fait ».`];
}
