/**
 * Vue Liste configurable : colonnes, tri et filtre sur les mêmes objets que les autres vues. Une colonne peut être
 * calculée par un module (`<module>.<colonne>`, écarts EC-09, EC-16) ; sans colonnes configurées, les colonnes
 * calculées qui concernent les types de la vue s'ajoutent à la référence, au titre et au statut.
 *
 * Copie partielle (`project.copy`, L5-3b) : aucun appel de colonne de module (leurs données ne sont pas rendues en
 * copie), compteur et liste vide parlent du périmètre, jamais d'une consigne de création.
 */
import { memo, useMemo } from 'react';
import type { Item, ModuleCell } from '../../../../core/contracts/entities';
import type { MethodDefinition, ViewDef } from '../../../../core/contracts/method';
import { displayValue } from '../../../../core/domain/fields';
import { findType, findWorkflow } from '../../../../core/domain/method-model';
import { isModuleColumn } from '../../../../core/domain/view-columns';
import { viewColumn, viewColumnKeys, viewRows } from '../../../../core/domain/view-table';
import type { LabelRecord } from '../../../../core/domain/labels';
import { MoreButton, useSlices } from '../../../components/slices';
import { sameProps, useStableCallbacks } from '../../../components/stable-callbacks';
import { plural } from '../../../components/text';
import { EmptyState, ErrorBanner } from '../../../components/ui';
import { Avatar } from '../../../components/Avatar';
import { OverdueTag, overdueIds } from '../../../components/overdue';
import type { ProjectContext, ViewExportScope } from '../../types';
import { COPY_EMPTY_DETAIL, COPY_EMPTY_TITLE, copyScopeCount, isCopy } from '../copy-text';
import { useViewTableOptions } from '../projectNavAdapter';
import { StateBadge } from '../StateBadge';
import { typesOf } from './common';
import { ExportScopePublisher } from './export-scope-publisher';
import { ArchiveMention } from './KanbanArchivePanel';
import { KanbanFilterBar } from './KanbanFilterBar';
import { FILTER_EMPTY_LIST } from './kanban-filter-messages';
import { LIST_LABELS_HEADER } from './list-labels-messages';
import { ListLabelsCell } from './ListLabelsCell';
import { ModuleCellView, useModuleColumnValues } from './module-columns';
import { useViewFilter } from './use-shared-filter';
import { ViewActions } from './view-actions';
import { Sign } from '../../../components/icons';

interface ListRowProps {
  item: Item;
  def: MethodDefinition;
  columns: readonly string[];
  /** Valeurs des colonnes calculées par un module. */
  cells: Readonly<Record<string, ModuleCell | undefined>>;
  /** Colonne qui porte la mention « En retard » ; `null` : l'élément n'est pas en retard. */
  lateColumn: string | null;
  /** Étiquettes de l'élément ; `null` : la colonne n'est pas affichée. */
  labels: readonly LabelRecord[] | null;
  onOpen: (id: string) => void;
}

/** Une ligne, redessinée seulement si ce qu'elle montre a changé (RCI-11). */
const ListRow = memo(function ListRow({ item: i, def, columns, cells, lateColumn, labels, onOpen }: ListRowProps) {
  const type = findType(def, i.typeKey);
  const due = type?.roles?.due ? i.fields[type.roles.due] : undefined;
  const plain = (c: string) => {
    const field = type?.fields.find((f) => f.key === c);
    const text = displayValue(field, i.fields[c]);
    return field?.type === 'person' && text ? (
      <span className="list-person">
        <Avatar name={text} />
        {text}
      </span>
    ) : (
      text
    );
  };
  return (
    <tr data-item-ref={i.ref} className={lateColumn ? 'is-overdue' : undefined}>
      {columns.map((c) => (
        <td key={c}>
          {c === 'ref' && <span className="ref">{i.ref}</span>}
          {c === 'title' && (
            <button type="button" className="link-button" onClick={() => onOpen(i.id)}>
              {i.title}
            </button>
          )}
          {c === 'state' && <StateBadge workflow={findWorkflow(def, i.typeKey)} state={i.state} />}
          {c === lateColumn && <> <OverdueTag compact due={typeof due === 'string' ? due : undefined} /></>}
          {c === 'phase' && (def.phases.find((p) => p.key === i.phase)?.label ?? '')}
          {isModuleColumn(c) && <ModuleCellView cell={cells[c]} column={c} />}
          {c !== 'ref' && c !== 'title' && c !== 'state' && c !== 'phase' && !isModuleColumn(c) && plain(c)}
        </td>
      ))}
      {labels && <ListLabelsCell labels={labels} />}
    </tr>
  );
}, sameProps<ListRowProps>);

const NO_GESTURES = { open: (_id: string): void => undefined };

export function ListView({ view, ctx }: { view: ViewDef; ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const copy = isCopy(ctx.project);
  const types = typesOf(def, view.typeKeys);
  // Colonnes, libellés, filtre et tri : règle unique du noyau (`viewColumnKeys`, `viewColumn`, `viewRows`, P3-4),
  // partagée avec l'export des vues.
  const columns = viewColumnKeys(def, view);
  // Copie : pas d'appel aux règles des modules — leurs données ne sont pas rendues en copie.
  const computed = useModuleColumnValues(
    ctx,
    copy ? [] : columns.filter((c) => isModuleColumn(c)),
  );
  const cells = computed.data;
  // UI-10 : recherche, masquage et tri mémorisés pour la session — la liste filtrée est retrouvée à la
  // fermeture d'une fiche ou au retour sur le projet ; un tri devenu incompatible est remis à zéro et dit.
  const { options, set: setOptions, resetNote } = useViewTableOptions(ctx.project.id, view.key, columns);
  const { query, hideClosed, sort } = options;
  const setQuery = (q: string) => setOptions({ ...options, query: q });
  const setHideClosed = (h: boolean) => setOptions({ ...options, hideClosed: h });
  const toggleSort = (key: string) =>
    setOptions({ ...options, sort: sort.key === key ? { key, dir: sort.dir === 1 ? -1 : 1 } : { key, dir: 1 } });

  const ownRows = useMemo(() => viewRows(def, view, ctx.items, options, cells), [def, view, ctx.items, options, cells]);
  // Filtre commun des vues (TL3) : s'ajoute à la recherche et au masquage de cette liste ; ne change aucune donnée.
  const filter = useViewFilter(ctx, view.typeKeys, ownRows);
  const rows = filter.kept;
  // Ce que l'export de la Liste peut offrir (TL3B) : « tout » = `ownRows` (recherche et masquage de la Liste, sans le filtre), « affiché » = `rows`.
  const scope = useMemo<ViewExportScope>(
    () => ({ total: ownRows.length, shownIds: rows.map((i) => i.id), filterActive: filter.active, archived: filter.archived }),
    [ownRows, rows, filter.active, filter.archived],
  );
  // Retard : règle du noyau (R1), affiché à côté du statut (ou du titre sans colonne de statut).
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
  const [gestures, latest] = useStableCallbacks(NO_GESTURES);
  latest.current = { open: (id) => ctx.openItem(id) };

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
        inline={
          <span className="view-toolbar view-toolbar-inline">
            <label className="sr-only" htmlFor={`search-${view.key}`}>
              Rechercher
            </label>
            <input id={`search-${view.key}`} type="search" placeholder="Rechercher par titre ou référence" value={query} onChange={(e) => setQuery(e.target.value)} />
            <label className="checkbox">
              <input type="checkbox" checked={hideClosed} onChange={(e) => setHideClosed(e.target.checked)} />
              Masquer les éléments terminés ou annulés
            </label>
            <span className="muted small" data-testid="list-item-count">{copy ? copyScopeCount(rows.length) : plural(rows.length, 'élément', 'éléments', 'Aucun élément')}</span>
            <ViewActions view={view} ctx={ctx} options={options} />
          </span>
        }
      />
      <ArchiveMention count={filter.archived} withExport={true} exportRule="choice" />
      {computed.error && <ErrorBanner error={computed.error} />}
      {rows.length === 0 ? (
        copy ? (
          <EmptyState title={COPY_EMPTY_TITLE}>{COPY_EMPTY_DETAIL}</EmptyState>
        ) : (
          filter.active && ownRows.length > 0 ? (
            <EmptyState title={FILTER_EMPTY_LIST}>Le bouton « Effacer » les rend tous.</EmptyState>
          ) : (
          <EmptyState title="Aucun élément à afficher">
            Utilisez le bouton « + {types[0]?.label ?? 'Élément'} » pour commencer.
          </EmptyState>
          )
        )
      ) : (
        <div className="table-wrap">
          <table aria-label={view.label} className="table">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c} scope="col" aria-sort={sort.key === c ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
                    <button type="button" className="th-sort" onClick={() => toggleSort(c)} title={viewColumn(def, view, c).description}>
                      {viewColumn(def, view, c).label} {sort.key === c ? <Sign kind={sort.dir === 1 ? 'up' : 'down'} /> : null}
                    </button>
                  </th>
                ))}
                {showLabels && <th scope="col">{LIST_LABELS_HEADER}</th>}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, limit).map((i) => (
                <ListRow
                  key={i.id}
                  item={i}
                  def={def}
                  columns={columns}
                  cells={Object.fromEntries(columns.filter((c) => isModuleColumn(c)).map((c) => [c, cells?.[c]?.[i.id]]))}
                  lateColumn={late.has(i.id) ? lateColumn : null}
                  labels={showLabels ? labels.labelsOf(i.id) : null}
                  onOpen={gestures.open}
                />
              ))}
              {rows.length > limit && (
                <tr>
                  <td colSpan={columns.length + (showLabels ? 1 : 0)}>
                    <MoreButton what="lignes" rest={rows.length - limit} onMore={() => slices.more(sliceKey)} />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
