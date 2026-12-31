/**
 * Suite des gestes du planning que l'on peut annuler puis rétablir (D-940, UC-16), sans React et sans appel : le dernier geste s'annule d'abord, le dernier
 * annulé se rétablit d'abord. Un geste nouveau efface ce qui pouvait être rétabli. La suite vit avec l'écran : rien n'est enregistré.
 */
import type { Item } from '../../../../core/contracts/entities';
import type { GanttUndo, LinkUndo, Reverted } from '../gantt/gantt-write';

/** Gestes gardés ; au-delà, les plus anciens sont oubliés. */
export const PLAN_UNDO_MAX = 20;

export interface PlanStep {
  undo: GanttUndo;
  /** Ce que le geste avait dit (« A-3 déplacé… »), pour nommer ce que le bouton annule. */
  text: string;
}

export interface PlanHistory {
  past: readonly PlanStep[];
  future: readonly PlanStep[];
}

export const EMPTY_HISTORY: PlanHistory = { past: [], future: [] };

export const pushStep = (h: PlanHistory, step: PlanStep): PlanHistory => ({ past: [...h.past, step].slice(-PLAN_UNDO_MAX), future: [] });

const relink = (u: GanttUndo, from: string, to: string): GanttUndo => {
  if (u.kind === 'shift') return { ...u, ...(u.link ? { link: relink(u.link, from, to) as LinkUndo } : {}), ...(u.links ? { links: u.links.map((l) => relink(l, from, to) as LinkUndo) } : {}) };
  return 'linkId' in u && u.linkId === from ? { ...u, linkId: to } : u;
};

/** Après « Annuler » (`undo`) ou « Rétablir » (`redo`) du dernier geste de sa suite : son inverse passe dans l'autre ; refusé pour de bon, il est oublié. */
export function afterRevert(h: PlanHistory, way: 'undo' | 'redo', r: Reverted): PlanHistory {
  const [from, other] = way === 'undo' ? [h.past, h.future] : [h.future, h.past];
  const step = from.at(-1);
  if (!step || r.again === true) return h;
  const moved = r.ok && r.inverse ? [...other, { undo: r.inverse, text: step.text }] : other;
  const renamed = r.ok ? [...(r.relinked ? [r.relinked] : []), ...(r.relinks ?? [])] : [];
  // Ce qu'un refus passager a laissé en place garde sa chance : le reste du geste demeure dans sa suite.
  const kept = r.ok && r.rest ? [{ undo: r.rest, text: step.text }] : [];
  const sides = [[...from.slice(0, -1), ...kept], moved].map((side) => side.map((s) => (renamed.length === 0 ? s : { ...s, undo: renamed.reduce((u, { from: was, to }) => relink(u, was, to), s.undo) })));
  return way === 'undo' ? { past: sides[0]!, future: sides[1]! } : { past: sides[1]!, future: sides[0]! };
}

/**
 * Un élément vient d'être écrit d'ici : un ajout encore dans la suite se retire tant que toutes les écritures faites depuis sont les nôtres (sa révision
 * avance d'une en une) ; changé par quelqu'un d'autre entre-temps, il ne se retire plus.
 */
export function afterSave(h: PlanHistory, item: Pick<Item, 'id' | 'rev'>): PlanHistory {
  const follows = (s: PlanStep): boolean => s.undo.kind === 'created' && s.undo.itemId === item.id && item.rev === s.undo.rev + 1;
  if (!h.past.some(follows)) return h;
  return { ...h, past: h.past.map((s) => (follows(s) ? { ...s, undo: { ...s.undo, rev: item.rev } as GanttUndo } : s)) };
}
