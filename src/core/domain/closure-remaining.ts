/**
 * Ce qui reste ouvert au moment de clôturer (audit du 2026-12-16, FUN-N29) — calcul pur, pour information seulement.
 *
 * La fenêtre « Clôturer le projet » le rappelle avant la décision : éléments encore ouverts par type (statut « à faire » ou « en
 * cours », éléments supprimés exclus), dont ceux en retard (règle unique du tableau de bord, `computeCockpit`). La décision reste
 * humaine : rien n'est bloqué, rien n'est fermé à la place de la personne. Une fois le projet clôturé, ces éléments ne sont plus suivis
 * par « Mon travail » ni par les rappels : c'est pourquoi ils sont nommés ici.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { computeCockpit } from './cockpit';
import { findState, findWorkflow } from './method-model';
import { plural } from './text';

export interface ClosureRemainingType {
  typeKey: string;
  /** « 5 actions », « 1 mise en production »… */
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
}

export function closureRemaining(def: MethodDefinition, items: readonly Item[], today: string): ClosureRemaining {
  const live = items.filter((i) => !i.deletedAt && i.copy !== true);
  const byType: ClosureRemainingType[] = [];
  for (const t of def.objectTypes) {
    const workflow = findWorkflow(def, t.key);
    if (!workflow) continue;
    const open = live.filter((i) => {
      if (i.typeKey !== t.key) return false;
      const c = findState(workflow, i.state)?.category ?? null;
      return c === 'todo' || c === 'active' || c === null;
    }).length;
    if (open > 0) byType.push({ typeKey: t.key, label: plural(open, t.label.toLowerCase(), t.pluralLabel.toLowerCase()), open });
  }
  const overdue = computeCockpit(def, [...live], today).overdue;
  return { byType, open: byType.reduce((n, t) => n + t.open, 0), overdue: overdue.length, overdueRefs: overdue.slice(0, 10).map((e) => e.ref) };
}

/** Phrases de la fenêtre de clôture ; vide quand rien ne reste ouvert. */
export function closureRemainingLines(r: ClosureRemaining): string[] {
  if (r.open === 0) return [];
  const lines = [`Encore ouverts : ${r.byType.map((t) => t.label).join(', ')}.`];
  if (r.overdue > 0) lines.push(`Dont ${plural(r.overdue, 'élément en retard', 'éléments en retard')} : ${r.overdueRefs.join(', ')}${r.overdue > r.overdueRefs.length ? '…' : ''}.`);
  lines.push('Après la clôture, ils ne figurent plus dans « Mon travail » ni dans les rappels. Vous pouvez clôturer quand même : la décision vous appartient.');
  return lines;
}
