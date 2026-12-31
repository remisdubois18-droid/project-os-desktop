/**
 * Passage du modèle du produit vers les nœuds et liens de la brique d'affichage (chantier SCHEMAS). Sens unique : le modèle du
 * produit est la seule vérité ; **le format de la brique n'est jamais rangé** ni relu. Fonctions pures (types de la brique seuls).
 */
import { MarkerType, type Edge, type Node } from '@xyflow/react';
import { diagramBounds, displayLabel, laneBands, labelSides, LANE_HEADER, linkDetours, nodeBox, SHAPE_NAMES, shapeOf, type DiagramColor, type DiagramModel, type DiagramShape } from '../../../core/diagrams';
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
  /** Remarque du contrôle de la procédure (D-962) ; `null` : rien à signaler. */
  issue: string | null;
  /** Côtés où « + » crée la forme suivante (D-961) ; vide hors d'une forme choisie seule. */
  next: readonly ('right' | 'bottom')[];
}

const NOT_ADDED: DiagramNodeData['next'] = [];
const NONE: ReadonlyMap<string, string> = new Map();


export interface LaneNodeData extends Record<string, unknown> {
  label: string;
  w: number;
  h: number;
  header: number;
}

export type DiagramFlowNode = Node<DiagramNodeData, 'diagram'> | Node<LaneNodeData, 'lane'>;

export const laneNodeId = (laneId: string, again = 0) => `lane:${laneId}${again > 0 ? `:${again}` : ''}`;

/** `selected` : la forme choisie, ou plusieurs (D-960). */
export function toFlowNodes(model: DiagramModel, selected: string | readonly string[] | null, taskLabelOf: (itemId: string) => string, readOnly: boolean, taskFactsOf: (itemId: string) => readonly TaskFact[] = () => [], issues: ReadonlyMap<string, string> = NONE, nextOf: (id: string) => DiagramNodeData['next'] = () => NOT_ADDED): DiagramFlowNode[] {
  const chosen = new Set(selected === null ? [] : typeof selected === 'string' ? [selected] : selected);
  const out: DiagramFlowNode[] = [];
  const bands = laneBands(model);
  if (bands.length > 0) {
    const bounds = diagramBounds(model, bands);
    for (const band of bands) {
      out.push({
        id: laneNodeId(band.id, band.again),
        type: 'lane',
        position: { x: bounds.x, y: band.y },
        data: { label: displayLabel(band.label), w: bounds.w, h: band.h, header: LANE_HEADER },
        draggable: false,
        selectable: false,
        connectable: false,
        focusable: false,
        zIndex: -1,
        // Le fond d'un couloir laisse passer les gestes : cadre de choix, forme lâchée.
        style: { pointerEvents: 'none' },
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
      data: { label: displayLabel(n.label), shape, color: n.color ?? 'neutral', w: box.w, h: box.h, task, facts, detail, vertical: model.kind === 'orgchart', connectable: !readOnly, issue: issues.get(n.id) ?? null, next: !readOnly && chosen.size === 1 && chosen.has(n.id) ? nextOf(n.id) : NOT_ADDED },
      width: box.w,
      height: box.h,
      draggable: !readOnly,
      selected: chosen.has(n.id),
      focusable: false,
      zIndex: 1,
      ariaLabel: `${SHAPE_NAMES[shape]} : ${displayLabel(n.label)}${detail ? `, ${detail}` : ''}${task ? `, reliée à la tâche ${task}` : ''}${facts.length ? `, ${facts.map((f) => f.text).join(', ')}` : ''}${issues.has(n.id) ? `, à vérifier : ${issues.get(n.id)}` : ''}`,
    });
  }
  return out;
}

export const linkId = (from: string, to: string) => `e:${from}>${to}`;

/** `selected` : flèche choisie (D-961). */
export function toFlowEdges(model: DiagramModel, selected: { from: string; to: string } | null = null): Edge[] {
  const ids = new Set(model.nodes.map((n) => n.id));
  const diamonds = new Set(model.nodes.filter((n) => shapeOf(model, n) === 'decision').map((n) => n.id));
  const out: Edge[] = [];
  // Arbre (carte d'idées, organigramme) : traits sans pointe, du parent à l'enfant.
  for (const n of model.nodes) {
    if (n.parent === undefined || !ids.has(n.parent)) continue;
    out.push({ id: `p:${n.id}`, source: n.parent, target: n.id, type: model.kind === 'orgchart' ? 'step' : 'straight', selectable: false, focusable: false, className: 'diagram-edge diagram-edge--tree' });
  }
  const [detours, sides] = [linkDetours(model), labelSides(model)];
  for (const [k, e] of model.edges.entries()) {
    if (!ids.has(e.from) || !ids.has(e.to)) continue;
    const label = e.label?.trim();
    out.push({
      id: linkId(e.from, e.to),
      source: e.from,
      target: e.to,
      type: 'link',
      selectable: false,
      focusable: false,
      className: `diagram-edge diagram-edge--link${selected?.from === e.from && selected.to === e.to ? ' is-selected' : ''}`,
      data: { fromDiamond: diamonds.has(e.from), toDiamond: diamonds.has(e.to), elbow: e.route === 'elbow', detour: detours[k], side: sides[k] },
      markerEnd: { type: MarkerType.ArrowClosed, width: 18, height: 18 },
      ...(label ? { label } : {}),
    });
  }
  return out;
}
