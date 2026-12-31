/** Lignes du planning rangées par la personne (D-945) : la place la plus récente de chacune, même avant la relecture, et l'écriture en un seul lot. */
import { useMemo, useRef } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { GanttRow } from '../gantt/gantt-model';
import { writePlaces, type Atomic, type GanttCall, type GanttUndo, type Outcome } from '../gantt/gantt-write';
import { planRowDrop, planRowMove, shownAbove, topPicked, type RowMove, type RowPlan, type RowSide, type RowsInput } from './plan-rows';

export interface PlanRowsProps {
  /** Éléments du projet ; un tableau neuf dit qu'ils ont été relus. */
  projectItems: readonly Item[];
  viewItems: readonly Item[];
  rows: readonly Pick<GanttRow, 'id' | 'phase'>[];
  picked: ReadonlySet<string>;
  /** Ce qui empêche de ranger, sinon `null`. */
  refusal: (id: string) => string | null;
  refOf: (id: string) => string;
  say: (text: string) => void;
  write: (work: (call: GanttCall, atomic: Atomic<GanttCall>) => Promise<Outcome<GanttUndo>>, text: string) => void;
}

const MOVED: Readonly<Record<RowMove, string>> = { up: 'montée', down: 'descendue', in: 'mise sous la ligne du dessus', out: 'remontée d’un niveau' };

export function usePlanRows(p: PlanRowsProps) {
  // Un rangement ne change pas la révision d'une fiche : la place écrite est gardée ici jusqu'à la relecture des éléments.
  const placed = useRef({ of: p.projectItems, map: new Map<string, Item>() });
  if (placed.current.of !== p.projectItems) placed.current = { of: p.projectItems, map: new Map() };
  const input = (): RowsInput => {
    const fresh = (i: Item) => placed.current.map.get(i.id) ?? i;
    return { items: p.viewItems.map(fresh), projectItems: p.projectItems.map(fresh), rows: p.rows };
  };
  const apply = (ids: readonly string[], plan: RowPlan, done: string) => {
    const refused = ids.map(p.refusal).find((x) => x !== null);
    if (refused) return p.say(refused);
    if (!plan.ok) return p.say(plan.why);
    if (plan.steps.length === 0) return;
    const text = ids.length === 1 ? `Ligne ${p.refOf(ids[0]!)} ${done}.` : `${ids.length} lignes ${done.replace(/^(montée|descendue|mise|remontée|rangée)/, '$1s')}.`;
    p.write((_call, atomic) => writePlaces(plan.steps, atomic, (saved) => placed.current.map.set(saved.id, saved)), text);
  };
  const top = useMemo(() => topPicked({ items: p.viewItems, projectItems: p.projectItems, rows: p.rows }, p.picked), [p.viewItems, p.projectItems, p.rows, p.picked]);
  const placedNow = (saved: Item): void => void placed.current.map.set(saved.id, saved);
  return {
    /** Place remise par « Annuler » ou « Rétablir ». */
    placed: placedNow,
    above: (id: string): string | null => shownAbove(input(), id),
    /** Range les lignes choisies (ou `id` seule, si elle n'est pas choisie). */
    move: (how: RowMove, id?: string) => {
      const ids = id === undefined || top.includes(id) ? top : [id];
      if (ids.length > 0) apply(ids, planRowMove(input(), ids, how), MOVED[how]);
    },
    drop: (id: string, target: string, side: RowSide) => {
      const ids = top.includes(id) ? top : [id];
      apply(ids, planRowDrop(input(), ids, target, side), side === 'inside' ? `mise sous ${p.refOf(target)}` : `rangée ${side === 'before' ? 'avant' : 'après'} ${p.refOf(target)}`);
    },
  };
}
