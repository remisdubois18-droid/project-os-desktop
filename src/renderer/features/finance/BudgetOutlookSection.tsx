/**
 * BAO-8 — prévision du budget dans l'onglet « Budget » (UC-18) : atterrissage, reste à engager, reste à payer, écart à
 * l'atterrissage, alertes de prévision (section distincte des alertes existantes), tableau et graphique par année,
 * tableau par nature. Tout vient de `summary.outlook`, calculé par le serveur : aucun calcul ici.
 * L'atterrissage n'a pas de couleur de graphique propre : il est montré en chiffres et en tableau (fiche BAO-8).
 */
import type {
  BudgetOutlookGroup,
  BudgetSummary,
} from '../../../core/contracts/api/finance';
import { formatAmount } from '../../../core/finance/format';
import { Chart } from '../../components/chart/Chart';
import type { ChartModel } from '../../components/chart/model';

export function OutlookAmount({
  value,
  currency,
}: {
  value: number | null | undefined;
  currency: string;
}) {
  if (value === null || value === undefined)
    return <span className="muted">—</span>;
  return (
    <span className={value < 0 ? 'finance-negative' : undefined}>
      {formatAmount(value)} {currency}
    </span>
  );
}

/** Graphique par année : prévu, engagé, réalisé des lignes non annulées, une catégorie par année (« Sans année » en dernier). */
export function budgetYearChartModel(summary: BudgetSummary): ChartModel {
  const groups = summary.outlook?.byYear ?? [];
  const measures = summary.measures.filter((m) => m.available);
  return {
    title: 'Budget par année',
    categoryHeader: 'Année',
    categoryNoun: ['année', 'années'],
    categories: groups.map((g) => g.label),
    series: measures.map((m) => ({
      key: m.key,
      label: m.label,
      tone: m.key,
      values: groups.map((g) => g.totals[m.key]),
    })),
    unit: { kind: 'amount', currency: summary.currency },
  };
}

/**
 * Colonnes de prévision montrées, choisies une seule fois pour les tableaux par année et par nature (`key`) et pour les
 * lignes (`lineKey`) : un reste ou un écart qu'aucun type ne mesure (`null` au projet) est caché.
 */
export function outlookColumns(summary: BudgetSummary) {
  const t = summary.outlook?.totals;
  if (!t) return [];
  return [
    { key: 'forecast' as const, lineKey: 'forecast' as const, label: 'Atterrissage', shown: true },
    { key: 'toCommit' as const, lineKey: 'toCommit' as const, label: 'Reste à engager', shown: t.toCommit !== null },
    { key: 'toPay' as const, lineKey: 'toPay' as const, label: 'Reste à payer', shown: t.toPay !== null },
    { key: 'variance' as const, lineKey: 'forecastVariance' as const, label: 'Écart à l’atterrissage', shown: t.variance !== null },
  ].filter((c) => c.shown);
}

/** La colonne « Année » des lignes n'a de sens que si une ligne porte une date. */
export function hasLineDates(summary: BudgetSummary): boolean {
  return !!summary.outlook && summary.lines.some((l) => l.date !== null && l.date !== undefined);
}

function OutlookGroupTable({
  title,
  header,
  groups,
  summary,
  testId,
  note,
}: {
  title: string;
  header: string;
  groups: BudgetOutlookGroup[];
  summary: BudgetSummary;
  testId: string;
  note?: string | undefined;
}) {
  const measures = summary.measures.filter((m) => m.available);
  const cols = outlookColumns(summary);
  return (
    <section
      className="finance-block"
      aria-labelledby={`finance-${testId}-title`}
      data-finance={testId}
    >
      <h2 id={`finance-${testId}-title`}>{title}</h2>
      {groups.length === 0 ? (
        <p className="muted small">Aucune ligne.</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">{header}</th>
                <th scope="col">Lignes</th>
                {measures.map((m) => (
                  <th scope="col" key={m.key} className="finance-num">
                    {m.label}
                  </th>
                ))}
                {cols.map((c) => (
                  <th scope="col" key={c.key} className="finance-num">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <tr key={g.key}>
                  <th scope="row">{g.label}</th>
                  <td>{g.count}</td>
                  {measures.map((m) => (
                    <td key={m.key} className="finance-num">
                      <OutlookAmount
                        value={g.totals[m.key]}
                        currency={summary.currency}
                      />
                    </td>
                  ))}
                  {cols.map((c) => (
                    <td key={c.key} className="finance-num">
                      <OutlookAmount
                        value={g[c.key]}
                        currency={summary.currency}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {note && <p className="small muted finance-how">{note}</p>}
    </section>
  );
}

/** Section « Prévision » : chiffres, règle de calcul écrite et alertes de prévision. */
export function BudgetOutlookSection({ summary }: { summary: BudgetSummary }) {
  const o = summary.outlook;
  if (!o) return null;
  const explanation = (key: string) =>
    o.explanations.find((e) => e.key === key);
  const kpis = [
    { key: 'forecast', value: o.totals.forecast },
    { key: 'to_commit', value: o.totals.toCommit },
    { key: 'to_pay', value: o.totals.toPay },
    { key: 'forecast_variance', value: o.totals.variance },
  ].filter((k) => k.value !== null);
  return (
    <section
      className="finance-block"
      aria-labelledby="finance-outlook-title"
      data-finance="prevision"
    >
      <h2 id="finance-outlook-title">Prévision</h2>
      <div className="finance">
        <p className="small muted finance-how">
          Règles proposées en attendant la décision du propriétaire :
          atterrissage = plus grand montant renseigné de la ligne ; « reste à
          faire » lu comme reste à engager ; chaque ligne compte pour l’année de
          sa date.
        </p>
        <div className="finance-kpis">
          {kpis.map((k) => (
            <section
              key={k.key}
              className="finance-kpi"
              aria-labelledby={`finance-outlook-kpi-${k.key}`}
              data-finance={`prevision-${k.key}`}
            >
              <h3 id={`finance-outlook-kpi-${k.key}`}>
                {explanation(k.key)?.label}
              </h3>
              <p className="finance-kpi-value">
                <OutlookAmount value={k.value} currency={summary.currency} />
              </p>
              <p className="small muted finance-how">
                {explanation(k.key)?.text}
              </p>
            </section>
          ))}
        </div>
        <div data-finance="prevision-alertes">
          <h3>Alertes de prévision ({o.alerts.length})</h3>
          {o.alerts.length === 0 ? (
            <p className="muted small">
              L’atterrissage ne dépasse ni le prévu ni l’enveloppe.
            </p>
          ) : (
            <ul className="finance-alerts">
              {o.alerts.map((a, k) => (
                <li key={k} className={`finance-alert-${a.level}`}>
                  <span className={`finance-flag finance-flag-${a.level}`}>
                    Prévision
                  </span>{' '}
                  {a.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

/** Graphique et tableau par année. */
export function BudgetOutlookYears({ summary }: { summary: BudgetSummary }) {
  const o = summary.outlook;
  if (!o) return null;
  const model = budgetYearChartModel(summary);
  return (
    <>
      {model.series.length > 0 && model.categories.length > 0 && (
        <section
          className="finance-block"
          aria-labelledby="finance-year-chart-title"
        >
          <h2 id="finance-year-chart-title">{model.title}</h2>
          <Chart
            model={model}
            name="budget-annee"
            height={Math.max(
              240,
              Math.min(360, 160 + model.categories.length * 24),
            )}
          />
        </section>
      )}
      <OutlookGroupTable
        title="Par année"
        header="Année"
        groups={o.byYear}
        summary={summary}
        testId="par-annee"
        note={o.explanations.find((e) => e.key === 'by_year')?.text}
      />
    </>
  );
}

/** Tableau par nature (seulement si la méthode désigne un champ de nature). */
export function BudgetOutlookNatures({ summary }: { summary: BudgetSummary }) {
  const o = summary.outlook;
  if (!o || !o.natureConfigured) return null;
  return (
    <OutlookGroupTable
      title="Par nature"
      header="Nature"
      groups={o.byNature}
      summary={summary}
      testId="par-nature"
      note={o.explanations.find((e) => e.key === 'by_nature')?.text}
    />
  );
}
