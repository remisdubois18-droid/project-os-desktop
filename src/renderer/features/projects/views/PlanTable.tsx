/**
 * Tableau du planning à côté des barres (D-555), comme Microsoft Project et Smartsheet : une ligne par barre, à la même hauteur, avec le nom entier, le
 * responsable, les dates, la durée et l'avancement, modifiables sur place. Dessin du produit : le composant du diagramme garde ses barres seules.
 *
 * - Les colonnes montrées suivent la largeur (séparateur à tirer, ou flèches du clavier) : peu d'informations d'abord, tout quand on élargit.
 * - Le défilement vertical est celui du diagramme, dans les deux sens ; seules les lignes visibles sont dessinées (un planning de 500 lignes reste vif).
 * - Aucune écriture ici : chaque saisie est rendue à la vue, qui la vérifie, l'écrit et offre « Annuler ».
 */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { LateWords } from '../../../components/overdue';
import { Sign } from '../../../components/icons';
import { formatDateFr } from '../../../../core/domain/dates';
import { KanbanCardPerson } from './KanbanCardPerson';
import './plan-table.css';

export const PLAN_TABLE = 'Tableau du planning';
export const PLAN_TABLE_WIDTH = 'Largeur du tableau du planning';
export const PLAN_ADD = 'Ajouter une tâche au planning';
export const DEADLINE_MISSED = 'Date limite dépassée';
export const CONSTRAINT_BROKEN = 'Contrainte de date non tenue';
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
  days: number | null;
  percent: number | null;
  person: string | null;
  /** Le type a un responsable, et il se change ici. */
  personEditable: boolean;
  /** Mot du statut bloqué ; le blocage se montre avant le retard. */
  blocked: string | null;
  late: boolean;
  alert: string | null;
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
  onOpen: (id: string) => void;
  onFold: (id: string) => void;
  onStart: (id: string, iso: string) => void;
  onEnd: (id: string, iso: string) => void;
  onDuration: (id: string, text: string) => void;
  onPercent: (id: string, text: string) => void;
  onPerson: (id: string, name: string | null) => void;
}

type Column = 'person' | 'start' | 'end' | 'days' | 'percent';
/** Dans l'ordre où elles apparaissent quand on élargit ; la place que prend chacune. */
const COLUMNS: { key: Column; label: string; title: string; px: number }[] = [
  { key: 'person', label: '', title: 'Responsable', px: 40 },
  { key: 'start', label: 'Début', title: 'Début', px: 94 },
  { key: 'end', label: 'Fin', title: 'Fin', px: 94 },
  { key: 'days', label: 'Durée', title: 'Durée en jours de travail', px: 62 },
  { key: 'percent', label: '%', title: 'Pourcentage achevé', px: 54 },
];
const NAME_MIN = 150;

/** Colonnes qui tiennent à côté du nom de la tâche. */
export function columnsFor(width: number): Column[] {
  const out: Column[] = [];
  let left = width - NAME_MIN;
  for (const c of COLUMNS) {
    if (c.px > left) break;
    left -= c.px;
    out.push(c.key);
  }
  return out;
}

export function PlanTable(p: PlanTableProps) {
  const pane = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ top: 0, height: 600 });
  const { chart, chartKey } = p;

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

  const columns = columnsFor(p.width);
  const shown = COLUMNS.filter((c) => columns.includes(c.key));
  const first = Math.max(0, Math.floor(view.top / ROW_PX) - MARGIN_ROWS);
  const last = Math.min(p.rows.length, Math.ceil((view.top + view.height) / ROW_PX) + MARGIN_ROWS);
  const span = shown.length + 1;

  return (
    <>
      <div className="plan-table" ref={pane} style={{ width: p.width }} data-testid="plan-table">
        <table aria-label={PLAN_TABLE} aria-rowcount={p.rows.length + 1}>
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
                <th key={c.key} scope="col" title={c.title} className={c.key === 'days' || c.key === 'percent' ? 'is-number' : undefined}>
                  {c.label || <span className="sr-only">{c.title}</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {first > 0 && <Spacer rows={first} span={span} />}
            {p.rows.slice(first, last).map((r, i) => (
              <tr key={r.id} aria-rowindex={first + i + 2} data-plan-row={r.id} className={rowClass(r)}>
                <th scope="row">
                  <div className="plan-table-name" style={{ paddingInlineStart: (r.level - 1) * 14 }}>
                    {r.expanded !== undefined && (
                      <button type="button" className="plan-table-fold" aria-expanded={r.expanded} aria-label={`${r.expanded ? 'Replier' : 'Déplier'} ${r.ref} dans le tableau`} onClick={() => p.onFold(r.id)}>
                        <Sign kind={r.expanded ? 'open' : 'closed'} />
                      </button>
                    )}
                    {r.phase ? (
                      <span className="plan-table-title">{r.ref}</span>
                    ) : (
                      <button type="button" className="plan-table-title" title={`${r.ref} ${r.title}`} onClick={() => p.onOpen(r.id)}>
                        {r.title} <span className="ref">{r.ref}</span>
                      </button>
                    )}
                    <Mark row={r} />
                  </div>
                </th>
                {shown.map((c) => (
                  <td key={c.key} className={c.key === 'days' || c.key === 'percent' ? 'is-number' : undefined}>
                    {cell(c.key, r, p)}
                  </td>
                ))}
              </tr>
            ))}
            {last < p.rows.length && <Spacer rows={p.rows.length - last} span={span} />}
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

const rowClass = (r: PlanTableRow): string | undefined =>
  [r.parent ? 'is-parent' : '', r.cancelled ? 'is-cancelled' : '', r.done ? 'is-done' : '', r.phase ? 'is-phase' : ''].filter(Boolean).join(' ') || undefined;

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
        <LateWords due={r.end} />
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

function cell(key: Column, r: PlanTableRow, p: PlanTableProps): ReactNode {
  if (r.phase) return key === 'end' ? formatDateFr(r.end) : null;
  if (key === 'person') return <KanbanCardPerson itemRef={r.ref} name={r.person} onChoose={r.personEditable && !p.busy ? (n) => p.onPerson(r.id, n) : undefined} />;
  if (key === 'start') return r.milestone ? null : <EditCell label={planCell('Début', r.ref)} text={formatDateFr(r.start)} value={r.start} type="date" fixed={r.fixed} busy={p.busy} onCommit={(v) => p.onStart(r.id, v)} />;
  if (key === 'end') return <EditCell label={planCell('Fin', r.ref)} text={formatDateFr(r.end)} value={r.end} type="date" fixed={r.fixed} busy={p.busy} onCommit={(v) => p.onEnd(r.id, v)} />;
  if (key === 'days')
    return r.milestone ? 'jalon' : r.days === null ? '—' : <EditCell label={planCell('Durée', r.ref)} text={`${r.days} j`} value={String(r.days)} type="text" fixed={r.fixed} busy={p.busy} onCommit={(v) => p.onDuration(r.id, v)} />;
  return r.percent === null ? '—' : <EditCell label={planCell('Avancement', r.ref)} text={`${r.percent} %`} value={String(r.percent)} type="text" fixed={r.fixed} busy={p.busy} onCommit={(v) => p.onPercent(r.id, v)} />;
}

/** Une valeur qui se lit, et qui se change d'un clic (ou Entrée) : Entrée ou la sortie du champ enregistre, Échap abandonne. */
function EditCell({ label, text, value, type, fixed, busy, onCommit }: { label: string; text: string; value: string; type: 'date' | 'text'; fixed: boolean; busy: boolean; onCommit: (v: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const back = useRef(false);
  useEffect(() => {
    if (draft === null && back.current) {
      back.current = false;
      button.current?.focus();
    }
  }, [draft]);
  if (fixed) return <>{text}</>;
  const close = (commit: boolean, refocus: boolean) => {
    if (draft === null) return;
    back.current = refocus;
    setDraft(null);
    if (commit && draft.trim() !== '' && draft.trim() !== value) onCommit(draft.trim());
  };
  if (draft === null)
    return (
      <button type="button" ref={button} className="plan-table-value" aria-label={`${label} : ${text}. Changer`} disabled={busy} onClick={() => setDraft(value)}>
        {text}
      </button>
    );
  return (
    <input
      className="plan-table-input"
      type={type}
      {...(type === 'date' ? { min: '2000-01-01', max: '2999-12-31' } : { inputMode: 'numeric' as const, maxLength: 12 })}
      aria-label={label}
      value={draft}
      autoFocus
      onFocus={(e) => type === 'text' && e.currentTarget.select()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => close(true, false)}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key === 'Enter') close(true, true);
        else if (e.key === 'Escape') {
          e.stopPropagation();
          close(false, true);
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

/** Une ligne au pied du planning : un titre, Entrée, la tâche est créée à la date du jour. Rend `true` quand elle est créée. */
export function PlanQuickAdd({ busy, typeLabel, onAdd }: { busy: boolean; typeLabel: string; onAdd: (title: string) => Promise<boolean> }) {
  const [title, setTitle] = useState('');
  return (
    <form
      className="plan-add"
      onSubmit={(e) => {
        e.preventDefault();
        const text = title.trim();
        if (text === '' || busy) return;
        void onAdd(text).then((ok) => ok && setTitle(''));
      }}
    >
      <span aria-hidden="true">+</span>
      <input type="text" value={title} maxLength={500} placeholder={`${typeLabel} : écrivez un titre, puis Entrée`} aria-label={PLAN_ADD} onChange={(e) => setTitle(e.target.value)} data-testid="plan-add" />
      {title.trim() !== '' && (
        <button type="submit" className="btn btn-secondary btn-sm" disabled={busy}>
          Ajouter
        </button>
      )}
    </form>
  );
}
