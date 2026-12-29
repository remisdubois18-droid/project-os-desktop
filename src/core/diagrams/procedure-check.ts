/**
 * Contrôle d'une procédure (D-962) : étapes isolées, sans suite, jamais atteintes, décisions incomplètes. Ce sont des remarques, jamais un
 * refus : une procédure imparfaite s'enregistre. Un commentaire n'est pas une étape ; un écrit, une donnée ou une base peut n'avoir qu'un lien ;
 * un renvoi se poursuit ailleurs. Fonctions pures, itératives.
 */
import { shapeOf } from './geometry';
import { procedureOrder } from './outline';
import type { DiagramModel, DiagramShape } from './model';

export type ProcedureProblem = 'isolated' | 'no-next' | 'no-entry' | 'loop' | 'one-way' | 'unsaid' | 'end-goes-on';

export const PROCEDURE_PROBLEM_LABELS: Readonly<Record<ProcedureProblem, string>> = {
  isolated: 'isolée : aucun lien ne la touche',
  'no-next': 'sans suite : reliez-la à la suivante, ou donnez-lui la forme Fin',
  'no-entry': 'rien n’y mène : reliez une étape à celle-ci, ou donnez-lui la forme Début',
  loop: 'on n’y arrive jamais depuis le début',
  'one-way': 'décision avec une seule suite',
  unsaid: 'décision dont une suite n’a pas de réponse écrite sur sa flèche',
  'end-goes-on': 'une fin d’où part une flèche',
};

export interface ProcedureIssue {
  nodeId: string;
  problem: ProcedureProblem;
}

/** Formes posées à côté du déroulé : un seul lien leur suffit. */
const BESIDE: ReadonlySet<DiagramShape> = new Set(['document', 'data', 'database']);

/** Remarques, dans l'ordre de lecture ; une par étape. Une autre sorte de schéma n'en a aucune. */
export function procedureIssues(model: DiagramModel): ProcedureIssue[] {
  if (model.kind !== 'procedure') return [];
  const steps = procedureOrder(model).filter((n) => shapeOf(model, n) !== 'note');
  if (steps.length < 2) return [];
  const next = new Map(steps.map((n) => [n.id, [] as { to: string; label: string }[]]));
  const entries = new Map(steps.map((n) => [n.id, 0]));
  for (const e of model.edges) {
    if (!next.has(e.from) || !next.has(e.to)) continue;
    next.get(e.from)!.push({ to: e.to, label: e.label?.trim() ?? '' });
    entries.set(e.to, entries.get(e.to)! + 1);
  }
  const found = new Map<string, ProcedureProblem>();
  // Départs : les débuts, les renvois, et tout ce que rien n'atteint (déjà signalé pour soi, sa suite ne l'est pas).
  const reached = new Set<string>();
  const queue: string[] = [];
  for (const n of steps) {
    const shape = shapeOf(model, n);
    const [out, into] = [next.get(n.id)!, entries.get(n.id)!];
    if (into === 0 || shape === 'start' || shape === 'reference') queue.push(n.id);
    if (out.length === 0 && into === 0) found.set(n.id, 'isolated');
    else if (shape === 'end' && out.length > 0) found.set(n.id, 'end-goes-on');
    else if (into === 0 && shape !== 'start' && shape !== 'reference' && !BESIDE.has(shape)) found.set(n.id, 'no-entry');
    else if (out.length === 0 && shape !== 'end' && shape !== 'reference' && !BESIDE.has(shape)) found.set(n.id, 'no-next');
    else if (shape === 'decision' && out.length === 1) found.set(n.id, 'one-way');
    else if (shape === 'decision' && out.some((o) => o.label === '')) found.set(n.id, 'unsaid');
  }
  for (const id of queue) reached.add(id);
  for (let k = 0; k < queue.length; k++) {
    for (const { to } of next.get(queue[k]!)!) {
      if (reached.has(to)) continue;
      reached.add(to);
      queue.push(to);
    }
  }
  for (const n of steps) if (!reached.has(n.id)) found.set(n.id, 'loop');
  return steps.flatMap((n) => (found.has(n.id) ? [{ nodeId: n.id, problem: found.get(n.id)! }] : []));
}
