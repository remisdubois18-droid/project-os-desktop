/**
 * Titres de colonnes d'une liste (D-1386), communs à la liste d'un projet et à « Toutes les tâches » : un clic trie, Maj et un clic ajoutent un tri,
 * un titre se tire vers sa place, le bord d'un titre se tire pour élargir sa colonne. Au clavier, sur le titre : Alt et une flèche déplacent la
 * colonne, Alt, Maj et une flèche changent sa largeur. Tant qu'aucune largeur n'est choisie, l'écran les répartit seul.
 */
import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { COLUMN_WIDTH } from '../../../../core/ui/layout';
import { moveTo } from '../../../../core/ui/drag-order';
import { clickSort, type ColumnSort } from '../../../../core/domain/list-levels';
import { useSortDrag, type SortItem } from '../../../components/sort/use-sort-drag';
import { Sign } from '../../../components/icons';
import '../../../components/table-sort/table-sort.css';
import './list-head.css';

type Widths = Readonly<Record<string, number>>;

export interface ListHeadOptions {
  columns: readonly { key: string; label: string; description?: string | undefined }[];
  sorts: readonly ColumnSort[];
  onSort: (sorts: ColumnSort[]) => void;
  /** Absent (copie d'un projet) : rien ne se range ni ne s'élargit. */
  onColumns?: ((columns: string[]) => void) | undefined;
  widths?: Widths | undefined;
  /** `undefined` : retour aux largeurs réparties par l'écran. */
  onWidths?: ((widths: Record<string, number> | undefined) => void) | undefined;
  /** Dans le premier titre : la case qui choisit toutes les lignes. */
  lead?: ReactNode;
  /** Colonne d'écran après celles-ci : elle ne se trie pas et ne se déplace pas, sa largeur se garde comme les autres. */
  extra?: { key: string; label: string } | undefined;
}

/** Largeur d'une colonne ajoutée après les réglages. */
const NEW_COLUMN = 160;
/** Un cran au clavier, en pixels. */
const STEP = 16;
const kept = (px: number) => Math.min(COLUMN_WIDTH.max, Math.max(COLUMN_WIDTH.min, Math.round(px)));

export function useListHead({ columns, sorts, onSort, onColumns, widths, onWidths, lead, extra }: ListHeadOptions): { table: { style?: CSSProperties; 'data-widths'?: string }; cols: ReactNode; head: ReactNode; layer: ReactNode } {
  const row = useRef<HTMLTableRowElement>(null);
  const keys = columns.map((c) => c.key);
  const all = extra ? [...keys, extra.key] : keys;
  const labelOf = (key: string) => columns.find((c) => c.key === key)?.label ?? key;
  const fixed = widths && Object.keys(widths).length > 0 ? all.map((k) => widths[k] ?? NEW_COLUMN) : null;

  const place = (key: string, index: number): string | void => {
    const from = keys.indexOf(key);
    if (from < 0 || index < 0 || index >= keys.length || index === from) return;
    onColumns?.(moveTo(keys, from, index));
    return `Colonne « ${labelOf(key)} » : place ${index + 1} sur ${keys.length}.`;
  };
  const drag = useSortDrag({ onDrop: (item, { index }) => place(item.id, index), onStep: (item, delta) => place(item.id, keys.indexOf(item.id) + delta) });
  const itemOf = (key: string): SortItem => ({ id: key, kind: 'column', label: labelOf(key) });

  /** Largeurs vues en ce moment, dans l'ordre des titres. */
  const seen = () => [...(row.current?.cells ?? [])].map((c) => kept(c.getBoundingClientRect().width));
  const keep = (list: readonly number[]) => onWidths?.({ ...widths, ...Object.fromEntries(all.map((k, i) => [k, list[i]!])) });
  /** Pendant le geste, le tableau suit sans redessiner ses lignes ; l'écran garde la largeur au relâchement. */
  const draw = (list: readonly number[]) => {
    const table = row.current?.closest('table');
    if (!table) return;
    table.style.tableLayout = 'fixed';
    table.style.width = `${list.reduce((a, b) => a + b, 0)}px`;
    [...table.querySelectorAll<HTMLElement>(':scope > colgroup > col')].forEach((c, i) => (c.style.width = `${list[i]}px`));
  };
  const undraw = () => {
    if (fixed) return draw(fixed);
    const table = row.current?.closest('table');
    if (!table) return;
    table.style.tableLayout = '';
    table.style.width = '';
    for (const c of table.querySelectorAll<HTMLElement>(':scope > colgroup > col')) c.style.width = '';
  };
  const pull = (e: PointerEvent<HTMLElement>, at: number) => {
    if (e.button !== 0 || !e.isPrimary) return;
    e.preventDefault();
    e.stopPropagation();
    const edge = e.currentTarget;
    const from = e.clientX;
    const start = seen();
    let now = start;
    edge.setPointerCapture(e.pointerId);
    const move = (ev: globalThis.PointerEvent) => {
      if (now === start && Math.abs(ev.clientX - from) < 3) return;
      now = start.map((w, i) => (i === at ? kept(w + ev.clientX - from) : w));
      draw(now);
    };
    const end = () => {
      edge.removeEventListener('pointermove', move);
      edge.removeEventListener('pointerup', up);
      edge.removeEventListener('pointercancel', drop);
      window.removeEventListener('keydown', key, true);
    };
    const up = () => {
      end();
      if (now !== start) keep(now);
    };
    const drop = () => {
      end();
      undraw();
    };
    const key = (ev: globalThis.KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      ev.preventDefault();
      ev.stopPropagation();
      drop();
    };
    edge.addEventListener('pointermove', move);
    edge.addEventListener('pointerup', up);
    edge.addEventListener('pointercancel', drop);
    window.addEventListener('keydown', key, true);
  };
  const widen = (e: KeyboardEvent, at: number): boolean => {
    if (!onWidths || !e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return false;
    e.preventDefault();
    const list = seen();
    list[at] = kept(list[at]! + (e.key === 'ArrowRight' ? STEP : -STEP));
    keep(list);
    drag.say(`Colonne « ${labelOf(keys[at]!)} » : ${list[at]} pixels de large.`);
    return true;
  };

  const edge = (at: number) =>
    onWidths && <span className="col-edge" aria-hidden="true" title="Tirer pour changer la largeur. Double clic : largeurs automatiques." onPointerDown={(e) => pull(e, at)} onDoubleClick={() => onWidths(undefined)} />;

  const zone = onColumns ? { ...drag.zoneProps('columns', 'column'), 'data-sort-side': '' } : {};
  return {
    layer: drag.layer,
    table: fixed ? { style: { tableLayout: 'fixed', width: fixed.reduce((a, b) => a + b, 0) }, 'data-widths': '' } : {},
    cols: (
      <colgroup>
        {all.map((k, i) => (
          <col key={k} style={fixed ? { width: fixed[i] } : undefined} />
        ))}
      </colgroup>
    ),
    head: (
      <thead {...(onColumns ? drag.rootProps : {})}>
        <tr ref={row} {...zone}>
          {columns.map(({ key, label, description }, at) => {
            const rank = sorts.findIndex((s) => s.key === key);
            const sorted = sorts[rank];
            const handle = onColumns ? drag.handle(itemOf(key)) : null;
            return (
              <th key={key} scope="col" className={key === 'title' && !fixed ? 'col-title' : undefined} aria-sort={rank === 0 ? (sorted!.dir === 1 ? 'ascending' : 'descending') : 'none'} {...(onColumns ? drag.itemProps(key) : {})}>
                {at === 0 && lead}
                <button
                  type="button"
                  className="th-sort"
                  title={description}
                  {...handle}
                  // Maj et un clic : sans cela, la page choisirait du texte jusqu'au titre.
                  onMouseDown={(e) => e.shiftKey && e.preventDefault()}
                  onKeyDown={(e) => {
                    if (!widen(e, at) && !e.shiftKey) handle?.onKeyDown(e);
                  }}
                  onClick={(e) => drag.unlessDragged(() => onSort(clickSort(sorts, key, e.shiftKey)))(e)}
                >
                  {label} {sorted ? <Sign kind={sorted.dir === 1 ? 'up' : 'down'} /> : null}
                  {sorted && sorts.length > 1 && (
                    <span className="th-rank">
                      <span className="sr-only">tri </span>
                      {rank + 1}
                    </span>
                  )}
                </button>
                {edge(at)}
              </th>
            );
          })}
          {extra && (
            <th scope="col">
              {extra.label}
              {edge(columns.length)}
            </th>
          )}
        </tr>
      </thead>
    ),
  };
}
