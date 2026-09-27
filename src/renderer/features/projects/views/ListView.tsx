/**
 * Vue Liste configurable : colonnes, tri et filtre sur les mêmes objets que les autres vues. Une colonne peut être
 * calculée par un module (`<module>.<colonne>`, écarts EC-09, EC-16) ; sans colonnes configurées, les colonnes
 * calculées qui concernent les types de la vue s'ajoutent à la référence, au titre et au statut.
 */
import { useMemo, useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { ViewDef } from '../../../../core/contracts/method';
import { displayValue } from '../../../../core/domain/fields';
import { findType, findWorkflow, stateCategory } from '../../../../core/domain/method-model';
import { isModuleColumn, moduleColumnsFor } from '../../../../core/domain/view-columns';
import { EmptyState, ErrorBanner } from '../../../components/ui';
import type { ProjectContext } from '../../types';
import { StateBadge } from '../StateBadge';
import { refNumber, typesOf } from './common';
import { compareCells, ModuleCellView, useModuleColumnValues } from './module-columns';

type SortKey = string;

export function ListView({ view, ctx }: { view: ViewDef; ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const types = typesOf(def, view.typeKeys);
  const computedDefs = moduleColumnsFor(def, view.typeKeys);
  const columns = view.columns ?? ['ref', 'title', 'state', ...computedDefs.map((c) => c.key)];
  const computed = useModuleColumnValues(
    ctx,
    columns.filter((c) => isModuleColumn(c)),
  );
  const cells = computed.data;
  const [query, setQuery] = useState('');
  const [hideClosed, setHideClosed] = useState(false);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'ref', dir: 1 });

  const label = (col: string) => {
    if (col === 'ref') return 'Réf.';
    if (col === 'title') return types[0]?.titleLabel ?? 'Titre';
    if (col === 'state') return 'Statut';
    if (col === 'phase') return 'Phase';
    if (isModuleColumn(col)) return computedDefs.find((c) => c.key === col)?.label ?? col;
    for (const t of types) {
      const f = t.fields.find((x) => x.key === col);
      if (f) return f.label;
    }
    return col;
  };

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = ctx.items
      .filter((i) => view.typeKeys.includes(i.typeKey))
      .filter((i) => !q || i.title.toLowerCase().includes(q) || i.ref.toLowerCase().includes(q))
      .filter((i) => {
        if (!hideClosed) return true;
        const c = stateCategory(def, i.typeKey, i.state);
        return c !== 'done' && c !== 'cancelled';
      });
    const value = (i: Item): string | number => {
      if (sort.key === 'ref') return refNumber(i.ref) + view.typeKeys.indexOf(i.typeKey) * 1e6;
      if (sort.key === 'title') return i.title.toLowerCase();
      if (sort.key === 'phase') return def.phases.findIndex((p) => p.key === i.phase);
      if (sort.key === 'state') {
        const wf = findWorkflow(def, i.typeKey);
        return wf?.states.findIndex((s) => s.key === i.state) ?? -1;
      }
      const v = i.fields[sort.key];
      return v === undefined || v === null ? '￿' : Array.isArray(v) ? v.join(',') : typeof v === 'number' ? v : String(v).toLowerCase();
    };
    if (isModuleColumn(sort.key)) {
      const byItem = cells?.[sort.key] ?? {};
      return [...list].sort((a, b) => compareCells(byItem[a.id], byItem[b.id]) * sort.dir || refNumber(a.ref) - refNumber(b.ref));
    }
    return [...list].sort((a, b) => {
      const va = value(a);
      const vb = value(b);
      return (va < vb ? -1 : va > vb ? 1 : 0) * sort.dir;
    });
  }, [ctx.items, view.typeKeys, query, hideClosed, sort, def, cells]);

  const toggleSort = (key: string) => setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: 1 }));

  return (
    <div className="view view-list" data-view={view.key}>
      <div className="view-toolbar">
        <label className="sr-only" htmlFor={`search-${view.key}`}>
          Rechercher
        </label>
        <input id={`search-${view.key}`} type="search" placeholder="Rechercher par titre ou référence" value={query} onChange={(e) => setQuery(e.target.value)} />
        <label className="checkbox">
          <input type="checkbox" checked={hideClosed} onChange={(e) => setHideClosed(e.target.checked)} />
          Masquer les éléments terminés ou annulés
        </label>
        <span className="muted small">{rows.length} élément(s)</span>
      </div>
      {computed.error && <ErrorBanner error={computed.error} />}
      {rows.length === 0 ? (
        <EmptyState title="Aucun élément à afficher">
          Utilisez le bouton « + {types[0]?.label ?? 'Élément'} » pour commencer.
        </EmptyState>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c} scope="col" aria-sort={sort.key === c ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
                    <button type="button" className="th-sort" onClick={() => toggleSort(c)} title={computedDefs.find((d) => d.key === c)?.description}>
                      {label(c)} {sort.key === c ? (sort.dir === 1 ? '▲' : '▼') : ''}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((i) => {
                const type = findType(def, i.typeKey);
                return (
                  <tr key={i.id} data-item-ref={i.ref}>
                    {columns.map((c) => (
                      <td key={c}>
                        {c === 'ref' && <span className="ref">{i.ref}</span>}
                        {c === 'title' && (
                          <button type="button" className="link-button" onClick={() => ctx.openItem(i.id)}>
                            {i.title}
                          </button>
                        )}
                        {c === 'state' && <StateBadge workflow={findWorkflow(def, i.typeKey)} state={i.state} />}
                        {c === 'phase' && (def.phases.find((p) => p.key === i.phase)?.label ?? '')}
                        {isModuleColumn(c) && <ModuleCellView cell={cells?.[c]?.[i.id]} column={c} />}
                        {c !== 'ref' && c !== 'title' && c !== 'state' && c !== 'phase' && !isModuleColumn(c) && displayValue(type?.fields.find((f) => f.key === c), i.fields[c])}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
