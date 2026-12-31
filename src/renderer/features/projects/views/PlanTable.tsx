/**
 * Tableau du planning à côté des barres (D-555), comme Microsoft Project et Smartsheet : une ligne par barre, à la même hauteur, avec le nom entier, le
 * responsable, les dates, la durée et l'avancement, modifiables sur place. Dessin du produit : le composant du diagramme garde ses barres seules.
 *
 * - Les colonnes montrées suivent la largeur (séparateur à tirer, ou flèches du clavier) : peu d'informations d'abord, tout quand on élargit.
 * - Le défilement vertical est celui du diagramme, dans les deux sens ; seules les lignes visibles sont dessinées (un planning de 500 lignes reste vif).
 * - Aucune écriture ici : chaque saisie est rendue à la vue, qui la vérifie, l'écrit et offre « Annuler ».
 * - Tout le tableau se parcourt et se corrige au clavier seul : la case corrigée garde le focus pendant l'écriture, si elle échoue et si sa ligne change de place.
 */
import { useSheetOrder } from '../sheet-order';
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent, type FocusEvent, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { LateWords } from '../../../components/overdue';
import { Sign } from '../../../components/icons';
import { formatDateFr } from '../../../../core/domain/dates';
import type { DayHalves } from '../../../../core/domain/day-halves';
import { decimalText } from '../../../../core/domain/text';
import { ENDS_NOON, pickLabel, STARTS_AFTERNOON } from '../gantt/gantt-messages';
import { chosenPlanColumns, columnsFor, EDIT_COLUMNS, NAME_MIN, type PlanColumn } from './plan-columns';
import type { RowSide } from './plan-rows';
import { KanbanCardPerson } from './KanbanCardPerson';
import { PlanPredsCell, type PredsAnswer } from './PlanPredsCell';
import type { PredsCellText } from './plan-preds-write';
import './plan-table.css';

export { columnsFor };

export const PLAN_TABLE = 'Tableau du planning';
export const PLAN_TABLE_WIDTH = 'Largeur du tableau du planning';
export const PLAN_ADD = 'Ajouter une tâche au planning';
export const DEADLINE_MISSED = 'Date limite dépassée';
export const planCell = (what: string, ref: string): string => `${what} de ${ref}`;

export const ROW_PX = 36;
export const TABLE_MIN = 180;
export const TABLE_MAX = 760;
export const TABLE_DEFAULT = 430;
/** Lignes dessinées au-dessus et au-dessous de la partie visible. */
const MARGIN_ROWS = 6;

export interface PlanTableRow {
  id: string;
  ref: string;
  title: string;
  level: number;
  expanded?: boolean | undefined;
  /** Jalon d'étape, barre d'un parent ou élément d'un projet en lecture : dates montrées, jamais saisies ici. */
  fixed: boolean;
  phase: boolean;
  parent: boolean;
  milestone: boolean;
  cancelled: boolean;
  done: boolean;
  start: string;
  end: string;
  /** Commence l'après-midi, finit à midi (D-1368). */
  halves?: DayHalves | undefined;
  days: number | null;
  percent: number | null;
  person: string | null;
  /** Le type a un responsable, et il se change ici. */
  personEditable: boolean;
  /** Mot du statut bloqué ; le blocage se montre avant le retard. */
  blocked: string | null;
  late: boolean;
  alert: string | null;
  /** Texte des colonnes choisies qui se lisent seulement (D-941). */
  texts?: Readonly<Record<string, string>>;
  /** Prédécesseurs, quand leur colonne est choisie (D-1392). */
  preds?: PredsCellText;
}

export interface PlanTableProps {
  rows: readonly PlanTableRow[];
  busy: boolean;
  width: number;
  onWidth: (px: number) => void;
  /** Élément qui contient le diagramme : son défilement vertical et celui du tableau vont ensemble. */
  chart: RefObject<HTMLElement | null>;
  /** Change quand le diagramme est redessiné entièrement (thème). */
  chartKey: string;
  corner: ReactNode;
  /** Colonnes proposées, et celles que la personne a choisies ; sans choix, celles de départ selon la largeur. */
  columns?: { all: readonly PlanColumn[]; chosen: readonly string[] | null };
  onOpen: (id: string) => void;
  onFold: (id: string) => void;
  onStart: (id: string, iso: string) => void;
  onEnd: (id: string, iso: string) => void;
  onDuration: (id: string, text: string) => void;
  onPercent: (id: string, text: string) => void;
  onPerson: (id: string, name: string | null) => void;
  /** Prédécesseurs tapés : rend pourquoi la saisie est refusée, tout de suite ou par le service, ou `null`. */
  onPreds: (id: string, text: string) => PredsAnswer;
  /** Valeur changée ailleurs pendant la saisie : elle reste, rien n'est écrit, et la vue le dit (coupures-14, même règle que la Liste). */
  onStale: (id: string) => void;
  /** Tâches choisies pour un déplacement d'ensemble (D-942) ; `onPick` absent : planning en lecture, aucune case. */
  picked?: ReadonlySet<string>;
  onPick?: ((id: string, how: 'toggle' | 'range') => void) | undefined;
  /** Ranger une ligne en glissant son nom (D-945) ; absent : planning en lecture. */
  onDrop?: ((id: string, target: string, side: RowSide) => void) | undefined;
}

/** Case du tableau qui a le focus : sa ligne, sa colonne, et la place de la ligne, pour celle qui la prendra si elle s'en va. */
interface Held {
  row: string;
  cell: number;
  place: number;
}
/** Où est maintenant la ligne qui a le focus ; partie (filtre, corbeille) : la suivante, sinon la dernière (une étape n'a rien à modifier). -1 : aucune. */
function heldPlace(rows: readonly PlanTableRow[], held: Held | null): number {
  if (!held) return -1;
  const now = rows.findIndex((r) => r.id === held.row);
  if (now >= 0) return now;
  const next = rows.findIndex((r, i) => i >= held.place && !r.phase);
  return next >= 0 ? next : rows.findLastIndex((r) => !r.phase);
}

export function PlanTable(p: PlanTableProps) {
  useSheetOrder(useMemo(() => p.rows.filter((r) => !r.phase).map((r) => r.id), [p.rows]));
  const pane = useRef<HTMLDivElement>(null);
  const held = useRef<Held | null>(null);
  const [view, setView] = useState({ top: 0, height: 600 });
  const { chart, chartKey } = p;
  // Ligne tirée par son nom, et l'endroit où elle irait (D-945).
  const pulled = useRef<string | null>(null);
  const [over, setOver] = useState<{ id: string; side: RowSide } | null>(null);
  const dropOn = (r: PlanTableRow) =>
    !p.onDrop || r.phase
      ? undefined
      : {
          onDragOver: (e: DragEvent<HTMLElement>) => {
            if (pulled.current === null || pulled.current === r.id) return;
            e.preventDefault();
            const box = e.currentTarget.getBoundingClientRect();
            const at = (e.clientY - box.top) / box.height;
            const side: RowSide = at < 0.3 ? 'before' : at > 0.7 ? 'after' : 'inside';
            if (over?.id !== r.id || over.side !== side) setOver({ id: r.id, side });
          },
          onDrop: (e: DragEvent<HTMLElement>) => {
            if (pulled.current === null || !over) return;
            e.preventDefault();
            p.onDrop!(pulled.current, over.id, over.side);
            pulled.current = null;
            setOver(null);
          },
        };
  const pull = (r: PlanTableRow) =>
    !p.onDrop
      ? undefined
      : {
          draggable: true,
          onDragStart: (e: DragEvent<HTMLElement>) => {
            pulled.current = r.id;
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', r.ref);
          },
          onDragEnd: () => {
            pulled.current = null;
            setOver(null);
          },
        };

  const onFocus = (e: FocusEvent<HTMLElement>) => {
    const cell = e.target.closest<HTMLTableCellElement>('th, td');
    const row = cell?.closest<HTMLElement>('tr[data-plan-row]')?.dataset.planRow;
    held.current = cell && row !== undefined ? { row, cell: cell.cellIndex, place: p.rows.findIndex((r) => r.id === row) } : null;
  };
  // La personne va ailleurs : le focus n'est pas repris. Quand c'est la fenêtre entière qui le perd, l'élément le garde pour le retour.
  const onBlur = (e: FocusEvent<HTMLElement>) => {
    if (document.activeElement !== e.target) held.current = null;
  };

  // Un seul défilement : celui du diagramme ; la molette et le focus du tableau le font avancer.
  useEffect(() => {
    const table = pane.current;
    let scroller: HTMLElement | null = null;
    let frame = 0;
    const read = () => {
      if (!scroller || !table) return;
      if (Math.abs(table.scrollTop - scroller.scrollTop) > 0.5) table.scrollTop = scroller.scrollTop;
      setView((v) => (v.top === scroller!.scrollTop && v.height === scroller!.clientHeight ? v : { top: scroller!.scrollTop, height: scroller!.clientHeight }));
    };
    const fromTable = () => {
      if (scroller && table && Math.abs(table.scrollTop - scroller.scrollTop) > 0.5) scroller.scrollTop = table.scrollTop;
    };
    const wheel = (e: WheelEvent) => {
      if (!scroller || e.ctrlKey || e.deltaY === 0) return;
      const before = scroller.scrollTop;
      scroller.scrollTop += e.deltaMode === 1 ? e.deltaY * ROW_PX : e.deltaY;
      if (scroller.scrollTop !== before) e.preventDefault();
    };
    const size = new ResizeObserver(read);
    const attach = () => {
      scroller = chart.current?.querySelector<HTMLElement>('.wx-gantt') ?? null;
      if (!scroller) {
        frame = requestAnimationFrame(attach);
        return;
      }
      scroller.addEventListener('scroll', read, { passive: true });
      size.observe(scroller);
      read();
    };
    attach();
    table?.addEventListener('scroll', fromTable, { passive: true });
    table?.addEventListener('wheel', wheel, { passive: false });
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      scroller?.removeEventListener('scroll', read);
      table?.removeEventListener('scroll', fromTable);
      table?.removeEventListener('wheel', wheel);
    };
  }, [chart, chartKey]);

  const chosen = p.columns?.chosen ?? null;
  const shown: readonly PlanColumn[] = chosen && p.columns ? chosenPlanColumns(p.columns.all, chosen) : chosenPlanColumns(EDIT_COLUMNS, columnsFor(p.width));
  // Colonnes choisies : elles gardent leur largeur et le tableau défile de côté ; sinon elles se partagent la largeur du tableau.
  const least = chosen ? NAME_MIN + shown.reduce((n, c) => n + c.px, 0) : undefined;
  const first = Math.max(0, Math.floor(view.top / ROW_PX) - MARGIN_ROWS);
  const last = Math.min(p.rows.length, Math.ceil((view.top + view.height) / ROW_PX) + MARGIN_ROWS);
  const span = shown.length + 1;
  // La ligne qui a le focus reste dessinée quand elle sort de la partie visible, avec ses voisines, où mènent Tab et Maj + Tab.
  const near = heldPlace(p.rows, held.current);
  const drawn = p.rows.flatMap((_, i) => ((i >= first && i < last) || (near >= 0 && Math.abs(i - near) <= 1) ? [i] : []));

  /** Le champ qui se ferme, la case ou la ligne redessinée emportent le focus vers la page : il revient à la même case, sinon au titre de la ligne. */
  const keepFocus = () => {
    const before = held.current;
    const place = heldPlace(p.rows, before);
    if (!before || place < 0) return;
    held.current = { ...before, row: p.rows[place]!.id, place };
    const line = pane.current?.querySelector<HTMLTableRowElement>(`tr[data-plan-row="${held.current.row}"]`);
    if (document.activeElement === document.body) {
      const same = before.cell > 0 ? line?.cells[before.cell]?.querySelector<HTMLElement>('input, button') : null;
      (same ?? line?.querySelector<HTMLElement>('.plan-table-title'))?.focus();
    }
    // La ligne était à l'écran et a changé de place : le tableau la suit, sinon la personne corrigerait une case qu'elle ne voit plus.
    if (place !== before.place && before.place >= first && before.place < last) line?.scrollIntoView({ block: 'nearest' });
  };
  useLayoutEffect(keepFocus);

  return (
    <>
      <div className={`plan-table${p.picked?.size ? ' has-picked' : ''}${chosen ? ' is-chosen' : ''}`} ref={pane} style={{ width: p.width }} onFocus={onFocus} onBlur={onBlur} data-testid="plan-table">
        <table style={{ minWidth: least }} aria-label={PLAN_TABLE} aria-rowcount={p.rows.length + 1}>
          <colgroup>
            <col />
            {shown.map((c) => (
              <col key={c.key} style={{ width: c.px }} />
            ))}
          </colgroup>
          <thead>
            <tr className="plan-table-corner">
              <td colSpan={span}>{p.corner}</td>
            </tr>
            <tr>
              <th scope="col">Tâche</th>
              {shown.map((c) => (
                <th key={c.key} scope="col" title={c.title} className={c.number ? 'is-number' : undefined}>
                  {c.label || <span className="sr-only">{c.title}</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {drawn.map((i, n) => {
              const r = p.rows[i]!;
              const gap = i - (drawn[n - 1] ?? -1) - 1;
              return (
                <Fragment key={r.id}>
                  {gap > 0 && <Spacer rows={gap} span={span} />}
                  <tr aria-rowindex={i + 2} data-plan-row={r.id} className={rowClass(r, p.picked?.has(r.id), over?.id === r.id ? over.side : null)} {...dropOn(r)}>
                    <th scope="row">
                      <div className="plan-table-name" style={{ paddingInlineStart: (r.level - 1) * 14 }}>
                        {p.onPick && !r.phase && (
                          <input
                            type="checkbox"
                            className="plan-table-pick"
                            checked={p.picked?.has(r.id) ?? false}
                            aria-label={pickLabel(r.ref)}
                            onChange={(e) => p.onPick!(r.id, (e.nativeEvent as MouseEvent).shiftKey ? 'range' : 'toggle')}
                          />
                        )}
                        {r.expanded !== undefined && (
                          <button type="button" className="plan-table-fold" aria-expanded={r.expanded} aria-label={`${r.expanded ? 'Replier' : 'Déplier'} ${r.ref} dans le tableau`} onClick={() => p.onFold(r.id)}>
                            <Sign kind={r.expanded ? 'open' : 'closed'} />
                          </button>
                        )}
                        {r.phase ? (
                          <span className="plan-table-title">{r.ref}</span>
                        ) : (
                          <button type="button" className="plan-table-title" title={`${r.ref} ${r.title}`} {...pull(r)} onClick={() => p.onOpen(r.id)}>
                            {r.title} <span className="ref">{r.ref}</span>
                          </button>
                        )}
                        <Mark row={r} />
                      </div>
                    </th>
                    {shown.map((c) => (
                      <td key={c.key} className={c.number ? 'is-number' : undefined}>
                        {cell(c.key, r, p, keepFocus)}
                      </td>
                    ))}
                  </tr>
                </Fragment>
              );
            })}
            {(drawn.at(-1) ?? -1) < p.rows.length - 1 && <Spacer rows={p.rows.length - 1 - (drawn.at(-1) ?? -1)} span={span} />}
          </tbody>
        </table>
      </div>
      <Splitter width={p.width} onWidth={p.onWidth} />
    </>
  );
}

const Spacer = ({ rows, span }: { rows: number; span: number }) => (
  <tr aria-hidden="true" className="plan-table-spacer">
    <td colSpan={span} style={{ height: rows * ROW_PX }} />
  </tr>
);

const rowClass = (r: PlanTableRow, picked = false, drop: RowSide | null = null): string | undefined =>
  [drop ? `is-drop-${drop}` : '', picked ? 'is-picked' : '', r.parent ? 'is-parent' : '', r.cancelled ? 'is-cancelled' : '', r.done ? 'is-done' : '', r.phase ? 'is-phase' : ''].filter(Boolean).join(' ') || undefined;

/** Une seule marque par ligne, la plus grave : bloqué, puis en retard, puis date limite ou contrainte. */
function Mark({ row: r }: { row: PlanTableRow }) {
  if (r.blocked !== null)
    return (
      <span className="plan-table-mark is-blocked" title={r.blocked}>
        <Sign kind="blocked" />
        <span className="sr-only">{r.blocked}</span>
      </span>
    );
  if (r.late)
    return (
      <span className="plan-table-mark is-late">
        <LateWords due={r.end} who={r.person} short />
      </span>
    );
  if (r.alert !== null)
    return (
      <span className="plan-table-mark is-alert" title={r.alert}>
        <span aria-hidden="true">!</span>
        <span className="sr-only">{r.alert}</span>
      </span>
    );
  return null;
}

function cell(key: string, r: PlanTableRow, p: PlanTableProps, onClosed: () => void): ReactNode {
  const text = r.texts?.[key];
  if (text !== undefined) return <span title={text}>{text}</span>;
  if (r.phase) return key === 'end' ? formatDateFr(r.end) : null;
  // Pendant une écriture, le bouton reste (il a peut-être le focus) : la vue répond qu'elle est occupée.
  if (key === 'person') return <KanbanCardPerson itemRef={r.ref} name={r.person} onChoose={r.personEditable ? (n) => p.onPerson(r.id, n) : undefined} />;
  const shared = { fixed: r.fixed, busy: p.busy, onClosed, onStale: () => p.onStale(r.id) };
  if (key === 'preds') return r.preds && <PlanPredsCell label={planCell('Prédécesseurs', r.ref)} cell={r.preds} busy={p.busy} onClosed={onClosed} onStale={shared.onStale} onCommit={(v) => p.onPreds(r.id, v)} />;
  if (key === 'start') return r.milestone ? null : <EditCell {...shared} label={planCell('Début', r.ref)} text={formatDateFr(r.start)} note={r.halves?.start ? STARTS_AFTERNOON : undefined} value={r.start} type="date" onCommit={(v) => p.onStart(r.id, v)} />;
  if (key === 'end') return <EditCell {...shared} label={planCell('Fin', r.ref)} text={formatDateFr(r.end)} note={r.halves?.end ? ENDS_NOON : undefined} value={r.end} type="date" onCommit={(v) => p.onEnd(r.id, v)} />;
  if (key === 'days') return r.milestone ? 'jalon' : r.days === null ? '—' : <EditCell {...shared} label={planCell('Durée', r.ref)} text={`${decimalText(r.days)} j`} value={decimalText(r.days)} type="text" onCommit={(v) => p.onDuration(r.id, v)} />;
  if (key !== 'percent') return null;
  return r.percent === null ? '—' : <EditCell {...shared} label={planCell('Avancement', r.ref)} text={`${r.percent} %`} value={String(r.percent)} type="text" onCommit={(v) => p.onPercent(r.id, v)} />;
}

interface EditCellProps {
  label: string;
  text: string;
  /** Précision dite au survol et au lecteur d'écran. */
  note?: string | undefined;
  value: string;
  type: 'date' | 'text';
  fixed: boolean;
  busy: boolean;
  /** Le champ vient de se fermer : le bouton est revenu à sa place. */
  onClosed: () => void;
  onStale: () => void;
  onCommit: (v: string) => void;
}

/** Une valeur qui se lit, et qui se change d'un clic (ou Entrée) : Entrée ou la sortie du champ enregistre, Échap abandonne. */
function EditCell({ label, text, note, value, type, fixed, busy, onClosed, onStale, onCommit }: EditCellProps) {
  /** Saisie en cours, et la valeur de départ : laissée telle quelle, elle n'est pas réécrite ; changée ailleurs entre-temps, l'autre valeur n'est pas remplacée. */
  const [draft, setDraft] = useState<{ from: string; text: string } | null>(null);
  const open = draft !== null;
  /** Entrée ferme le champ, qui perd alors le focus : la même saisie ne s'enregistre qu'une fois, et Échap n'enregistre rien. */
  const settled = useRef(false);
  const closed = useRef(onClosed);
  closed.current = onClosed;
  useLayoutEffect(() => {
    if (!open) closed.current();
  }, [open]);
  if (fixed) return note ? <span title={note}>{text}</span> : <>{text}</>;
  const close = (commit: boolean) => {
    if (!draft || settled.current) return;
    settled.current = true;
    setDraft(null);
    const typed = draft.text.trim();
    if (!commit || typed === '' || typed === draft.from || typed === value) return;
    if (value === draft.from) onCommit(typed);
    else onStale();
  };
  if (!draft)
    return (
      <button
        type="button"
        className="plan-table-value"
        aria-label={`${label} : ${text}${note ? ` (${note.toLowerCase()})` : ''}. Changer`}
        title={note}
        // Jamais `disabled` : le navigateur retirerait le focus à la case pendant l'écriture.
        aria-disabled={busy || undefined}
        onClick={() => {
          if (busy) return;
          settled.current = false;
          setDraft({ from: value, text: value });
        }}
        // Entrée tenue enfoncée ne rouvre pas la case qu'elle vient de fermer.
        onKeyDown={(e: KeyboardEvent) => e.key === 'Enter' && e.repeat && e.preventDefault()}
      >
        {text}
      </button>
    );
  return (
    <input
      className="plan-table-input"
      type={type}
      {...(type === 'date' ? { min: '2000-01-01', max: '2999-12-31' } : { inputMode: 'numeric' as const, maxLength: 24 })}
      aria-label={label}
      value={draft.text}
      autoFocus
      onFocus={(e) => type === 'text' && e.currentTarget.select()}
      onChange={(e) => setDraft({ ...draft, text: e.target.value })}
      onBlur={() => close(true)}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key === 'Enter') {
          // Sans quoi la même touche presserait aussi le bouton revenu à la place du champ, et la case se rouvrirait.
          e.preventDefault();
          if (!e.repeat) close(true);
        } else if (e.key === 'Escape') {
          e.stopPropagation();
          close(false);
        }
      }}
    />
  );
}

const clamp = (px: number): number => Math.round(Math.min(TABLE_MAX, Math.max(TABLE_MIN, px)));

function Splitter({ width, onWidth }: { width: number; onWidth: (px: number) => void }) {
  const from = useRef<{ x: number; width: number } | null>(null);
  const key = (e: KeyboardEvent) => {
    const to = e.key === 'ArrowLeft' ? width - 32 : e.key === 'ArrowRight' ? width + 32 : e.key === 'Home' ? TABLE_MIN : e.key === 'End' ? TABLE_MAX : null;
    if (to === null || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    onWidth(clamp(to));
  };
  return (
    <div
      className="plan-splitter"
      role="separator"
      aria-orientation="vertical"
      aria-label={PLAN_TABLE_WIDTH}
      aria-valuemin={TABLE_MIN}
      aria-valuemax={TABLE_MAX}
      aria-valuenow={width}
      tabIndex={0}
      title="Tirez pour élargir le tableau : durée et avancement apparaissent"
      onKeyDown={key}
      onPointerDown={(e: PointerEvent<HTMLElement>) => {
        from.current = { x: e.clientX, width };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => from.current && onWidth(clamp(from.current.width + e.clientX - from.current.x))}
      onPointerUp={() => (from.current = null)}
      onPointerCancel={() => (from.current = null)}
    />
  );
}

/** Champ d'ajout : un titre refusé y revient dès qu'il est vide, donc jamais collé à celui qu'on tape. */
const addLine = (title: string, refused: readonly string[]) => (title === '' && refused.length > 0 ? { title: refused[0]!, refused: refused.slice(1) } : { title, refused });

/**
 * Une ligne au pied du planning : un titre, Entrée, la tâche est créée à la date du jour ; `onAdd` rend `true` quand elle est créée. Les titres s'enchaînent
 * sans attendre (coupures-13) : le champ se vide à l'envoi, et les envois passent un par un, dans l'ordre, même si la personne quitte le planning.
 */
export function PlanQuickAdd({ typeLabel, onAdd }: { typeLabel: string; onAdd: (title: string) => Promise<boolean> }) {
  const [{ title }, setLine] = useState(() => addLine('', []));
  const field = useRef<HTMLInputElement>(null);
  const sent = useRef<Promise<void>>(Promise.resolve());
  return (
    <form
      className="plan-add"
      onSubmit={(e) => {
        e.preventDefault();
        const text = title.trim();
        if (text === '') return;
        // « Ajouter » disparaît avec le titre : son focus revient au champ, prêt pour la ligne suivante.
        field.current?.focus();
        setLine((l) => addLine('', l.refused));
        sent.current = sent.current
          .then(() => onAdd(text))
          .catch(() => false)
          .then((ok) => {
            if (!ok) setLine((l) => addLine(l.title, [...l.refused, text]));
          });
      }}
    >
      <span aria-hidden="true">+</span>
      <input type="text" ref={field} value={title} maxLength={500} placeholder={`${typeLabel} : écrivez un titre, puis Entrée`} aria-label={PLAN_ADD} onChange={({ target: { value } }) => setLine((l) => addLine(value, l.refused))} data-testid="plan-add" />
      {title.trim() !== '' && (
        <button type="submit" className="btn btn-secondary btn-sm">
          Ajouter
        </button>
      )}
    </form>
  );
}
