/**
 * Coût probable des risques, réserve conseillée et évolution (D-570, UC-17). Les chiffres de tête disent l'essentiel ; le détail par
 * risque et l'évolution sont repliés. Calculs : `computeExposure` (noyau) et `risks.trend` (historique du projet).
 */
import type { SortColumns } from '../../../core/domain/table-sort';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { basisCurrency, newAmount, vatOf } from '../../../core/vat';
import { useState } from 'react';
import type { RiskRegister, RiskTrendPoint } from '../../../core/contracts/api/risks';
import type { ChangeNotice } from '../../../core/contracts/entities';
import { resolveFinanceConfig } from '../../../core/finance/config';
import { formatMoney } from '../../../core/finance/format';
import type { RiskReviews } from '../../../core/raid/review';
import type { CostSpread, RiskExposure } from '../../../core/risks';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Chart } from '../../components/chart/Chart';
import type { ChartModel } from '../../components/chart/model';
import { formatDate } from '../../components/dates';
import { KeyFigures, type KeyFigure } from '../../components/KeyFigures';
import { HowComputed } from '../../components/MoreHelp';
import { plural } from '../../components/text';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';

/** Réserve déjà prévue au budget ; `null` : la méthode ne la suit pas ou elle n'est pas encore lue. */
export function useBudgetReserve(ctx: ProjectContext, wanted: boolean) {
  const budget = resolveFinanceConfig(ctx.method.definition).config?.budget;
  const followed = wanted && (budget?.reserveCategories?.length ?? 0) > 0;
  const q = useQuery(
    async () => (followed ? ((await call('finance.budget', { projectId: ctx.project.id })).reserve ?? { planned: 0, remaining: 0 }) : null),
    [ctx.project.id, followed],
    (n: ChangeNotice[]) => n.some((x) => x.projectId === ctx.project.id),
  );
  // TVA gérée (D-1154) : le coût d'un risque vaut ce que vaut un montant sans précision ; la réserve du budget se lit dans la même base.
  const vat = vatOf(ctx.project.fields);
  const currency = budget?.currency ?? '€';
  const kept = q.failed ? null : (q.data ?? null);
  return { currency: vat ? basisCurrency(currency, vat.entered) : currency, reserve: kept && { planned: newAmount(vat, kept.planned), remaining: newAmount(vat, kept.remaining) } };
}

type BudgetReserveState = ReturnType<typeof useBudgetReserve>;

/** Chiffres de tête de la section « Risques » : cinq au plus, rien de vide. */
export function riskFigures(p: { register: RiskRegister; exposure: RiskExposure; reviews: RiskReviews | null; budget: BudgetReserveState }): KeyFigure[] {
  const open = p.register.rows.filter((r) => r.category !== 'done' && r.category !== 'cancelled');
  if (open.length === 0) return [];
  const money = (n: number) => `${formatMoney(n)}\u00a0${p.budget.currency}`;
  const top = p.register.legend.at(-1);
  const high = top ? open.filter((r) => r.level?.key === top.key).length : 0;
  const gains = open.filter((r) => r.opportunity).length;
  const out: KeyFigure[] = [{ key: 'open', label: 'Risques ouverts', value: open.length - gains, ...(gains ? { note: `et ${plural(gains, 'opportunité', 'opportunités')}` } : {}) }];
  if (top && high > 0) out.push({ key: 'top', label: `Niveau « ${top.label} »`, value: high, tone: 'danger' });
  if (p.reviews && p.reviews.counts.late > 0) out.push({ key: 'reviews', label: 'Revues en retard', value: p.reviews.counts.late, tone: 'warning' });
  if (p.exposure.lines.length > 0) {
    out.push({
      key: 'expected',
      label: 'Coût probable', value: money(p.exposure.after.expected), ...(p.exposure.before.expected !== p.exposure.after.expected ? { note: `${money(p.exposure.before.expected)} sans traitement` } : {}) });
    const kept = p.budget.reserve?.remaining;
    const short = kept !== undefined && kept < p.exposure.reserve;
    out.push({
      key: 'reserve',
      label: 'Réserve conseillée',
      value: money(p.exposure.reserve),
      ...(kept !== undefined ? { note: short ? `Il manque ${money(p.exposure.reserve - kept)} au budget` : `${money(kept)} au budget` } : {}),
      ...(short ? { tone: 'warning' as const } : {}),
    });
  }
  return out;
}

const SPREAD: readonly [keyof CostSpread, string][] = [
  ['expected', 'Coût probable (moyenne)'],
  ['p50', 'Pas dépassé une fois sur deux'],
  ['p80', 'Pas dépassé 8 fois sur 10'],
  ['p90', 'Pas dépassé 9 fois sur 10'],
  ['worst', 'Si toutes les menaces arrivent'],
];

/** Ce que compare chaque titre (D-1544), sur le montant écrit : une opportunité compte en moins. */
const SORTS: SortColumns<RiskExposure['lines'][number]> = {
  ref: { value: (l) => l.ref },
  title: { value: (l) => l.title },
  percent: { value: (l) => l.percent, first: -1 },
  cost: { value: (l) => (l.opportunity ? -l.cost : l.cost), first: -1 },
  expected: { value: (l) => l.expected, first: -1 },
  after: { value: (l) => (l.treated ? l.expectedAfter : null), first: -1 },
  gain: { value: (l) => l.treatmentGain, first: -1 },
};

/** Détail replié : répartition du coût, puis une ligne par risque chiffré. */
export function RiskExposureDetails({ ctx, exposure, budget, writable }: { ctx: ProjectContext; exposure: RiskExposure; budget: BudgetReserveState; writable: boolean }) {
  const sort = useTableSort(`risk-costs ${ctx.project.id}`, exposure.lines, SORTS);
  if (!exposure.configured || exposure.lines.length + exposure.missing.length === 0) return null;
  const money = (n: number) => `${formatMoney(n)}\u00a0${budget.currency}`;
  const cfg = resolveFinanceConfig(ctx.method.definition).config?.budget;
  const reserveKey = cfg?.reserveCategories?.[0];
  const lineType = cfg?.types.find((t) => t.plannedField && t.categoryField);
  // Aucune ligne de réserve au budget : elle se crée d'ici, montant conseillé proposé, à relire avant d'enregistrer.
  const create =
    writable && reserveKey && lineType && budget.reserve?.planned === 0 && exposure.reserve > 0
      ? () => ctx.createItem(lineType.typeKey, { title: 'Réserve pour imprévus', fields: { [lineType.categoryField!]: reserveKey, [lineType.plannedField!]: exposure.reserve } })
      : null;
  return (
    <details className="risks-explain" data-risks="cout">
      <summary>
        Coût probable et réserve conseillée
        {exposure.missing.length > 0 && <span className="muted"> · {plural(exposure.missing.length, 'risque à chiffrer', 'risques à chiffrer')}</span>}
      </summary>
      {exposure.lines.length > 0 && (
        <>
          <div className="table-wrap risks-spread">
            <table className="table" aria-label="Coût total des risques">
              <thead>
                <tr>
                  <th scope="col">Coût total des risques</th>
                  <th scope="col" className="finance-num">Sans traitement</th>
                  <th scope="col" className="finance-num">Après traitement</th>
                </tr>
              </thead>
              <tbody>
                {SPREAD.map(([key, label]) => (
                  <tr key={key} data-spread={key}>
                    <th scope="row">{label}</th>
                    <td className="finance-num">{money(exposure.before[key])}</td>
                    <td className="finance-num">{money(exposure.after[key])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {exposure.expectedDelay !== null && <p className="small">Retard probable, tous risques réunis et sans traitement : {plural(exposure.expectedDelay, 'jour', 'jours')}.</p>}
          {create && (
            <p>
              <Button size="sm" onClick={create}>
                Ajouter cette réserve au budget
              </Button>
            </p>
          )}
          <div className="table-wrap">
            <table className="table" aria-label="Coût probable par risque">
              <thead>
                <tr>
                  <SortTh by={sort} id="ref">Réf.</SortTh>
                  <SortTh by={sort} id="title">Risque</SortTh>
                  <SortTh by={sort} id="percent" className="finance-num">Chance</SortTh>
                  <SortTh by={sort} id="cost" className="finance-num">Coût s’il arrive</SortTh>
                  <SortTh by={sort} id="expected" className="finance-num">Coût probable</SortTh>
                  <SortTh by={sort} id="after" className="finance-num">Après traitement</SortTh>
                  <SortTh by={sort} id="gain" className="finance-num">Gain du traitement</SortTh>
                </tr>
              </thead>
              <tbody>
                {sort.rows.map((l) => (
                  <tr key={l.id} data-item-ref={l.ref}>
                    <td className="ref">
                      <button type="button" className="link-button" aria-label={`${l.ref} ${l.title} — ouvrir la fiche`} onClick={() => ctx.openItem(l.id)}>
                        {l.ref}
                      </button>
                    </td>
                    <td>
                      {l.title}
                      {l.opportunity && <span className="muted small"> (opportunité)</span>}
                    </td>
                    <td className="finance-num">{l.percent} %</td>
                    <td className="finance-num">{money(l.opportunity ? -l.cost : l.cost)}</td>
                    <td className="finance-num">{money(l.expected)}</td>
                    <td className="finance-num">{l.treated ? money(l.expectedAfter) : <span className="muted">—</span>}</td>
                    <td className="finance-num">{l.treatmentGain === null ? <span className="muted">—</span> : money(l.treatmentGain)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {exposure.missing.length > 0 && (
        <p className="small">
          À chiffrer (probabilité ou coût absent) :{' '}
          {exposure.missing.map((m, i) => (
            <span key={m.id}>
              {i > 0 && ', '}
              <button type="button" className="link-button" onClick={() => ctx.openItem(m.id)}>
                {m.ref} {m.title}
              </button>
            </span>
          ))}
        </p>
      )}
      <HowComputed testId="risks-cost-how">
        Coût probable d’un risque : sa chance multipliée par son coût. La chance de chaque niveau de probabilité est réglée dans la méthode. Une opportunité compte en moins. La réserve conseillée
        est le montant qui suffit 8 fois sur 10, jamais moins que le coût probable, si les risques ne dépendent pas les uns des autres. Gain du traitement : ce qu’il évite, moins ce qu’il coûte.
      </HowComputed>
    </details>
  );
}

/** Deux courbes : risques ouverts et risques du plus haut niveau ; à part, le coût probable. */
export function trendModels(points: readonly RiskTrendPoint[], register: Pick<RiskRegister, 'legend'>, currency: string): ChartModel[] {
  const base = { categoryHeader: 'Date', categoryNoun: ['date', 'dates'] as [string, string], categories: points.map((p) => formatDate(p.date)) };
  const top = register.legend.at(-1);
  const counts: ChartModel = {
    ...base,
    title: 'Risques ouverts',
    series: [
      { key: 'open', label: 'Ouverts', tone: 'planned', shape: 'line', values: points.map((p) => p.open) },
      ...(top ? [{ key: 'top', label: `Niveau « ${top.label} »`, tone: 'committed' as const, shape: 'line' as const, dashed: true, values: points.map((p) => p.byLevel[top.key] ?? 0) }] : []),
    ],
    unit: { kind: 'count', label: 'risques' },
  };
  if (!points.some((p) => p.expected)) return [counts];
  return [counts, { ...base, title: 'Coût probable des risques', series: [{ key: 'expected', label: 'Coût probable', tone: 'planned', shape: 'line', values: points.map((p) => p.expected) }], unit: { kind: 'amount', currency } }];
}

function Trend({ ctx, register, today, currency }: { ctx: ProjectContext; register: RiskRegister; today: string; currency: string }) {
  const q = useQuery(() => call('risks.trend', { projectId: ctx.project.id, today, months: 12 }), [ctx.project.id, today], (n: ChangeNotice[]) => n.some((x) => x.projectId === ctx.project.id));
  if (q.failed) return <ErrorBanner error={q.error!} title="Impossible de lire l’évolution des risques." />;
  if (!q.data) return <Spinner label="Lecture de l’historique…" />;
  if (q.data.length < 2) return <p className="small muted">L’évolution paraît à la fin du premier mois de suivi.</p>;
  return (
    <div className="risks-trend">
      {trendModels(q.data, register, currency).map((m) => (
        <section key={m.title} aria-label={m.title}>
          <h3 className="raid-matrix-title">{m.title}</h3>
          <Chart model={m} name={m.title === 'Risques ouverts' ? 'risques-ouverts' : 'risques-cout'} height={240} />
        </section>
      ))}
    </div>
  );
}

/** Évolution sur douze mois, lue seulement une fois dépliée. */
export function RiskTrendDetails(p: { ctx: ProjectContext; register: RiskRegister; today: string; currency: string }) {
  const [open, setOpen] = useState(false);
  if (p.register.rows.length === 0) return null;
  return (
    <details className="risks-explain" data-risks="evolution" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Évolution sur douze mois</summary>
      {open && <Trend {...p} />}
    </details>
  );
}

export function RiskFigures(p: Parameters<typeof riskFigures>[0]) {
  return <KeyFigures figures={riskFigures(p)} label="Risques en bref" testId="risques" />;
}
