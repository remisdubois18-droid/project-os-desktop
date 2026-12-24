/**
 * Canevas du tableau blanc (chantier TABLEAU-BLANC, étape TB-4) : affichage par React Flow du modèle du produit, comme le
 * canevas des schémas (`DiagramCanvas.tsx`). Le canevas ne garde aucune vérité : il reçoit le modèle et l'outil choisi,
 * signale un geste (sélection, fin d'un glisser ou d'un redimensionnement, flèche entre deux éléments, élément posé, tracé
 * fini, tracé gommé) et l'écran applique l'opération pure correspondante (`features/diagrams/whiteboard-ops.ts`). Branché
 * à l'écran par l'éditeur du tableau blanc (`features/diagrams/WhiteboardEditor.tsx`, étape TB-5), qui le charge à la demande.
 *
 * Outils : sélection (déplacer, redimensionner par `NodeResizer`, relier par les poignées), rectangle, ellipse, losange,
 * note, texte (un clic dans le dessin pose l'élément), flèche (un clic sur un élément, puis sur un autre, ou un glisser de
 * l'un à l'autre), crayon (calque `whiteboard-ink.tsx`), gomme (un clic sur un tracé, ou un glisser en travers, le retire), vote (un clic sur une note).
 * Hors de l'outil de sélection, aucun élément ne bouge : un clic un peu tremblé reste un clic. Déplacer la vue et zoomer : la
 * brique (molette, glisser le fond avec l'outil de sélection) ; boutons de zoom de la brique (`Controls`), libellés français et
 * thème réemployés du canevas des schémas (`ARIA_FR`, `useColorMode` de `DiagramCanvas.tsx`, TB-D18).
 *
 * Sûreté : tout texte est rendu par React **en texte** (jamais `innerHTML`) ; aucun lien, aucune ressource n'est chargé
 * depuis le contenu ; les seules images (étape TB-7) sont celles du modèle validé, montrées par une `<img>` dont l'adresse
 * `data:` est écrite par le noyau (`whiteboard-flow.ts`), avec leur description en texte de remplacement ; la mention « React Flow » reste. Couleurs : feuille des schémas (`diagram.css`, jetons
 * `--diagram-…`) et `whiteboard.css`. Les gestes au clavier sont portés par l'éditeur (TB-5) ; les raccourcis de la brique
 * sont coupés pour qu'une touche n'ait jamais deux effets. Une phrase rendue par l'appelant (refus, tracé coupé) s'affiche
 * sous le canevas, jamais en console.
 */
import { createContext, memo, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { applyNodeChanges, Background, Controls, Handle, NodeResizer, Position, ReactFlow, SelectionMode, type AriaLabelConfig, type NodeChange, type NodeProps, type ReactFlowInstance } from '@xyflow/react';
import { DIAGRAM_LIMITS, WHITEBOARD_LIMITS, whiteboardDragged, type DiagramColor, type WhiteboardModel, type WhiteboardShape, type WhiteboardStrokeWidth } from '../../../core/diagrams';
import { toolShape, toWhiteboardFlowEdges, toWhiteboardFlowImages, toWhiteboardFlowNodes, toWhiteboardFlowSections, type WhiteboardAnyFlowNode, type WhiteboardImageData, type WhiteboardNodeData, type WhiteboardSectionData, type WhiteboardTool } from './whiteboard-flow';
import { Sign } from '../icons';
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
/** Outil flèche : dit après le premier clic. */
const ARROW_NEXT = 'Cliquez l’élément d’arrivée.';

/** Note, forme ou texte sous un point de l'écran ; `null` sinon. */
const elementAt = (e: { clientX: number; clientY: number }) => globalThis.document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-whiteboard-node]')?.getAttribute('data-whiteboard-node') ?? null;

/** Pas de la gomme entre deux positions du pointeur, en pixels : un geste rapide ne saute aucun tracé. */
const ERASE_STEP = 5;
/** Tracés touchés par la gomme d'un point de l'écran à un autre. */
function strokesAlong(a: { x: number; y: number }, b: { x: number; y: number }): string[] {
  const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / ERASE_STEP));
  const found = new Set<string>();
  for (let k = 0; k <= steps; k++) {
    const id = globalThis.document.elementFromPoint(a.x + ((b.x - a.x) * k) / steps, a.y + ((b.y - a.y) * k) / steps)?.getAttribute('data-erase');
    if (id) found.add(id);
  }
  return [...found];
}

/** Repère d'un élément verrouillé (D-592). */
const Lock = () => (
  <span className="whiteboard-lock" title="Position verrouillée">
    <Sign kind="lock" />
  </span>
);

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
      {data.votes !== null && (
        <span className="whiteboard-node__votes" data-whiteboard-votes={id}>
          {data.votes}
        </span>
      )}
      {data.locked && <Lock />}
      <Handle type="source" position={Position.Right} isConnectable={data.connectable} />
    </div>
  );
});

/** Image du tableau blanc (TB-7) : aucune poignée (aucune flèche vers une image), jamais glissée comme un fichier. */
const WhiteboardImageView = memo(function WhiteboardImageView({ id, data, selected }: NodeProps & { data: WhiteboardImageData }) {
  return (
    <div className={`whiteboard-image${selected ? ' is-selected' : ''}`} data-whiteboard-image={id} data-selected={selected ? 'true' : 'false'}>
      <img src={data.src} alt={data.alt} draggable={false} />
      {data.locked && <Lock />}
    </div>
  );
});

/** Section (D-592) : le titre se prend à la souris, le fond laisse passer les gestes vers le dessin. */
const WhiteboardSectionView = memo(function WhiteboardSectionView({ id, data, selected }: NodeProps & { data: WhiteboardSectionData }) {
  const resized = useContext(ResizeEnd);
  return (
    <div className={`whiteboard-section diagram-color--${data.color}${selected ? ' is-selected' : ''}`} data-whiteboard-section={id} data-selected={selected ? 'true' : 'false'}>
      <NodeResizer
        isVisible={data.resizable && selected}
        minWidth={DIAGRAM_LIMITS.minSize}
        minHeight={DIAGRAM_LIMITS.minSize}
        maxWidth={WHITEBOARD_LIMITS.sectionSize}
        maxHeight={WHITEBOARD_LIMITS.sectionSize}
        handleClassName="whiteboard-resize"
        lineClassName="whiteboard-resize-line"
        onResizeEnd={(_event, p) => resized(id, { x: p.x, y: p.y, w: p.width, h: p.height })}
      />
      <span className="whiteboard-section__title">
        {data.label}
        {data.locked && <Lock />}
      </span>
    </div>
  );
});

const encloses = (f: { x: number; y: number; w: number; h: number }, n: WhiteboardAnyFlowNode) => n.position.x >= f.x && n.position.y >= f.y && n.position.x + (n.width ?? 0) <= f.x + f.w && n.position.y + (n.height ?? 0) <= f.y + f.h;

const NODE_TYPES = { whiteboard: WhiteboardNodeView, whiteboardImage: WhiteboardImageView, whiteboardSection: WhiteboardSectionView };

/** Vue du canevas, pour poser une image (TB-7) : centre de la vue et point du dessin sous un point de l'écran. */
export interface WhiteboardView {
  center(): { x: number; y: number };
  /** Point du dessin sous `(clientX, clientY)` ; `null` hors du canevas. */
  at(clientX: number, clientY: number): { x: number; y: number } | null;
}

export interface WhiteboardCanvasProps {
  model: WhiteboardModel;
  selectedId: string | null;
  /** Plusieurs éléments choisis (D-592) ; absent : `selectedId` seul. */
  selectedIds?: readonly string[];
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
  /** `add` : Ctrl (ou Commande) tenue, l'élément s'ajoute au choix ou en sort. */
  onSelect(id: string | null, add?: boolean): void;
  /** Éléments pris par un cadre tiré avec Maj. */
  onSelectMany?(ids: string[]): void;
  /** Fin d'un glisser de plusieurs éléments, d'un groupe ou d'une section : décalage commun. */
  onMove?(ids: string[], dx: number, dy: number): void;
  onVote?(id: string, delta: 1 | -1): void;
  /** Fin d'un glisser : nouvelle position de l'élément. */
  onPlace(id: string, x: number, y: number): void;
  /** Fin d'un redimensionnement : nouveau cadre de l'élément. */
  onResize(id: string, box: { x: number; y: number; w: number; h: number }): void;
  /** Flèche tirée d'un élément vers un autre (poignées, ou outil flèche). */
  onLink(from: string, to: string): void;
  /** Clic dans le dessin avec un outil de forme : position en points du dessin. */
  onCreate(shape: WhiteboardShape | 'section', x: number, y: number): void;
  /** Fin d'un geste du crayon : points prêts à ranger, et la phrase d'un tracé coupé. */
  onStroke(points: number[], notice: string | null): void;
  /** Tracés touchés par la gomme ; `more` : suite du même geste (un seul pas d'annulation). */
  onErase(ids: string[], more: boolean): void;
  /** Double clic sur un élément ou une section : son texte passe en saisie. */
  onRename?(id: string): void;
  /** Reçoit la vue du canevas une fois la brique prête (TB-7 : place d'une image collée ou déposée). */
  view?: { current: WhiteboardView | null };
}

export default function WhiteboardCanvas({
  model,
  selectedId,
  selectedIds,
  readOnly,
  tool,
  label,
  taskLabelOf,
  inkColor,
  inkWidth,
  notice,
  onSelect,
  onSelectMany,
  onMove,
  onVote,
  onPlace,
  onResize,
  onLink,
  onCreate,
  onStroke,
  onErase,
  onRename,
  view,
}: WhiteboardCanvasProps) {
  const chosen = selectedIds ?? selectedId;
  const fixed = readOnly || tool !== 'select';
  // Sections, puis images, puis les éléments.
  const fromModel = useMemo<WhiteboardAnyFlowNode[]>(() => [...toWhiteboardFlowSections(model, chosen, fixed), ...toWhiteboardFlowImages(model, chosen, fixed), ...toWhiteboardFlowNodes(model, chosen, taskLabelOf, fixed)], [model, chosen, taskLabelOf, fixed]);
  const edges = useMemo(() => toWhiteboardFlowEdges(model), [model]);
  // Copie locale le temps d'un glisser ou d'un redimensionnement ; toute nouvelle version du modèle la remplace.
  const [nodes, setNodes] = useState<WhiteboardAnyFlowNode[]>(fromModel);
  useEffect(() => setNodes(fromModel), [fromModel]);
  /** Glisser en cours : ce qui est pris, ce qui suit (groupe, contenu d'une section) et d'où chacun part. */
  const drag = useRef<{ seeds: string[]; from: Map<string, { x: number; y: number }> } | null>(null);
  /** Cadre de choix en cours (Maj + glisser) : la brique tient le choix jusqu'à son relâchement. */
  const framing = useRef(false);
  /** Point de départ du geste et cadre tiré, en points du dessin. */
  const from = useRef<{ x: number; y: number } | null>(null);
  const frame = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  /** Éléments touchés par le cadre ; une section seulement si le cadre l'entoure : tracé dedans, il choisit ce qu'elle contient. */
  const framed = (all: WhiteboardAnyFlowNode[]): string[] => {
    const f = frame.current;
    return all.filter((n) => n.selected && (n.type !== 'whiteboardSection' || (f !== null && encloses(f, n)))).map((n) => n.id);
  };
  // Phrase du crayon (refus, tracé coupé), montrée sous le canevas jusqu'au geste suivant.
  const [inkNotice, setInkNotice] = useState<string | null>(null);
  // Outil flèche : élément de départ choisi, en attente de l'élément d'arrivée.
  const [arrowStart, setArrowStart] = useState<string | null>(null);
  useEffect(() => setArrowStart(null), [tool]);
  // Départ supprimé entre-temps : plus rien n'est attendu.
  const arrowFrom = arrowStart !== null && model.nodes.some((n) => n.id === arrowStart) ? arrowStart : null;
  /** Outil flèche : élément où le bouton a été enfoncé ; relâché sur un autre, la flèche est tirée. */
  const pressed = useRef<string | null>(null);
  useEffect(() => setInkNotice(null), [notice]);
  /** Gomme en cours : dernière position du pointeur, et si le geste a déjà retiré un tracé. */
  const rubbing = useRef<{ pointer: number; x: number; y: number; more: boolean } | null>(null);
  const rub = (e: { pointerId: number; clientX: number; clientY: number }) => {
    const last = rubbing.current;
    if (!last || last.pointer !== e.pointerId) return;
    const at = { x: e.clientX, y: e.clientY };
    const ids = strokesAlong(last, at);
    rubbing.current = { ...last, ...at, more: last.more || ids.length > 0 };
    if (ids.length > 0) onErase(ids, last.more);
  };
  const flow = useRef<ReactFlowInstance<WhiteboardAnyFlowNode> | null>(null);
  const root = useRef<HTMLDivElement>(null);
  // La mention de la bibliothèque reste ; son nom accessible est mis en français (comme le canevas des schémas).
  useEffect(() => {
    root.current?.querySelector('.react-flow__attribution a')?.setAttribute('aria-label', ATTRIBUTION_LABEL);
  });

  const colorMode = useColorMode();
  const editing = !readOnly;
  const shape = !editing ? null : tool === 'section' ? tool : toolShape(tool);
  const selecting = tool === 'select' || readOnly;

  const ink = (r: InkResult) => {
    setInkNotice(r.ok ? r.notice : r.message);
    if (r.ok) onStroke(r.points, r.notice);
  };

  const link = (from: string, to: string) => {
    onLink(from, to);
    setArrowStart(null);
  };

  const shown = arrowFrom !== null ? ARROW_NEXT : (inkNotice ?? notice);
  return (
    <div className={`whiteboard-canvas whiteboard-canvas--${tool}`} data-tool={tool}>
      <div className="diagram-canvas" ref={root} role="group" aria-label={`Dessin du tableau blanc « ${label} »`} data-testid="whiteboard-canvas" tabIndex={-1} onMouseDownCapture={(e) => {
          // Le dessin prend la saisie : un texte en cours est validé (perte de focus) et Ctrl + D, Suppr agissent ensuite sur le choix.
          root.current?.focus({ preventScroll: true });
          // Maj étendrait la sélection du texte de la page.
          if (e.shiftKey) e.preventDefault();
          from.current = flow.current?.screenToFlowPosition({ x: e.clientX, y: e.clientY }) ?? null;
        }} onPointerDownCapture={(e) => {
          pressed.current = editing && tool === 'arrow' && e.button === 0 ? elementAt(e) : null;
          // Un second doigt posé (zoom) arrête la gomme : elle ne relie jamais deux doigts.
          rubbing.current = editing && tool === 'eraser' && e.button === 0 && e.isPrimary ? { pointer: e.pointerId, x: e.clientX, y: e.clientY, more: false } : null;
          rub(e);
        }} onPointerCancel={() => {
          rubbing.current = null;
        }} onPointerMove={(e) => {
          if ((e.buttons & 1) === 0 && rubbing.current?.pointer === e.pointerId) rubbing.current = null;
          rub(e);
        }} onPointerUp={(e) => {
          rubbing.current = null;
          const start = pressed.current;
          pressed.current = null;
          const end = start === null ? null : elementAt(e);
          if (start !== null && end !== null && end !== start) link(start, end);
        }} data-color-mode={colorMode}>
        <ResizeEnd.Provider value={onResize}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={NODE_TYPES}
            ariaLabelConfig={ARIA_WHITEBOARD}
            colorMode={colorMode}
            onNodesChange={(changes: NodeChange<WhiteboardAnyFlowNode>[]) =>
              setNodes((current) =>
                applyNodeChanges(
                  changes.filter((c) => c.type === 'position' || c.type === 'dimensions' || (c.type === 'select' && framing.current)),
                  current,
                ),
              )
            }
            onSelectionStart={() => void (framing.current = true)}
            onSelectionEnd={(event) => {
              const [a, b] = [from.current, flow.current?.screenToFlowPosition({ x: event.clientX, y: event.clientY })];
              frame.current = a && b ? { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) } : null;
              framing.current = false;
              onSelectMany?.(framed(flow.current?.getNodes() ?? []));
            }}
            onNodeClick={(event, node) => {
              if (tool === 'vote' && editing) {
                onVote?.(node.id, event.shiftKey ? -1 : 1);
                return;
              }
              if (tool === 'arrow' && editing && node.type === 'whiteboard') {
                if (arrowFrom === null || arrowFrom === node.id) setArrowStart(node.id);
                else link(arrowFrom, node.id);
              }
              onSelect(node.id, event.ctrlKey || event.metaKey);
            }}
            onNodeDoubleClick={(_event, node) => {
              if (editing && tool === 'select' && node.type !== 'whiteboardImage') onRename?.(node.id);
            }}
            onInit={(instance) => {
              flow.current = instance;
              if (view) {
                view.current = {
                  center: () => {
                    const box = root.current?.getBoundingClientRect();
                    return box ? instance.screenToFlowPosition({ x: box.left + box.width / 2, y: box.top + box.height / 2 }) : { x: 0, y: 0 };
                  },
                  at: (clientX, clientY) => {
                    const box = root.current?.getBoundingClientRect();
                    if (!box || clientX < box.left || clientX > box.right || clientY < box.top || clientY > box.bottom) return null;
                    return instance.screenToFlowPosition({ x: clientX, y: clientY });
                  },
                };
              }
            }}
            onPaneClick={(event) => {
              onSelect(null);
              setArrowStart(null);
              if (shape !== null && flow.current) {
                const p = flow.current.screenToFlowPosition({ x: event.clientX, y: event.clientY });
                onCreate(shape, p.x, p.y);
              }
            }}
            onNodeDragStart={(_event, node) => {
              const seeds = Array.isArray(chosen) && chosen.includes(node.id) ? [...chosen] : [node.id];
              const moved = new Set(whiteboardDragged(model, seeds));
              drag.current = { seeds, from: new Map(fromModel.filter((n) => moved.has(n.id)).map((n) => [n.id, n.position])) };
            }}
            onNodeDrag={(_event, node) => {
              const from = drag.current?.from;
              const start = from?.get(node.id);
              if (!from || !start || from.size < 2) return;
              const [dx, dy] = [node.position.x - start.x, node.position.y - start.y];
              setNodes((current) => current.map((n) => {
                const p = from.get(n.id);
                return p && n.id !== node.id ? { ...n, position: { x: p.x + dx, y: p.y + dy } } : n;
              }));
            }}
            onNodeDragStop={(_event, node) => {
              const { seeds, from } = drag.current ?? { seeds: [node.id], from: new Map<string, { x: number; y: number }>() };
              const start = from.get(node.id);
              drag.current = null;
              if (start && onMove && (seeds.length > 1 || from.size > 1 || node.type === 'whiteboardSection')) onMove(seeds, node.position.x - start.x, node.position.y - start.y);
              else onPlace(node.id, node.position.x, node.position.y);
              // Geste refusé (bornes) : le modèle ne change pas, l'écran y revient.
              setNodes(fromModel);
            }}
            onConnect={(c) => {
              if (c.source && c.target) onLink(c.source, c.target);
            }}
            nodesDraggable={!fixed}
            nodesConnectable={!fixed}
            nodesFocusable={false}
            edgesFocusable={false}
            elementsSelectable={tool !== 'pen' && tool !== 'eraser'}
            panOnDrag={selecting}
            disableKeyboardA11y
            deleteKeyCode={null}
            elevateNodesOnSelect={false}
            selectionKeyCode={selecting ? 'Shift' : null}
            selectionMode={SelectionMode.Partial}
            multiSelectionKeyCode={null}
            zoomOnDoubleClick={false}
            minZoom={0.1}
            maxZoom={2}
            fitView
            fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
          >
            <Background />
            <Controls showInteractive={false} />
            <WhiteboardInk strokes={model.strokes} drawing={editing && tool === 'pen'} erasing={editing && tool === 'eraser'} color={inkColor} width={inkWidth} onInk={ink} />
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
