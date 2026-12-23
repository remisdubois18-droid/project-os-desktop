/**
 * Marque « En retard » (R1 du chantier U, constat 5 de l'audit) : un élément ouvert dont l'échéance est passée. Le
 * calcul reste celui du noyau (`computeCockpit`, `src/core/domain/cockpit.ts`), jamais une seconde règle : on n'en
 * retient que la liste des éléments en retard. Le mot est toujours écrit, la couleur ne suffit pas.
 */
import type { Item } from '../../core/contracts/entities';
import type { MethodDefinition } from '../../core/contracts/method';
import { computeCockpit } from '../../core/domain/cockpit';
import { dayNumber, toIsoDate } from '../../core/domain/dates';

/** Identifiants des éléments en retard au jour donné (aujourd'hui par défaut), selon la règle du noyau. */
export function overdueIds(def: MethodDefinition, items: Item[], today: string = toIsoDate(new Date())): ReadonlySet<string> {
  return new Set(computeCockpit(def, items, today).overdue.map((e) => e.id));
}

/** Pastille « En retard », à placer à côté du statut ou du titre. Avec l'échéance (`due`), l'œil lit le nombre de jours ; « En retard » reste lu. */
export function OverdueTag({ compact = false, due }: { compact?: boolean; due?: string | undefined }) {
  const days = due ? dayNumber(toIsoDate(new Date())) - dayNumber(due) : 0;
  return (
    <span className={compact ? 'badge badge-late overdue-tag overdue-tag-compact' : 'badge badge-late overdue-tag'} data-overdue="true">
      {days > 0 && <span aria-hidden="true">{`${days} j de retard`}</span>}
      <span className={days > 0 ? 'sr-only' : undefined}>En retard</span>
    </span>
  );
}
