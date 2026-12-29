/**
 * Passage du modèle du produit vers les nœuds et liens de la brique d'affichage (chantier SCHEMAS). Sens unique : le modèle du
 * produit est la seule vérité ; **le format de la brique n'est jamais rangé** ni relu. Fonctions pures (types de la brique seuls).
 */
import { MarkerType, type Edge, type Node } from '@xyflow/react';
import { diagramBounds, displayLabel, laneBands, LANE_HEADER, nodeBox, SHAPE_NAMES, shapeOf, type DiagramColor, type DiagramModel, type DiagramShape } from '../../../core/diagrams';
import type { TaskFact } from './task-fact';

export interface DiagramNodeData extends Record<string, unknown> {
  label: string;
  shape: DiagramShape;
  color: DiagramColor;
  w: number;
  h: number;
  /** Libellé de la tâche reliée tel que l'écran peut le montrer (titre lu, ou libellé neutre) ; `null` : branche libre. */
  task: string | null;
  /** Données de la tâche choisies pour ce schéma (D-723), lues à l'instant. */
  facts: readonly TaskFact[];
  /** Fonction d'une personne (organigramme). */
  detail: string | null;
  /** Organigramme : les liens partent du bas et arrivent en haut. */
  vertical: boolean;
  connectable: boolean;
}


export interface LaneNodeData extends Record<string, unknown> {
  label: string;
  w: number;
  h: number;
  header: number;
}

export type DiagramFlowNode = Node<DiagramNodeData, 'diagram'> | Node<LaneNodeData, 'lane'>;

export const laneNodeId = (laneId: string) => `lane:${laneId}`;

export function toFlowNodes(model: DiagramModel, selectedId: string | null, taskLabelOf: (itemId: string) => string, readOnly: boolean, taskFactsOf: (itemId: string) => readonly TaskFact[] = () => []): DiagramFlowNode[] {
  const out: DiagramFlowNode[] = [];
  const bands = laneBands(model);
  if (bands.length > 0) {
    const bounds = diagramBounds(model, bands);
    for (const band of bands) {
      out.push({
        id: laneNodeId(band.id),
        type: 'lane',
        position: { x: bounds.x, y: band.y },
        data: { label: displayLabel(band.label), w: bounds.w, h: band.h, header: LANE_HEADER },
        draggable: false,
        selectable: false,
        connectable: false,
        focusable: false,
        zIndex: -1,
        ariaLabel: `Couloir : ${displayLabel(band.label)}`,
      });
    }
  }
  for (const n of model.nodes) {
    const box = nodeBox(model, n);
    const shape = shapeOf(model, n);
    const task = n.itemId === undefined ? null : taskLabelOf(n.itemId);
    const facts = n.itemId === undefined || !model.show ? [] : taskFactsOf(n.itemId);
    const detail = n.detail?.trim() || null;
    out.push({
      id: n.id,
      type: 'diagram',
      position: { x: n.x, y: n.y },
      data: { label: displayLabel(n.label), shape, color: n.color ?? 'neutral', w: box.w, h: box.h, task, facts, detail, vertical: model.kind === 'orgchart', connectable: !readOnly },
      width: box.w,
      height: box.h,
      draggable: !readOnly,
      selected: n.id === selectedId,
      focusable: false,
      zIndex: 1,
      ariaLabel: `${SHAPE_NAMES[shape]} : ${displayLabel(n.label)}${detail ? `, ${detail}` : ''}${task ? `, reliée à la tâche ${task}` : ''}${facts.length ? `, ${facts.map((f) => f.text).join(', ')}` : ''}`,
    });
  }
  return out;
}

export function toFlowEdges(model: DiagramModel): Edge[] {
  const ids = new Set(model.nodes.map((n) => n.id));
  const heights = new Map(model.nodes.map((n) => [n.id, nodeBox(model, n).h]));
  const out: Edge[] = [];
  // Arbre (carte d'idées, organigramme) : traits sans pointe, du parent à l'enfant.
  for (const n of model.nodes) {
    if (n.parent === undefined || !ids.has(n.parent)) continue;
    out.push({ id: `p:${n.id}`, source: n.parent, target: n.id, type: model.kind === 'orgchart' ? 'step' : 'straight', selectable: false, focusable: false, className: 'diagram-edge diagram-edge--tree' });
  }
  for (const e of model.edges) {
    if (!ids.has(e.from) || !ids.has(e.to)) continue;
    const label = e.label?.trim();
    out.push({
      id: `e:${e.from}>${e.to}`,
      source: e.from,
      target: e.to,
      type: 'link',
      selectable: false,
      focusable: false,
      className: 'diagram-edge diagram-edge--link',
      data: { sourceHeight: heights.get(e.from), targetHeight: heights.get(e.to) },
      markerEnd: { type: MarkerType.ArrowClosed, width: 18, height: 18 },
      ...(label ? { label } : {}),
    });
  }
  return out;
}
