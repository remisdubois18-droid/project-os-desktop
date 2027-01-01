/**
 * Onglet « Argent à recevoir » (D-795, D-796) : ce que chaque financement apporte, puis toutes les sommes attendues, de la demande à la somme
 * reçue, avec leurs justificatifs. L'application note ; elle n'encaisse rien et ne tient pas de comptabilité.
 */
import type { SortColumns } from '../../../core/domain/table-sort';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { bareCurrency } from '../../../core/vat';
import { useMemo, useState } from 'react';
import type { Item } from '../../../core/contracts/entities';
import { toIsoDate } from '../../../core/domain/dates';
import { findType, findWorkflow } from '../../../core/domain/method-model';
import { itemWritable } from '../../../core/domain/project-writable';
import { formatAmount } from '../../../core/finance/format';
import { projectBudget } from '../../../core/finance/project-budget';
import {
  FUNDING_STATUS_LABELS,
  incomeBalance,
  incomeFigures,
  incomeOverview,
  PAYMENT_STATUS_LABELS,
  resolveIncomeConfig,
  type FundingRow,
  type FundingStatus,
  type IncomeBalance,
  type IncomeConfig,
  type IncomeOverview,
  type PaymentRow,
  type PaymentStatus,
} from '../../../core/income';
import { call } from '../../api/client';
import { LateNote } from '../../components/overdue';
import { formatDate } from '../../components/dates';
import { rowGestureFocus } from '../../components/gesture-focus';
import { KeyFigures } from '../../components/KeyFigures';
import { useLateCount } from '../../components/late-days';
import { Money } from '../../components/money';
import { MoreHelp } from '../../components/MoreHelp';
import { PageActions } from '../../components/page-actions';
import { RegisterExportButton } from '../../components/print/RegisterExportButton';
import { SpaceCard } from '../../components/SpaceCard';
import { TransitionButtons } from '../../components/TransitionButtons';
import { Badge, Button, EmptyState, FormField, Tabs } from '../../components/ui';
import type { ProjectContext } from '../types';
import { DateDialog } from '../../components/gesture-dialog';
import { AskDialog, InvoiceDaysDialog, ReceiveDialog } from './dialogs';

const PAYMENT_TONES: Record<PaymentStatus, string> = { planned: 'neutral', asked: 'info', partial: 'warning', received: 'success', dropped: 'neutral' };
const FUNDING_TONES: Record<FundingStatus, string> = { toAsk: 'neutral', wanted: 'warning', granted: 'success', closed: 'neutral', dropped: 'neutral' };

/** Ce que compare chaque titre (D-1544). Une situation suit son chemin, de la demande à la somme reçue. */
const FUNDING_ORDER = Object.keys(FUNDING_TONES);
const FUNDING_SORTS: SortColumns<FundingRow> = {
  ref: { value: (f) => f.ref },
  status: { value: (f) => FUNDING_ORDER.indexOf(f.status) },
  amount: { value: (f) => f.amount, first: -1 },
  received: { value: (f) => f.received, first: -1 },
  remaining: { value: (f) => f.remaining, first: -1 },
};
const PAYMENT_ORDER = Object.keys(PAYMENT_TONES);
/** Un justificatif en retard d'abord, puis par date. */
const PROOF_ORDER: readonly PaymentRow['proof'][] = ['late', 'soon', 'waiting', 'sent'];
const PAYMENT_SORTS: SortColumns<PaymentRow> = {
  ref: { value: (p) => p.ref },
  expected: { value: (p) => p.expected },
  status: { value: (p) => PAYMENT_ORDER.indexOf(p.status) },
  amount: { value: (p) => p.amount, first: -1 },
  remaining: { value: (p) => (p.amount === null && p.status !== 'received' && p.status !== 'dropped' ? null : p.remaining), first: -1 },
  proof: { value: (p) => (p.proof === 'none' ? null : [PROOF_ORDER.indexOf(p.proof), (p.proof === 'sent' ? p.proofSent : p.proofDue) ?? '']) },
};

/** Geste demandé, avec la ligne et l'élément lus au clic : la fenêtre n'en change pas si la liste se relit. */
type Asked = { end: (saved: boolean) => void; item: Item } & ({ kind: 'receive' | 'ask' | 'proof'; row: PaymentRow } | { kind: 'days'; row: FundingRow });
type Ask = (kind: Asked['kind'], row: PaymentRow | FundingRow, button: HTMLElement) => void;

function useOverview(ctx: ProjectContext) {
  const def = ctx.method.definition;
  const state = useMemo(() => resolveIncomeConfig(def), [def]);
  const today = toIsoDate(new Date());
  const overview = useMemo(() => (state.config ? incomeOverview(def, state.config, ctx.items, today) : null), [def, state, ctx.items, today]);
  return { state, today, overview };
}

function ItemLink({ ctx, row }: { ctx: ProjectContext; row: { id: string; ref: string; title: string } }) {
  return (
    <button type="button" className="link-button" onClick={() => ctx.openItem(row.id)}>
      <span className="ref">{row.ref}</span> {row.title}
    </button>
  );
}

function FundingTable({ ctx, o, config, rows, items, onAsk }: { ctx: ProjectContext; o: IncomeOverview; config: IncomeConfig; rows: readonly FundingRow[]; items: ReadonlyMap<string, Item>; onAsk: Ask }) {
  const def = ctx.method.definition;
  const { funding: fc, payments: pc } = config;
  const workflow = findWorkflow(def, fc.typeKey);
  const granted = (workflow?.states ?? []).filter((s) => s.category === 'active').map((s) => s.key);
  const mayGrant = itemWritable(ctx.project, def, fc.typeKey);
  const mayAdd = itemWritable(ctx.project, def, pc.typeKey);
  const sort = useTableSort(`funding ${ctx.project.id}`, rows, FUNDING_SORTS);
  return (
    <div className="table-wrap">
      <table className="table">
        <caption className="sr-only">Financements du projet</caption>
        <thead>
          <tr>
            <SortTh by={sort} id="ref">Financement</SortTh>
            <SortTh by={sort} id="status">Situation</SortTh>
            <SortTh by={sort} id="amount" className="finance-num">Montant</SortTh>
            <SortTh by={sort} id="received" className="finance-num">Reçu</SortTh>
            <SortTh by={sort} id="remaining" className="finance-num">Reste à recevoir</SortTh>
            {(mayGrant || mayAdd) && <th scope="col">Gestes</th>}
          </tr>
        </thead>
        <tbody>
          {sort.rows.map((f) => (
            <tr key={f.id} data-funding={f.ref} data-status={f.status}>
              <td>
                <ItemLink ctx={ctx} row={f} />
                <div className="income-note">
                  {f.payer && <span>{f.payer}</span>}
                  {f.owner && <span>Responsable : {f.owner}</span>}
                  {f.dayPrice !== null && (
                    <span>
                      <Money value={f.dayPrice} currency={o.currency} /> par jour
                    </span>
                  )}
                </div>
              </td>
              <td>
                <Badge tone={FUNDING_TONES[f.status]}>{f.stateLabel ?? FUNDING_STATUS_LABELS[f.status]}</Badge>
              </td>
              <td className="finance-num">
                <Money value={f.amount} currency={o.currency} />
                {f.fromPayments && <div className="small muted">somme de ses lignes</div>}
                {f.unplanned > 0 && f.payments.length > 0 && (
                  <div className="small muted">
                    dont <Money value={f.unplanned} currency={o.currency} /> sans ligne prévue
                  </div>
                )}
                {f.unplanned < 0 && (
                  <div className="small income-warn">
                    lignes au-delà du montant : <Money value={-f.unplanned} currency={o.currency} />
                  </div>
                )}
              </td>
              <td className="finance-num">
                <Money value={f.received} currency={o.currency} />
              </td>
              <td className="finance-num">
                <Money value={f.remaining} currency={o.currency} />
              </td>
              {(mayGrant || mayAdd) && (
                <td>
                  {f.status !== 'dropped' && f.status !== 'closed' && (
                    <div className="income-gestures">
                      {mayAdd && (
                        <Button size="sm" aria-label={`Ajouter une somme à ${f.ref}`} onClick={() => ctx.createItem(pc.typeKey, { fields: { [pc.fundingField]: f.id, ...(f.unplanned > 0 ? { [pc.amountField]: f.unplanned } : {}) } })}>
                          Ajouter une somme
                        </Button>
                      )}
                      {mayAdd && f.dayPrice !== null && f.dayPrice > 0 && f.status === 'granted' && (
                        <Button size="sm" aria-label={`Facturer des jours pour ${f.ref}`} onClick={(e) => onAsk('days', f, e.currentTarget)}>
                          Facturer des jours…
                        </Button>
                      )}
                      {mayGrant && (f.status === 'wanted' || f.status === 'toAsk') && items.has(f.id) && granted.length > 0 && <TransitionButtons item={items.get(f.id)!} openItem={ctx.openItem} targets={granted} workflow={workflow} />}
                    </div>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PaymentTable({ ctx, o, config, rows, today, onAsk }: { ctx: ProjectContext; o: IncomeOverview; config: IncomeConfig; rows: readonly PaymentRow[]; today: string; onAsk: Ask }) {
  const def = ctx.method.definition;
  const pc = config.payments;
  const countLate = useLateCount();
  const sort = useTableSort(`payments ${ctx.project.id}`, rows, PAYMENT_SORTS);
  const writable = itemWritable(ctx.project, def, pc.typeKey);
  const funding = new Map(o.funding.map((f) => [f.id, f]));
  return (
    <div className="table-wrap">
      <table className="table">
        <caption className="sr-only">Sommes à recevoir</caption>
        <thead>
          <tr>
            <SortTh by={sort} id="ref">Somme</SortTh>
            <SortTh by={sort} id="expected">Attendue le</SortTh>
            <SortTh by={sort} id="status">Situation</SortTh>
            <SortTh by={sort} id="amount" className="finance-num">Montant</SortTh>
            <SortTh by={sort} id="remaining" className="finance-num">Reste à recevoir</SortTh>
            {pc.proofDueField && <SortTh by={sort} id="proof">Justificatif</SortTh>}
            {writable && <th scope="col">Gestes</th>}
          </tr>
        </thead>
        <tbody>
          {sort.rows.map((p) => {
            const f = p.fundingId ? funding.get(p.fundingId) : undefined;
            const open = p.status !== 'received' && p.status !== 'dropped';
            return (
              <tr key={p.id} data-payment={p.ref} data-status={p.status} data-late={p.late}>
                <td>
                  <ItemLink ctx={ctx} row={p} />
                  <div className="income-note">
                    {f ? <span>{f.ref} {f.title}</span> : <span className="income-warn">Sans financement</span>}
                    {p.number && <span>N° {p.number}</span>}
                    {p.owner && <span>Responsable : {p.owner}</span>}
                  </div>
                </td>
                <td>
                  {p.expected ? formatDate(p.expected) : <span className="muted">—</span>}
                  {p.late && <LateNote late={countLate(p.expected!, today, p.owner)} />}
                </td>
                <td>
                  <Badge tone={PAYMENT_TONES[p.status]}>{PAYMENT_STATUS_LABELS[p.status]}</Badge>
                  <div className="income-note">
                    {p.asked && open && <span>demandée le {formatDate(p.asked)}</span>}
                    {p.receivedOn && p.received !== 0 && <span>le {formatDate(p.receivedOn)}</span>}
                  </div>
                </td>
                <td className="finance-num">
                  <Money value={p.amount} currency={o.currency} />
                  {p.days !== null && <div className="small muted">{formatAmount(p.days)} j</div>}
                  {p.status === 'received' && p.amount !== null && p.received !== p.amount && (
                    <div className="small income-warn">
                      reçu : <Money value={p.received} currency={o.currency} />
                    </div>
                  )}
                </td>
                <td className="finance-num">
                  <Money value={open && p.amount === null ? null : p.remaining} currency={o.currency} />
                  {p.status === 'partial' && (
                    <div className="small muted">
                      déjà reçu : <Money value={p.received} currency={o.currency} />
                    </div>
                  )}
                </td>
                {pc.proofDueField && (
                  <td>
                    {p.proof === 'none' ? (
                      <span className="muted">—</span>
                    ) : p.proof === 'sent' ? (
                      `Remis le ${formatDate(p.proofSent!)}`
                    ) : (
                      <span className={p.proof === 'late' || p.proof === 'soon' ? 'income-warn' : undefined}>
                        {p.proof === 'late' ? 'En retard, attendu le' : 'À remettre avant le'} {formatDate(p.proofDue!)}
                      </span>
                    )}
                  </td>
                )}
                {writable && (
                  <td>
                    <div className="income-gestures">
                      {open && (
                        <Button size="sm" aria-label={`Noter une somme reçue pour ${p.ref}`} onClick={(e) => onAsk('receive', p, e.currentTarget)}>
                          Somme reçue…
                        </Button>
                      )}
                      {p.status === 'planned' && (
                        <Button size="sm" variant="ghost" aria-label={`Demander ou facturer ${p.ref}`} onClick={(e) => onAsk('ask', p, e.currentTarget)}>
                          Demander ou facturer…
                        </Button>
                      )}
                      {(p.proof === 'late' || p.proof === 'soon' || p.proof === 'waiting') && (
                        <Button size="sm" variant="ghost" aria-label={`Justificatif remis pour ${p.ref}`} onClick={(e) => onAsk('proof', p, e.currentTarget)}>
                          Justificatif remis…
                        </Button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Balance({ b }: { b: IncomeBalance }) {
  const bare = bareCurrency(b.currency);
  const taxed = bare !== b.currency;
  return (
    <p className="income-balance" data-income="balance">
      Face au budget : <Money value={b.spending} currency={b.currency} /> de dépenses prévues,{' '}
      {b.toFund > 0 ? (
        <strong>
          <Money value={b.toFund} currency={bare} /> restent à financer
        </strong>
      ) : b.toFund === 0 ? (
        <strong>tout est financé</strong>
      ) : (
        <strong>
          <Money value={-b.toFund} currency={bare} /> accordés au-delà
        </strong>
      )}
      .{' '}
      {b.cash !== null && b.cash < 0 && (
        <>
          Le projet a payé <Money value={-b.cash} currency={bare} /> de plus que l’argent reçu.
        </>
      )}
      {b.cash !== null && b.cash > 0 && (
        <>
          Il a reçu <Money value={b.cash} currency={bare} /> de plus que l’argent payé.
        </>
      )}
      {taxed && <span className="muted"> L’argent à recevoir est compté tel que vous l’écrivez : gardez la même base que le budget ({b.currency}).</span>}
    </p>
  );
}

type Show = '' | 'open' | 'late' | 'proof';
const SHOWN: Record<Show, (p: PaymentRow) => boolean> = {
  '': () => true,
  open: (p) => p.status !== 'received' && p.status !== 'dropped',
  late: (p) => p.late,
  proof: (p) => p.proof === 'late' || p.proof === 'soon' || p.proof === 'waiting',
};

export function IncomeTab({ ctx }: { ctx: ProjectContext }) {
  const { state, today, overview: o } = useOverview(ctx);
  const [tab, setTab] = useState<'funding' | 'payments'>('funding');
  const [show, setShow] = useState<Show>('');
  const [asked, setAsked] = useState<Asked | null>(null);
  const items = useMemo(() => new Map(ctx.items.map((i) => [i.id, i])), [ctx.items]);
  const def = ctx.method.definition;
  const balance = useMemo(() => o && incomeBalance(o, projectBudget(def, ctx.items, ctx.project.fields)), [o, def, ctx.items, ctx.project.fields]);
  const config = state.config;
  if (!config || !o) {
    return (
      <div className="banner banner-error" role="alert">
        <strong>Réglage de l’argent à recevoir à corriger dans la méthode :</strong>
        <ul>
          {state.issues.map((i, n) => (
            <li key={n}>{i.message}</li>
          ))}
        </ul>
      </div>
    );
  }
  const name = (typeKey: string) => findType(def, typeKey)!.label;
  const total = o.funding.length + o.payments.length;
  const newFunding = itemWritable(ctx.project, def, config.funding.typeKey);
  const newPayment = itemWritable(ctx.project, def, config.payments.typeKey);
  const shown = o.payments.filter(SHOWN[show]);
  const onAsk: Ask = (kind, row, button) => {
    const item = items.get(row.id);
    if (item) setAsked({ kind, row, item, end: rowGestureFocus(button) } as Asked);
  };
  const close = (saved: boolean) => {
    setAsked(null);
    if (saved) asked?.end(true);
  };
  const common = { ctx, config, currency: o.currency, today, onClose: close };
  return (
    <section className="income-tab" aria-labelledby="income-title">
      <h2 id="income-title" className="sr-only">
        Argent à recevoir
      </h2>
      <PageActions>
        {newFunding && (
          <Button variant="primary" data-shortcut="new" onClick={() => ctx.createItem(config.funding.typeKey)}>
            + {name(config.funding.typeKey)}
          </Button>
        )}
        {newPayment && (
          <Button variant={newFunding ? 'secondary' : 'primary'} data-shortcut={newFunding ? undefined : 'new'} onClick={() => ctx.createItem(config.payments.typeKey)}>
            + {name(config.payments.typeKey)}
          </Button>
        )}
        {total > 0 && <RegisterExportButton register="income" project={ctx.project} />}
      </PageActions>
      <MoreHelp lead="Un financement compte une fois accordé ; une somme compte comme reçue quand une personne la note.">
        <p>
          Un financement est une subvention, une participation ou un contrat avec un client. Ses sommes à recevoir sont ses versements ou ses factures. Une somme peut arriver en
          plusieurs fois. L’application n’encaisse rien et n’envoie aucune facture. Les montants sont additionnés tels que vous les écrivez, avec ou sans taxes.
        </p>
      </MoreHelp>
      {total === 0 ? (
        <EmptyState title="Aucun financement dans ce projet.">Notez une subvention, une participation ou le contrat d’un client, puis les sommes que vous en attendez.</EmptyState>
      ) : (
        <>
          <KeyFigures figures={incomeFigures(o)} label="Argent à recevoir en bref" testId="argent" />
          {balance && <Balance b={balance} />}
          <Tabs
            tabs={[
              { key: 'funding', label: `Par financement (${o.funding.length})` },
              { key: 'payments', label: `Toutes les sommes (${o.payments.length})` },
            ]}
            active={tab}
            onChange={setTab}
            label="Financements ou sommes"
          >
            {tab === 'funding' ? (
              <>
                {o.funding.length === 0 ? <p className="muted">Aucun financement.</p> : <FundingTable ctx={ctx} o={o} config={config} rows={o.funding} items={items} onAsk={onAsk} />}
                {o.orphans.length > 0 && <p className="small income-warn">Des sommes n’ont pas de financement : voyez l’onglet « Toutes les sommes ».</p>}
              </>
            ) : (
              <>
                <div className="income-head">
                  <FormField label="Montrer" htmlFor="income-show">
                    <select id="income-show" value={show} onChange={(e) => setShow(e.target.value as Show)}>
                      <option value="">Toutes les sommes</option>
                      <option value="open">Encore attendues</option>
                      <option value="late">En retard</option>
                      {config.payments.proofDueField && <option value="proof">Justificatif à remettre</option>}
                    </select>
                  </FormField>
                </div>
                {shown.length === 0 ? <p className="muted">Aucune somme dans ce cas.</p> : <PaymentTable ctx={ctx} o={o} config={config} rows={shown} today={today} onAsk={onAsk} />}
              </>
            )}
          </Tabs>
        </>
      )}
      {asked?.kind === 'receive' && <ReceiveDialog {...common} row={asked.row} item={asked.item} />}
      {asked?.kind === 'ask' && <AskDialog {...common} row={asked.row} item={asked.item} />}
      {asked?.kind === 'days' && <InvoiceDaysDialog {...common} overview={o} row={asked.row} item={asked.item} />}
      {asked?.kind === 'proof' && (
        <DateDialog
          title={`Justificatif de ${asked.row.ref}`}
          label="Remis le"
          max={today}
          submit="Écrire la date"
          success={`Justificatif de ${asked.row.ref} remis.`}
          text={
            <p>
              <strong>{asked.row.title}</strong> : à remettre avant le {formatDate(asked.row.proofDue!)}.
            </p>
          }
          save={(date) => call('items.update', { id: asked.item.id, rev: asked.item.rev, fields: { [config.payments.proofSentField!]: date } })}
          onClose={close}
        />
      )}
    </section>
  );
}

/** Encart du tableau de bord : les chiffres de l'onglet, puis ce qui est en retard et ce qui presse. */
export function IncomeCard({ ctx }: { ctx: ProjectContext }) {
  const { overview: o } = useOverview(ctx);
  const lines = o
    ? [
        ...o.payments.filter((p) => p.late).map((p) => ({ id: p.id, text: `${p.title} : attendue le ${formatDate(p.expected!)}` })),
        ...o.payments.filter((p) => p.proof === 'late' && !p.late).map((p) => ({ id: p.id, text: `${p.title} : justificatif en retard (${formatDate(p.proofDue!)})` })),
        ...o.payments.filter((p) => p.proof === 'soon' && !p.late).map((p) => ({ id: p.id, text: `${p.title} : justificatif à remettre (${formatDate(p.proofDue!)})` })),
      ]
    : [];
  return (
    <SpaceCard
      title="Argent à recevoir"
      testId="argent"
      figures={o ? incomeFigures(o) : []}
      lines={lines}
      nothing={!!o && o.funding.length + o.payments.length === 0}
      empty={o ? 'Aucune somme en retard, aucun justificatif à remettre bientôt.' : 'Réglage de la méthode à corriger dans le Studio.'}
      more="Voir l’argent à recevoir"
      onOpen={ctx.openItem}
      onMore={() => ctx.showTab('income')}
    />
  );
}
