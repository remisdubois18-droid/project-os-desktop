/** Essais côte à côte (D-576) : les résultats d'abord, puis qui est retenu dans chacun. Une ligne où les essais diffèrent est marquée. */
import type { PortfolioSelection, SelectionCandidate } from '../../../../core/contracts/api/portfolio-selection';
import { formatAmount, formatMoney } from '../../../../core/finance/format';
import { lacking, scoreShare, selectionKey, solveSelection, uncountedProjects } from '../../../../core/portfolio/selection';
import { Sign } from '../../../components/icons';
import { percentText, withUnit } from '../../../../core/domain/spacing';

export function CompareSelections({ selections, candidates, isShared }: { selections: readonly PortfolioSelection[]; candidates: readonly SelectionCandidate[]; isShared: boolean }) {
  const results = selections.map((s) => {
    const outcome = solveSelection(s, candidates);
    return { s, outcome, kept: new Set(outcome.rows.filter((r) => r.kept).map(selectionKey)) };
  });
  const measures: { label: string; cell: (r: (typeof results)[number]) => string }[] = [
    { label: 'Budget', cell: ({ s }) => (s.budget === null ? 'Sans limite' : withUnit(formatMoney(s.budget), s.currency)) },
    { label: 'Coût retenu', cell: ({ s, outcome: o }) => `${withUnit(formatMoney(o.cost), s.currency)}${lacking(o.keptWithoutCost, 'coût')}${o.overBudget ? ' (dépassé)' : ''}` },
    { label: 'Jours', cell: ({ s, outcome: o }) => `${formatAmount(o.loadDays)} j${s.loadDays === null ? '' : lacking(o.keptWithoutLoad, 'charge')}${s.loadDays === null ? '' : ` sur ${formatAmount(s.loadDays)}`}${o.overLoad ? ' (dépassé)' : ''}` },
    { label: 'Retenus', cell: ({ outcome: o }) => `${o.kept} sur ${o.rows.length}` },
    {
      label: 'Part du score total',
      cell: ({ outcome }) => {
        const share = scoreShare(outcome);
        return share === null ? '—' : percentText(share * 100);
      },
    },
    ...(isShared && selections.some((s) => uncountedProjects(s.entries, candidates) > 0)
      ? [{ label: 'Projets non comptés (clos, ou absents d’ici)', cell: ({ s }: (typeof results)[number]) => String(uncountedProjects(s.entries, candidates)) }]
      : []),
  ];
  const lines = candidates
    .map((c) => ({ c, on: results.map((r) => r.kept.has(selectionKey(c))) }))
    .map((l) => ({ ...l, differs: l.on.some((x) => x !== l.on[0]) }))
    // Ce qui change d'un essai à l'autre vient en premier : c'est ce que l'on cherche.
    .sort((a, b) => Number(b.differs) - Number(a.differs) || (b.c.score ?? -1) - (a.c.score ?? -1) || a.c.name.localeCompare(b.c.name, 'fr'));
  return (
    <div className="table-wrap">
      <table className="table selection-compare" aria-label="Comparaison des essais">
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">Mesure, projet ou demande</span>
            </th>
            {selections.map((s) => (
              <th key={s.id} scope="col">
                {s.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {measures.map((m) => (
            <tr key={m.label}>
              <th scope="row">{m.label}</th>
              {results.map((r) => (
                <td key={r.s.id}>{m.cell(r)}</td>
              ))}
            </tr>
          ))}
        </tbody>
        <tbody>
          {lines.map(({ c, on, differs }) => (
            <tr key={selectionKey(c)} className={differs ? 'is-different' : undefined} data-comparaison={c.name}>
              <th scope="row">
                {c.name}
                {differs && <span className="demand-tag">change selon l’essai</span>}
              </th>
              {on.map((kept, i) => (
                <td key={selections[i]!.id}>
                  {kept ? (
                    <span className="selection-kept">
                      <Sign kind="yes" /> Retenu
                    </span>
                  ) : (
                    <span className="muted">Non</span>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
