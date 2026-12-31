/**
 * Planning d'un modèle (D-992, D-993) : une barre se glisse, son bord droit change la durée, sa poignée se tire jusqu'à une autre ligne pour les
 * enchaîner, et les titres se tapent l'un après l'autre. Les jours sont des jours de travail comptés depuis « Jour 1 ». Chaque geste passe par
 * `edit.ts` : ce que l'écran montre pendant le glissement est ce qui sera gardé. Au clavier : flèches, Maj + flèches, Entrée.
 */
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { effectiveTiming, isMilestoneType } from '../../../../core/domain/link-timing';
import { findType } from '../../../../core/domain/method-model';
import { happenedTypes } from '../../../../core/domain/happened-fields';
import { copyableTypes } from '../../../../core/domain/project-copy';
import {
  addLink, addNext, dayLabel, followable, hasDates, hasDuration, inOrder, levels, PROJECT_TEMPLATE_ITEMS_MAX, removeLink, setMeetingDay, setRunsheetDay,
  setSpan, shownSpans, type ProjectTemplateContent, type TemplateSpan,
} from '../../../../core/project-templates';
import { Button, FormField } from '../../../components/ui';

const ROW = 40;
const WIDTHS = [6, 10, 16, 24, 36] as const;
/** En dessous, un appui reste un clic. */
const THRESHOLD = 4;
const DAYS_AFTER = 10;
const DAYS_SHOWN = 30;

interface Row {
  id: string;
  title: string;
  note: string;
  level: number;
  span: TemplateSpan | null;
  item?: string;
  isGroup?: boolean;
  isMilestone?: boolean;
  canResize?: boolean;
  /** Peut recevoir des jours et n'en a pas. */
  canPlace?: boolean;
  open?: (() => void) | undefined;
  /** Le modèle avec cette période. */
  at?: (span: TemplateSpan) => ProjectTemplateContent;
}
type Mode = 'move' | 'resize' | 'link';
interface Press { mode: Mode; id: string; x: number; y: number; span: TemplateSpan; moved: boolean }
interface Drag { mode: Mode; id: string; span: TemplateSpan; to: { x: number; y: number }; over: string | null }

const daysOf = (s: TemplateSpan): string => (s.start === s.end ? dayLabel(s.start) : `${dayLabel(s.start)} à ${s.end >= 0 ? s.end + 1 : dayLabel(s.end)}`);
const isSame = (a: TemplateSpan, b: TemplateSpan): boolean => a.start === b.start && a.end === b.end;

export function TemplatePlanning({ content, def, single, onChange, onOpen, onOpenMeeting }: {
  content: ProjectTemplateContent;
  def: MethodDefinition;
  single: boolean;
  onChange: (next: ProjectTemplateContent) => void;
  onOpen: (key: string) => void;
  onOpenMeeting?: ((at: number) => void) | undefined;
}) {
  const [zoom, setZoom] = useState(3);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [link, setLink] = useState<{ from: string; to: string } | null>(null);
  const [said, setSaid] = useState('');
  const canvas = useRef<HTMLDivElement>(null);
  const press = useRef<Press | null>(null);
  const dragged = useRef(false);
  const added = useRef<string | null>(null);
  const day = WIDTHS[zoom]!;

  const rowsOf = (c: ProjectTemplateContent): Row[] => {
    const spans = shownSpans(c, def);
    const level = levels(c);
    const parents = new Set(c.items.map((i) => i.parent));
    return [
      ...inOrder(c).map((i): Row => {
        const type = findType(def, i.typeKey);
        const span = spans.get(i.key) ?? null;
        const isGroup = parents.has(i.key) && span !== null;
        const isMilestone = isMilestoneType(def, i.typeKey);
        const isMovable = !parents.has(i.key) && hasDates(type);
        return {
          id: i.key, item: i.key, title: i.title, level: level.get(i.key)!, span, isGroup, isMilestone,
          note: [type?.label, !single && def.phases.find((p) => p.key === i.phase)?.label].filter(Boolean).join(', '),
          canResize: isMovable && hasDuration(type) && !isMilestone,
          canPlace: isMovable && span === null,
          open: () => onOpen(i.key),
          ...(isMovable ? { at: (s: TemplateSpan) => setSpan(content, def, i.key, s) } : {}),
        };
      }),
      ...(c.meetings ?? []).flatMap((m, n): Row[] => (m.day === undefined ? [] : [{
        id: `m${n}`, title: m.title, note: m.repeat ? `Réunion, ${m.repeat.count} fois` : 'Réunion', level: 1, span: { start: m.day, end: m.day }, isMilestone: true,
        open: onOpenMeeting && (() => onOpenMeeting(n)), at: (s) => setMeetingDay(content, n, s.start),
      }])),
      ...(c.runsheets ?? []).map((r, n): Row => ({
        id: `d${n}`, title: r.title, note: `Déroulé, à ${r.time}`, level: 1, span: { start: r.day, end: r.day }, isMilestone: true, at: (s) => setRunsheetDay(content, n, s.start),
      })),
    ];
  };
  const still = rowsOf(content);
  const [from, to] = useMemo(() => {
    const all = [...shownSpans(content, def).values(), ...(content.meetings ?? []).flatMap((m) => (m.day === undefined ? [] : [{ start: m.day, end: m.day }])), ...(content.runsheets ?? []).map((r) => ({ start: r.day, end: r.day }))];
    const first = all.reduce((n, s) => Math.min(n, s.start), 0);
    return [first === 0 ? 0 : first - 5, Math.max(first + DAYS_SHOWN, all.reduce((n, s) => Math.max(n, s.end), 0) + DAYS_AFTER)];
  }, [content, def]);
  // Pendant le glissement, ce qui sera gardé : les suivants repoussés se voient tout de suite.
  const [dragId, dragStart, dragEnd] = drag && drag.mode !== 'link' ? [drag.id, drag.span.start, drag.span.end] : [null, 0, 0];
  const shown = dragId === null ? content : (still.find((r) => r.id === dragId)?.at?.({ start: dragStart, end: dragEnd }) ?? content);
  const rows = shown === content ? still : rowsOf(shown);
  const rowAt = new Map(rows.map((r, n) => [r.id, n]));
  const x = (n: number): number => (n - from) * day;
  const titles = new Map(content.items.map((i) => [i.key, i.title]));
  const links = shown.links.flatMap((l) => {
    const [a, b] = [rowAt.get(l.to), rowAt.get(l.from)];
    const [pred, succ] = [a === undefined ? null : rows[a]!.span, b === undefined ? null : rows[b]!.span];
    if (!pred || !succ) return [];
    const { type } = effectiveTiming(l);
    const p = { x: x(type[0] === 's' ? pred.start : pred.end + 1), y: (a! + 0.5) * ROW };
    const s = { x: x(type[1] === 's' ? succ.start : succ.end + 1), y: (b! + 0.5) * ROW };
    return [{ ...l, d: route(p, s, type[0] === 's' ? -1 : 1, type[1] === 's' ? -1 : 1) }];
  });
  // Un enchaînement retiré ailleurs ne reste pas choisi.
  const chosen = link && content.links.some((l) => l.from === link.from && l.to === link.to) ? link : null;

  const commit = (row: Row, span: TemplateSpan): void => {
    if (!row.at) return;
    const next = row.at(span);
    const got = rowsOf(next).find((r) => r.id === row.id)?.span;
    if (!got) return;
    if (!row.span || !isSame(got, row.span)) onChange(next);
    setSaid(`${row.title} : ${daysOf(got)}.${isSame(got, span) ? '' : ' Ce qu’il attend l’empêche de commencer plus tôt.'}`);
  };
  const unlink = (l: { from: string; to: string }): void => {
    onChange(removeLink(content, l.from, l.to));
    setLink(null);
    setSaid(`« ${titles.get(l.from)} » n’attend plus « ${titles.get(l.to)} ».`);
  };

  /* ------------------------------------------------------------------------------------------------------------- Souris */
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
  const pointOf = (e: PointerEvent): { x: number; y: number } => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const down = (mode: Mode, row: Row) => (e: PointerEvent<HTMLElement>): void => {
    dragged.current = false;
    if (e.button !== 0 || !e.isPrimary || !row.span || (mode === 'move' && !row.at)) return;
    e.stopPropagation();
    press.current = { mode, id: row.id, ...pointOf(e), span: row.span, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const dragAt = (now: Press, e: PointerEvent): Drag => {
    const p = pointOf(e);
    const by = Math.round((p.x - now.x) / day);
    if (now.mode === 'link') {
      const target = still[Math.floor(p.y / ROW)];
      const isPossible = target?.item !== undefined && target.id !== now.id && followable(content, target.item).some((i) => i.key === now.id);
      return { mode: 'link', id: now.id, span: now.span, to: p, over: isPossible ? target.id : null };
    }
    const span = now.mode === 'move' ? { start: now.span.start + by, end: now.span.end + by } : { start: now.span.start, end: Math.max(now.span.start, now.span.end + by) };
    return { mode: now.mode, id: now.id, span, to: p, over: null };
  };
  const move = (e: PointerEvent<HTMLElement>): void => {
    const now = press.current;
    if (!now) return;
    const p = pointOf(e);
    if (!now.moved && Math.hypot(p.x - now.x, p.y - now.y) < THRESHOLD) return;
    now.moved = true;
    dragged.current = true;
    scrollNearEdge(canvas.current!.closest<HTMLElement>('.template-planning')!, e);
    setDrag(dragAt(now, e));
  };
  const up = (e: PointerEvent<HTMLElement>): void => {
    const now = press.current;
    stop();
    if (!now?.moved) return;
    // Lu là où le bouton se relâche : un geste rapide se termine avant que l'écran ait suivi.
    const end = dragAt(now, e);
    const row = still.find((r) => r.id === end.id);
    if (!row) return;
    if (end.mode !== 'link') return commit(row, end.span);
    if (end.over) {
      onChange(addLink(content, def, end.over, end.id));
      setSaid(`« ${titles.get(end.over)} » commence après « ${row.title} ».`);
    } else if (still[Math.floor(end.to.y / ROW)]?.id !== end.id) setSaid('Ces deux lignes ne peuvent pas s’enchaîner.');
  };
  const handlers = (mode: Mode, row: Row) => ({ onPointerDown: down(mode, row), onPointerMove: move, onPointerUp: up, onPointerCancel: stop });
  /** Le clic qui suit un glissement n'ouvre rien ; Entrée et Espace (`detail` à zéro) ouvrent toujours. */
  const click = (row: Row) => (e: MouseEvent): void => {
    if (!dragged.current || e.detail === 0) row.open?.();
    dragged.current = false;
  };

  /* ------------------------------------------------------------------------------------------------------------- Clavier */
  const onBarKey = (row: Row) => (e: KeyboardEvent): void => {
    const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (by === 0 || !row.span || !row.at || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    if (!e.shiftKey) commit(row, { start: row.span.start + by, end: row.span.end + by });
    else if (row.canResize) commit(row, { start: row.span.start, end: Math.max(row.span.start, row.span.end + by) });
  };

  // La ligne tout juste ajoutée se montre, même hors du cadre.
  useEffect(() => {
    if (added.current === null) return;
    const key = added.current;
    added.current = null;
    const row = canvas.current?.querySelector<HTMLElement>(`[data-planning-row="${key}"]`);
    (row?.querySelector<HTMLElement>('.template-planning-bar') ?? row)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [content]);

  const ticks = Array.from({ length: Math.ceil((to - from + 1) / 5) }, (_, n) => (from === 0 ? 0 : Math.floor(from / 5) * 5) + n * 5).filter((n) => n >= from);
  const source = drag?.mode === 'link' ? rows[rowAt.get(drag.id) ?? -1] : undefined;
  return (
    <div className="template-planning-frame">
      <div className="template-planning-tools">
        <p className="small muted">Glissez une barre pour la déplacer, son bord droit pour changer sa durée, son rond jusqu’à une autre ligne pour les enchaîner. Au clavier : flèche gauche ou droite, Maj + flèche gauche ou droite pour la durée, Entrée pour ouvrir.</p>
        <Button size="sm" variant="ghost" aria-label="Réduire l’échelle" title="Réduire l’échelle" disabled={zoom === 0} onClick={() => setZoom(zoom - 1)}>−</Button>
        <Button size="sm" variant="ghost" aria-label="Agrandir l’échelle" title="Agrandir l’échelle" disabled={zoom === WIDTHS.length - 1} onClick={() => setZoom(zoom + 1)}>+</Button>
      </div>
      <div className="template-planning" role="region" aria-label="Planning du modèle" tabIndex={0} style={{ '--day': `${day}px`, '--row': `${ROW}px` } as React.CSSProperties}>
        <div className="template-planning-head" aria-hidden="true">
          <span className="template-planning-name" />
          <span className="template-planning-track" style={{ width: (to - from + 1) * day }}>
            {ticks.map((n, at) => ((day >= 16 || at % 2 === 0) ? <span key={n} style={{ insetInlineStart: x(n) }}>{n >= 0 ? `Jour ${n + 1}` : n}</span> : null))}
          </span>
        </div>
        <div className="template-planning-body" style={{ height: rows.length * ROW }}>
          <div ref={canvas} className="template-planning-canvas" style={{ width: (to - from + 1) * day }}>
            <svg width="100%" height="100%" role="group" aria-label="Enchaînements">
              <defs>
                <marker id="template-planning-tip" viewBox="0 0 6 6" refX="6" refY="3" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 6 3 0 6Z" /></marker>
              </defs>
              {links.map((l) => (
                <g
                  key={`${l.from} ${l.to}`}
                  className={chosen?.from === l.from && chosen.to === l.to ? 'is-chosen' : undefined}
                  role="button"
                  tabIndex={0}
                  data-template-link={`${titles.get(l.to)} > ${titles.get(l.from)}`}
                  aria-label={`« ${titles.get(l.from)} » attend « ${titles.get(l.to)} »`}
                  onClick={() => setLink({ from: l.from, to: l.to })}
                  onKeyDown={(e) => {
                    if (e.key === 'Delete' || e.key === 'Backspace') unlink(l);
                    else if (e.key === 'Enter' || e.key === ' ') setLink({ from: l.from, to: l.to });
                    else return;
                    e.preventDefault();
                  }}
                >
                  <path className="template-planning-hit" d={l.d} />
                  <path className="template-planning-link" d={l.d} markerEnd="url(#template-planning-tip)" />
                </g>
              ))}
              {drag?.mode === 'link' && source?.span && <path className="template-planning-link is-new" d={`M${x(source.span.end + 1)} ${(rowAt.get(drag.id)! + 0.5) * ROW}L${drag.to.x} ${drag.to.y}`} />}
            </svg>
            {rows.map((r, n) => (
              <div key={r.id} data-planning-row={r.id} className={`template-planning-line${drag?.over === r.id ? ' is-target' : ''}`} style={{ top: n * ROW }}>
                {r.span && (
                  <button
                    type="button"
                    className={`template-planning-bar${r.isGroup ? ' is-group' : ''}${r.isMilestone ? ' is-milestone' : ''}${r.item === undefined ? ' is-extra' : ''}${drag?.id === r.id ? ' is-dragged' : ''}`}
                    data-template-bar={r.title}
                    title={`${r.title} : ${daysOf(r.span)}`}
                    aria-label={`${r.title}, ${daysOf(r.span)}`}
                    style={{ insetInlineStart: x(r.span.start), width: (r.span.end - r.span.start + 1) * day }}
                    {...handlers('move', r)}
                    onClick={click(r)}
                    onKeyDown={onBarKey(r)}
                  >
                    {r.canResize && <span className="template-planning-edge" data-edge="" {...handlers('resize', r)} />}
                  </button>
                )}
                {r.span && r.item !== undefined && <span className="template-planning-dot" data-template-dot={r.title} aria-hidden="true" title="Tirer jusqu’à la ligne qui suit" style={{ insetInlineStart: x(r.span.end + 1) }} {...handlers('link', r)} />}
                {r.canPlace && <Button size="sm" variant="ghost" aria-label={`Placer ${r.title} au jour 1`} onClick={() => commit(r, { start: 0, end: 0 })}>Placer au jour 1</Button>}
              </div>
            ))}
          </div>
          <ul className="template-planning-names">
            {rows.map((r) => (
              <li key={r.id} className="template-planning-name" data-template-item={r.item === undefined ? undefined : r.title} style={{ paddingInlineStart: 8 + (r.level - 1) * 16 }}>
                {r.open ? <button type="button" className="link-button" title={r.title} onClick={r.open}>{r.title}</button> : <span title={r.title}>{r.title}</span>}
                <span className="small muted" title={r.note}>{[r.span && daysOf(r.span), r.note].filter(Boolean).join(', ')}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      {chosen && (
        <p className="template-planning-chosen">
          « {titles.get(chosen.from)} » commence après « {titles.get(chosen.to)} ».
          <Button size="sm" onClick={() => unlink(chosen)}>Retirer l’enchaînement</Button>
          <Button size="sm" variant="ghost" onClick={() => onOpen(chosen.from)}>Régler le délai…</Button>
        </p>
      )}
      <p className="sr-only" role="status">{said}</p>
      <QuickAdd
        content={content}
        def={def}
        single={single}
        onAdd={(next, key, words) => {
          added.current = key;
          onChange(next);
          setSaid(words);
        }}
      />
    </div>
  );
}

/** Une ligne pour taper les titres l'un après l'autre : Entrée ajoute et laisse le curseur en place. */
function QuickAdd({ content, def, single, onAdd }: { content: ProjectTemplateContent; def: MethodDefinition; single: boolean; onAdd: (next: ProjectTemplateContent, key: string, words: string) => void }) {
  const types = useMemo(() => copyableTypes(def.objectTypes, happenedTypes(def)), [def]);
  const [typeKey, setTypeKey] = useState((types.find((t) => t.traits.includes('action')) ?? types[0])?.key ?? '');
  const [phase, setPhase] = useState(single ? '' : (def.phases[0]?.key ?? ''));
  const [isChained, setChained] = useState(true);
  const [title, setTitle] = useState('');
  const type = findType(def, typeKey);
  const isFull = content.items.length >= PROJECT_TEMPLATE_ITEMS_MAX;
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    const name = title.trim();
    if (!name || !type || isFull) return;
    const parent = single ? (content.items.find((i) => i.parent === undefined)?.key ?? null) : null;
    const next = addNext(content, def, type, name, { phase: phase || null, parent, chained: isChained });
    const span = shownSpans(next.content, def).get(next.key);
    onAdd(next.content, next.key, `${name} ajouté${span ? `, ${daysOf(span)}` : ''}.`);
    setTitle('');
  };
  return (
    <form className="template-planning-add" onSubmit={submit}>
      <FormField label="Titre à ajouter" htmlFor="tpl-add">
        <input id="tpl-add" value={title} maxLength={500} disabled={isFull} placeholder="Tapez un titre, puis Entrée" onChange={(e) => setTitle(e.target.value)} />
      </FormField>
      {types.length > 1 && (
        <FormField label="Sorte" htmlFor="tpl-add-type">
          <select id="tpl-add-type" value={typeKey} onChange={(e) => setTypeKey(e.target.value)}>
            {types.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
          </select>
        </FormField>
      )}
      {!single && def.phases.length > 0 && (
        <FormField label="Étape des ajouts" htmlFor="tpl-add-phase">
          <select id="tpl-add-phase" value={phase} onChange={(e) => setPhase(e.target.value)}>
            <option value="">Hors étape</option>
            {def.phases.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
          </select>
        </FormField>
      )}
      <label className="checkbox"><input type="checkbox" checked={isChained} onChange={(e) => setChained(e.target.checked)} /> Commence après le précédent</label>
      <Button type="submit" size="sm" disabled={!title.trim() || isFull} title={isFull ? `Un modèle a ${PROJECT_TEMPLATE_ITEMS_MAX} éléments au plus.` : undefined}>Ajouter la ligne</Button>
    </form>
  );
}

/** Trait à angles droits d'un bord à l'autre ; `out` et `into` : le côté par où il sort et par où il arrive. */
function route(a: { x: number; y: number }, b: { x: number; y: number }, out: 1 | -1, into: 1 | -1): string {
  const [ax, bx] = [a.x + out * 7, b.x + into * 9];
  const way = b.y >= a.y ? 1 : -1;
  // La place manque entre les deux : le trait contourne par l'espace entre deux lignes.
  if (out === 1 && into === -1 && bx < ax) return `M${a.x} ${a.y}H${ax}V${b.y - (way * ROW) / 2}H${bx}V${b.y}H${b.x}`;
  const turn = out === 1 ? Math.max(ax, bx) : Math.min(ax, bx);
  return `M${a.x} ${a.y}H${out === into ? turn : ax}V${b.y}H${b.x}`;
}

function scrollNearEdge(frame: HTMLElement, e: PointerEvent): void {
  const r = frame.getBoundingClientRect();
  const names = frame.querySelector('.template-planning-names')?.getBoundingClientRect().width ?? 0;
  const by = (at: number, start: number, end: number): number => (at < start + 28 ? -14 : at > end - 28 ? 14 : 0);
  frame.scrollBy(by(e.clientX, r.left + names, r.right), by(e.clientY, r.top, r.bottom));
}
