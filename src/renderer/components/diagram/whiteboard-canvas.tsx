/**
 * Canevas du tableau blanc (chantier TABLEAU-BLANC, étape TB-4) : affichage par React Flow du modèle du produit, comme le
 * canevas des schémas (`DiagramCanvas.tsx`). Le canevas ne garde aucune vérité : il reçoit le modèle et l'outil choisi,
 * signale un geste (sélection, fin d'un glisser ou d'un redimensionnement, flèche entre deux éléments, élément posé, tracé
 * fini, tracé gommé) et l'écran applique l'opération pure correspondante (`features/diagrams/whiteboard-ops.ts`). Branché
 * à l'écran par l'éditeur du tableau blanc (`features/diagrams/WhiteboardEditor.tsx`, étape TB-5), qui le charge à la demande.
 *
 * Outils : sélection (déplacer, redimensionner par `NodeResizer`, relier par les poignées), rectangle, ellipse, losange,
 * note, texte (un clic dans le dessin pose l'élément), flèche (un clic sur un élément, puis sur un autre), crayon (calque
 * `whiteboard-ink.tsx`), gomme (un clic sur un tracé le retire). Déplacer la vue et zoomer : la brique (molette, glisser le
 * fond avec l'outil de sélection) ; boutons de zoom de la brique (`Controls`), libellés français et thème réemployés du
 * canevas des schémas (`ARIA_FR`, `useColorMode` de `DiagramCanvas.tsx`, TB-D18).
 *
 * Sûreté : tout texte est rendu par React **en texte** (jamais `innerHTML`) ; aucune image, aucun lien, aucune ressource
 * n'est chargé depuis le contenu ; la mention « React Flow » reste. Couleurs : feuille des schémas (`diagram.css`, jetons
 * `--diagram-…`) et `whiteboard.css`. Les gestes au clavier sont portés par l'éditeur (TB-5) ; les raccourcis de la brique
 * sont coupés pour qu'une touche n'ait jamais deux effets. Une phrase rendue par l'appelant (refus, tracé coupé) s'affiche
 * sous le canevas, jamais en console.
 */
import { createContext, memo, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { applyNodeChanges, Background, Controls, Handle, NodeResizer, Position, ReactFlow, type AriaLabelConfig, type NodeChange, type NodeProps, type ReactFlowInstance } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { DIAGRAM_LIMITS, type DiagramColor, type WhiteboardModel, type WhiteboardShape, type WhiteboardStrokeWidth } from '../../../core/diagrams';
import { toolShape, toWhiteboardFlowEdges, toWhiteboardFlowNodes, type WhiteboardFlowNode, type WhiteboardNodeData, type WhiteboardTool } from './whiteboard-flow';
import WhiteboardInk from './whiteboard-ink';
import type { InkResult } from './whiteboard-ink-points';
import { ARIA_FR, useColorMode } from './DiagramCanvas';
import './diagram.css';
import './whiteboard.css';

/**
 * Descriptions propres au tableau blanc, en français, posées par-dessus les libellés du canevas des schémas (`ARIA_FR`,
 * réemployé : boutons de zoom, mention, poignées ; TB-D18 accordée pour `ARIA_FR` et `useColorMode`).
 */
const ARIA_WHITEBOARD: Partial<AriaLabelConfig> = {
  ...ARIA_FR,
  'node.a11yDescription.default': 'Les gestes au clavier se font depuis le plan du tableau blanc.',
  'node.a11yDescription.keyboardDisabled': 'Les gestes au clavier se font depuis le plan du tableau blanc.',
  'edge.a11yDescription.default': 'Flèche entre deux éléments du tableau blanc.',
};

/** Fin d'un redimensionnement, remontée du nœud vers le canevas (la brique ne la rend qu'au composant du nœud). */
const ResizeEnd = createContext<(id: string, box: { x: number; y: number; w: number; h: number }) => void>(() => undefined);

const ATTRIBUTION_LABEL = 'Tableau blanc dessiné avec la bibliothèque React Flow';

const WhiteboardNodeView = memo(function WhiteboardNodeView({ id, data, selected }: NodeProps & { data: WhiteboardNodeData }) {
  const resized = useContext(ResizeEnd);
  return (
    <div
      className={`whiteboard-node whiteboard-node--${data.shape} diagram-color--${data.color}${data.colored ? ' whiteboard-node--colored' : ''}${selected ? ' is-selected' : ''}`}
      data-whiteboard-node={id}
      data-shape={data.shape}
      data-align={data.align}
      data-selected={selected ? 'true' : 'false'}
    >
      <NodeResizer
        isVisible={data.resizable && selected}
        minWidth={DIAGRAM_LIMITS.minSize}
        minHeight={DIAGRAM_LIMITS.minSize}
        maxWidth={DIAGRAM_LIMITS.maxSize}
        maxHeight={DIAGRAM_LIMITS.maxSize}
        handleClassName="whiteboard-resize"
        lineClassName="whiteboard-resize-line"
        onResizeEnd={(_event, p) => resized(id, { x: p.x, y: p.y, w: p.width, h: p.height })}
      />
      <Handle type="target" position={Position.Left} isConnectable={data.connectable} />
      <span className="whiteboard-node__shape" aria-hidden="true" />
      <span className="whiteboard-node__text" style={data.padding === null ? undefined : { padding: data.padding }}>
        {data.lines.map((line, k) => (
          <span key={k} className="whiteboard-node__line">
            {line}
          </span>
        ))}
        {data.task !== null && (
          <span className="diagram-node__task" data-whiteboard-task={id}>
            {data.task}
          </span>
        )}
      </span>
      <Handle type="source" position={Position.Right} isConnectable={data.connectable} />
    </div>
  );
});

const NODE_TYPES = { whiteboard: WhiteboardNodeView };

export interface WhiteboardCanvasProps {
  model: WhiteboardModel;
  selectedId: string | null;
  readOnly: boolean;
  tool: WhiteboardTool;
  /** Nom accessible du canevas (titre du tableau blanc). */
  label: string;
  /** Libellé affichable d'une tâche reliée (titre lu sous contrôle d'accès, ou libellé neutre). */
  taskLabelOf(itemId: string): string;
  /** Couleur et épaisseur du crayon. */
  inkColor: DiagramColor;
  inkWidth: WhiteboardStrokeWidth;
  /** Phrase de l'appelant à montrer sous le canevas (refus d'une opération), ou `null`. */
  notice: string | null;
  onSelect(id: string | null): void;
  /** Fin d'un glisser : nouvelle position de l'élément. */
  onPlace(id: string, x: number, y: number): void;
  /** Fin d'un redimensionnement : nouveau cadre de l'élément. */
  onResize(id: string, box: { x: number; y: number; w: number; h: number }): void;
  /** Flèche tirée d'un élément vers un autre (poignées, ou outil flèche). */
  onLink(from: string, to: string): void;
  /** Clic dans le dessin avec un outil de forme : position en points du dessin. */
  onCreate(shape: WhiteboardShape, x: number, y: number): void;
  /** Fin d'un geste du crayon : points prêts à ranger, et la phrase d'un tracé coupé. */
  onStroke(points: number[], notice: string | null): void;
  onErase(strokeId: string): void;
}

export default function WhiteboardCanvas({
  model,
  selectedId,
  readOnly,
  tool,
  label,
  taskLabelOf,
  inkColor,
  inkWidth,
  notice,
  onSelect,
  onPlace,
  onResize,
  onLink,
  onCreate,
  onStroke,
  onErase,
}: WhiteboardCanvasProps) {
  const fromModel = useMemo(() => toWhiteboardFlowNodes(model, selectedId, taskLabelOf, readOnly), [model, selectedId, taskLabelOf, readOnly]);
  const edges = useMemo(() => toWhiteboardFlowEdges(model), [model]);
  // Copie locale le temps d'un glisser ou d'un redimensionnement ; toute nouvelle version du modèle la remplace.
  const [nodes, setNodes] = useState<WhiteboardFlowNode[]>(fromModel);
  useEffect(() => setNodes(fromModel), [fromModel]);
  // Phrase du crayon (refus, tracé coupé), montrée sous le canevas jusqu'au geste suivant.
  const [inkNotice, setInkNotice] = useState<string | null>(null);
  // Outil flèche : élément de départ choisi, en attente de l'élément d'arrivée.
  const [arrowFrom, setArrowFrom] = useState<string | null>(null);
  useEffect(() => setArrowFrom(null), [tool]);
  useEffect(() => setInkNotice(null), [notice]);
  const flow = useRef<ReactFlowInstance<WhiteboardFlowNode> | null>(null);
  const root = useRef<HTMLDivElement>(null);
  // La mention de la bibliothèque reste ; son nom accessible est mis en français (comme le canevas des schémas).
  useEffect(() => {
    root.current?.querySelector('.react-flow__attribution a')?.setAttribute('aria-label', ATTRIBUTION_LABEL);
  });

  const colorMode = useColorMode();
  const editing = !readOnly;
  const shape = editing ? toolShape(tool) : null;
  const selecting = tool === 'select' || readOnly;

  const ink = (r: InkResult) => {
    setInkNotice(r.ok ? r.notice : r.message);
    if (r.ok) onStroke(r.points, r.notice);
  };

  const shown = inkNotice ?? notice;
  return (
    <div className={`whiteboard-canvas whiteboard-canvas--${tool}`} data-tool={tool}>
      <div className="diagram-canvas" ref={root} role="group" aria-label={`Dessin du tableau blanc « ${label} »`} data-testid="whiteboard-canvas" data-color-mode={colorMode}>
        <ResizeEnd.Provider value={onResize}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={NODE_TYPES}
            ariaLabelConfig={ARIA_WHITEBOARD}
            colorMode={colorMode}
            onNodesChange={(changes: NodeChange<WhiteboardFlowNode>[]) =>
              setNodes((current) =>
                applyNodeChanges(
                  changes.filter((c) => c.type === 'position' || c.type === 'dimensions'),
                  current,
                ),
              )
            }
            onNodeClick={(_event, node) => {
              if (tool === 'arrow' && editing) {
                if (arrowFrom === null || arrowFrom === node.id) setArrowFrom(node.id);
                else {
                  onLink(arrowFrom, node.id);
                  setArrowFrom(null);
                }
              }
              onSelect(node.id);
            }}
            onInit={(instance) => {
              flow.current = instance;
            }}
            onPaneClick={(event) => {
              onSelect(null);
              setArrowFrom(null);
              if (shape !== null && flow.current) {
                const p = flow.current.screenToFlowPosition({ x: event.clientX, y: event.clientY });
                onCreate(shape, p.x, p.y);
              }
            }}
            onNodeDragStop={(_event, node) => onPlace(node.id, node.position.x, node.position.y)}
            onConnect={(c) => {
              if (c.source && c.target) onLink(c.source, c.target);
            }}
            nodesDraggable={editing && tool === 'select'}
            nodesConnectable={editing && tool === 'select'}
            nodesFocusable={false}
            edgesFocusable={false}
            elementsSelectable={tool !== 'pen' && tool !== 'eraser'}
            panOnDrag={selecting}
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
            <WhiteboardInk strokes={model.strokes} drawing={editing && tool === 'pen'} erasing={editing && tool === 'eraser'} color={inkColor} width={inkWidth} onInk={ink} onErase={onErase} />
          </ReactFlow>
        </ResizeEnd.Provider>
      </div>
      {shown !== null && (
        <p className="whiteboard-canvas__notice" role="status" data-testid="whiteboard-notice">
          {shown}
        </p>
      )}
    </div>
  );
}
