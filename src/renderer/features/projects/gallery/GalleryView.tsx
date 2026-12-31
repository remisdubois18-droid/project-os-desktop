/**
 * Galerie (D-734, UC-16) : les mêmes éléments que la liste, une fiche par élément avec son image. Une vue de la méthode de ce genre, ou la
 * troisième présentation d'une vue Liste. Recherche, tri, regroupement, informations choisies et vues enregistrées sont ceux de la liste.
 */
import { useMemo, useState } from 'react';
import type { Item, ModuleCell } from '../../../../core/contracts/entities';
import type { MethodDefinition, ViewDef } from '../../../../core/contracts/method';
import { toIsoDate } from '../../../../core/domain/dates';
import { itemNames, type ItemNames } from '../../../../core/domain/fields';
import { galleryImage } from '../../../../core/domain/gallery';
import { availableColumns, groupLevels } from '../../../../core/domain/list-display';
import { groupsOf, sortsOf, storedGroups, storedSorts } from '../../../../core/domain/list-levels';
import { findType, findWorkflow } from '../../../../core/domain/method-model';
import { isModuleColumn } from '../../../../core/domain/view-columns';
import { roleCellText, rollsDates } from '../../../../core/domain/view-role-columns';
import { startGroup, startOptions } from '../../../../core/domain/view-start';
import { viewCellText, viewColumn, viewColumnKeys, viewRows } from '../../../../core/domain/view-table';
import { shownSpans, spanTypeKeys, type ShownSpans } from '../../../../core/domain/wbs-rollup';
import { dueDate } from '../../../../core/domain/work-due';
import { assigneeOf } from '../../../../core/reminders/compute';
import type { ListDisplay } from '../../../../core/ui/layout';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { CoverImage } from '../../../components/CoverImage';
import { Sign } from '../../../components/icons';
import { OverdueTag, overdueIds } from '../../../components/overdue';
import { MoreButton, useSlices } from '../../../components/slices';
import { ReadFailed } from '../../../components/query-state';
import { plural } from '../../../components/text';
import { Button, EmptyState, ErrorBanner } from '../../../components/ui';
import type { ProjectContext, ViewExportScope } from '../../types';
import { COPY_EMPTY_DETAIL, COPY_EMPTY_TITLE, copyScopeCount, isCopy } from '../copy-text';
import { useViewTableOptions } from '../projectNavAdapter';
import { StateBadge } from '../StateBadge';
import { ListDisplayDialog, listChoices } from '../tasks/ListDisplayDialog';
import { ListViewsRow } from '../tasks/ListViewsRow';
import { shownDisplay } from '../tasks/list-views';
import { useListDisplay } from '../tasks/use-list-display';
import { ExportScopePublisher } from '../views/export-scope-publisher';
import { ViewHidesAll } from '../views/FilterHidesAll';
import { ArchiveMention } from '../views/KanbanArchivePanel';
import { KanbanFilterBar } from '../views/KanbanFilterBar';
import { screenFilter, storedFilterOf } from '../views/kanban-view-config';
import { FILTER_EMPTY_LIST, VIEW_EMPTY_FOUND, VIEW_EMPTY_LIST } from '../views/kanban-filter-messages';
import { ModuleCellView, useModuleColumnValues } from '../views/module-columns';
import { useViewFilter } from '../views/use-shared-filter';
import { ViewActions } from '../views/view-actions';
import './gallery.css';

/** Toujours écrits sur la fiche, à leur place. */
const OWN_PLACE = new Set(['ref', 'title', 'state']);

export function GalleryView({ view, ctx }: { view: ViewDef; ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const projectId = ctx.project.id;
  const copy = isCopy(ctx.project);
  const saved = useListDisplay(projectId, view.key);
  const chosen = saved.current?.columns ?? undefined;
  const columns = useMemo(() => viewColumnKeys(def, view, chosen), [def, view, chosen]);
  const { options, set: setOptions, resetNote } = useViewTableOptions(projectId, view.key, availableColumns(def, view), startOptions(def, view));
  const { query, hideClosed, sort } = options;
  const sorts = sortsOf(options);
  const computed = useModuleColumnValues(ctx, copy ? [] : [...columns, ...sorts.map((s) => s.key)].filter((c) => isModuleColumn(c)));
  const cells = computed.data;
  const ownRows = useMemo(() => viewRows(def, view, ctx.items, options, cells), [def, view, ctx.items, options, cells]);
  // Dates d'un élément qui a des sous-éléments, comme dans l'export.
  const spans = useMemo(() => {
    const types = spanTypeKeys(def, view);
    return rollsDates(view, columns) ? shownSpans(def, ctx.items.filter((i) => types.includes(i.typeKey)), types) : undefined;
  }, [def, view, columns, ctx.items]);
  const names = useMemo(() => itemNames(ctx.items), [ctx.items]);
  const filter = useViewFilter(ctx, view, ownRows);
  const rows = filter.kept;
  const scope = useMemo<ViewExportScope>(
    () => ({ total: ownRows.length, shownIds: rows.map((i) => i.id), filterActive: filter.narrowed, byView: filter.byView, archived: filter.archived }),
    [ownRows, rows, filter.narrowed, filter.byView, filter.archived],
  );
  const late = useMemo(() => overdueIds(def, ctx.items), [def, ctx.items]);
  const attached = useQuery(
    () => (copy ? Promise.resolve(null) : call('board.getImages', { projectId })),
    [projectId, copy],
    (n) => n.some((x) => x.projectId === projectId && (x.entityKind === 'card_file' || x.entityKind === 'board')),
  );
  const pictures = useMemo(() => ({ images: attached.data?.images ?? {}, shown: new Set(attached.data?.shown) }), [attached.data]);
  const slices = useSlices();
  const sliceKey = `${projectId} ${view.key}`;
  const [dialog, setDialog] = useState(false);
  const display = shownDisplay(saved.current, { groupBy: saved.current?.groupBy ?? startGroup(def, view), sorts, hideClosed });
  const stored = { filter: storedFilterOf(filter.barProps.filter) };
  const show = (next: ListDisplay) => {
    saved.setCurrent(next);
    if (next.filter !== undefined) filter.barProps.onChange(screenFilter(next.filter));
    const { sortThen: _then, ...rest } = options;
    if (next.hideClosed !== hideClosed || JSON.stringify(sortsOf(next)) !== JSON.stringify(sorts)) setOptions({ ...rest, hideClosed: next.hideClosed, ...storedSorts(sortsOf(next)) });
  };
  const resetDisplay = () => {
    saved.setCurrent(null);
    setOptions({ ...startOptions(def, view), query });
  };
  const labels = filter.labels;
  const today = toIsoDate(new Date());
  const { groupBy, groupThen } = display;
  const by = useMemo(() => groupsOf({ groupBy, groupThen }), [groupBy, groupThen]);
  const groups = useMemo(
    () => (copy ? null : groupLevels({ def, view, items: rows, by, today, labels: labels.state?.labels ?? [], labelsOf: labels.labelsOf, linkable: ctx.items })),
    // `labels.state` suit chaque étiquette posée ; `labelsOf` change à chaque rendu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [copy, def, view, rows, by, today, labels.state, ctx.items],
  );
  const facts = columns.filter((c) => !OWN_PLACE.has(c) && c !== view.imageField);
  const sortKeys = [...new Set([sort.key, 'ref', 'title', ...columns])];

  let room = slices.limitOf(sliceKey);
  let hidden = 0;
  // Groupes l'un dans l'autre (D-1386) : une seule ligne de titre, qui nomme aussi les groupes au-dessus.
  const groupNames = new Map(groups?.map((g) => [g.key, g.label]));
  const shown = (groups?.filter((g) => g.leaf).map((g) => ({ ...g, label: [...g.parents.map((p) => groupNames.get(p)), g.label].join(' · ') })) ?? [{ key: '', label: '', items: rows }]).map((g) => {
    const items = g.items.slice(0, Math.max(0, room));
    room -= items.length;
    hidden += g.items.length - items.length;
    return { key: g.key, label: g.label, count: g.items.length, items };
  });
  const last = shown.findLastIndex((g) => g.items.length > 0);

  return (
    <div className="view view-gallery" data-view={view.key} data-filter-frame="" {...filter.frameProps}>
      {resetNote && (
        <p className="muted small" role="status">
          {resetNote}
        </p>
      )}
      <ExportScopePublisher projectId={projectId} viewKey={view.key} scope={scope} />
      <KanbanFilterBar
        {...filter.barProps}
        inline={
          <span className="view-toolbar view-toolbar-inline">
            <label className="sr-only" htmlFor={`search-${view.key}`}>
              Rechercher
            </label>
            <input id={`search-${view.key}`} type="search" placeholder="Rechercher" title="Par titre ou par référence" value={query} onChange={(e) => setOptions({ ...options, query: e.target.value })} />
            <label className="gallery-sort">
              Trier par
              <select value={sort.key} onChange={(e) => setOptions({ ...options, sort: { key: e.target.value, dir: 1 } })}>
                {sortKeys.map((c) => (
                  <option key={c} value={c}>
                    {viewColumn(def, view, c).label}
                  </option>
                ))}
              </select>
            </label>
            <Button size="sm" variant="ghost" aria-label={sort.dir === 1 ? 'Ordre croissant : passer en décroissant' : 'Ordre décroissant : passer en croissant'} onClick={() => setOptions({ ...options, sort: { key: sort.key, dir: sort.dir === 1 ? -1 : 1 } })}>
              <Sign kind={sort.dir === 1 ? 'up' : 'down'} />
            </Button>
            <label className="checkbox" title="Masquer les éléments terminés ou annulés">
              <input type="checkbox" checked={hideClosed} onChange={(e) => setOptions({ ...options, hideClosed: e.target.checked })} />
              Masquer les terminés
            </label>
            {(copy || rows.length !== ctx.items.length) && <span className="muted small">{copy ? copyScopeCount(rows.length) : plural(rows.length, 'élément', 'éléments', 'Aucun élément')}</span>}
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
      {attached.failed && <ReadFailed what="les images jointes" error={attached.error!} onRetry={attached.reload} stale={!!attached.data} />}
      {dialog && <ListDisplayDialog lines={false} choices={listChoices(def, view, (labels.state?.labels ?? []).length > 0)} columns={columns} display={display} stored={stored} state={saved} onChange={show} onReset={resetDisplay} onClose={() => setDialog(false)} />}
      {rows.length === 0 ? (
        filter.viewEmpties() ? (
          <ViewHidesAll text={query.trim() || hideClosed ? VIEW_EMPTY_FOUND : VIEW_EMPTY_LIST} condition={filter.barProps.condition} />
        ) : copy ? (
          <EmptyState title={COPY_EMPTY_TITLE}>{COPY_EMPTY_DETAIL}</EmptyState>
        ) : filter.active && ownRows.length > 0 ? (
          <EmptyState title={FILTER_EMPTY_LIST}>Le bouton « Effacer » les rend tous.</EmptyState>
        ) : (
          <EmptyState title="Aucun élément à afficher">{query.trim() || hideClosed ? 'Changez la recherche, ou montrez les éléments terminés.' : 'Rien ici pour l’instant.'}</EmptyState>
        )
      ) : (
        shown.map((g, at) => g.items.length > 0 && (
          <section key={g.key} aria-label={groups ? g.label : view.label}>
            {groups && (
              <h3 className="gallery-group">
                {g.label} <span className="muted">{g.count}</span>
              </h3>
            )}
            <ul className="gallery-grid">
              {g.items.map((i) => (
                <GalleryCard
                  key={i.id}
                  item={i}
                  def={def}
                  view={view}
                  facts={facts}
                  cells={cells}
                  names={names}
                  spans={spans}
                  late={late.has(i.id) || filter.datePassed.has(i.id)}
                  image={copy ? null : galleryImage(def, view, i, pictures)}
                  onOpen={() => ctx.openItem(i.id)}
                />
              ))}
              {hidden > 0 && at === last && (
                <li className="gallery-more">
                  <MoreButton what="fiches" rest={hidden} onMore={() => slices.more(sliceKey)} />
                </li>
              )}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

interface GalleryCardProps {
  item: Item;
  def: MethodDefinition;
  view: ViewDef;
  facts: readonly string[];
  cells: ReturnType<typeof useModuleColumnValues>['data'];
  names: ItemNames;
  spans: ShownSpans | undefined;
  late: boolean;
  image: string | null;
  onOpen: () => void;
}

function GalleryCard({ item, def, view, facts, cells, names, spans, late, image, onOpen }: GalleryCardProps) {
  const cellOf = (c: string): ModuleCell | undefined => cells?.[c]?.[item.id];
  const said = facts.flatMap((c) => {
    const text = isModuleColumn(c) ? '' : (roleCellText(def, item, c, spans) ?? viewCellText(def, item, c, null, names));
    if (isModuleColumn(c) ? !cellOf(c) : text === '') return [];
    return [{ key: c, label: viewColumn(def, view, c).label, value: isModuleColumn(c) ? <ModuleCellView cell={cellOf(c)} column={c} /> : text }];
  });
  const workflow = findWorkflow(def, item.typeKey);
  return (
    <li className="gallery-card" data-item-ref={item.ref} data-has-image={image !== null}>
      <div className="gallery-image" aria-hidden="true">
        <Sign kind="image" />
        {image !== null && <CoverImage fileId={image} />}
      </div>
      <div className="gallery-body">
        <span className="gallery-ref">
          {item.ref}
          {view.typeKeys.length > 1 && ` · ${findType(def, item.typeKey)?.label ?? ''}`}
        </span>
        <button type="button" className="link-button gallery-title" onClick={onOpen}>
          {item.title}
        </button>
        {(workflow || late) && (
          <span className="gallery-state">
            {workflow && <StateBadge workflow={workflow} state={item.state} />}
            {late && <OverdueTag compact due={dueDate(def, item) ?? undefined} who={assigneeOf(def, item)} />}
          </span>
        )}
        {said.length > 0 && (
          <dl className="gallery-facts">
            {said.map((f) => (
              <div key={f.key}>
                <dt>{f.label}</dt>
                <dd>{f.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </li>
  );
}
