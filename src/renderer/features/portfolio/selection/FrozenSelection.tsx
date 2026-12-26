/** Essai de choix gardé avec un arbitrage (D-576) : ses limites et ses lignes, telles qu'elles étaient à la décision. */
import type { ArbitrationSelection } from '../../../../core/contracts/api/portfolio-demand';
import { formatAmount, formatMoney } from '../../../../core/finance/format';
import { displayOrder, SELECTION_REASON_LABELS } from '../../../../core/portfolio/selection';
import { plural } from '../../../components/text';
import { percentText, withUnit } from '../../../../core/domain/spacing';

export function FrozenSelection({ selection: s }: { selection: ArbitrationSelection }) {
  const o = s.outcome;
  return (
    <div data-arbitrage-essai="">
      <p>
        Essai joint : « {s.name} » — {plural(o.kept, 'élément retenu', 'éléments retenus')} sur {o.rows.length}, {withUnit(formatMoney(o.cost), s.currency)}
        {s.budget !== null && ` pour un budget de ${withUnit(formatMoney(s.budget), s.currency)}`}
        {s.loadDays !== null && `, ${formatAmount(o.loadDays)} j sur ${formatAmount(s.loadDays)}`}.
      </p>
      {o.overBudget && <p>Le budget était dépassé.</p>}
      {o.overLoad && <p>Les jours disponibles étaient dépassés.</p>}
      {o.keptWithoutCost > 0 && <p>{plural(o.keptWithoutCost, 'élément retenu sans coût', 'éléments retenus sans coût')} : le total est un minimum.</p>}
      {s.loadDays !== null && o.keptWithoutLoad > 0 && <p>{plural(o.keptWithoutLoad, 'élément retenu sans charge', 'éléments retenus sans charge')} : les jours sont un minimum.</p>}
      {!o.exact && <p>Toutes les combinaisons n’avaient pas été examinées.</p>}
      <div className="table-wrap">
        <table className="table" aria-label={`Essai « ${s.name} »`}>
          <thead>
            <tr>
              <th scope="col">Retenu</th>
              <th scope="col">Nom</th>
              <th scope="col">Score</th>
              <th scope="col">Coût</th>
              <th scope="col">Raison</th>
            </tr>
          </thead>
          <tbody>
            {displayOrder(o.rows).map((r) => (
              <tr key={`${r.kind}:${r.id}`}>
                <td>{r.kept ? 'Oui' : 'Non'}</td>
                <th scope="row">{r.name}</th>
                <td>{r.score === null ? '—' : percentText(r.score)}</td>
                <td className="portfolio-num">{r.cost !== null ? `${withUnit(formatMoney(r.cost), s.currency)}${r.costFrom ? ` (d’après ${r.costFrom})` : ''}` : r.foreign ? withUnit(formatMoney(r.foreign.cost), r.foreign.currency) : '—'}</td>
                <td>{SELECTION_REASON_LABELS[r.reason]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
