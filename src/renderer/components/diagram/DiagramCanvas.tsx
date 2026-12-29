/**
 * Canevas d'un schéma (chantier SCHEMAS) : affichage par React Flow du modèle du produit. Le canevas ne garde aucune vérité :
 * il reçoit le modèle, signale un geste (sélection, fin de glisser, liaison) et l'écran applique l'opération pure
 * correspondante (`features/diagrams/model-ops.ts`).
 *
 * Sûreté : tout libellé est rendu par React **en texte** (jamais `innerHTML` ni `dangerouslySetInnerHTML`) ; aucune image,
 * aucun lien, aucune ressource n'est chargé depuis le contenu d'un schéma. `proOptions` n'est pas employé : la mention
 * « React Flow » reste (question 1 de la fiche du chantier). Seul ce dossier importe `@xyflow/react` et sa feuille.
 *
 * Clavier : les gestes au clavier sont portés par l'éditeur (plan du schéma, raccourcis Alt + touche) ; les raccourcis propres
 * à la brique sont coupés (`disableKeyboardA11y`) pour qu'une touche n'ait jamais deux effets.
 */
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { applyNodeChanges, Background, BaseEdge, Controls, getStraightPath, Handle, Position, ReactFlow, type AriaLabelConfig, type ColorMode, type EdgeProps, type NodeChange, type NodeProps, type ReactFlowInstance } from '@xyflow/react';
import { placeLabel, shapeDrawing, type DiagramModel } from '../../../core/diagrams';
import { toFlowEdges, toFlowNodes, type DiagramFlowNode, type DiagramNodeData, type LaneNodeData } from './flow';
import type { TaskFact } from './task-fact';
import './diagram.css';

/** Libellés de la brique, en français (lus par les lecteurs d'écran). */
export const ARIA_FR: Partial<AriaLabelConfig> = {
  'node.a11yDescription.default': 'Les gestes au clavier se font depuis le plan du schéma : Alt + flèches pour déplacer, F2 pour renommer, Suppr pour supprimer.',
  'node.a11yDescription.keyboardDisabled': 'Les gestes au clavier se font depuis le plan du schéma : Alt + flèches pour déplacer, F2 pour renommer, Suppr pour supprimer.',
  'node.a11yDescription.ariaLiveMessage': ({ direction, x, y }) => `Nœud déplacé ${direction}. Nouvelle position : ${Math.round(x)}, ${Math.round(y)}.`,
  'edge.a11yDescription.default': 'Lien entre deux nœuds. Les liens se retirent depuis le panneau du nœud.',
  'controls.ariaLabel': 'Affichage du schéma',
  'controls.zoomIn.ariaLabel': 'Agrandir',
  'controls.zoomOut.ariaLabel': 'Réduire',
  'controls.fitView.ariaLabel': 'Tout afficher',
  'controls.interactive.ariaLabel': 'Verrouiller ou déverrouiller le schéma',
  'minimap.ariaLabel': 'Vue d’ensemble',
  'handle.ariaLabel': 'Point de liaison',
};
const ATTRIBUTION_LABEL = 'Schéma dessiné avec la bibliothèque React Flow';

/** Thème posé par `shell/theme.ts` sur la racine (`data-theme`) ; suivi en direct. */
export function useColorMode(): ColorMode {
  const read = (): ColorMode => (globalThis.document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  const [mode, setMode] = useState<ColorMode>(read);
  useEffect(() => {
    const observer = new MutationObserver(() => setMode(read()));
    observer.observe(globalThis.document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);
  return mode;
}

const DiagramNodeView = memo(function DiagramNodeView({ id, data, selected }: NodeProps & { data: DiagramNodeData }) {
  // Formes ajoutées (D-722) : même contour que l'export.
  const drawn = shapeDrawing(data.shape, data.w, data.h);
  return (
    <div className={`diagram-node diagram-node--${data.shape}${drawn ? ' diagram-node--drawn' : ''} diagram-color--${data.color}${selected ? ' is-selected' : ''}`} style={{ width: data.w, height: data.h }} data-diagram-node={id} data-shape={data.shape} data-selected={selected ? 'true' : 'false'}>
      <Handle type="target" position={data.vertical ? Position.Top : Position.Left} isConnectable={data.connectable} />
      {drawn ? (
        <svg className="diagram-node__drawing" width={data.w} height={data.h} aria-hidden="true">
          <path d={drawn.outline} />
          {drawn.lines && <path d={drawn.lines} className="diagram-node__lines" />}
        </svg>
      ) : (
        <span className="diagram-node__shape" aria-hidden="true" />
      )}
      <span className="diagram-node__text" style={drawn ? { maxWidth: data.w * drawn.textWidth, ...(drawn.textTop ? { marginTop: drawn.textTop, maxHeight: data.h - drawn.textTop - 6 } : {}) } : undefined}>
        <span className="diagram-node__label">{data.label}</span>
        {data.detail !== null && <span className="diagram-node__detail">{data.detail}</span>}
        {data.task !== null && (
          <span className="diagram-node__task" data-diagram-task={id}>
            {data.task}
          </span>
        )}
      </span>
      {data.facts.length > 0 && (
        <span className="diagram-node__facts" data-diagram-facts={id}>
          {data.facts.map((f) => (
            <span key={f.text} className={f.late ? 'diagram-node__fact is-late' : 'diagram-node__fact'}>
              {f.text}
            </span>
          ))}
        </span>
      )}
      <Handle type="source" position={data.vertical ? Position.Bottom : Position.Right} isConnectable={data.connectable} />
    </div>
  );
});

const LaneNodeView = memo(function LaneNodeView({ data }: NodeProps & { data: LaneNodeData }) {
  return (
    <div className="diagram-lane" style={{ width: data.w, height: data.h }}>
      <span className="diagram-lane__header" style={{ width: data.header }}>
        {data.label}
      </span>
    </div>
  );
});

/** Lien libre : son étiquette laisse voir le trait et sa pointe, à la même place que dans l'export. */
const LinkEdgeView = memo(function LinkEdgeView({ sourceX, sourceY, targetX, targetY, label, markerEnd, data }: EdgeProps) {
  const [path] = getStraightPath({ sourceX, sourceY, targetX, targetY });
  const { sourceHeight = 0, targetHeight = 0 } = (data ?? {}) as { sourceHeight?: number; targetHeight?: number };
  if (typeof label !== 'string') return <BaseEdge path={path} {...(markerEnd ? { markerEnd } : {})} />;
  const { box } = placeLabel(label, { x: sourceX, y: sourceY }, { x: targetX, y: targetY }, Math.min(sourceY - sourceHeight / 2, targetY - targetHeight / 2));
  return <BaseEdge path={path} label={label} labelX={box.x + box.w / 2} labelY={box.y + box.h / 2} {...(markerEnd ? { markerEnd } : {})} />;
});

const NODE_TYPES = { diagram: DiagramNodeView, lane: LaneNodeView };
const EDGE_TYPES = { link: LinkEdgeView };

export interface DiagramCanvasProps {
  model: DiagramModel;
  selectedId: string | null;
  readOnly: boolean;
  /** Nom accessible du canevas (titre du schéma). */
  label: string;
  /** Libellé affichable d'une tâche reliée (titre lu sous contrôle d'accès, ou libellé neutre). */
  taskLabelOf(itemId: string): string;
  /** Données de la tâche à montrer sous sa forme (D-723), selon le choix du schéma. */
  taskFactsOf?(itemId: string): readonly TaskFact[];
  onSelect(id: string | null): void;
  /** Fin d'un glisser : nouvelle position du nœud. */
  onPlace(id: string, x: number, y: number): void;
  /** Liaison tirée à la souris d'un nœud vers un autre. */
  onLink(from: string, to: string): void;
  /** Double clic sur un nœud : son libellé passe en saisie. */
  onRename?(id: string): void;
  /** Change à chaque disposition automatique : le dessin est recadré. */
  fitAgain?: number;
}

export default function DiagramCanvas({ model, selectedId, readOnly, label, taskLabelOf, taskFactsOf, onSelect, onPlace, onLink, onRename, fitAgain = 0 }: DiagramCanvasProps) {
  const colorMode = useColorMode();
  const root = useRef<HTMLDivElement>(null);
  const fromModel = useMemo(() => toFlowNodes(model, selectedId, taskLabelOf, readOnly, taskFactsOf), [model, selectedId, taskLabelOf, readOnly, taskFactsOf]);
  const edges = useMemo(() => toFlowEdges(model), [model]);
  // Copie locale le temps d'un glisser ; toute nouvelle version du modèle la remplace.
  const [nodes, setNodes] = useState<DiagramFlowNode[]>(fromModel);
  useEffect(() => setNodes(fromModel), [fromModel]);

  // Un nœud ou un couloir ajouté ou retiré, un schéma disposé : le dessin est recadré pour que tout reste visible (après la mesure des nœuds).
  const flow = useRef<ReactFlowInstance<DiagramFlowNode> | null>(null);
  const count = `${model.nodes.length}/${model.lanes?.length ?? 0}/${fitAgain}`;
  useEffect(() => {
    const timer = globalThis.setTimeout(() => void flow.current?.fitView({ padding: 0.2, maxZoom: 1 }), 50);
    return () => globalThis.clearTimeout(timer);
  }, [count]);

  // La mention de la bibliothèque reste ; son nom accessible est mis en français.
  useEffect(() => {
    root.current?.querySelector('.react-flow__attribution a')?.setAttribute('aria-label', ATTRIBUTION_LABEL);
  });

  return (
    <div className="diagram-canvas" ref={root} role="group" aria-label={`Dessin du schéma « ${label} »`} data-testid="diagram-canvas" data-color-mode={colorMode}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        colorMode={colorMode}
        onInit={(instance) => {
          flow.current = instance;
        }}
        ariaLabelConfig={ARIA_FR}
        onNodesChange={(changes: NodeChange<DiagramFlowNode>[]) => setNodes((current) => applyNodeChanges(changes.filter((c) => c.type === 'position' || c.type === 'dimensions'), current))}
        onNodeClick={(_event, node) => {
          if (node.type === 'diagram') onSelect(node.id);
        }}
        onNodeDoubleClick={(_event, node) => {
          if (!readOnly && node.type === 'diagram') onRename?.(node.id);
        }}
        onPaneClick={() => onSelect(null)}
        onNodeDragStop={(_event, node) => {
          if (node.type === 'diagram') onPlace(node.id, node.position.x, node.position.y);
        }}
        onConnect={(c) => {
          if (c.source && c.target) onLink(c.source, c.target);
        }}
        nodesDraggable={!readOnly}
        nodesConnectable={!readOnly}
        nodesFocusable={false}
        edgesFocusable={false}
        elementsSelectable
        disableKeyboardA11y
        deleteKeyCode={null}
        selectionKeyCode={null}
        multiSelectionKeyCode={null}
        zoomOnDoubleClick={false}
        minZoom={0.1}
        maxZoom={2}
        fitView
        fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
      >
        <Background />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
