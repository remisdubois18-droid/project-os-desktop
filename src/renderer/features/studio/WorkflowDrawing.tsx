/**
 * Dessin du parcours des statuts (D-630, D-686). Sans `edit`, il se lit seulement. Avec `edit` : une case se glisse, un rond à droite de
 * chaque case se tire vers un autre statut pour ajouter un passage, et Alt avec une flèche du clavier déplace la case choisie.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import type { DrawingPlace, WorkflowDef } from '../../../core/contracts/method';
import { advisedDays } from '../../../core/domain/state-stay';
import { CATEGORY_LABELS } from '../../../core/studio/method-words';
import { ANY_STATE, PLACE_STEP, passageText, snapPlace, workflowEdges, type GraphEdge } from '../../../core/studio/workflow-graph';
import type { layoutStates, StateArrow, StateBox, StateLayout } from '../../components/diagram/state-layout';
import { Sign } from '../../components/icons';
import { InlineNameInput, RENAME_HINT, useInlineName } from '../../components/inline-name';
import './studio-parcours.css';

export interface DrawingEdit {
  onOpen(index: number): void;
  onPick(key: string): void;
  /** Place de toutes les cases montrées, une fois la case `moved` lâchée. */
  onPlace(places: ReadonlyMap<string, DrawingPlace>, moved: string): void;
  onLink(from: string, to: string): void;
  /** Nom changé sur la case (D-913) ; absent : le geste n'est pas offert. */
  onRename?(key: string, label: string): void;
}

export const ANY_LABEL = 'Tout statut';
const LINE = 18;
/** Largeur d'un texte à l'écran, à peu près : le dessin se place avant d'être affiché. */
const widthOf = (text: string): number => text.length * 7.4;
const clamp = (n: number, min: number, max: number): number => Math.round(Math.min(max, Math.max(min, n)));

export function boxOf(label: string, note: string): Pick<StateBox, 'w' | 'h'> {
  const w = clamp(Math.max(widthOf(label), widthOf(note) * 0.86) + 28, 104, 190);
  return { w, h: 16 + LINE * (Math.min(2, Math.ceil(widthOf(label) / (w - 24))) + 1) };
}
export function arrowOf(e: GraphEdge): Pick<StateArrow, 'w' | 'h'> {
  const marks = e.marks.join(', ');
  const more = e.passages.length > 1 ? 24 : 0;
  // Un passage sans nom ni exigence garde un bouton rond, assez grand pour le doigt.
  return { w: clamp(Math.max(widthOf(e.label) + more, widthOf(marks) * 0.86) + 18, 28, 170), h: 10 + LINE * (e.label && marks ? 2 : 1) };
}

/** Cases et flèches à placer. Statuts libres : les cases se suivent dans l'ordre de la méthode. */
export function schemaOf(w: WorkflowDef): { boxes: StateBox[]; arrows: StateArrow[]; edges: GraphEdge[] } {
  const edges = workflowEdges(w);
  const start = w.states.find((s) => s.key === w.initial);
  const states = start ? [start, ...w.states.filter((s) => s !== start)] : w.states;
  const boxes: StateBox[] = states.map((s) => ({ id: s.key, at: s.at, ...boxOf(s.label, noteOf(w, s.key)) }));
  if (edges.some((e) => e.from === ANY_STATE)) boxes.push({ id: ANY_STATE, at: w.anyAt, ...boxOf(ANY_LABEL, '') });
  const arrows: StateArrow[] = w.transitions
    ? edges.map((e) => ({ from: e.from, to: e.to, ...arrowOf(e) }))
    : states.slice(1).map((s, i) => ({ from: states[i]!.key, to: s.key, w: 0, h: 0, hidden: true }));
  return { boxes, arrows, edges };
}

function noteOf(w: WorkflowDef, key: string): string {
  const s = w.states.find((x) => x.key === key)!;
  return [CATEGORY_LABELS[s.category], ...(s.key === w.initial ? ['au départ'] : []), ...(advisedDays(s) ? [`${advisedDays(s)} j`] : [])].join(' · ');
}

/** Lecture entière d'une flèche, dite au lecteur d'écran et montrée au survol. */
const edgeText = (w: WorkflowDef, e: GraphEdge, roles: Roles): string =>
  e.passages.map((i) => passageText(w, { ...w.transitions![i]!, from: e.from === ANY_STATE ? '*' : [e.from] }, roles)).join(' ; ');

export type Roles = readonly { key: string; label: string }[];

/** Le calcul du dessin se charge à la première demande, puis reste. */
let engine: typeof layoutStates | null = null;
function useLayoutEngine(): typeof layoutStates | null {
  const [ready, setReady] = useState(engine !== null);
  useEffect(() => {
    if (ready) return;
    let live = true;
    void import('../../components/diagram/state-layout').then((m) => {
      engine = m.layoutStates;
      if (live) setReady(true);
    });
    return () => {
      live = false;
    };
  }, [ready]);
  return ready ? engine : null;
}

type Point = { x: number; y: number };
type Drag = { kind: 'move'; id: string; at: DrawingPlace } | { kind: 'link'; id: string; to: Point; over: string | null };
type Press = { kind: Drag['kind']; id: string; start: Point; grab: Point; moved: boolean };

/** Au-dessous de cette distance, un appui reste un clic. */
const THRESHOLD = 4;
/** Place libre autour du dessin pendant un geste, et bord du cadre qui le fait défiler. */
const ROOM = 80;
const SCROLL_EDGE = 28;
const ARROWS: Record<string, Point> = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } };

/** Gestes sur les cases : rien n'est écrit dans la méthode avant que la case ou la flèche soit lâchée. */
function useDrawingGestures(boxes: StateLayout['boxes'], edit: DrawingEdit | undefined) {
  const canvas = useRef<HTMLDivElement>(null);
  const press = useRef<Press | null>(null);
  const dragged = useRef(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  const stop = (): void => {
    press.current = null;
    setDrag(null);
  };
  const isDragging = drag !== null;
  useEffect(() => {
    if (!isDragging) return;
    const onKey = (e: globalThis.KeyboardEvent): void => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      stop();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [isDragging]);

  const placesWith = (id: string, at: DrawingPlace): Map<string, DrawingPlace> => new Map(boxes.map((b) => [b.id, b.id === id ? at : snapPlace(b.x, b.y)]));
  const pointOf = (e: PointerEvent): Point => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const down = (kind: Drag['kind'], id: string) => (e: PointerEvent<HTMLElement>) => {
    dragged.current = false;
    const box = boxes.find((b) => b.id === id);
    if (e.button !== 0 || !e.isPrimary || !box) return;
    const p = pointOf(e);
    press.current = { kind, id, start: { x: e.clientX, y: e.clientY }, grab: { x: p.x - box.x, y: p.y - box.y }, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const dragAt = (now: Press, e: PointerEvent): Drag => {
    const p = pointOf(e);
    if (now.kind === 'move') return { kind: 'move', id: now.id, at: snapPlace(p.x - now.grab.x, p.y - now.grab.y) };
    return { kind: 'link', id: now.id, to: p, over: boxes.find((b) => b.id !== now.id && b.id !== ANY_STATE && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h)?.id ?? null };
  };
  const move = (e: PointerEvent<HTMLElement>): void => {
    const now = press.current;
    if (!now) return;
    if (!now.moved && Math.hypot(e.clientX - now.start.x, e.clientY - now.start.y) < THRESHOLD) return;
    now.moved = true;
    dragged.current = true;
    scrollNearEdge(canvas.current!.parentElement!, e);
    setDrag(dragAt(now, e));
  };
  const up = (e: PointerEvent<HTMLElement>): void => {
    const now = press.current;
    stop();
    if (!now?.moved || !edit) return;
    // Lu là où le bouton se relâche : un geste rapide se termine avant que l'écran ait suivi.
    const end = dragAt(now, e);
    const from = boxes.find((b) => b.id === end.id);
    if (end.kind === 'link') {
      if (end.over) edit.onLink(end.id, end.over);
    } else if (from && (from.x !== end.at.x || from.y !== end.at.y)) edit.onPlace(placesWith(end.id, end.at), end.id);
  };
  const onKey = (id: string) => (e: KeyboardEvent) => {
    const way = ARROWS[e.key];
    const box = boxes.find((b) => b.id === id);
    if (!way || !box || !edit || !e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const step = PLACE_STEP * (e.shiftKey ? 5 : 1);
    const at = snapPlace(box.x, box.y);
    edit.onPlace(placesWith(id, snapPlace(at.x + way.x * step, at.y + way.y * step)), id);
  };
  const handlers = (kind: Drag['kind'], id: string) => ({ onPointerDown: down(kind, id), onPointerMove: move, onPointerUp: up, onPointerCancel: stop });
  /** Le clic qui suit un glissement n'ouvre rien ; Entrée et Espace (`detail` à zéro) ouvrent toujours. */
  const unlessDragged = (act: () => void) => (e: MouseEvent) => {
    if (!dragged.current || e.detail === 0) act();
    dragged.current = false;
  };
  return { canvas, drag, handlers, onKey, unlessDragged };
}

function scrollNearEdge(frame: HTMLElement, e: PointerEvent): void {
  const r = frame.getBoundingClientRect();
  const toward = (at: number, from: number, to: number): number => (at < from + SCROLL_EDGE ? -16 : at > to - SCROLL_EDGE ? 16 : 0);
  frame.scrollBy(toward(e.clientX, r.left, r.right), toward(e.clientY, r.top, r.bottom));
}

export function WorkflowDrawing({ workflow: w, roles, picked, edit }: { workflow: WorkflowDef; roles: Roles; picked?: string | null; edit?: DrawingEdit }) {
  const layoutOf = useLayoutEngine();
  const { boxes, arrows, edges: list } = schemaOf(w);
  const still = layoutOf?.(boxes, arrows, 860) ?? null;
  const { canvas, drag, handlers, onKey, unlessDragged } = useDrawingGestures(still?.boxes ?? [], edit);
  const arrowId = useId();
  const names = useInlineName();
  if (!layoutOf || !still) return null;
  const at =
    drag?.kind === 'move'
      ? layoutOf(
          boxes.map((b) => ({ ...b, at: b.id === drag.id ? drag.at : still.boxes.find((x) => x.id === b.id)! })),
          arrows,
          860,
        )
      : still;
  const edges = new Map(list.map((e) => [`${e.from}>${e.to}`, e]));
  const [width, height] = drag ? [Math.max(at.width, still.width) + ROOM, Math.max(at.height, still.height) + ROOM] : [at.width, at.height];
  const pulled = drag?.kind === 'link' ? at.boxes.find((b) => b.id === drag.id) : undefined;
  return (
    <div className="parcours-frame" tabIndex={0} role="group" aria-label={`Dessin du parcours « ${w.label} »`} data-testid="workflow-drawing">
      <div ref={canvas} className={edit ? 'parcours-canvas is-editable' : 'parcours-canvas'} style={{ width, height }}>
        <svg width={width} height={height} aria-hidden="true">
          <defs>
            <marker id={arrowId} viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto-start-reverse">
              <path d="M0 0L10 5L0 10z" className="parcours-tip" />
            </marker>
          </defs>
          {at.arrows.map((a) => (
            <path
              key={`${a.from}>${a.to}`}
              d={a.path}
              className={a.from === ANY_STATE ? 'parcours-line is-any' : 'parcours-line'}
              data-lit={picked === a.from || undefined}
              markerEnd={`url(#${arrowId})`}
            />
          ))}
          {pulled && drag?.kind === 'link' && (
            <path d={`M${pulled.x + pulled.w} ${pulled.y + pulled.h / 2} L${drag.to.x} ${drag.to.y}`} className="parcours-line" data-lit data-testid="workflow-pull" markerEnd={`url(#${arrowId})`} />
          )}
        </svg>
        {at.boxes.map((b) => {
          const s = w.states.find((x) => x.key === b.id);
          const body = s ? (
            <>
              <span className="parcours-name">
                {s.blocked && <Sign kind="blocked" />}
                {s.label}
              </span>
              <span className="parcours-note">{noteOf(w, s.key)}</span>
            </>
          ) : (
            ANY_LABEL
          );
          const look = {
            className: s ? 'parcours-state' : 'parcours-state is-any',
            'data-box': b.id,
            style: { left: b.x, top: b.y, width: b.w, height: b.h },
            ...(s ? { 'data-category': s.blocked ? 'blocked' : s.category, 'data-state': s.key, title: s.description } : {}),
          };
          if (edit?.onRename && s && names.editing === s.key)
            return (
              <div key={b.id} {...look}>
                <InlineNameInput value={s.label} label={`Nouveau nom du statut « ${s.label} »`} onRename={(label) => edit.onRename!(s.key, label)} onDone={names.stop} />
              </div>
            );
          return edit ? (
            <button
              key={b.id}
              type="button"
              {...look}
              {...(s && edit.onRename && { onDoubleClick: names.openers(s.key).onDoubleClick, 'data-rename': names.openers(s.key)['data-rename'], title: s.description || RENAME_HINT })}
              data-moving={(drag?.kind === 'move' && drag.id === b.id) || undefined}
              data-over={(drag?.kind === 'link' && drag.over === b.id) || undefined}
              aria-pressed={picked === b.id}
              {...handlers('move', b.id)}
              onKeyDown={(e) => {
                if (e.key === 'F2' && s && edit.onRename) names.start(s.key);
                onKey(b.id)(e);
              }}
              onClick={unlessDragged(() => edit.onPick(b.id))}
            >
              {body}
            </button>
          ) : (
            <span key={b.id} {...look}>
              {body}
            </span>
          );
        })}
        {at.arrows.map((a) => {
          const e = edges.get(`${a.from}>${a.to}`)!;
          const size = arrowOf(e);
          const text = edgeText(w, e, roles);
          const look = { className: 'parcours-passage', 'data-passage': `${a.from}>${a.to}`, style: { left: a.x - size.w / 2, top: a.y - size.h / 2, width: size.w, height: size.h }, title: text };
          const body = (
            <>
              {(e.label || e.passages.length > 1) && (
                <span className="parcours-label">
                  <span>{e.label}</span>
                  {e.passages.length > 1 && <b>×{e.passages.length}</b>}
                </span>
              )}
              {e.marks.length > 0 && <span className="parcours-note">{e.marks.join(', ')}</span>}
              {!e.label && e.passages.length === 1 && e.marks.length === 0 && <span className="parcours-dot" aria-hidden="true" />}
            </>
          );
          return edit ? (
            <button key={look['data-passage']} type="button" {...look} aria-label={`Régler le passage ${text}`} onClick={() => edit.onOpen(e.passages[0]!)}>
              {body}
            </button>
          ) : (
            <span key={look['data-passage']} {...look}>
              {body}
            </span>
          );
        })}
        {/* Le rond ne sert qu'à la souris : au clavier, « Ajouter un passage vers » fait la même chose. */}
        {edit &&
          drag?.kind !== 'move' &&
          at.boxes.map((b) => (
            <span
              key={b.id}
              className="parcours-grip"
              data-grip={b.id}
              aria-hidden="true"
              title="Tirer une flèche vers un autre statut"
              style={{ left: b.x + b.w, top: b.y + b.h / 2 }}
              {...handlers('link', b.id)}
            />
          ))}
      </div>
    </div>
  );
}
