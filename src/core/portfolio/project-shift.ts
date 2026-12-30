/**
 * Essayer un projet plus tôt ou plus tard dans la feuille de route (D-1052, UC-21, UC-16). Noyau pur, qui n'écrit rien : dates déplacées, dépendances qui ne
 * tiendraient plus, dates limites ou imposées dépassées (D-1242), surcharges en plus ou en moins. Les règles sont celles du produit : durée gardée en jours de
 * travail (`spanFrom`), dépendances de la rubrique « Dépendances » (arêtes données par l'appelant), charge partagée (deux états donnés par l'appelant).
 */
import type { DependencyEdge, ProjectShiftTrial, SharedWorkload } from '../contracts/api/portfolio';
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { progressOf } from '../domain/actual-progress';
import { addDays, formatDateFr } from '../domain/dates';
import { isMilestoneType, spanFrom } from '../domain/link-timing';
import { stateCategory } from '../domain/method-model';
import { constraintBreach, constraintWords, deadlineMissed, schedulingOf } from '../domain/task-constraint';
import { shownSpans } from '../domain/wbs-rollup';
import { countWorkdays, type WorkCalendar } from '../domain/workdays';
import { timedTaskOf } from './dependencies';
import { resolveFinanceConfig } from '../finance/config';
import { usableDate, workloadDateKeys } from '../finance/workload';
import { writeSpan } from './workload-scenario';

export interface ShiftedProject {
  /** Copies des éléments, dates déplacées. */
  items: Item[];
  moved: number;
  /** Commencés ou terminés : ils gardent leurs dates. */
  held: number;
  /** Pas commencés, qui auraient dû commencer avant aujourd'hui. */
  past: number;
  /** Dates hors du calendrier du produit, ou jours de travail non lus. */
  unread: number;
}

/** Éléments du projet `days` jours civils plus tard (plus tôt si négatif) ; un jour chômé passe au premier jour de travail suivant. */
export function shiftProjectItems(def: MethodDefinition, items: readonly Item[], days: number, today: string, calendarOf: (item: Item) => WorkCalendar | null): ShiftedProject {
  const out: ShiftedProject = { items: [], moved: 0, held: 0, past: 0, unread: 0 };
  const config = resolveFinanceConfig(def).config?.workload;
  const loadKeys = config ? workloadDateKeys(def, config) : null;
  for (const item of items) {
    const span = timedTaskOf(item, def);
    const category = stateCategory(def, item.typeKey, item.state);
    if (!span || item.deletedAt || category === 'cancelled') {
      out.items.push(item);
      continue;
    }
    const real = progressOf(item);
    if (category === 'done' || category === 'active' || real.actualStart !== null || real.percentComplete > 0) {
      out.held += 1;
      out.items.push(item);
      continue;
    }
    const cal = calendarOf(item);
    let to = null;
    try {
      to = cal && spanFrom(cal, addDays(span.start, days), countWorkdays(cal, span.start, span.end), span.milestone);
    } catch {
      to = null;
    }
    if (!to) {
      out.unread += 1;
      out.items.push(item);
      continue;
    }
    const copy: Item = { ...item, fields: { ...item.fields } };
    writeSpan({ def }, copy, to.start, to.end);
    // Une méthode peut répartir la charge sur d'autres dates que celles du planning : elles suivent.
    const keys = loadKeys?.get(item.typeKey);
    for (const key of new Set([keys?.start, keys?.end])) {
      const was = key && copy.fields[key] === item.fields[key] ? usableDate(item.fields[key]) : null;
      const then = was && spanFrom(cal!, addDays(was, days), 1, true);
      if (key && then) copy.fields[key] = then.start;
    }
    out.moved += 1;
    if (to.start < today) out.past += 1;
    out.items.push(copy);
  }
  return out;
}

const dateConflictOf = (e: DependencyEdge): string | null => e.conflicts.find((c) => c.kind === 'upstream_after_start' || c.kind === 'upstream_after_due')?.message ?? null;

/** Dépendances qui ne tiendraient plus, et nombre de celles qui tiendraient de nouveau. */
export function brokenEdges(before: readonly DependencyEdge[], after: readonly DependencyEdge[]): Pick<ProjectShiftTrial, 'broken' | 'mended'> {
  const was = new Map(before.map((e) => [e.linkId, dateConflictOf(e)]));
  const broken: ProjectShiftTrial['broken'] = [];
  let mended = 0;
  for (const e of after) {
    const now = dateConflictOf(e);
    const then = was.get(e.linkId) ?? null;
    if (now && !then) broken.push({ linkId: e.linkId, crossProject: e.crossProject, message: now });
    else if (!now && then) mended += 1;
  }
  return { broken: broken.sort((a, b) => Number(b.crossProject) - Number(a.crossProject)), mended };
}

/**
 * Dates limites et dates imposées qu'un déplacement ferait manquer (D-1242), et nombre de celles qu'il ferait tenir de nouveau. Mêmes règles que « Vérifier le
 * planning » : période des sous-éléments pour un parent, dont la date limite seule compte ; rien pour un élément terminé ou annulé.
 */
export function limitChange(def: MethodDefinition, before: readonly Item[], after: readonly Item[], calendarOf: (item: Item) => WorkCalendar | null): Pick<ProjectShiftTrial, 'limits' | 'limitsKept'> {
  const missed = (items: readonly Item[]) => {
    const out = new Map<string, ProjectShiftTrial['limits'][number]>();
    const spans = shownSpans(def, items, def.objectTypes.map((t) => t.key));
    for (const item of items) {
      const { constraint, deadline } = schedulingOf(item);
      const read = (constraint || deadline) && !item.deletedAt ? spans.of(item) : null;
      if (!read || ['done', 'cancelled'].includes(stateCategory(def, item.typeKey, item.state) ?? '') || progressOf(item).actualEnd !== null) continue;
      const span = isMilestoneType(def, item.typeKey) ? { start: read.end, end: read.end } : read;
      const name = `${item.ref} ${item.title}`;
      if (deadline && deadlineMissed(deadline, span.end)) out.set(`deadline ${item.id}`, { itemId: item.id, kind: 'deadline', message: `${name} : fin le ${formatDateFr(span.end)}, date limite le ${formatDateFr(deadline)}` });
      if (constraint && !spans.parentIds.has(item.id) && constraintBreach(constraint, span, calendarOf(item)) !== null) out.set(`constraint ${item.id}`, { itemId: item.id, kind: 'constraint', message: `${name} : ${constraintWords(constraint)}` });
    }
    return out;
  };
  const [was, now] = [missed(before), missed(after)];
  return { limits: [...now].flatMap(([key, x]) => (was.has(key) ? [] : [x])), limitsKept: [...was.keys()].filter((k) => !now.has(k)).length };
}

/** Périodes où une personne passerait en surcharge, et nombre de surcharges qui disparaîtraient. */
export function loadChange(before: SharedWorkload, after: SharedWorkload): Pick<ProjectShiftTrial, 'overloads' | 'relieved'> {
  const keys = (w: SharedWorkload) => {
    const out = new Map<string, { resource: string; unit: string; label: string }>();
    for (const g of w.groups)
      for (const r of g.resources)
        for (const c of r.cells) if (c.overload) out.set(JSON.stringify([g.unit, r.resource, c.period]), { resource: r.label, unit: g.unit, label: g.periods.find((p) => p.key === c.period)?.label ?? c.period });
    return out;
  };
  const [was, now] = [keys(before), keys(after)];
  const people = new Map<string, ProjectShiftTrial['overloads'][number]>();
  for (const [key, x] of now) {
    if (was.has(key)) continue;
    const who = JSON.stringify([x.unit, x.resource]);
    const row = people.get(who) ?? { resource: x.resource, unit: x.unit, periods: [] };
    row.periods.push(x.label);
    people.set(who, row);
  }
  return { overloads: [...people.values()].sort((a, b) => a.resource.localeCompare(b.resource, 'fr')), relieved: [...was.keys()].filter((k) => !now.has(k)).length };
}

