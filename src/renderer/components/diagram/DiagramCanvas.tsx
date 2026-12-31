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
import { createContext, memo, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { applyNodeChanges, Background, BaseEdge, Controls, getViewportForBounds, Handle, Position, ReactFlow, SelectionMode, useInternalNode, type AriaLabelConfig, type ColorMode, type EdgeProps, type InternalNode, type NodeChange, type NodeProps, type ReactFlowInstance } from '@xyflow/react';
import { DIAGRAM_SHAPES, diagramBounds, linkPath, linkPoints, nodeBox, routeLabel, shapeDrawing, type Box, type Detour, type DiagramModel, type DiagramShape, type LabelSide } from '../../../core/diagrams';
import { DIAGRAM_SHAPE_TYPE } from './shape-type';
import { linkId, toFlowEdges, toFlowNodes, type DiagramFlowNode, type DiagramNodeData, type LaneNodeData } from './flow';
import type { TaskFact } from './task-fact';
import './diagram.css';

/** Libellés de la brique, en français (lus par les lecteurs d'écran). */
export const ARIA_FR: Partial<AriaLabelConfig> = {
  'node.a11yDescription.default': 'Les gestes au clavier se font depuis le plan du schéma : Alt + flèches pour déplacer, F2 pour renommer, Suppr pour supprimer.',
  'node.a11yDescription.keyboardDisabled': 'Les gestes au clavier se font depuis le plan du schéma : Alt + flèches pour déplacer, F2 pour renommer, Suppr pour supprimer.',
  'node.a11yDescription.ariaLiveMessage': ({ direction, x, y }) => `Forme déplacée ${direction}. Nouvelle position : ${Math.round(x)}, ${Math.round(y)}.`,
  'edge.a11yDescription.default': 'Lien entre deux formes. Un clic le choisit : son texte se change et il se retire à droite du dessin.',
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

/** Clic sur « + » : crée la forme suivante, déjà reliée. */
const NextStep = createContext<(id: string, side: 'right' | 'bottom') => void>(() => undefined);
const NEXT_SIDES = { right: 'à droite', bottom: 'en dessous' } as const;

const DiagramNodeView = memo(function DiagramNodeView({ id, data, selected }: NodeProps & { data: DiagramNodeData }) {
  const add = useContext(NextStep);
  // Formes ajoutées (D-722) : même contour que l'export.
  const drawn = shapeDrawing(data.shape, data.w, data.h);
  return (
    <div className={`diagram-node diagram-node--${data.shape}${drawn ? ' diagram-node--drawn' : ''} diagram-color--${data.color}${selected ? ' is-selected' : ''}`} style={{ width: data.w, height: data.h }} data-diagram-node={id} data-shape={data.shape} data-selected={selected ? 'true' : 'false'} data-issue={data.issue ?? undefined}>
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
      {data.issue !== null && (
        <span className="diagram-node__issue" title={data.issue} aria-hidden="true">
          !
        </span>
      )}
      <Handle type="source" position={data.vertical ? Position.Bottom : Position.Right} isConnectable={data.connectable} />
      {/* Au clavier, Alt + N fait de même depuis le plan. */}
      {data.next.map((side) => (
        <button
          key={side}
          type="button"
          tabIndex={-1}
          className={`diagram-next diagram-next--${side}${side === 'bottom' && data.facts.length > 0 ? ' is-lower' : ''} nodrag nopan nokey`}
          aria-label={`Ajouter la suite ${NEXT_SIDES[side]} de « ${data.label} »`}
          title={`Ajouter la suite ${NEXT_SIDES[side]}`}
          data-next={side}
          onClick={(e) => {
            e.stopPropagation();
            add(id, side);
          }}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          +
        </button>
      ))}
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

const boxOf = (n: InternalNode): Box => ({ ...n.internals.positionAbsolute, w: n.width ?? n.measured.width ?? 0, h: n.height ?? n.measured.height ?? 0 });

/** Lien libre : droit, d'un bord à l'autre par le plus court, ou à angle droit (D-1175) ; son étiquette laisse voir le trait et sa pointe ; même tracé que l'export. */
const LinkEdgeView = memo(function LinkEdgeView({ source, target, label, markerEnd, data }: EdgeProps) {
  const [a, b] = [useInternalNode(source), useInternalNode(target)];
  if (!a || !b) return null;
  const { fromDiamond = false, toDiamond = false, elbow, detour, side } = (data ?? {}) as { fromDiamond?: boolean; toDiamond?: boolean; elbow?: boolean; detour?: Detour; side?: LabelSide };
  const [start, end] = [boxOf(a), boxOf(b)];
  const points = linkPoints(start, end, { aDiamond: fromDiamond, bDiamond: toDiamond, elbow, detour });
  const path = linkPath(points);
  if (typeof label !== 'string') return <BaseEdge path={path} {...(markerEnd ? { markerEnd } : {})} />;
  const { box } = routeLabel(label, points, start, end, side);
  return <BaseEdge path={path} label={label} labelX={box.x + box.w / 2} labelY={box.y + box.h / 2} {...(markerEnd ? { markerEnd } : {})} />;
});

/** Mesures déjà prises, reportées : sans elles, la brique cache toutes les flèches le temps de remesurer, et un double clic tombe à côté. */
const measuredAs = (next: DiagramFlowNode[], current: DiagramFlowNode[]): DiagramFlowNode[] => {
  const known = new Map(current.map((n) => [n.id, n.measured]));
  return next.map((n) => {
    const measured = known.get(n.id);
    return measured ? { ...n, measured } : n;
  });
};

const NODE_TYPES = { diagram: DiagramNodeView, lane: LaneNodeView };
const EDGE_TYPES = { link: LinkEdgeView };

export interface DiagramCanvasProps {
  model: DiagramModel;
  /** Formes choisies : aucune, une ou plusieurs (D-960). */
  selection: readonly string[];
  /** Flèche choisie (D-961). */
  selectedLink: { from: string; to: string } | null;
  /** Remarques du contrôle d'une procédure, par forme (D-962) ; absent : contrôle fermé. */
  issues?: ReadonlyMap<string, string> | undefined;
  /** Côtés où une forme peut recevoir sa suite. */
  nextOf?(id: string): readonly ('right' | 'bottom')[];
  readOnly: boolean;
  /** Nom accessible du canevas (titre du schéma). */
  label: string;
  /** Libellé affichable d'une tâche reliée (titre lu sous contrôle d'accès, ou libellé neutre). */
  taskLabelOf(itemId: string): string;
  /** Données de la tâche à montrer sous sa forme (D-723), selon le choix du schéma. */
  taskFactsOf?(itemId: string): readonly TaskFact[];
  /** `add` : Ctrl (ou Commande) tenue, la forme s'ajoute au choix ou en sort. */
  onSelect(id: string | null, add?: boolean): void;
  /** Formes prises par un cadre tiré avec Maj. */
  onSelectMany(ids: string[]): void;
  /** Clic sur une flèche ; `write` : double clic, son texte passe en saisie. */
  onSelectLink(from: string, to: string, write: boolean): void;
  /** Fin d'un glisser de plusieurs formes : décalage commun. */
  onMove(ids: string[], dx: number, dy: number): void;
  /** Suite d'une forme : « + » d'un côté, ou flèche tirée jusqu'à un endroit vide. */
  onNext(id: string, where: 'right' | 'bottom' | { x: number; y: number }): void;
  /** Forme de la palette lâchée sur le dessin. */
  onDropShape(shape: DiagramShape, at: { x: number; y: number }): void;
  /** Fin d'un glisser : nouvelle position du nœud. */
  onPlace(id: string, x: number, y: number): void;
  /** Liaison tirée à la souris d'un nœud vers un autre. */
  onLink(from: string, to: string): void;
  /** Double clic sur un nœud : son libellé passe en saisie. */
  onRename?(id: string): void;
  /** Change à chaque disposition automatique : le dessin est recadré. */
  fitAgain?: number;
}

export default function DiagramCanvas({ model, selection, selectedLink, issues, nextOf, readOnly, label, taskLabelOf, taskFactsOf, onSelect, onSelectMany, onSelectLink, onPlace, onMove, onLink, onNext, onDropShape, onRename, fitAgain = 0 }: DiagramCanvasProps) {
  const colorMode = useColorMode();
  const root = useRef<HTMLDivElement>(null);
  const fromModel = useMemo(() => toFlowNodes(model, selection, taskLabelOf, readOnly, taskFactsOf, issues, nextOf), [model, selection, taskLabelOf, readOnly, taskFactsOf, issues, nextOf]);
  const edges = useMemo(() => toFlowEdges(model, selectedLink), [model, selectedLink]);
  // Copie locale le temps d'un glisser ; toute nouvelle version du modèle la remplace.
  const [nodes, setNodes] = useState<DiagramFlowNode[]>(fromModel);
  useEffect(() => setNodes((current) => measuredAs(fromModel, current)), [fromModel]);

  /** Cadre de choix en cours (Maj + glisser) : la brique tient le choix jusqu'à son relâchement. */
  const framing = useRef(false);
  /** Flèche visée : celle dont le texte est sous le pointeur, même si une autre passe dessus (D-1175) ; sinon celle qui a reçu le clic. */
  const linkOf = (at: { clientX: number; clientY: number }, id: string) => {
    const written = globalThis.document
      .elementsFromPoint(at.clientX, at.clientY)
      .find((el) => el.closest('.react-flow__edge-textwrapper'))
      ?.closest('.react-flow__edge')
      ?.getAttribute('data-id');
    return model.edges.find((e) => linkId(e.from, e.to) === (written ?? id));
  };

  // Un nœud ou un couloir ajouté ou retiré, un schéma disposé : le dessin est recadré pour que tout reste visible (après la mesure des nœuds).
  const flow = useRef<ReactFlowInstance<DiagramFlowNode> | null>(null);
  const count = `${model.nodes.length}/${model.lanes?.length ?? 0}/${fitAgain}`;
  // Forme posée à la main dans la vue : la vue reste où elle est.
  const before = useRef<{ ids: ReadonlySet<string>; rest: string }>({ ids: new Set(), rest: '' });
  const now = useRef({ model, fitAgain });
  now.current = { model, fitAgain };
  useEffect(() => {
    const last = before.current;
    const { model, fitAgain } = now.current;
    const rest = `${model.lanes?.length ?? 0}/${fitAgain}`;
    before.current = { ids: new Set(model.nodes.map((n) => n.id)), rest };
    const added = model.nodes.filter((n) => !last.ids.has(n.id));
    const box = root.current?.getBoundingClientRect();
    if (box && flow.current && last.ids.size > 0 && added.length > 0 && last.rest === rest) {
      const [a, b] = [flow.current.screenToFlowPosition({ x: box.left, y: box.top }), flow.current.screenToFlowPosition({ x: box.right, y: box.bottom })];
      const inView = (n: DiagramModel['nodes'][number]) => {
        const { x, y, w, h } = nodeBox(model, n);
        return x >= a.x && y >= a.y && x + w <= b.x && y + h <= b.y;
      };
      if (added.every(inView)) return;
    }
    // Le cadre vient du modèle, pas de la mesure à l'écran : sur un ordinateur lent, elle arrive après, et le dessin resterait coupé.
    const timer = globalThis.setTimeout(() => {
      const pane = root.current?.querySelector('.react-flow')?.getBoundingClientRect();
      const { x, y, w, h } = diagramBounds(now.current.model);
      if (pane && pane.width > 0) void flow.current?.setViewport(getViewportForBounds({ x, y, width: w, height: h }, pane.width, pane.height, 0.1, 1, 0.2));
    }, 50);
    return () => globalThis.clearTimeout(timer);
    // Le modèle change à chaque geste : seul le compte des formes et des couloirs décide (le reste est lu par `now`).
  }, [count]);

  // La mention de la bibliothèque reste ; son nom accessible est mis en français.
  useEffect(() => {
    root.current?.querySelector('.react-flow__attribution a')?.setAttribute('aria-label', ATTRIBUTION_LABEL);
  });

  return (
    <div
      className="diagram-canvas"
      ref={root}
      role="group"
      aria-label={`Dessin du schéma « ${label} »`}
      data-testid="diagram-canvas"
      data-color-mode={colorMode}
      tabIndex={-1}
      onMouseDownCapture={(e) => {
        // Le dessin prend la saisie : un texte en cours est validé, puis Ctrl + C, Ctrl + V et Suppr agissent sur le choix.
        root.current?.focus({ preventScroll: true });
        // Maj étendrait la sélection du texte de la page.
        if (e.shiftKey) e.preventDefault();
      }}
      onDragOver={(e) => {
        if (readOnly || !e.dataTransfer.types.includes(DIAGRAM_SHAPE_TYPE)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={(e) => {
        const shape = DIAGRAM_SHAPES.find((s) => s === e.dataTransfer.getData(DIAGRAM_SHAPE_TYPE));
        if (readOnly || !shape || !flow.current) return;
        e.preventDefault();
        onDropShape(shape, flow.current.screenToFlowPosition({ x: e.clientX, y: e.clientY }));
      }}
    >
      <NextStep.Provider value={onNext}>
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
          onNodesChange={(changes: NodeChange<DiagramFlowNode>[]) => setNodes((current) => applyNodeChanges(changes.filter((c) => c.type === 'position' || c.type === 'dimensions' || (c.type === 'select' && framing.current)), current))}
          onSelectionStart={() => void (framing.current = true)}
          onSelectionEnd={() => {
            framing.current = false;
            onSelectMany((flow.current?.getNodes() ?? []).filter((n) => n.selected && n.type === 'diagram').map((n) => n.id));
          }}
          onNodeClick={(event, node) => {
            if (node.type === 'diagram') onSelect(node.id, event.ctrlKey || event.metaKey);
          }}
          onNodeDoubleClick={(_event, node) => {
            if (!readOnly && node.type === 'diagram') onRename?.(node.id);
          }}
          onEdgeClick={(event, edge) => {
            const link = linkOf(event, edge.id);
            if (link) onSelectLink(link.from, link.to, false);
          }}
          onEdgeDoubleClick={(event, edge) => {
            const link = linkOf(event, edge.id);
            if (link && !readOnly) onSelectLink(link.from, link.to, true);
          }}
          onPaneClick={() => onSelect(null)}
          onNodeDragStop={(_event, node) => {
            const start = model.nodes.find((n) => n.id === node.id);
            if (node.type !== 'diagram' || !start) return;
            if (selection.length > 1 && selection.includes(node.id)) onMove([...selection], node.position.x - start.x, node.position.y - start.y);
            else onPlace(node.id, node.position.x, node.position.y);
            // Geste refusé (bornes) : le modèle ne change pas, l'écran y revient.
            setNodes((current) => measuredAs(fromModel, current));
          }}
          onConnect={(c) => {
            if (c.source && c.target) onLink(c.source, c.target);
          }}
          onConnectEnd={(event, c) => {
            // Lâchée sur une forme, la flèche s'y relie ; dans le vide, elle crée la suite à cet endroit.
            if (readOnly || !c.fromNode || c.toHandle || c.fromHandle?.type !== 'source') return;
            const at = 'changedTouches' in event ? event.changedTouches[0] : event;
            if (!at || !flow.current) return;
            const under = globalThis.document.elementFromPoint(at.clientX, at.clientY);
            const over = under?.closest('[data-diagram-node]')?.getAttribute('data-diagram-node');
            if (over) {
              if (over !== c.fromNode.id) onLink(c.fromNode.id, over);
            } else if (under?.closest('.react-flow__pane')) onNext(c.fromNode.id, flow.current.screenToFlowPosition({ x: at.clientX, y: at.clientY }));
          }}
          nodesDraggable={!readOnly}
          nodesConnectable={!readOnly}
          nodesFocusable={false}
          edgesFocusable={false}
          elementsSelectable
          disableKeyboardA11y
          deleteKeyCode={null}
          selectionKeyCode="Shift"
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
        </ReactFlow>
      </NextStep.Provider>
    </div>
  );
}
