/**
 * Marque « En retard » (R1 du chantier U, constat 5 de l'audit) : un élément ouvert dont l'échéance est passée. Le
 * calcul reste celui du noyau (`computeCockpit`, `src/core/domain/cockpit.ts`), jamais une seconde règle : on n'en
 * retient que la liste des éléments en retard. Le mot est toujours écrit, la couleur ne suffit pas.
 */
import type { Item } from '../../core/contracts/entities';
import type { MethodDefinition } from '../../core/contracts/method';
import { computeCockpit } from '../../core/domain/cockpit';
import { dayNumber, toIsoDate } from '../../core/domain/dates';
import { findState, findWorkflow } from '../../core/domain/method-model';
import { Sign } from './icons';
import { plural } from './text';

/** Identifiants des éléments en retard au jour donné (aujourd'hui par défaut), selon la règle du noyau. */
export function overdueIds(def: MethodDefinition, items: Item[], today: string = toIsoDate(new Date())): ReadonlySet<string> {
  return new Set(computeCockpit(def, items, today).overdue.map((e) => e.id));
}

/** Éléments bloqués (indicateur `blocked` du statut, règle du noyau) et le mot de leur statut. Un blocage se montre avant un retard. */
export function blockedWords(def: MethodDefinition, items: Item[], today: string = toIsoDate(new Date())): ReadonlyMap<string, string> {
  const ids = new Set(computeCockpit(def, items, today).blocked.map((e) => e.id));
  return new Map(items.filter((i) => ids.has(i.id)).map((i) => [i.id, findState(findWorkflow(def, i.typeKey), i.state)?.label ?? 'Bloqué']));
}

/** Pastille du blocage : la main et le mot du statut, en rouge. */
export function BlockedTag({ label }: { label: string }) {
  return (
    <span className="badge badge-danger blocked-tag" data-blocked="true">
      <Sign kind="blocked" />
      {label}
    </span>
  );
}

/** Pastille « En retard », à placer à côté du statut ou du titre. Avec l'échéance (`due`), l'œil lit le nombre de jours ; « En retard » reste lu. */
export function OverdueTag({ compact = false, due }: { compact?: boolean; due?: string | undefined }) {
  return (
    <span className={compact ? 'badge badge-late overdue-tag overdue-tag-compact' : 'badge badge-late overdue-tag'} data-overdue="true">
      <LateWords due={due} />
    </span>
  );
}

/** Seule écriture d'un retard en jours du calendrier (mots-12). */
export const lateDaysText = (days: number): string => `${plural(days, 'jour', 'jours')} de retard`;

/** « 12 jours de retard » pour l'œil, « En retard » pour la lecture ; sans échéance passée, « En retard » pour les deux. */
export function LateWords({ due, today = toIsoDate(new Date()) }: { due?: string | undefined; today?: string }) {
  const days = due ? dayNumber(today) - dayNumber(due) : 0;
  return (
    <>
      {days > 0 && <span aria-hidden="true">{lateDaysText(days)}</span>}
      <span className={days > 0 ? 'sr-only' : undefined}>En retard</span>
    </>
  );
}
