/** Onglet « Marchés » : ceux de tous les projets actifs, leurs montants, et ce que leur projet en alerte (D-787). */
import { useMemo, useState } from 'react';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import type { SortColumns } from '../../../core/domain/table-sort';
import { marketTotals, type CurrencyTotals, type MarketRow } from '../../../core/suppliers/markets';
import { call } from '../../api/client';
import { KeyFigures } from '../../components/KeyFigures';
import { ScreenExportButton } from '../../components/print/ScreenExportDialog';
import { MoreButton, SLICE, sliceWith } from '../../components/slices';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { plural } from '../../components/text';
import { PageExport } from '../../components/page-actions';
import { Badge, EmptyState } from '../../components/ui';
import { Money } from '../../components/money';
import { MarketFilterBar, marketMatcher, type MarketsShared } from './MarketFilterBar';

/** Un montant par devise, l'un sous l'autre : ils ne s'additionnent pas. */
export function Totals({ totals, of }: { totals: readonly CurrencyTotals[]; of: 'current' | 'ordered' | 'invoiced' }) {
  const kept = totals.filter((t) => t[of] !== 0);
  if (kept.length === 0) return <span className="muted">—</span>;
  return kept.map((t) => (
    <span key={t.currency} className="suppliers-amount">
      <Money value={t[of]} currency={t.currency} />
    </span>
  ));
}

interface Line {
  project: { id: string; name: string };
  currency: string;
  contract: MarketRow;
}
const amount = (of: 'current' | 'ordered' | 'invoiced' | 'remaining') => ({ value: ({ currency, contract }: Line) => (contract[of] === null ? null : [currency, contract[of]]), first: -1 as const });
/** Ce que compare chaque titre (D-1543). Statut : les marchés en cours d'abord, car deux projets n'ont pas toujours le même déroulé. */
const marketSorts = (directory: MarketsShared['directory']): SortColumns<Line> => ({
  market: { value: ({ contract: c, project }) => [c.ref, project.name] },
  supplier: { value: ({ contract: c }) => (c.supplier === null ? null : (directory.find(c.supplier)?.name ?? c.supplier)) },
  state: { value: ({ contract: c }) => (c.stateLabel === null ? null : [Number(!c.open), c.stateLabel]) },
  current: amount('current'),
  ordered: amount('ordered'),
  invoiced: amount('invoiced'),
  remaining: amount('remaining'),
  end: { value: ({ contract: c }) => c.end },
});

export function MarketsList(p: MarketsShared) {
  const { projects, filters: f, onFilters, onOpen, back } = p;
  const today = toIsoDate(new Date());
  const matches = marketMatcher(p);
  const all = projects.flatMap(({ project, markets }) => markets.contracts.map((contract) => ({ project, currency: markets.currency, contract })));
  const counted = all.filter((l) => f.closed || l.contract.open);
  const sorts = useMemo(() => marketSorts(p.directory), [p.directory]);
  const filtered = counted.filter(({ project, contract: c }) => (!f.alerts || c.alerts > 0) && matches(project.id, c.supplier, `${c.ref} ${c.title} ${c.number ?? ''} ${project.name}`));
  const sort = useTableSort('markets', filtered, sorts);
  const shown = sort.rows;
  // Au retour d'une fiche, sa ligne est dessinée d'emblée, et le reste.
  const [limit, setLimit] = useState(() => (back === null ? SLICE : Math.max(SLICE, sliceWith(shown.findIndex((l) => l.contract.id === back), SLICE))));
  if (all.length === 0) {
    return <EmptyState title="Aucun marché dans vos projets">Un marché se crée dans la rubrique « Marchés et achats » d’un projet. Il apparaîtra ici.</EmptyState>;
  }
  const totals = marketTotals(shown);
  const alerts = shown.reduce((n, l) => n + l.contract.alerts, 0);
  const active = f.project !== '' || f.supplier !== '' || f.text.trim() !== '' || f.alerts;
  return (
    <>
      <KeyFigures
        testId="markets"
        label="Marchés affichés"
        figures={[
          { key: 'count', label: 'Marchés affichés', value: shown.length },
          { key: 'current', label: 'Montant actuel', value: <Totals totals={totals} of="current" /> },
          { key: 'ordered', label: 'Commandé', value: <Totals totals={totals} of="ordered" /> },
          { key: 'invoiced', label: 'Facturé', value: <Totals totals={totals} of="invoiced" /> },
          { key: 'alerts', label: 'Alertes', value: alerts, tone: alerts > 0 ? 'warning' : undefined, note: alerts > 0 ? 'À vérifier' : undefined },
        ]}
      />
      {shown.length > 0 && (
        <PageExport>
          <ScreenExportButton
            testId="markets"
            title="Exporter les marchés"
            intro={`${plural(shown.length, 'marché', 'marchés')} : projet, fournisseur, montants, dates et alertes.`}
            notes={['Les filtres de la page s’appliquent au fichier.']}
            formatDetails={{ xlsx: 'classeur d’une feuille, avec de vrais nombres et de vraies dates' }}
            fileStem={`marches-${today}`}
            onExport={(format, target) => call('documents.exportSheet', { sheet: { kind: 'markets', rows: shown.map((l) => ({ projectId: l.project.id, id: l.contract.id })) }, today, format, targetPath: target.path, overwrite: target.replaceConfirmed })}
          />
        </PageExport>
      )}
      <MarketFilterBar {...p} active={active} count={active ? `${shown.length} sur ${plural(counted.length, 'marché', 'marchés')}` : plural(counted.length, 'marché', 'marchés')}>
        <label className="check">
          <input type="checkbox" checked={f.alerts} onChange={(e) => onFilters({ alerts: e.target.checked })} /> Avec une alerte
        </label>
        <label className="check">
          <input type="checkbox" checked={f.closed} onChange={(e) => onFilters({ closed: e.target.checked })} /> Montrer les terminés
        </label>
      </MarketFilterBar>
      {shown.length === 0 ? (
        <p className="muted">{active ? 'Rien ne correspond à ces filtres.' : 'Aucun marché en cours.'}</p>
      ) : (
        <div className="table-wrap">
          <table className="table" aria-label="Marchés de tous les projets" data-suppliers="markets">
            <thead>
              <tr>
                <SortTh by={sort} id="market" className="col-title">Marché et projet</SortTh>
                <SortTh by={sort} id="supplier">Fournisseur</SortTh>
                <SortTh by={sort} id="state">Statut</SortTh>
                <SortTh by={sort} id="current" className="finance-num">
                  Montant actuel
                </SortTh>
                <SortTh by={sort} id="ordered" className="finance-num">
                  Commandé
                </SortTh>
                <SortTh by={sort} id="invoiced" className="finance-num">
                  Facturé
                </SortTh>
                <SortTh by={sort} id="remaining" className="finance-num">
                  Reste
                </SortTh>
                <SortTh by={sort} id="end">Fin</SortTh>
              </tr>
            </thead>
            <tbody>
              {shown.slice(0, limit).map(({ project, currency, contract: c }) => (
                <tr key={c.id} data-item-id={c.id} data-item-ref={c.ref} className={c.excluded ? 'finance-excluded' : undefined}>
                  <td>
                    <button type="button" className="link-button" aria-label={`${c.ref} ${c.title} — ouvrir la fiche`} onClick={() => onOpen(project.id, c.id)}>
                      <span className="ref">{c.ref}</span> {c.title}
                    </button>
                    {/* Le projet sous le marché : une colonne de moins, « Reste » et « Fin » tiennent dans la fenêtre de départ (D-1511). */}
                    <small className="suppliers-under">
                      {project.name}
                      {c.number && ` · N° ${c.number}`}
                    </small>
                  </td>
                  <td>{c.supplier === null ? <span className="muted">—</span> : (p.directory.find(c.supplier)?.name ?? c.supplier)}</td>
                  <td>
                    {c.stateLabel ?? <span className="muted">—</span>}
                    {c.excluded && <small className="suppliers-under">Annulé : non compté</small>}
                    {c.alerts > 0 && (
                      <span className="suppliers-amount">
                        <Badge tone={c.danger ? 'danger' : 'warning'}>{plural(c.alerts, 'alerte', 'alertes')}</Badge>
                      </span>
                    )}
                  </td>
                  {([c.current, c.ordered, c.invoiced, c.remaining] as const).map((value, i) => (
                    <td key={i} className="finance-num">
                      <Money value={value} currency={currency} />
                    </td>
                  ))}
                  <td>
                    {c.end ? formatDateFr(c.end) : <span className="muted">—</span>}
                    {c.open && c.noticeDeadline && <small className="suppliers-under">Préavis le {formatDateFr(c.noticeDeadline)}</small>}
                  </td>
                </tr>
              ))}
              {shown.length > limit && (
                <tr>
                  <td colSpan={8}>
                    <MoreButton what="marchés" rest={shown.length - limit} onMore={() => setLimit(limit + SLICE)} />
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
