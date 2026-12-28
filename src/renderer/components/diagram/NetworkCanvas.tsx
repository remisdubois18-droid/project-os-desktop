/**
 * Dessin du réseau des tâches (D-744) par React Flow : cases posées par `network-layout.ts`, jamais déplacées à la main. Le contenu d'une case vient
 * de l'écran qui l'emploie, en texte. Un clic ouvre la case ; tirer du point de droite d'une case vers une autre les enchaîne ; un clic sur une
 * flèche la choisit. Même règles que `DiagramCanvas` : mention de la bibliothèque gardée, clavier porté par la liste sous le dessin.
 */
import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BaseEdge, Controls, Handle, MarkerType, Position, ReactFlow, type AriaLabelConfig, type Edge, type EdgeProps, type Node, type NodeProps, type ReactFlowInstance } from '@xyflow/react';
import { ARIA_FR, useColorMode } from './DiagramCanvas';
import type { NetworkArrow, NetworkLayout, NetworkSpot } from './network-layout';
import './diagram.css';
import './network.css';

export interface NetworkCanvasBox extends NetworkSpot {
  content: ReactNode;
}
export interface NetworkCanvasArrow extends NetworkArrow {
  label: string;
  strong: boolean;
}
export interface NetworkCanvasProps {
  boxes: readonly NetworkCanvasBox[];
  arrows: readonly NetworkCanvasArrow[];
  layout: NetworkLayout;
  /** Titre de la grille des cases sans enchaînement. */
  looseTitle: string;
  label: string;
  describedBy?: string;
  selectedArrow: string | null;
  /** Flèches qui ressortent quand la souris est sur une case. */
  chainOf(boxId: string): ReadonlySet<string>;
  onOpen(boxId: string): void;
  onSelectArrow(arrowId: string | null): void;
  /** Absent : lecture seule. */
  onLink?: ((from: string, to: string) => void) | undefined;
}

type BoxData = { content: ReactNode; w: number; h: number; connectable: boolean };
type BoxNode = Node<BoxData, 'box'>;
type TitleNode = Node<{ text: string }, 'title'>;
type ArrowEdge = Edge<{ path: string; x: number; y: number }, 'network'>;

const ARIA: Partial<AriaLabelConfig> = { ...ARIA_FR, 'controls.ariaLabel': 'Affichage du réseau', 'edge.a11yDescription.default': 'Enchaînement entre deux tâches.' };
const ATTRIBUTION_LABEL = 'Réseau dessiné avec la bibliothèque React Flow';
const PADDING = 24;
/** En dessous, les cases ne se lisent plus : un grand réseau s'ouvre sur son début, à une taille lisible. */
const READABLE = 0.7;

const BoxView = memo(function BoxView({ id, data }: NodeProps<BoxNode>) {
  return (
    <div className="network-node" style={{ width: data.w, height: data.h }} data-network-box={id}>
      <Handle type="target" position={Position.Left} className="network-in" isConnectable={data.connectable} isConnectableStart={false} />
      {data.content}
      <Handle type="source" position={Position.Right} className="network-out" isConnectable={data.connectable} isConnectableEnd={false} />
    </div>
  );
});
const TitleView = memo(function TitleView({ data }: NodeProps<TitleNode>) {
  return <div className="network-title">{data.text}</div>;
});
const ArrowView = memo(function ArrowView({ id, data, label, markerEnd }: EdgeProps<ArrowEdge>) {
  return data ? <BaseEdge id={id} path={data.path} {...(markerEnd ? { markerEnd } : {})} {...(label ? { label, labelX: data.x, labelY: data.y } : {})} interactionWidth={16} /> : null;
});
const NODE_TYPES = { box: BoxView, title: TitleView };
const EDGE_TYPES = { network: ArrowView };

/** Points de liaison donnés d'avance : sans eux, les flèches disparaissent le temps d'une nouvelle mesure, parfois pour de bon. */
const handlesOf = (b: NetworkSpot) => [
  { type: 'target' as const, position: Position.Left, x: 0, y: b.h / 2, width: 1, height: 1 },
  { type: 'source' as const, position: Position.Right, x: b.w, y: b.h / 2, width: 1, height: 1 },
];

export default function NetworkCanvas({ boxes, arrows, layout, looseTitle, label, describedBy, selectedArrow, chainOf, onOpen, onSelectArrow, onLink }: NetworkCanvasProps) {
  const colorMode = useColorMode();
  const root = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [linking, setLinking] = useState(false);
  const canLink = onLink !== undefined;

  // Le dessin s'ouvre bien cadré, et le reste après un enchaînement, tant que la personne ne l'a pas déplacé elle-même.
  const flow = useRef<ReactFlowInstance<BoxNode | TitleNode, ArrowEdge> | null>(null);
  const moved = useRef(false);
  const frame = () => {
    const area = root.current;
    if (!area || !flow.current || layout.width === 0) return;
    if (moved.current) {
      const at = flow.current.getViewport();
      const isSeen = boxes.some((b) => {
        const spot = layout.spots.get(b.id)!;
        const [x, y] = [at.x + spot.x * at.zoom, at.y + spot.y * at.zoom];
        return x + b.w * at.zoom > 0 && x < area.clientWidth && y + b.h * at.zoom > 0 && y < area.clientHeight;
      });
      // Un filtre peut laisser l'écran sur du vide : le dessin revient alors sous les yeux.
      if (isSeen) return;
      moved.current = false;
    }
    const [w, h] = [area.clientWidth - 2 * PADDING, area.clientHeight - 2 * PADDING];
    const fits = Math.min(1, w / layout.width, h / layout.height);
    const zoom = fits >= READABLE ? fits : Math.max(READABLE, Math.min(1, h / layout.height));
    void flow.current.setViewport({ x: PADDING + Math.max(0, (w - layout.width * zoom) / 2), y: PADDING + Math.max(0, (h - layout.height * zoom) / 2), zoom });
  };
  useEffect(frame, [layout, boxes]);

  const hold = () => {
    moved.current = true;
  };
  /** Relâcher une flèche sur sa case de départ, pour renoncer, compte aussi comme un clic : il n'ouvre pas la fiche. */
  const justLinked = useRef(false);

  const nodes = useMemo(() => {
    // Au-dessus des flèches, même mises en avant : sinon elles couvrent le point à tirer.
    const out: (BoxNode | TitleNode)[] = boxes.map((b) => ({ id: b.id, type: 'box', position: layout.spots.get(b.id)!, width: b.w, height: b.h, zIndex: 2, handles: handlesOf(b), data: { content: b.content, w: b.w, h: b.h, connectable: canLink } }));
    if (layout.looseTop !== null) out.push({ id: 'title:loose', type: 'title', position: { x: 0, y: layout.looseTop }, data: { text: looseTitle }, connectable: false, selectable: false });
    return out;
  }, [boxes, layout, looseTitle, canLink]);

  const chain = useMemo(() => (hovered === null || linking ? null : chainOf(hovered)), [hovered, linking, chainOf]);
  const edges = useMemo(
    () =>
      arrows.map((a): ArrowEdge => {
        const isLit = a.id === selectedArrow || chain?.has(a.id) === true;
        return {
          id: a.id,
          source: a.from,
          target: a.to,
          type: 'network',
          data: layout.arrows.get(a.id)!,
          className: `network-arrow${a.strong ? ' is-critical' : ''}${isLit ? ' is-lit' : ''}`,
          markerEnd: { type: MarkerType.ArrowClosed, width: a.strong ? 12 : 16, height: a.strong ? 12 : 16, color: isLit ? 'var(--primary)' : a.strong ? 'var(--text)' : 'var(--diagram-line)' },
          zIndex: isLit ? 1 : 0,
          ...(a.label ? { label: a.label } : {}),
        };
      }),
    [arrows, layout, chain, selectedArrow],
  );

  useEffect(() => {
    root.current?.querySelector('.react-flow__attribution a')?.setAttribute('aria-label', ATTRIBUTION_LABEL);
  });

  return (
    <div className={`diagram-canvas network-canvas${linking ? ' is-linking' : ''}`} ref={root} role="region" aria-label={label} aria-describedby={describedBy} data-testid="network-canvas">
      <ReactFlow<BoxNode | TitleNode, ArrowEdge>
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        colorMode={colorMode}
        ariaLabelConfig={ARIA}
        onInit={(instance) => {
          flow.current = instance;
          frame();
        }}
        onMoveStart={(event) => {
          if (event) moved.current = true;
        }}
        onNodeClick={(_event, node) => {
          if (node.type === 'box' && !justLinked.current) onOpen(node.id);
        }}
        onNodeMouseEnter={(_event, node) => setHovered(node.type === 'box' ? node.id : null)}
        onNodeMouseLeave={() => setHovered(null)}
        onEdgeClick={(_event, edge) => onSelectArrow(edge.id)}
        onPaneClick={() => onSelectArrow(null)}
        onConnectStart={() => setLinking(true)}
        onConnectEnd={() => {
          setLinking(false);
          justLinked.current = true;
          setTimeout(() => (justLinked.current = false), 0);
        }}
        onConnect={(c) => onLink?.(c.source, c.target)}
        isValidConnection={(c) => c.source !== c.target}
        nodesDraggable={false}
        nodesConnectable={canLink}
        nodesFocusable={false}
        edgesFocusable={false}
        elementsSelectable={false}
        disableKeyboardA11y
        deleteKeyCode={null}
        selectionKeyCode={null}
        multiSelectionKeyCode={null}
        zoomOnDoubleClick={false}
        zoomOnScroll={false}
        panOnScroll
        connectOnClick={false}
        connectionRadius={0}
        onlyRenderVisibleElements={boxes.length > 200}
        minZoom={0.1}
        maxZoom={2}
      >
        <Controls position="bottom-right" orientation="horizontal" showInteractive={false} fitViewOptions={{ padding: `${PADDING}px`, maxZoom: 1 }} onZoomIn={hold} onZoomOut={hold} onFitView={hold} />
      </ReactFlow>
    </div>
  );
}
