/**
 * Vue « Budget par année » du Portefeuille (D-1535, D-1536 ; UC-21, UC-18) : ce que tous les projets prévoient, commandent, paient et reçoivent,
 * année par année. Une année se déplie pour montrer ses projets ; un projet ouvre son budget. Rien ne se change ici.
 */
import { Fragment, useState } from 'react';
import type { BudgetYearAmounts, PortfolioBudgetYears } from '../../../../core/contracts/api/portfolio-budget';
import { formatMoney } from '../../../../core/finance/format';
import { BUDGET_YEAR_LABELS, BUDGET_YEAR_RULES, budgetYearCurrencies, budgetYearTable, type BudgetYearTable } from '../../../../core/portfolio/budget-years';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { Chart } from '../../../components/chart/Chart';
import type { ChartModel } from '../../../components/chart/model';
import { Sign } from '../../../components/icons';
import { HowComputed } from '../../../components/MoreHelp';
import { PageExport } from '../../../components/page-actions';
import { ScreenExportButton } from '../../../components/print/ScreenExportDialog';
import { ErrorBanner, Spinner } from '../../../components/ui';
import { UncountedNotice } from '../../../components/UncountedNotice';
import { useNavigation } from '../../../shell/navigation';
import { ProjectName } from '../shared';
import './budget-years.css';

const SPENT = ['planned', 'committed', 'actual'] as const;

export function budgetYearsChart(t: BudgetYearTable): ChartModel {
  return {
    title: 'Budget de tous les projets par année',
    categoryHeader: 'Année',
    categoryNoun: ['année', 'années'],
    categories: t.groups.map((g) => g.label),
    series: SPENT.filter((m) => t.measures.includes(m)).map((m) => ({ key: m, label: BUDGET_YEAR_LABELS[m], tone: m, values: t.groups.map((g) => g.amounts[m]) })),
    unit: { kind: 'amount', currency: t.currency },
  };
}

export function BudgetYearsPanel({ today, includeClosed }: { today: string; includeClosed: boolean }) {
  const { navigate } = useNavigation();
  const q = useQuery<PortfolioBudgetYears>(() => call('portfolio.budgetYears', { today, includeClosed }), [today, includeClosed]);
  const [programId, setProgramId] = useState('');
  const [wanted, setWanted] = useState('');
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  if (!q.data) return q.error ? <ErrorBanner error={q.error} /> : <Spinner />;
  const { projects, unreadable } = q.data;
  const programs = [...new Map(projects.flatMap((p) => (p.program ? [[p.program.id, p.program.name] as const] : [])))].sort((a, b) => a[1].localeCompare(b[1], 'fr'));
  // Un programme qui n'a plus de projet montré ne filtre plus rien.
  const program = programs.some(([id]) => id === programId) ? programId : '';
  const mine = program ? projects.filter((p) => p.program?.id === program) : projects;
  const shown = new Set(mine.map((p) => p.projectId));
  const currencies = budgetYearCurrencies(mine);
  const currency = currencies.includes(wanted) ? wanted : currencies[0];
  const t = currency === undefined ? null : budgetYearTable(mine, currency);
  const toggle = (key: string) => setOpen((now) => new Set(now.has(key) ? [...now].filter((k) => k !== key) : [...now, key]));
  const cells = (a: BudgetYearAmounts) =>
    t!.measures.map((m) => (
      <td key={m} className={a[m] !== null && a[m] < 0 ? 'budget-years-num is-negative' : 'budget-years-num'}>
        {a[m] === null ? <span className="muted">—</span> : `${formatMoney(a[m])} ${currency}`}
      </td>
    ));
  return (
    <div className="budget-years">
      <UncountedNotice counts={unreadable?.filter((u) => shown.has(u.projectId))} />
      <ErrorBanner error={q.error} />
      {(programs.length > 0 || currencies.length > 1) && (
        <div className="budget-years-choices" data-print-hide="">
          {programs.length > 0 && (
            <select aria-label="Programme" value={program} onChange={(e) => setProgramId(e.target.value)}>
              <option value="">Tous les programmes</option>
              {programs.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          )}
          {currencies.length > 1 && (
            <select aria-label="Devise" value={currency} onChange={(e) => setWanted(e.target.value)}>
              {currencies.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          )}
        </div>
      )}
      {!t ? (
        <p className="muted">Aucun montant pour l’instant. Ajoutez des lignes dans le budget d’un projet : elles s’additionnent ici, année par année.</p>
      ) : (
        <>
          <PageExport>
            <ScreenExportButton
              testId="budget-par-annee"
              title="Exporter le budget par année"
              intro="Le tableau par année, puis le détail de chaque projet."
              fileStem={`Budget par année ${today}`}
              formatDetails={{ xlsx: 'classeur d’une feuille, montants à calculer' }}
              onExport={(format, target) => call('documents.exportSheet', { sheet: { kind: 'budget-years', includeClosed, ...(program ? { programId: program } : {}) }, today, format, targetPath: target.path, overwrite: target.replaceConfirmed })}
            />
          </PageExport>
          <div className="table-wrap">
            <table className="table" aria-label="Budget de tous les projets par année">
              <thead>
                <tr>
                  <th scope="col">Année</th>
                  {t.measures.map((m) => (
                    <th key={m} scope="col" className="budget-years-num">
                      {BUDGET_YEAR_LABELS[m]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {t.groups.map((g) => (
                  <Fragment key={g.key}>
                    <tr data-annee={g.label}>
                      <th scope="row">
                        <button type="button" className="link-button" aria-expanded={open.has(g.key)} onClick={() => toggle(g.key)}>
                          <span aria-hidden="true" className="budget-years-mark">
                            <Sign kind={open.has(g.key) ? 'open' : 'closed'} />
                          </span>
                          {g.label}
                        </button>
                      </th>
                      {cells(g.amounts)}
                    </tr>
                    {open.has(g.key) &&
                      g.lines.map(({ project: p, amounts }) => (
                        <tr key={p.projectId} className="budget-years-project" data-projet={p.name}>
                          <th scope="row">
                            <button type="button" className="link-button" onClick={() => navigate({ kind: 'project', projectId: p.projectId, tab: 'tab:finance' })}>
                              <ProjectName code={p.code} name={p.name} />
                            </button>
                          </th>
                          {cells(amounts)}
                        </tr>
                      ))}
                  </Fragment>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">Ensemble</th>
                  {cells(t.totals)}
                </tr>
              </tfoot>
            </table>
          </div>
          {[...t.notes, ...(t.elsewhere ? [t.elsewhere] : [])].map((n) => (
            <p key={n} className="muted small">
              {n}
            </p>
          ))}
          <HowComputed>
            {BUDGET_YEAR_RULES.map((r) => (
              <span key={r} className="budget-years-rule">
                {r}
              </span>
            ))}
          </HowComputed>
          {t.groups.length > 1 && <Chart name="budget-par-annee" height={260} model={budgetYearsChart(t)} />}
        </>
      )}
    </div>
  );
}
