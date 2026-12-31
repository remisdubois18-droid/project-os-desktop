/**
 * Vue en arbre d'une vue Liste (BAO-2, D-259, UC-16) : les mêmes éléments, colonnes, recherche, masquage et filtre que la
 * Liste, plus le numéro hiérarchique et les cumuls (charge, dates, avancement ; calculés, jamais écrits). Motif `treegrid`
 * de WAI-ARIA : une ligne active (tabindex 0), ↑ ↓ → ← Entrée, Alt + Maj + → « abaisser », Alt + Maj + ← « remonter ».
 * La souris range aussi (D-1389) : un titre se glisse avant, après ou sous une autre ligne, comme dans le Gantt. Chaque geste est annoncé avec
 * « Annuler ». Les gestes ne s'affichent que si le projet est modifiable.
 * Copie partielle : arbre à plat, aucune écriture, une phrase.
 */
import { useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition, ViewDef } from '../../../../core/contracts/method';
import { formatDateFr } from '../../../../core/domain/dates';
import { itemNames, type ItemNames } from '../../../../core/domain/fields';
import { findWorkflow } from '../../../../core/domain/method-model';
import { itemRightNote, typesWritable } from '../../../../core/domain/project-writable';
import { availableColumns } from '../../../../core/domain/list-display';
import { startOptions } from '../../../../core/domain/view-start';
import { isModuleColumn } from '../../../../core/domain/view-columns';
import { viewCellText, viewColumn, viewColumnKeys, viewRows } from '../../../../core/domain/view-table';
import type { WbsRollup, WbsRollups } from '../../../../core/domain/wbs-rollup';
import { useQuery } from '../../../api/hooks';
import { EmptyState } from '../../../components/ui';
import type { ProjectContext } from '../../types';
import { isCopy } from '../copy-text';
import { createDeletedItemsLoader } from '../deleted-items';
import { ViewHidesAll } from '../views/FilterHidesAll';
import { VIEW_EMPTY_FOUND, VIEW_EMPTY_LIST } from '../views/kanban-filter-messages';
import { useViewTableOptions } from '../projectNavAdapter';
import { StateBadge } from '../StateBadge';
import { useModuleColumnValues } from '../views/module-columns';
import { useViewFilter } from '../views/use-shared-filter';
import { KanbanFilterBar } from '../views/KanbanFilterBar';
import {
  COL_DATES,
  COL_LOAD,
  COL_NUMBER,
  COL_PROGRESS,
  COPY_FLAT,
  DETACHED_TEXT,
  KEYS_HELP,
  KEYS_HELP_READ,
  OUT_OF_FILTER,
  SEEN_ONLY,
  TREE_LABEL,
} from './wbs-messages';
import { wbsKeyAction } from './wbs-keys';
import { ancestorsIn, lostParents, wbsModel, type TreeSort, type WbsRow } from './wbs-model';
import type { RowSide } from '../views/plan-rows';
import { useSheetOrder } from '../sheet-order';
import { useTreeMoves } from './use-tree-moves';
import { Sign } from '../../../components/icons';
import { percentText } from '../../../../core/domain/spacing';

const pct = (r: number | null): string => (r === null ? '' : percentText(r * 100));
const num = (n: number): string => (Number.isInteger(n) ? String(n) : n.toLocaleString('fr-FR', { maximumFractionDigits: 2 }));

/** Texte des cumuls d'une ligne (vide pour une feuille). */
export function rollupTexts(r: WbsRollup | undefined, unit: string | null): { load: string; loadFlag: string; dates: string; datesFlag: string; progress: string } {
  if (!r) return { load: '', loadFlag: '', dates: '', datesFlag: '', progress: '' };
  const load = r.load && r.load.sum !== null ? `${num(r.load.sum)}${unit ? ` ${unit}` : ''}` : '';
  const loadFlag = r.load?.differs && r.load.own !== null ? `propre : ${num(r.load.own)}${unit ? ` ${unit}` : ''}` : '';
  const dates = r.dates ? `${formatDateFr(r.dates.start)} → ${formatDateFr(r.dates.end)}` : '';
  const datesFlag = r.dates?.ownOutside ? 'dates propres plus courtes' : '';
  const p = r.progress;
  const progress = p.total === 0 ? '' : `${p.done}/${p.total} (${pct(p.ratio)})${p.weighted !== null ? ` ; pondéré : ${pct(p.weighted)}` : ''}`;
  return { load, loadFlag, dates, datesFlag, progress };
}

export interface WbsTreeTableProps {
  def: MethodDefinition;
  view: ViewDef;
  rows: readonly WbsRow[];
  rollups: WbsRollups;
  cells: Parameters<typeof viewCellText>[3];
  /** Éléments du projet, pour nommer un élément lié. */
  names?: ItemNames;
  activeId: string | null;
  sort: TreeSort;
  canMove: boolean;
  /** Ranger une ligne en glissant son titre ; absent : lecture. */
  onDrop?: ((id: string, target: string, side: RowSide) => void) | undefined;
  onSort(key: string): void;
  onToggle(id: string): void;
  onOpen(id: string): void;
  onFocusRow(id: string): void;
  onKey(e: KeyboardEvent<HTMLTableRowElement>, index: number): void;
  rowRef?(id: string, el: HTMLTableRowElement | null): void;
}

/** Tableau de l'arbre, sans état : rendu seul (essais) et rendu de la vue. */
export function WbsTreeTable(p: WbsTreeTableProps) {
  const columns = viewColumnKeys(p.def, p.view);
  const unit = p.rollups.loadUnit;
  const loadHeader = unit ? `${COL_LOAD} (${unit})` : COL_LOAD;
  const activeId = p.activeId ?? p.rows[0]?.item.id ?? null;
  const pulled = useRef<string | null>(null);
  const [over, setOver] = useState<{ id: string; side: RowSide } | null>(null);
  const letGo = () => {
    pulled.current = null;
    setOver(null);
  };
  const dropOn = (id: string) =>
    p.onDrop && {
      onDragOver: (e: DragEvent<HTMLElement>) => {
        if (pulled.current === null || pulled.current === id) return;
        e.preventDefault();
        const box = e.currentTarget.getBoundingClientRect();
        const at = (e.clientY - box.top) / box.height;
        // Un tri range déjà les lignes : seul « sous » a un sens.
        const side: RowSide = p.sort ? 'inside' : at < 0.3 ? 'before' : at > 0.7 ? 'after' : 'inside';
        if (over?.id !== id || over.side !== side) setOver({ id, side });
      },
      onDrop: (e: DragEvent<HTMLElement>) => {
        if (pulled.current === null || !over) return;
        e.preventDefault();
        p.onDrop!(pulled.current, over.id, over.side);
        letGo();
      },
    };
  const pull = (i: Item) =>
    p.onDrop && {
      draggable: true,
      onDragStart: (e: DragEvent<HTMLElement>) => {
        pulled.current = i.id;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', i.ref);
      },
      onDragEnd: letGo,
    };
  return (
    <div className="table-wrap">
      <table className="table wbs-tree" role="treegrid" aria-label={TREE_LABEL} aria-describedby="wbs-keys-help" data-testid="wbs-tree">
        <thead>
          <tr>
            <th scope="col">{COL_NUMBER}</th>
            {columns.map((c) => (
              <th key={c} scope="col" aria-sort={p.sort?.key === c ? (p.sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
                <button type="button" className="th-sort" onClick={() => p.onSort(c)}>
                  {viewColumn(p.def, p.view, c).label} {p.sort?.key === c ? <Sign kind={p.sort.dir === 1 ? 'up' : 'down'} /> : null}
                </button>
              </th>
            ))}
            {p.rollups.loadNote === null && <th scope="col">{loadHeader}</th>}
            <th scope="col">{COL_DATES}</th>
            <th scope="col">{COL_PROGRESS}</th>
          </tr>
        </thead>
        <tbody>
          {p.rows.map((row, index) => {
            const i = row.item;
            const r = rollupTexts(p.rollups.byId.get(i.id), unit);
            return (
              <tr
                key={i.id}
                role="row"
                ref={p.rowRef ? (el) => p.rowRef!(i.id, el) : undefined}
                tabIndex={i.id === activeId ? 0 : -1}
                aria-level={row.level}
                aria-posinset={row.posInSet}
                aria-setsize={row.setSize}
                {...(row.hasChildren ? { 'aria-expanded': row.expanded } : {})}
                data-item-ref={i.ref}
                data-wbs-number={row.number}
                className={[row.outOfFilter ? 'is-out-of-filter' : '', over?.id === i.id ? `wbs-drop-${over.side}` : ''].filter(Boolean).join(' ') || undefined}
                {...dropOn(i.id)}
                onFocus={() => p.onFocusRow(i.id)}
                onKeyDown={(e) => p.onKey(e, index)}
              >
                <td role="gridcell" className="wbs-number">
                  {row.number}
                </td>
                {columns.map((c, k) => (
                  <td key={c} role="gridcell" className={k === 0 ? 'wbs-first' : undefined} style={k === 0 ? { paddingLeft: `calc(${row.level - 1} * 1.25em + 0.5em)` } : undefined}>
                    {k === 0 && (
                      <span className="wbs-title">
                        {row.hasChildren ? (
                          <button type="button" className="wbs-toggle" tabIndex={-1} aria-hidden="true" onClick={() => p.onToggle(i.id)}>
                            <Sign kind={row.expanded ? 'open' : 'closed'} />
                          </button>
                        ) : (
                          <span className="wbs-toggle-spacer" />
                        )}
                      </span>
                    )}
                    {c === 'ref' && <span className="ref">{i.ref}</span>}
                    {c === 'title' && (
                      <button type="button" className="link-button" tabIndex={-1} {...pull(i)} onClick={() => p.onOpen(i.id)}>
                        {i.title}
                      </button>
                    )}
                    {c === 'state' && <StateBadge workflow={findWorkflow(p.def, i.typeKey)} state={i.state} />}
                    {c !== 'ref' && c !== 'title' && c !== 'state' && viewCellText(p.def, i, c, p.cells, p.names)}
                    {k === columns.length - 1 && row.outOfFilter && <span className="wbs-mark"> ({OUT_OF_FILTER})</span>}
                    {k === columns.length - 1 && row.detached && <span className="wbs-mark"> ({DETACHED_TEXT[row.detached]})</span>}
                  </td>
                ))}
                {p.rollups.loadNote === null && (
                  <td role="gridcell">
                    {r.load}
                    {r.loadFlag && <span className="wbs-flag"> ({r.loadFlag})</span>}
                  </td>
                )}
                <td role="gridcell">
                  {r.dates}
                  {r.datesFlag && <span className="wbs-flag"> ({r.datesFlag})</span>}
                </td>
                <td role="gridcell">{r.progress}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="muted small wbs-keys-help" id="wbs-keys-help">
        {p.canMove ? KEYS_HELP : KEYS_HELP_READ}
      </p>
    </div>
  );
}

export function WbsTreeView({ view, ctx }: { view: ViewDef; ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const copy = isCopy(ctx.project);
  const columns = viewColumnKeys(def, view);
  const computed = useModuleColumnValues(ctx, copy ? [] : columns.filter((c) => isModuleColumn(c)));
  const cells = computed.data;
  // Recherche et masquage : les mêmes que la Liste (mémorisés pour la session par vue).
  const { options, set: setOptions } = useViewTableOptions(ctx.project.id, view.key, availableColumns(def, view), startOptions(def, view));
  const ownRows = useMemo(() => viewRows(def, view, ctx.items, options, cells), [def, view, ctx.items, options, cells]);
  const filter = useViewFilter(ctx, view, ownRows);
  const names = useMemo(() => itemNames(ctx.items), [ctx.items]);
  const kept = useMemo(() => new Set(filter.kept.map((i) => i.id)), [filter.kept]);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [sort, setSort] = useState<TreeSort>(null);
  const lost = useMemo(() => lostParents(ctx.items), [ctx.items]);
  const loader = useMemo(() => createDeletedItemsLoader(), []);
  useEffect(() => () => loader.cancel(), [loader]);
  const deleted = useQuery(() => (lost.length > 0 ? loader.load(ctx.project, lost) : Promise.resolve([])), [ctx.project.id, lost.join()], () => false);
  const deletedIds = useMemo(() => new Set((deleted.data ?? []).map((i) => i.id)), [deleted.data]);
  const model = useMemo(
    () => wbsModel({ def, view, items: ctx.items, deletedIds, options, cells, kept, collapsed, sort }),
    [def, view, ctx.items, deletedIds, options, cells, kept, collapsed, sort],
  );
  const writable = !copy && typesWritable(ctx.project, ctx.method.definition, view.typeKeys);
  const canMove = writable;
  const [activeId, setActiveId] = useState<string | null>(null);
  const rowsEl = useRef(new Map<string, HTMLTableRowElement>());
  const pendingFocus = useRef<string | null>(null);
  useSheetOrder(useMemo(() => model.rows.map((r) => r.item.id), [model.rows]));
  useEffect(() => {
    const id = pendingFocus.current;
    if (id && rowsEl.current.get(id)) {
      rowsEl.current.get(id)!.focus();
      pendingFocus.current = null;
    }
  });

  const focusRow = (id: string | undefined) => {
    if (!id) return;
    setActiveId(id);
    rowsEl.current.get(id)?.focus();
  };
  const toggle = (id: string, open?: boolean) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      const isOpen = !next.has(id);
      if (open === undefined ? isOpen : !open) next.add(id);
      else next.delete(id);
      return next;
    });

  const viewItems = useMemo(() => ctx.items.filter((i) => view.typeKeys.includes(i.typeKey)), [ctx.items, view.typeKeys]);
  const moves = useTreeMoves({
    projectItems: ctx.items,
    viewItems,
    rows: model.rows,
    sorted: sort !== null,
    refusal: (id) => {
      const typeKey = ctx.items.find((i) => i.id === id)?.typeKey;
      return typeKey === undefined ? null : itemRightNote(ctx.project, def, typeKey);
    },
    onMoved: (id, parentId) => {
      pendingFocus.current = id;
      // Rangée sous une ligne repliée, elle ne se verrait plus.
      if (parentId) setCollapsed((prev) => new Set([...prev].filter((x) => x !== parentId && !ancestorsIn(ctx.items, parentId).includes(x))));
    },
  });

  const onKey = (e: KeyboardEvent<HTMLTableRowElement>, index: number) => {
    if (e.target !== e.currentTarget) return;
    const row = model.rows[index]!;
    const action = wbsKeyAction(e, row, canMove);
    if (!action) return;
    e.preventDefault();
    const rows = model.rows;
    switch (action) {
      case 'up':
        return focusRow(rows[index - 1]?.item.id);
      case 'down':
        return focusRow(rows[index + 1]?.item.id);
      case 'first':
        return focusRow(rows[0]?.item.id);
      case 'last':
        return focusRow(rows[rows.length - 1]?.item.id);
      case 'expand':
        return toggle(row.item.id, true);
      case 'collapse':
        return toggle(row.item.id, false);
      case 'toChild':
        return focusRow(rows[index + 1]?.item.id);
      case 'toParent':
        return focusRow(row.parentId ?? undefined);
      case 'open':
        return ctx.openItem(row.item.id);
      case 'in':
      case 'out':
        return moves.move(action, row.item.id);
      case 'moveUp':
        return moves.move('up', row.item.id);
      case 'moveDown':
        return moves.move('down', row.item.id);
    }
  };

  return (
    <div className="view view-list view-wbs" data-view={view.key} data-filter-frame="" {...filter.frameProps}>
      {/* F1 (UI-R01) : recherche et case sur la ligne du bouton « Filtrer ». */}
      <KanbanFilterBar
        {...filter.barProps}
        inline={
          <span className="view-toolbar view-toolbar-inline">
            <label className="sr-only" htmlFor={`wbs-search-${view.key}`}>
              Rechercher
            </label>
            <input id={`wbs-search-${view.key}`} type="search" placeholder="Rechercher" title="Par titre ou par référence" value={options.query} onChange={(e) => setOptions({ ...options, query: e.target.value })} />
            <label className="checkbox" title="Masquer les éléments terminés ou annulés">
              <input type="checkbox" checked={options.hideClosed} onChange={(e) => setOptions({ ...options, hideClosed: e.target.checked })} />
              Masquer les terminés
            </label>
          </span>
        }
      />
      {copy && (
        <p className="muted small" data-testid="wbs-copy-flat">
          {COPY_FLAT}
        </p>
      )}
      {model.rollups.loadNote && (
        <p className="muted small" data-testid="wbs-load-note">
          {model.rollups.loadNote}
        </p>
      )}
      <p className="muted small">{SEEN_ONLY}</p>
      {model.rows.length === 0 && filter.viewEmpties() ? (
        <ViewHidesAll text={options.query.trim() || options.hideClosed ? VIEW_EMPTY_FOUND : VIEW_EMPTY_LIST} condition={filter.barProps.condition} />
      ) : model.rows.length === 0 ? (
        <EmptyState title="Aucun élément à afficher">La recherche, le masquage ou le filtre ne retiennent aucun élément.</EmptyState>
      ) : (
        <WbsTreeTable
          def={def}
          view={view}
          rows={model.rows}
          rollups={model.rollups}
          cells={cells}
          names={names}
          activeId={activeId && model.rows.some((r) => r.item.id === activeId) ? activeId : null}
          sort={sort}
          canMove={canMove}
          onDrop={canMove ? moves.drop : undefined}
          onSort={(key) => setSort((s) => (s?.key === key ? (s.dir === 1 ? { key, dir: -1 } : null) : { key, dir: 1 }))}
          onToggle={(id) => toggle(id)}
          onOpen={(id) => ctx.openItem(id)}
          onFocusRow={setActiveId}
          onKey={onKey}
          rowRef={(id, el) => {
            if (el) rowsEl.current.set(id, el);
            else rowsEl.current.delete(id);
          }}
        />
      )}
    </div>
  );
}
