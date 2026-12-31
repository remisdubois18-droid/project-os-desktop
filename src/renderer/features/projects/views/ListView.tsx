/**
 * Vue Liste configurable : colonnes, tri et filtre sur les mêmes objets que les autres vues. Une colonne peut être
 * calculée par un module (`<module>.<colonne>`, écarts EC-09, EC-16) ; sans colonnes configurées, les colonnes
 * calculées qui concernent les types de la vue s'ajoutent à la référence, au titre et au statut.
 *
 * D-561 : on choisit des lignes, on les termine, on modifie une information dans sa case, on regroupe, on ajoute, sans ouvrir de fiche.
 * Colonnes, regroupement et vues enregistrées appartiennent à la personne (`use-list-display.ts`), jamais à la méthode.
 *
 * Copie partielle (`project.copy`, L5-3b) : aucun appel de colonne de module (leurs données ne sont pas rendues en
 * copie), compteur et liste vide parlent du périmètre, jamais d'une consigne de création.
 */
import { useMemo, useRef, useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { ViewDef } from '../../../../core/contracts/method';
import { toIsoDate } from '../../../../core/domain/dates';
import { availableColumns, groupLevels, type ListGroup } from '../../../../core/domain/list-display';
import { groupsOf, sortsOf, storedGroups, storedSorts, type ColumnSort, type Nested } from '../../../../core/domain/list-levels';
import { itemWritable, typesWritable } from '../../../../core/domain/project-writable';
import type { ListDisplay } from '../../../../core/ui/layout';
import { referenceChoices, type ReferenceChoice } from '../../../../core/domain/reference-choices';
import { isModuleColumn } from '../../../../core/domain/view-columns';
import { exactCellText, isLinkColumn, viewCellText, viewColumn, viewColumnKeys, viewRows } from '../../../../core/domain/view-table';
import { totalField } from '../../../../core/domain/list-totals';
import { totalReader, vatOf } from '../../../../core/vat';
import { itemNames } from '../../../../core/domain/fields';
import { startGroup, startOptions } from '../../../../core/domain/view-start';
import { MoreButton, useSlices } from '../../../components/slices';
import { useStableCallbacks } from '../../../components/stable-callbacks';
import { plural } from '../../../components/text';
import { Button, EmptyState, ErrorBanner } from '../../../components/ui';
import { overdueIds } from '../../../components/overdue';
import type { ProjectContext, ViewExportScope } from '../../types';
import { COPY_EMPTY_DETAIL, COPY_EMPTY_TITLE, copyScopeCount, isCopy } from '../copy-text';
import { useViewTableOptions } from '../projectNavAdapter';
import { useSheetOrder } from '../sheet-order';
import { typesOf } from './common';
import { ExportScopePublisher } from './export-scope-publisher';
import { ArchiveMention } from './KanbanArchivePanel';
import { KanbanFilterBar } from './KanbanFilterBar';
import { screenFilter, storedFilterOf } from './kanban-view-config';
import { ViewHidesAll } from './FilterHidesAll';
import { FILTER_EMPTY_LIST, VIEW_EMPTY_FOUND, VIEW_EMPTY_LIST } from './kanban-filter-messages';
import { LIST_LABELS_HEADER } from './list-labels-messages';
import { useModuleColumnValues } from './module-columns';
import { useViewFilter } from './use-shared-filter';
import { ViewActions } from './view-actions';
import { Sign } from '../../../components/icons';
import { ListAdd } from '../tasks/ListAdd';
import { ListBulkBar } from '../tasks/ListBulkBar';
import type { CellEdit } from '../tasks/ListCellEditor';
import { ListDisplayDialog, listChoices } from '../tasks/ListDisplayDialog';
import { useListHead } from '../tasks/ListHead';
import { ListViewsRow } from '../tasks/ListViewsRow';
import { ListRow } from '../tasks/ListRow';
import { GroupTotals, ListTotals } from '../tasks/ListTotals';
import { cellPatch, selectionAfter } from '../tasks/list-edit';
import { useCellBlock } from '../tasks/use-cell-block';
import { moveInTable, useCellEditing } from '../tasks/use-cell-editing';
import { shownDisplay } from '../tasks/list-views';
import { useListDisplay } from '../tasks/use-list-display';
import { useTaskGestures } from '../tasks/use-task-gestures';

const NO_GESTURES = {
  open: (_id: string): void => undefined,
  select: (_id: string, _on: boolean, _range: boolean): void => undefined,
  check: (_item: Item, _done: boolean): void => undefined,
  edit: (_rowKey: string, _column: string): void => undefined,
  references: (_item: Item, _refType: string | undefined): ReferenceChoice[] => [],
  save: async (_item: Item, _edit: CellEdit): Promise<boolean> => false,
  done: (_rowKey: string, _column: string, _refocus: boolean): void => undefined,
};
/** Une liste sans regroupement est un seul groupe sans en-tête. */
const wholeList = (items: Item[]): Nested<ListGroup>[] => [{ key: '', label: '', items, preset: null, depth: 0, parents: [], leaf: true }];
/** Largeur gardée de la colonne « Étiquettes » : aucun champ ne porte ce nom. */
const LABELS_WIDTH = 'labels.list';

export function ListView({ view, ctx }: { view: ViewDef; ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const copy = isCopy(ctx.project);
  const types = typesOf(def, view.typeKeys);
  // Colonnes, libellés, filtre et tri : règle unique du noyau (`viewColumnKeys`, `viewColumn`, `viewRows`, P3-4),
  // partagée avec l'export des vues.
  const saved = useListDisplay(ctx.project.id, view.key);
  const chosen = saved.current?.columns ?? undefined;
  const columns = useMemo(() => viewColumnKeys(def, view, chosen), [def, view, chosen]);
  // UI-10 : recherche, masquage et tri mémorisés pour la session — la liste filtrée est retrouvée à la
  // fermeture d'une fiche ou au retour sur le projet ; un tri devenu incompatible est remis à zéro et dit.
  const { options, set: setOptions, resetNote } = useViewTableOptions(ctx.project.id, view.key, availableColumns(def, view), startOptions(def, view));
  const { query, hideClosed } = options;
  const sorts = sortsOf(options);
  // La colonne du tri compte même quand elle n'est pas affichée : sans ses valeurs, l'ordre serait celui des références.
  // Copie : pas d'appel aux règles des modules — leurs données ne sont pas rendues en copie.
  const computed = useModuleColumnValues(
    ctx,
    copy ? [] : [...columns, ...sorts.map((s) => s.key)].filter((c) => isModuleColumn(c)),
  );
  const cells = computed.data;
  const setQuery = (q: string) => setOptions({ ...options, query: q });
  const setHideClosed = (h: boolean) => setOptions({ ...options, hideClosed: h });
  const setSorts = (next: readonly ColumnSort[], closed = hideClosed) => {
    const { sortThen: _then, ...rest } = options;
    if (closed !== hideClosed || JSON.stringify(next) !== JSON.stringify(sorts)) setOptions({ ...rest, hideClosed: closed, ...storedSorts(next) });
  };

  const ownRows = useMemo(() => viewRows(def, view, ctx.items, options, cells), [def, view, ctx.items, options, cells]);
  // Un élément lié est nommé, jamais montré par son identifiant.
  const linkColumns = columns.filter((c) => isLinkColumn(def, view, c));
  const names = useMemo(() => itemNames(ctx.items), [ctx.items]);
  // Filtre commun des vues (TL3) : s'ajoute à la recherche et au masquage de cette liste ; ne change aucune donnée.
  const filter = useViewFilter(ctx, view, ownRows);
  const rows = filter.kept;
  // Ce que l'export de la Liste peut offrir (TL3B) : « tout » = `ownRows` (recherche et masquage de la Liste, sans le filtre), « affiché » = `rows`.
  const { legend, byId } = filter.colors;
  const chosenTotals = saved.current?.totals;
  const scope = useMemo<ViewExportScope>(
    () => ({ total: ownRows.length, shownIds: rows.map((i) => i.id), filterActive: filter.narrowed, byView: filter.byView, archived: filter.archived, colors: { legend, byId }, ...(copy ? {} : { totals: chosenTotals }) }),
    [ownRows, rows, filter.narrowed, filter.byView, filter.archived, legend, byId, copy, chosenTotals],
  );
  // Retard : règle du noyau (R1), ou échéance passée d'une carte sans statuts (TL1) ; affiché à côté du statut (ou du titre sans colonne de statut).
  const late = useMemo(() => overdueIds(def, ctx.items), [def, ctx.items]);
  const lateColumn = columns.includes('state') ? 'state' : 'title';
  // Colonne d'écran « Étiquettes » (T8) : après les colonnes de la méthode, jamais dans l'export ni dans le tri ; seulement si l'une
  // d'elles est posée sur un élément de la vue. Lues par le filtre commun : aucune lecture de plus.
  const labels = filter.labels;
  const labelledIds = useMemo(() => new Set((labels.state?.assignments ?? []).map((a) => a.itemId)), [labels.state]);
  const showLabels = !copy && rows.some((i) => labelledIds.has(i.id));
  // RCI-11 : lignes affichées par tranches ; le compte, le tri, le filtre et l'export portent sur toutes les lignes.
  const slices = useSlices();
  const sliceKey = `${ctx.project.id} ${view.key}`;
  const limit = slices.limitOf(sliceKey);
  // Affichage de la personne : colonnes et regroupement se gardent ; tri et masquage restent ceux de la session (UI-10).
  const display = shownDisplay(saved.current, { groupBy: saved.current?.groupBy ?? startGroup(def, view), sorts, hideClosed });
  const totalColumns = useMemo(() => columns.map((key) => ({ key, total: totalField(def, view, key)?.label ?? null })), [def, view, columns]);
  // Un montant se compte en HT ou en TTC, comme dans le budget du projet (D-1167).
  const readTotal = useMemo(() => totalReader(def, vatOf(ctx.project.fields), ctx.items), [def, ctx.project.fields, ctx.items]);
  const totals = { columns: totalColumns, totals: display.totals ?? {}, read: readTotal };
  const stored = { filter: storedFilterOf(filter.barProps.filter) };
  const show = (next: ListDisplay) => {
    saved.setCurrent(next);
    if (next.filter !== undefined) filter.barProps.onChange(screenFilter(next.filter));
    setSorts(sortsOf(next), next.hideClosed);
  };
  // Retour au départ de la méthode (D-597) : la personne n'a plus rien choisi ; la recherche en cours reste.
  const resetDisplay = () => {
    saved.setCurrent(null);
    setOptions({ ...startOptions(def, view), query });
  };
  const today = toIsoDate(new Date());
  const labelList = labels.state?.labels;
  const { groupBy, groupThen } = display;
  const by = useMemo(() => groupsOf({ groupBy, groupThen }), [groupBy, groupThen]);
  const groups = useMemo(
    () => (copy ? null : groupLevels({ def, view, items: rows, by, today, labels: labelList ?? [], labelsOf: labels.labelsOf, linkable: ctx.items })),
    // `labels.state` suit chaque étiquette posée ; `labelsOf` change à chaque rendu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [copy, def, view, rows, by, today, labels.state, ctx.items],
  );
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const [dialog, setDialog] = useState(false);
  /** Groupe où l'on ajoute ; `''` : la liste entière. */
  const [adding, setAdding] = useState<string | null>(null);

  // Gestes sur les lignes : seulement si la personne peut en modifier.
  const writable = typesWritable(ctx.project, def, types.map((t) => t.key));
  const tasks = useTaskGestures(ctx.project.id, def);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const lastPicked = useRef<string | null>(null);
  const chosenRows = useMemo(() => rows.filter((i) => picked.has(i.id)), [rows, picked]);
  const { editing, edit, done: doneEditing } = useCellEditing(rows);

  const [gestures, latest] = useStableCallbacks(NO_GESTURES);
  latest.current = {
    open: (id) => ctx.openItem(id),
    select: (id, on, range) => {
      setPicked(selectionAfter(picked, shownIds, id, on, lastPicked.current, range));
      lastPicked.current = id;
    },
    check: (item, done) => void tasks.check([item], done),
    edit,
    references: (item, refType) => referenceChoices(ctx.items, refType, item.id),
    save: (item, { column, value, from }) => {
      if (column === 'state') return tasks.status([item], String(value), typeof from === 'string' ? from : undefined);
      const label = `« ${viewColumn(def, view, column).label} » changé`;
      return tasks.values([item], cellPatch(def, column, value, from), label);
    },
    done: doneEditing,
  };
  // Lignes montrées : les tranches comptent les lignes des groupes ouverts, dans l'ordre.
  let room = limit;
  let hidden = 0;
  // Un groupe replié cache aussi les siens (D-1386).
  const open = (groups ?? wholeList(rows)).filter((g) => !g.parents.some((p) => folded.has(p)));
  const shownGroups = open.map((g) => {
    if (!g.leaf || folded.has(g.key)) return { ...g, shown: [] as Item[] };
    const shown = g.items.slice(0, Math.max(0, room));
    room -= shown.length;
    hidden += g.items.length - shown.length;
    return { ...g, shown };
  });
  const shownIds = shownGroups.flatMap((g) => g.shown.map((i) => i.id));
  // Bloc de cases (D-1000) : il porte sur les lignes des groupes ouverts ; un groupe replié n'est jamais changé sans être vu.
  const listed = useMemo(() => (groups ?? wholeList(rows)).filter((g) => g.leaf && ![g.key, ...g.parents].some((k) => folded.has(k))).flatMap((g) => g.items.map((item) => ({ key: `${g.key} ${item.id}`, item }))), [groups, rows, folded]);
  useSheetOrder(useMemo(() => listed.map((l) => l.item.id), [listed]));
  const block = useCellBlock({
    def,
    rows: listed,
    drawn: shownIds.length,
    columns,
    labelOf: (c) => viewColumn(def, view, c).label,
    textOf: (item, c) => exactCellText(def, item, c, cells, names),
    items: ctx.items,
    canWrite: (item) => writable && itemWritable(ctx.project, def, item.typeKey),
    gestures: tasks,
    closeEditor: () => editing && doneEditing(editing.row, editing.column, true),
  });
  const choosable = rows.filter((i) => itemWritable(ctx.project, def, i.typeKey));
  const width = columns.length + (showLabels ? 1 : 0);
  const head = useListHead({
    columns: columns.map((key) => ({ key, label: viewColumn(def, view, key).label, description: viewColumn(def, view, key).description })),
    sorts,
    onSort: setSorts,
    ...(copy ? {} : { onColumns: (next: string[]) => show({ ...display, columns: next }), onWidths: (widths: ListDisplay['widths']) => show({ ...display, widths }) }),
    widths: display.widths,
    lead: writable && (
      <input
        type="checkbox"
        className="list-choose"
        aria-label="Choisir toutes les lignes"
        checked={chosenRows.length === choosable.length}
        ref={(box) => {
          if (box) box.indeterminate = chosenRows.length > 0 && chosenRows.length < choosable.length;
        }}
        onChange={(e) => setPicked(new Set(e.target.checked ? choosable.map((i) => i.id) : []))}
      />
    ),
    extra: showLabels ? { key: LABELS_WIDTH, label: LIST_LABELS_HEADER } : undefined,
  });
  const addable = types.filter((t) => typesWritable(ctx.project, def, [t.key]));
  const canAdd = addable.length > 0;
  const addForm = (key: string, preset: NonNullable<ListGroup['preset']>) => adding === key && <ListAdd key={key} id="list-add-title" ctx={ctx} types={addable} preset={preset} view={view} onClose={() => setAdding(null)} />;
  const fold = (key: string) => {
    const next = new Set(folded);
    if (!next.delete(key)) next.add(key);
    setFolded(next);
  };

  return (
    <div className="view view-list" data-view={view.key} data-filter-frame="" {...filter.frameProps}>
      {resetNote && (
        <p className="muted small" role="status" data-testid="view-options-reset">
          {resetNote}
        </p>
      )}
      <ExportScopePublisher projectId={ctx.project.id} viewKey={view.key} scope={scope} />
      {/* F1 (UI-R01) : recherche, case et « Exporter… » sur la ligne du bouton « Filtrer » (une seule barre d'outils). */}
      <KanbanFilterBar
        {...filter.barProps}
        colors={filter.colors}
        inline={
          <span className="view-toolbar view-toolbar-inline">
            <label className="sr-only" htmlFor={`search-${view.key}`}>
              Rechercher
            </label>
            <input id={`search-${view.key}`} type="search" placeholder="Rechercher" title="Par titre ou par référence" value={query} onChange={(e) => setQuery(e.target.value)} />
            <label className="checkbox" title="Masquer les éléments terminés ou annulés">
              <input type="checkbox" checked={hideClosed} onChange={(e) => setHideClosed(e.target.checked)} />
              Masquer les terminés
            </label>
            {/* Le nombre du projet est déjà sous son nom : celui de la liste n'est écrit que s'il diffère. */}
            {(copy || rows.length !== ctx.items.length) && <span className="muted small" data-testid="list-item-count">{copy ? copyScopeCount(rows.length) : plural(rows.length, 'élément', 'éléments', 'Aucun élément')}</span>}
            {!copy && (
              <Button size="sm" aria-haspopup="dialog" onClick={() => setDialog(true)}>
                Affichage…
              </Button>
            )}
            <ViewActions view={view} ctx={ctx} options={{ ...options, ...(chosen ? { columns: [...columns] } : {}), ...(groups ? storedGroups(by) : {}) }} />
          </span>
        }
      />
      {!copy && <ListViewsRow saved={saved.saved} display={display} columns={columns} stored={stored} onApply={show} />}
      <ArchiveMention count={filter.archived} withExport={true} exportRule="choice" />
      {computed.error && <ErrorBanner error={computed.error} />}
      {writable && chosenRows.length > 0 && <ListBulkBar def={def} items={chosenRows} all={ctx.items} labels={labelList ?? []} gestures={tasks} canDelete={chosenRows.every((i) => itemWritable(ctx.project, def, i.typeKey, 'delete'))} onClear={() => setPicked(new Set())} />}
      {tasks.dialog}
      {block.dialog}
      {dialog && <ListDisplayDialog choices={listChoices(def, view, (labelList ?? []).length > 0)} columns={columns} display={display} stored={stored} state={saved} onChange={show} onReset={resetDisplay} onClose={() => setDialog(false)} />}
      {rows.length === 0 ? (
        filter.viewEmpties() ? (
          <ViewHidesAll text={query.trim() || hideClosed ? VIEW_EMPTY_FOUND : VIEW_EMPTY_LIST} condition={filter.barProps.condition} />
        ) : copy ? (
          <EmptyState title={COPY_EMPTY_TITLE}>{COPY_EMPTY_DETAIL}</EmptyState>
        ) : (
          filter.active && ownRows.length > 0 ? (
            <EmptyState title={FILTER_EMPTY_LIST}>Le bouton « Effacer » les rend tous.</EmptyState>
          ) : (
          <EmptyState title="Aucun élément à afficher">
            {canAdd || !ctx.project.teamRights ? `Utilisez le bouton « + ${(addable[0] ?? types[0])?.label ?? 'Élément'} » pour commencer.` : 'Rien ici pour l’instant.'}
          </EmptyState>
          )
        )
      ) : (
        <div className={`list-block-frame${block.dragging ? ' is-dragging' : ''}`} {...block.frame}>
        <div className="table-wrap">
          <table aria-label={view.label} className={`table${chosenRows.length > 0 ? ' is-choosing' : ''}`} onKeyDown={moveInTable} {...head.table}>
            {head.cols}
            {head.head}
            {shownGroups.map((g) => (
              <tbody key={g.key}>
                {groups && (
                  <tr className="list-group" data-depth={g.depth || undefined}>
                    <th scope="rowgroup" colSpan={width}>
                      <button type="button" className="list-group-name" aria-expanded={!folded.has(g.key)} onClick={() => fold(g.key)}>
                        <Sign kind={folded.has(g.key) ? 'closed' : 'open'} /> {g.label} <span className="list-group-count">{g.items.length}</span>
                      </button>
                      <GroupTotals {...totals} rows={g.items} />
                      {canAdd && g.leaf && g.preset && (
                        <Button size="sm" variant="ghost" aria-label={`Ajouter dans ${g.label}`} onClick={() => setAdding(g.key)}>
                          Ajouter
                        </Button>
                      )}
                      {canAdd && g.leaf && g.preset && addForm(g.key, g.preset)}
                    </th>
                  </tr>
                )}
                {g.shown.map((i) => (
                  <ListRow
                    key={i.id}
                    item={i}
                    rowKey={`${g.key} ${i.id}`}
                    def={def}
                    columns={columns}
                    cells={Object.fromEntries(columns.filter((c) => isModuleColumn(c)).map((c) => [c, cells?.[c]?.[i.id]]))}
                    links={Object.fromEntries(linkColumns.map((c) => [c, viewCellText(def, i, c, null, names)]))}
                    lateColumn={late.has(i.id) || filter.datePassed.has(i.id) ? lateColumn : null}
                    labels={showLabels ? labels.labelsOf(i.id) : null}
                    writable={writable && itemWritable(ctx.project, def, i.typeKey)}
                    color={filter.colors.of(i.id)}
                    selected={picked.has(i.id)}
                    block={block.rowBlock(`${g.key} ${i.id}`)}
                    editing={editing?.row === `${g.key} ${i.id}` ? editing.column : null}
                    onOpen={gestures.open}
                    onSelect={gestures.select}
                    onCheck={gestures.check}
                    onEdit={gestures.edit}
                    references={gestures.references}
                    onSave={gestures.save}
                    onDone={gestures.done}
                  />
                ))}
              </tbody>
            ))}
            {hidden > 0 && (
              <tbody>
                <tr>
                  <td colSpan={width}>
                    <MoreButton what="lignes" rest={hidden} onMore={() => slices.more(sliceKey)} />
                  </td>
                </tr>
              </tbody>
            )}
            {!copy && <ListTotals {...totals} rows={rows} extra={showLabels ? 1 : 0} onChange={(next) => show({ ...display, totals: next })} />}
          </table>
        </div>
        {block.bar}
        {head.layer}
        </div>
      )}
      {canAdd && !groups && (adding === '' ? addForm('', {}) : (
        <Button size="sm" variant="ghost" className="list-add-open" onClick={() => setAdding('')}>
          Ajouter une ligne
        </Button>
      ))}
    </div>
  );
}
