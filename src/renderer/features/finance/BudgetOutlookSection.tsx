/**
 * BAO-8 — prévision du budget dans l'onglet « Budget » (UC-18) : coût final estimé, reste à commander, reste à payer,
 * écart au coût final estimé, alertes de prévision (section distincte des alertes existantes), tableau et graphique par
 * année, tableau par nature. Tout vient de `summary.outlook`, calculé par le serveur : aucun calcul ici.
 * Le coût final estimé n'a pas de couleur de graphique propre : il est montré en chiffres et en tableau (fiche BAO-8).
 */
import { HowComputed } from '../../components/MoreHelp';
import type {
  BudgetOutlookGroup,
  BudgetSummary,
} from '../../../core/contracts/api/finance';
import { BUDGET_NOT_TRACKED, outlookColumns } from '../../../core/finance/budget-export';
import { elsewhereText } from '../../../core/finance/budget-outlook';
import { formatMoney } from '../../../core/finance/format';
import { remainder, slackBetween } from '../../../core/vat';
import { Chart } from '../../components/chart/Chart';
import type { ChartModel } from '../../components/chart/model';

export function OutlookAmount({
  value,
  currency,
  reason,
}: {
  value: number | null | undefined;
  currency: string;
  /** Raison d'une valeur absente (ex. « Non suivi par la méthode »), lue au survol et par un lecteur d'écran. */
  reason?: string | undefined;
}) {
  if (value === null || value === undefined)
    return reason ? (
      <span className="muted" title={reason} aria-label={`— (${reason})`}>
        —
      </span>
    ) : (
      <span className="muted">—</span>
    );
  return (
    <span className={value < 0 ? 'finance-negative' : undefined}>
      {`${formatMoney(value)}\u00a0${currency}`}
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
 * Audit du 21/12/2026 (NOV-12) : phrase de tête du budget, en mots — enveloppe, montants suivis (commandé, payé…) et reste
 * disponible. Pure (essais). Le reste disponible est l'enveloppe moins, pour chaque ligne comptée, le plus grand de son commandé
 * (moins les avoirs, D-1215) et de son payé (un paiement sans commande compte aussi) : une soustraction d'affichage, les montants venant du serveur. Sans
 * commandé ni payé suivis par la méthode, pas de « Reste disponible » (rien d'engagé ne se lit). Sans enveloppe déclarée par la
 * méthode : les montants seuls ; enveloppe déclarée mais vide : `envelopeMissing` (l'écran propose de la saisir).
 */
export interface BudgetHeadline {
  parts: { key: string; label: string; value: number }[];
  envelopeLabel: string | null;
  envelopeMissing: boolean;
}
export function budgetHeadline(summary: BudgetSummary): BudgetHeadline {
  const tracked = summary.measures.filter((m) => m.available);
  const amounts = tracked.map((m) => ({ key: m.key, label: m.label, value: summary.totals[m.key] }));
  const env = summary.envelope;
  if (!env || env.value === null) return { parts: amounts, envelopeLabel: env?.label ?? null, envelopeMissing: !!env };
  const spentKeys = tracked.map((m) => m.key).filter((k): k is 'committed' | 'actual' => k === 'committed' || k === 'actual');
  const engaged = summary.lines.filter((l) => !l.excluded).reduce((n, l) => n + Math.max(0, ...spentKeys.map((k) => (l[k] ?? 0) - (k === 'committed' ? (l.credited ?? 0) : 0))), 0);
  const slack = Math.max(0, ...spentKeys.map((k) => slackBetween(summary.converted, k, 'envelope')));
  const remaining = spentKeys.length > 0 ? [{ key: 'remaining', label: 'Reste disponible', value: remainder(Math.round((env.value - engaged) * 100) / 100, slack) }] : [];
  return { parts: [{ key: 'envelope', label: env.label, value: env.value }, ...amounts, ...remaining], envelopeLabel: env.label, envelopeMissing: false };
}

/** Part de l'enveloppe déjà commandée ou payée, en pour cent entiers ; `null` sans enveloppe ou sans montant engagé suivi. */
export function budgetUsedPercent(h: BudgetHeadline): number | null {
  const envelope = h.parts.find((p) => p.key === 'envelope')?.value;
  const remaining = h.parts.find((p) => p.key === 'remaining')?.value;
  return envelope && envelope > 0 && remaining !== undefined ? Math.round(((envelope - remaining) / envelope) * 100) : null;
}

/**
 * Résumé de tête (NOV-12, dessiné par D-517 en chiffres et en barre) : « Enveloppe 30 000 € · Prévu 24 000 € · Commandé 0 € ·
 * Payé 0 € · Reste disponible 30 000 € », puis la part de l'enveloppe déjà commandée ou payée.
 * `where` : où se saisit l'enveloppe (« Fiche projet › Cadrage »), dit dans le lien.
 */
export function BudgetHeadlineLine({ summary, onEnterEnvelope, where = 'Fiche projet' }: { summary: BudgetSummary; onEnterEnvelope?: (() => void) | undefined; where?: string }) {
  const h = budgetHeadline(summary);
  const used = budgetUsedPercent(h);
  return (
    <div className="finance-headline" data-finance="resume">
      {h.parts.map((p, i) => (
        <span key={p.key} data-finance-resume={p.key}>
          {i > 0 && <span className="sr-only"> · </span>}
          <span className="finance-figure-label">{p.label}</span> <strong><OutlookAmount value={p.value} currency={summary.currency} /></strong>
        </span>
      ))}
      {h.envelopeMissing && (
        <span className="small muted" data-finance-resume="envelope-missing">
          « {h.envelopeLabel} » est vide.{' '}
          {onEnterEnvelope && (
            <button type="button" className="link-button" onClick={onEnterEnvelope}>
              Le saisir ({where})
            </button>
          )}
        </span>
      )}
      {used !== null && (
        <div className={used > 100 ? 'finance-gauge is-over' : 'finance-gauge'} data-finance-resume="used">
          <span className="finance-gauge-track" aria-hidden="true">
            <span style={{ width: `${Math.min(100, Math.max(0, used))}%` }} />
          </span>
          <span className="small">{used} % de l’enveloppe commandés ou payés</span>
        </div>
      )}
    </div>
  );
}

// Règle unique des colonnes de prévision, partagée avec l'export du budget (`core/finance/budget-export.ts`).
export { BUDGET_NOT_TRACKED, budgetAlertLabel, estimateSourceLabel, hasLineDates, lineMeasures, outlookColumns, paidOverrunLabel } from '../../../core/finance/budget-export';

/** D'où vient un payé plus grand que le coût final de son année (D-1412). */
const Elsewhere = ({ text }: { text: string | null }) => (text === null ? null : <div className="small muted finance-elsewhere">{text}</div>);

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
          <table aria-label={title} className="table">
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
                      {g.elsewhere && <Elsewhere text={elsewhereText(g, m.key, (n) => `${formatMoney(n)} ${summary.currency}`)} />}
                    </td>
                  ))}
                  {cols.map((c) => (
                    <td key={c.key} className="finance-num">
                      <OutlookAmount
                        value={g[c.key]}
                        currency={summary.currency}
                        reason={summary.outlook?.totals[c.key] === null ? BUDGET_NOT_TRACKED : undefined}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {note && <HowComputed>{note}</HowComputed>}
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
  ].filter((k) => k.value !== null || k.key !== 'forecast_variance');
  return (
    <section
      className="finance-block"
      aria-labelledby="finance-outlook-title"
      data-finance="prevision"
    >
      <h2 id="finance-outlook-title">Prévision</h2>
      <div className="finance">
        <HowComputed>
          Coût final estimé d’une ligne : la valeur saisie, sinon le montant
          commandé, sinon le montant du devis, sinon le montant prévu, et jamais
          moins que le montant payé. Le reste à faire est le reste à commander.
          Chaque ligne compte pour l’année de son paiement prévu, sinon de sa
          date.
        </HowComputed>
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
                <OutlookAmount
                  value={k.value}
                  currency={summary.currency}
                  reason={k.value === null ? BUDGET_NOT_TRACKED : undefined}
                />
              </p>
              <HowComputed>{explanation(k.key)?.text}</HowComputed>
            </section>
          ))}
        </div>
        <div data-finance="prevision-alertes">
          <h3>Alertes de prévision ({o.alerts.length})</h3>
          {o.alerts.length === 0 ? (
            <p className="muted small">
              Le coût final estimé ne dépasse ni le prévu ni l’enveloppe.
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
      {/* NOV-12 : pas de graphique d'une seule barre « Sans année » (aucune ligne datée) ; le tableau par année reste. */}
      {model.series.length > 0 && model.categories.length > 0 && !(o.byYear.length === 1 && o.byYear[0]!.label === 'Sans année') && (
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
