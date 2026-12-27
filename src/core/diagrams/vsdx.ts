/**
 * Conversion d'un schéma vers le graphe de l'écrivain `.vsdx` existant (`core/formats/vsdx-writer.ts`, **inchangé**).
 * L'écrivain recalcule la disposition (colonnes) et ne dessine que des rectangles : positions, losanges de décision,
 * couleurs et couloirs sont **perdus** ; la topologie (nœuds, liens, libellés) est gardée. La forme et le couloir d'une
 * étape de procédure sont donc écrits dans son libellé, pour ne pas disparaître. L'écran et le guide le disent.
 * Aucun identifiant de tâche (`itemId`) ni titre de tâche n'est écrit.
 */
import type { VsdxGraph } from '../formats/vsdx-writer';
import { shapeOf } from './geometry';
import { DIAGRAM_SHAPES, type DiagramModel, type DiagramShape } from './model';
import { SHAPE_NAMES } from './shapes';
import { displayLabel } from './svg-writer';

const PREFIX: Readonly<Record<DiagramShape, string>> = { ...(Object.fromEntries(DIAGRAM_SHAPES.map((s) => [s, `${SHAPE_NAMES[s]} : `])) as Record<DiagramShape, string>), step: '', topic: '', person: '' };

export function diagramToVsdxGraph(model: DiagramModel, title: string): VsdxGraph {
  const lanes = new Map((model.lanes ?? []).map((l) => [l.id, l.label]));
  const nodes = model.nodes.map((n) => {
    const lane = n.lane !== undefined && lanes.has(n.lane) ? ` [${displayLabel(lanes.get(n.lane)!)}]` : '';
    return { id: n.id, label: `${PREFIX[shapeOf(model, n)]}${displayLabel(n.label)}${n.detail?.trim() ? ` (${n.detail.trim()})` : ''}${lane}` };
  });
  const ids = new Set(model.nodes.map((n) => n.id));
  const edges: { from: string; to: string; label?: string }[] = [];
  // Carte d'idées, organigramme : l'arbre devient des liens du parent vers l'enfant.
  for (const n of model.nodes) if (n.parent !== undefined && ids.has(n.parent)) edges.push({ from: n.parent, to: n.id });
  for (const e of model.edges) edges.push(e.label?.trim() ? { from: e.from, to: e.to, label: e.label.trim() } : { from: e.from, to: e.to });
  return { title: title.trim() || 'Schéma', nodes, edges };
}
