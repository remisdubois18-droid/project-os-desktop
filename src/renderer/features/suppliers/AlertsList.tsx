/** Onglet « Alertes » : ce que les marchés, les commandes et les factures de tous les projets demandent de vérifier (D-787). */
import { useMemo, useState } from 'react';
import type { SortColumns } from '../../../core/domain/table-sort';
import type { MarketAlert } from '../../../core/suppliers/markets';
import { MoreButton, SLICE, sliceWith } from '../../components/slices';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { plural } from '../../components/text';
import { Badge, EmptyState } from '../../components/ui';
import { MarketFilterBar, marketMatcher, type MarketsShared } from './MarketFilterBar';

interface Line {
  key: string;
  project: { id: string; name: string };
  alert: MarketAlert;
}
/** Ce que compare chaque titre (D-1543). */
const alertSorts = (directory: MarketsShared['directory']): SortColumns<Line> => ({
  alert: { value: ({ alert: a }) => [Number(a.level !== 'danger'), a.message] },
  item: { value: ({ alert: a, project }) => [a.item.ref, project.name] },
  project: { value: ({ project }) => project.name },
  supplier: { value: ({ alert: a }) => (a.supplier === null ? null : (directory.find(a.supplier)?.name ?? a.supplier)) },
});

export function AlertsList(p: MarketsShared) {
  const { projects, filters: f, onOpen, back } = p;
  const matches = marketMatcher(p);
  const all = projects.flatMap(({ project, markets }) => markets.alerts.map((alert, i) => ({ key: `${project.id} ${i}`, project, alert })));
  // Les plus graves d'abord ; sinon l'ordre des projets.
  const filtered = all.filter(({ project, alert: a }) => matches(project.id, a.supplier, `${a.item.ref} ${a.item.title} ${a.message} ${project.name}`)).sort((a, b) => Number(b.alert.level === 'danger') - Number(a.alert.level === 'danger'));
  const sorts = useMemo(() => alertSorts(p.directory), [p.directory]);
  const sort = useTableSort('supplier-alerts', filtered, sorts);
  const shown = sort.rows;
  // Au retour d'une fiche, sa ligne est dessinée d'emblée, et le reste.
  const [limit, setLimit] = useState(() => (back === null ? SLICE : Math.max(SLICE, sliceWith(shown.findIndex((l) => l.alert.item.id === back), SLICE))));
  if (all.length === 0) return <EmptyState title="Aucune alerte">Une fin de marché proche, un plafond dépassé ou une facture à payer apparaîtra ici.</EmptyState>;
  const active = f.project !== '' || f.supplier !== '' || f.text.trim() !== '';
  return (
    <>
      <MarketFilterBar {...p} active={active} count={active ? `${shown.length} sur ${plural(all.length, 'alerte', 'alertes')}` : plural(all.length, 'alerte', 'alertes')} />
      {shown.length === 0 ? (
        <p className="muted">Rien ne correspond à ces filtres.</p>
      ) : (
        <div className="table-wrap">
          <table className="table" aria-label="Alertes des achats de tous les projets">
            <thead>
              <tr>
                <SortTh by={sort} id="alert">Alerte</SortTh>
                <SortTh by={sort} id="item">Élément</SortTh>
                <SortTh by={sort} id="project">Projet</SortTh>
                <SortTh by={sort} id="supplier">Fournisseur</SortTh>
              </tr>
            </thead>
            <tbody>
              {shown.slice(0, limit).map(({ key, project, alert: a }) => (
                <tr key={key} data-item-id={a.item.id} data-item-ref={a.item.ref}>
                  <td>
                    <Badge tone={a.level}>{a.level === 'danger' ? 'Alerte' : 'Attention'}</Badge> {a.message}
                  </td>
                  <td>
                    <button type="button" className="link-button" aria-label={`${a.item.ref} ${a.item.title} — ouvrir la fiche`} onClick={() => onOpen(project.id, a.item.id)}>
                      <span className="ref">{a.item.ref}</span> {a.item.title}
                    </button>
                  </td>
                  <td>{project.name}</td>
                  <td>{a.supplier === null ? <span className="muted">—</span> : (p.directory.find(a.supplier)?.name ?? a.supplier)}</td>
                </tr>
              ))}
              {shown.length > limit && (
                <tr>
                  <td colSpan={4}>
                    <MoreButton what="alertes" rest={shown.length - limit} onMore={() => setLimit(limit + SLICE)} />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
