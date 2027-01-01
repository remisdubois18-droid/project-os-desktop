/**
 * Virements entre lignes, réserve et courbe des dépenses de l'onglet « Budget » (D-571, UC-18). Calculs : `computeTransfers`,
 * `computeBudget` et `computeBudgetCurve` (noyau) ; un virement se valide par son statut.
 */
import type { SortColumns } from '../../../core/domain/table-sort';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { trackedEnvelope, vatOf } from '../../../core/vat';
import { useMemo } from 'react';
import type { BudgetSummary, BudgetTransfer, BudgetTransferStatus } from '../../../core/contracts/api/finance';
import { findWorkflow } from '../../../core/domain/method-model';
import { computeBudgetCurve, type BudgetCurve } from '../../../core/finance/budget-curve';
import { BUDGET_TRANSFER_STATUS_LABELS } from '../../../core/finance/budget-export';
import { formatMoney } from '../../../core/finance/format';
import { resolveRaidConfig } from '../../../core/raid';
import { computeExposure } from '../../../core/risks';
import { resolveRisksConfig } from '../../../core/risks/config';
import { Chart } from '../../components/chart/Chart';
import type { ChartModel } from '../../components/chart/model';
import { HowComputed } from '../../components/MoreHelp';
import { TransitionButtons } from '../../components/TransitionButtons';
import { Badge, Button } from '../../components/ui';
import type { ProjectContext } from '../types';

const TONES: Record<BudgetTransferStatus, string> = { pending: 'neutral', counted: 'success', refused: 'neutral', invalid: 'danger' };

const NO_ROWS: readonly BudgetTransfer[] = [];
/** Ce que compare chaque titre (D-1544). Prise en compte : ce qui est impossible à compter, puis ce qui attend. */
const STATUS_ORDER: readonly BudgetTransferStatus[] = ['invalid', 'pending', 'counted', 'refused'];
const SORTS: SortColumns<BudgetTransfer> = {
  ref: { value: (t) => t.ref },
  title: { value: (t) => t.title },
  amount: { value: (t) => t.amount, first: -1 },
  from: { value: (t) => t.from?.ref },
  to: { value: (t) => t.to?.ref },
  status: { value: (t) => STATUS_ORDER.indexOf(t.status) },
};

/** « Virer un montant » : proposé dès que deux lignes ont un prévu. */
export function BudgetTransferButton({ ctx, summary }: { ctx: ProjectContext; summary: BudgetSummary }) {
  const t = summary.transfers;
  if (!t || summary.lines.filter((l) => !l.excluded && l.planned !== null).length < 2) return null;
  return <Button onClick={() => ctx.createItem(t.typeKey)}>Virer un montant</Button>;
}

export function BudgetTransfersSection({ ctx, summary, writable }: { ctx: ProjectContext; summary: BudgetSummary; writable: boolean }) {
  const rows = summary.transfers?.rows ?? NO_ROWS;
  const sort = useTableSort(`transfers ${ctx.project.id}`, rows, SORTS);
  if (rows.length === 0) return null;
  const items = new Map(ctx.items.map((i) => [i.id, i]));
  const lineCell = (l: { id: string; ref: string; title: string } | null) =>
    l ? (
      <button type="button" className="link-button" onClick={() => ctx.openItem(l.id)}>
        <span className="ref">{l.ref}</span> {l.title}
      </button>
    ) : (
      <span className="muted">Ligne absente</span>
    );
  return (
    <section className="finance-block" aria-labelledby="finance-transfers-title" data-finance="virements">
      <h2 id="finance-transfers-title">Virements entre lignes ({rows.length})</h2>
      <div className="table-wrap">
        <table aria-label="Virements entre lignes" className="table">
          <thead>
            <tr>
              <SortTh by={sort} id="ref">Réf.</SortTh>
              <SortTh by={sort} id="title">Motif</SortTh>
              <SortTh by={sort} id="amount" className="finance-num">Montant</SortTh>
              <SortTh by={sort} id="from">De</SortTh>
              <SortTh by={sort} id="to">Vers</SortTh>
              <SortTh by={sort} id="status">Prise en compte</SortTh>
              {writable && <th scope="col">Gestes</th>}
            </tr>
          </thead>
          <tbody>
            {sort.rows.map((t) => {
              const item = items.get(t.id);
              return (
                <tr key={t.id} data-item-ref={t.ref} data-transfer={t.status}>
                  <td className="ref">{t.ref}</td>
                  <td>
                    <button type="button" className="link-button" onClick={() => ctx.openItem(t.id)}>
                      {t.title}
                    </button>
                  </td>
                  <td className="finance-num">{t.amount === null ? <span className="muted">—</span> : `${formatMoney(t.amount)} ${summary.currency}`}</td>
                  <td>{lineCell(t.from)}</td>
                  <td>{lineCell(t.to)}</td>
                  <td>
                    <Badge tone={TONES[t.status]}>{BUDGET_TRANSFER_STATUS_LABELS[t.status]}</Badge>
                    {t.issue && t.status !== 'refused' && <span className="small"> {t.issue}</span>}
                  </td>
                  {writable && <td>{item && t.status === 'pending' ? <TransitionButtons item={item} openItem={ctx.openItem} workflow={findWorkflow(ctx.method.definition, item.typeKey)} /> : <span className="muted">—</span>}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <HowComputed testId="finance-transfers-how">Un virement compte une fois validé. Il baisse le prévu de la ligne de départ et monte celui de la ligne d’arrivée. Le total du budget ne change pas.</HowComputed>
    </section>
  );
}

/** Une phrase : ce qui reste de la réserve, comparé à la réserve que les risques du projet conseillent. */
export function reserveSentence(summary: BudgetSummary, advised: number | null): { text: string; short: boolean } | null {
  const money = (n: number) => `${formatMoney(n)} ${summary.currency}`;
  const kept = summary.reserve;
  if (!kept) return null;
  // Un prévu négatif ne se dit pas « il reste 0 sur −1 000 » : la ligne a donné plus qu'elle n'avait.
  const left = kept.planned < 0 ? `il manque ${money(-kept.planned)}, les virements en retirent trop` : `il reste ${money(kept.remaining)} sur ${money(kept.planned)}`;
  const short = kept.planned < 0 || (!!advised && kept.remaining < advised);
  return { text: `Réserve pour imprévus : ${left}.${advised ? ` Les risques en demandent ${money(advised)}.` : ''}`, short };
}

export function BudgetReserveLine({ ctx, summary }: { ctx: ProjectContext; summary: BudgetSummary }) {
  const def = ctx.method.definition;
  const followed = !!summary.reserve;
  const exposure = useMemo(() => (followed ? computeExposure(def, resolveRisksConfig(def).config, resolveRaidConfig(def).config, ctx.items) : null), [followed, def, ctx.items]);
  const s = reserveSentence(summary, exposure?.lines.length ? trackedEnvelope(vatOf(ctx.project.fields), exposure.reserve) : null);
  if (!s) return null;
  return (
    <p className={s.short ? 'finance-reserve text-warning' : 'finance-reserve'} data-finance="reserve">
      {s.text}{' '}
      {!!exposure?.lines.length && (
        <button type="button" className="link-button" onClick={() => ctx.showTab('raid')}>
          Voir les risques
        </button>
      )}
    </p>
  );
}

const monthLabel = (m: string) => `${m.slice(5)}/${m.slice(0, 4)}`;

export function budgetCurveModel(curve: BudgetCurve, summary: BudgetSummary): ChartModel {
  const available = new Set(summary.measures.filter((m) => m.available).map((m) => m.key));
  const label = (k: 'planned' | 'committed' | 'actual') => summary.measures.find((m) => m.key === k)!.label;
  return {
    title: 'Dépenses cumulées, mois par mois',
    categoryHeader: 'Mois',
    categoryNoun: ['mois', 'mois'],
    categories: curve.months.map(monthLabel),
    series: [
      ...(['planned', 'committed', 'actual'] as const).filter((k) => available.has(k)).map((k) => ({ key: k, label: label(k), tone: k, shape: 'line' as const, values: curve[k] })),
      ...(available.has('actual') ? [{ key: 'forecast', label: 'Dépenses à venir', tone: 'actual' as const, shape: 'line' as const, dashed: true, values: curve.forecast }] : []),
    ],
    unit: { kind: 'amount', currency: summary.currency },
    marker: summary.envelope && summary.envelope.value !== null ? { label: summary.envelope.label, value: summary.envelope.value } : null,
  };
}

export function BudgetCurveChart({ summary, today }: { summary: BudgetSummary; today: string }) {
  const curve = computeBudgetCurve(summary, today);
  if (!curve) return null;
  const undated = summary.measures.filter((m) => m.available && curve.undated[m.key] !== 0);
  const label = (k: 'committed' | 'actual') => summary.measures.find((m) => m.key === k)!.label.toLowerCase();
  const later = (['committed', 'actual'] as const).filter((k) => curve.later[k] !== 0);
  return (
    <section className="finance-block" aria-labelledby="finance-curve-title" data-finance="courbe">
      <h2 id="finance-curve-title">Dépenses cumulées, mois par mois</h2>
      <Chart model={budgetCurveModel(curve, summary)} name="budget-mois" height={300} />
      {undated.length > 0 && (
        <p className="small muted">Sans date, donc absents de leur courbe : {undated.map((m) => `${m.label.toLowerCase()} ${formatMoney(curve.undated[m.key])} ${summary.currency}`).join(', ')}.</p>
      )}
      {later.length > 0 && (
        <p className="small muted">Datés après ce mois, dessinés le moment venu : {later.map((k) => `${label(k)} ${formatMoney(curve.later[k])} ${summary.currency}`).join(', ')}.</p>
      )}
      <HowComputed testId="finance-curve-how">
        Le prévu est placé au mois de son paiement prévu, sinon à la date de la ligne. Le commandé et le payé sont placés à la date de la ligne ou de leurs pièces. Les dépenses à venir ajoutent au payé ce qui reste jusqu’au coût final estimé.
        {summary.lines.some((l) => !l.excluded && l.plannedByYear?.length) && ' Une répartition par année ne donne pas de mois : la courbe garde la ligne entière.'}
      </HowComputed>
    </section>
  );
}
