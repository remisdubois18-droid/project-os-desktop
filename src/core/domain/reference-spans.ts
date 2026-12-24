/**
 * Périodes d'une référence de projet (UC-19, D-329 (3)), pour les montrer dans le Gantt sous la barre actuelle (« planning de référence » de Microsoft
 * Project) : noyau pur, sans base ni horloge. Aucune méthode nouvelle : la comparaison rendue par `baselines.compare` (`compareBaseline` du noyau)
 * dit, pour chaque élément, le début et l'échéance de la référence **quand ils ont changé** ; un élément qui n'y est ni ajouté ni changé sur ces
 * dates avait, à la référence, les dates qu'il a aujourd'hui (même lecture que `snapshotItems` : rôles `start` puis `date`, `due` puis `date`).
 *
 * Période : la même règle que `planningSpan` (une seule date : elle sert de début et de fin ; deux dates inversées remises dans l'ordre). Élément ajouté
 * depuis la référence : aucune période (`absent`). Élément sans date à la référence : `null`.
 *
 * Parent (élément qui a des sous-éléments parmi `current`) : comme sa barre actuelle (`wbs-rollup.ts`), sa période à la référence va du début le plus
 * tôt à la fin la plus tardive de ses sous-éléments à la référence (annulés aujourd'hui exclus, arbre d'aujourd'hui) ; sans aucun sous-élément daté à la
 * référence, ses propres dates.
 */
import type { BaselineComparison, Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { snapshotItems } from './baselines';
import { isIsoDate } from './dates';
import { findType, stateCategory } from './method-model';
import { oneDayDecision } from './workday-spans';

export type ReferenceSpan = { start: string; end: string } | null | 'absent';

export function referenceSpans(def: MethodDefinition, cmp: Pick<BaselineComparison, 'added' | 'changed'>, current: readonly Item[]): Map<string, ReferenceSpan> {
  const added = new Set(cmp.added.map((a) => a.id));
  const changed = new Map(cmp.changed.map((c) => [c.id, c.changes]));
  const out = new Map<string, ReferenceSpan>();
  for (const now of snapshotItems(def, [...current])) {
    if (added.has(now.id)) {
      out.set(now.id, 'absent');
      continue;
    }
    let start = now.start;
    let due = now.due;
    for (const ch of changed.get(now.id) ?? []) {
      const was = isIsoDate(ch.baseline) ? ch.baseline : null;
      if (ch.field === 'start') start = was;
      if (ch.field === 'due') due = was;
    }
    const s = start ?? due;
    const e = oneDayDecision(findType(def, now.typeKey)) ? s : (due ?? start);
    out.set(now.id, s && e ? (s <= e ? { start: s, end: e } : { start: e, end: s }) : null);
  }
  const ids = new Set(out.keys());
  const children = new Map<string, string[]>();
  // Comme la barre actuelle (`wbs-rollup.ts`) : un sous-élément annulé ne compte pas dans la barre de son parent.
  const cancelled = (i: Item): boolean => stateCategory(def, i.typeKey, i.state) === 'cancelled';
  for (const i of current) if (ids.has(i.id) && !cancelled(i) && i.parentId && i.parentId !== i.id && ids.has(i.parentId)) children.set(i.parentId, [...(children.get(i.parentId) ?? []), i.id]);
  const done = new Map<string, ReferenceSpan>();
  const rolled = (id: string, path: Set<string>): ReferenceSpan => {
    if (done.has(id)) return done.get(id)!;
    const own = out.get(id)!;
    const kids: { start: string; end: string }[] = [];
    path.add(id);
    for (const k of children.get(id) ?? []) {
      if (path.has(k)) continue;
      const c = rolled(k, path);
      if (c && c !== 'absent') kids.push(c);
    }
    path.delete(id);
    const r: ReferenceSpan =
      kids.length > 0 ? { start: kids.reduce((m, c) => (c.start < m ? c.start : m), kids[0]!.start), end: kids.reduce((m, c) => (c.end > m ? c.end : m), kids[0]!.end) } : own;
    done.set(id, r);
    return r;
  };
  for (const id of children.keys()) out.set(id, rolled(id, new Set()));
  return out;
}
