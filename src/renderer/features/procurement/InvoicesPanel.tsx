/**
 * Onglet « Factures » (D-774, D-775) : échéance, bon à payer, montant à payer, retenue de garantie. Payer écrit la date de paiement et passe
 * la facture au statut terminé, en un seul lot ; une partie s'ajoute aux paiements partiels (D-818) ; un avoir est une facture en moins (D-1215) ;
 * rien n'est payé par l'application.
 */
import { vatOf } from '../../../core/vat';
import { findType } from '../../../core/domain/method-model';
import { Fragment, useState } from 'react';
import { stateOrder, type SortColumns } from '../../../core/domain/table-sort';
import type { ProcurementConfig, ProcurementInvoiceFollowUp, ProcurementPieceRow, ProcurementSummary } from '../../../core/contracts/api/procurement';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { findWorkflow } from '../../../core/domain/method-model';
import { itemWritable } from '../../../core/domain/project-writable';
import { acceptedNumber, dueOf, invoiceStage, payInvoice, removeLast, removePart } from '../../../core/procurement';
import { formatMoney, roundAmount } from '../../../core/finance/format';
import { call, withBatch } from '../../api/client';
import { LateNote } from '../../components/overdue';
import { rowGestureFocus } from '../../components/gesture-focus';
import { KeyFigures } from '../../components/KeyFigures';
import { useLateCount } from '../../components/late-days';
import { RegisterExportButton } from '../../components/print/RegisterExportButton';
import { PageActions } from '../../components/page-actions';
import { TransitionButtons } from '../../components/TransitionButtons';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { Badge, Button, EmptyState, ErrorBanner, FormField } from '../../components/ui';
import { StateBadge } from '../projects/StateBadge';
import type { ProjectContext } from '../types';
import { AgreementNote } from './AgreementNote';
import { CreditNoteDialog } from './CreditNoteDialog';
import { PayDialog } from './PayDialog';
import { ReadInvoiceButton } from './ReadInvoiceDialog';
import { DateDialog } from '../../components/gesture-dialog';
import { Money } from '../../components/money';
import { MoreRow, useSliced } from '../../components/slice-row';
import { plural } from '../../components/text';
import { useRunner } from '../../components/use-runner';

/** TVA gérée (D-1153) : les sommes de `f` sont alors celles qui se paient, en TTC. */
type Row = { p: ProcurementPieceRow; f: ProcurementInvoiceFollowUp };
type Asked = 'pay' | 'retention' | 'credit';
type Show = '' | 'check' | 'pay' | 'late' | 'retention';

export function InvoicesPanel({ ctx, s, config }: { ctx: ProjectContext; s: ProcurementSummary; config: ProcurementConfig }) {
  const def = ctx.method.definition;
  const countLate = useLateCount();
  const runner = useRunner();
  const [show, setShow] = useState<Show>('');
  const [asked, setAsked] = useState<{ id: string; kind: Asked; end: (saved: boolean) => void } | null>(null);
  const follow = new Map(s.invoices.map((f) => [f.id, { ...f, ...f.pay }]));
  const partsOf = new Map(s.invoices.map((f) => [f.id, f.pay?.installments]));
  const vat = vatOf(ctx.project.fields);
  const currency = s.payCurrency ?? s.currency;
  // Les factures à payer d'abord, par échéance ; les payées et les annulées ensuite.
  const rank = ({ p, f }: Row) => (p.excluded ? 2 : f.paid ? 1 : 0);
  const rows: Row[] = s.pieces
    .filter((p) => p.kind === 'invoice')
    .map((p) => ({ p: { ...p, installments: partsOf.get(p.id) ?? p.installments }, f: follow.get(p.id)! }))
    .sort((a, b) => rank(a) - rank(b) || (a.f.due ?? '9999').localeCompare(b.f.due ?? '9999'));
  const orderRef = (id: string | null) => s.pieces.find((p) => p.id === id);
  const live = rows.filter(({ p }) => !p.excluded);
  const cfgOf = (typeKey: string) => config.pieces?.find((c) => c.typeKey === typeKey);
  const kept = ({ f }: Row) => f.paid && f.retention > 0 && f.retentionReleased === null;
  const is: Record<Show, (r: Row) => boolean> = {
    '': () => true,
    check: ({ p, f }) => invoiceStage(p, f) === 'check',
    pay: ({ p, f }) => invoiceStage(p, f) === 'pay',
    late: ({ f }) => f.lateDays > 0,
    retention: (r) => !r.p.excluded && kept(r),
  };
  const approvals = rows.some(({ f }) => f.approved !== null);
  const retentions = (config.pieces ?? []).some((c) => c.retentionField);
  const amount = (list: Row[], of: (r: Row) => number | null) => `${formatMoney(roundAmount(list.reduce((n, r) => n + (of(r) ?? 0), 0)))} ${currency}`;
  const [check, pay, late, retained] = [live.filter(is.check), live.filter(is.pay), live.filter(is.late), live.filter(is.retention)];
  const shown = rows.filter(is[show]);
  // Ce que compare chaque titre (D-1543).
  const sorts: SortColumns<Row> = {
    ref: { value: ({ p }) => p.ref },
    order: { value: ({ p }) => orderRef(p.previousId)?.ref },
    due: { value: ({ f }) => f.due },
    pay: { value: ({ f }) => f.toPay, first: -1 },
    state: { value: ({ p }) => stateOrder(def, p.typeKey, p.state) },
  };
  const sort = useTableSort(`invoices ${ctx.project.id}`, shown, sorts);
  const cut = useSliced()(sort.rows, show);
  const type = s.types.pieces.find((t) => t.kind === 'invoice' && itemWritable(ctx.project, def, t.typeKey));
  const writable = rows.some(({ p }) => itemWritable(ctx.project, def, p.typeKey));
  const addedBy = (id: string) => ctx.items.find((i) => i.id === id)?.createdBy ?? '';
  const target = asked && rows.find(({ p }) => p.id === asked.id);
  const targetItem = asked && ctx.items.find((i) => i.id === asked.id);
  const close = (saved: boolean) => {
    setAsked(null);
    if (saved) asked?.end(true);
  };
  return (
    <section className="finance procurement" data-procurement="factures" aria-label="Factures">
      <PageActions>
        {type && (
          <Button variant="primary" data-shortcut="new" onClick={() => ctx.createItem(type.typeKey)}>
            + {findType(def, type.typeKey)?.label ?? 'Facture'}
          </Button>
        )}
        {type && <ReadInvoiceButton ctx={ctx} s={s} config={config} typeKey={type.typeKey} />}
        {rows.length > 0 && <RegisterExportButton register="procurement" project={ctx.project} />}
      </PageActions>
      {rows.length === 0 ? (
        <EmptyState title="Aucune facture dans ce projet">Une facture se vérifie, reçoit son « bon à payer », puis sa date de paiement. Reçue en PDF Factur-X, elle se remplit seule.</EmptyState>
      ) : (
        <>
          <KeyFigures
            testId="factures"
            label="Factures en bref"
            figures={[
              ...(approvals ? [{ key: 'check', label: 'À vérifier', value: check.length }] : []),
              { key: 'pay', label: 'À payer', value: amount(pay, (r) => dueOf(r.p, r.f.left)), note: `${pay.length} sur ${live.length}` },
              ...(late.length > 0 ? [{ key: 'late', label: 'Échéance passée', value: late.length, tone: 'warning' as const }] : []),
              ...(retained.length > 0 ? [{ key: 'retention', label: 'Retenues à rendre', value: amount(retained, (r) => r.f.retention) }] : []),
            ]}
          />
          <ErrorBanner error={runner.error} />
          <FormField label="Montrer" htmlFor="procurement-invoices-show">
            <select id="procurement-invoices-show" value={show} onChange={(e) => setShow(e.target.value as Show)}>
              <option value="">Toutes les factures</option>
              {approvals && <option value="check">À vérifier</option>}
              <option value="pay">À payer</option>
              <option value="late">Échéance passée</option>
              {retentions && <option value="retention">Retenue à rendre</option>}
            </select>
          </FormField>
          {shown.length === 0 && <p className="muted">Aucune facture dans ce cas.</p>}
          <div className="table-wrap" hidden={shown.length === 0}>
            <table className="table" aria-label="Factures du projet">
              <thead>
                <tr>
                  <SortTh by={sort} id="ref">Facture</SortTh>
                  <SortTh by={sort} id="order">Commande</SortTh>
                  <SortTh by={sort} id="due">Échéance</SortTh>
                  <SortTh by={sort} id="pay" className="finance-num">À payer{vat ? ' (TTC)' : ''}</SortTh>
                  <SortTh by={sort} id="state">Statut</SortTh>
                  {writable && <th scope="col">Gestes</th>}
                </tr>
              </thead>
              <tbody>
                {cut.shown.map(({ p, f }) => {
                  const item = ctx.items.find((i) => i.id === p.id);
                  const cfg = cfgOf(p.typeKey);
                  const order = orderRef(p.previousId);
                  const workflow = findWorkflow(def, p.typeKey);
                  const editable = !!item && itemWritable(ctx.project, def, p.typeKey);
                  const may = editable && !p.excluded;
                  const open = (workflow?.states ?? []).filter((x) => x.category !== 'done').map((x) => x.key);
                  // Date écrite sans le statut « Payée » : la facture garde ses gestes, la clôture attend les deux.
                  const settled = f.paid && workflow?.states.find((x) => x.key === p.state)?.category === 'done';
                  const doneLabel = workflow?.states.find((x) => x.category === 'done')?.label;
                  const ask = (kind: Asked) => (e: { currentTarget: HTMLElement }) => setAsked({ id: p.id, kind, end: rowGestureFocus(e.currentTarget) });
                  return (
                    <tr key={p.id} data-item-ref={p.ref} data-paid={f.paid} className={p.excluded ? 'finance-excluded' : undefined}>
                      <td>
                        <button type="button" className="link-button" onClick={() => ctx.openItem(p.id)}>
                          <span className="ref">{p.ref}</span> {p.title}
                        </button>
                        {p.credit && (
                          <>
                            {' '}
                            <Badge>{p.typeLabel}</Badge>
                          </>
                        )}
                        {p.supplier && <div className="small muted">{p.supplier.label}</div>}
                        {f.sameNumber && (
                          <div className="small" data-invoice="same-number">
                            <span className="text-warning">Même numéro que</span>{' '}
                            {f.sameNumber.map((id) => (
                              <Fragment key={id}>
                                <button type="button" className="link-button" onClick={() => ctx.openItem(id)}>
                                  {orderRef(id)?.ref ?? 'une autre facture'}
                                </button>
                                {/* Ajoutée par deux personnes, chacune sur son ordinateur : le nom dit à qui en parler. */}
                                {addedBy(id) !== addedBy(p.id) && ` (ajoutée par ${addedBy(id)})`}{' '}
                              </Fragment>
                            ))}
                            {may && (
                              <Button size="sm" variant="ghost" disabled={runner.busy} onClick={() => void runner.run(() => call('items.update', { id: item!.id, rev: item!.rev, fields: acceptedNumber(def, item!) }), `${p.ref} n’est plus signalée comme un doublon.`)}>
                                Ce n’est pas un doublon<span className="sr-only"> : {p.ref}</span>
                              </Button>
                            )}
                          </div>
                        )}
                      </td>
                      <td>
                        {order ? (
                          <button type="button" className="link-button" onClick={() => ctx.openItem(order.id)}>
                            {order.ref}
                          </button>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td>
                        {f.due ? formatDateFr(f.due) : <span className="muted">—</span>}
                        {f.lateDays > 0 && <LateNote late={countLate(f.due!, s.today, null)} />}
                      </td>
                      <td className="finance-num">
                        <Money value={f.toPay} currency={currency} />
                        {p.installments.length > 0 && !f.paid && (
                          <div className="small muted" data-invoice="left">
                            reste : <Money value={f.left} currency={currency} />
                          </div>
                        )}
                        {f.deposit > 0 && <div className="small muted">acompte déduit : {formatMoney(f.deposit)} {currency}</div>}
                        {f.penalty > 0 && <div className="small muted">pénalités : {formatMoney(f.penalty)} {currency}</div>}
                        {f.retention > 0 && (
                          <div className="small muted">
                            retenue : {formatMoney(f.retention)} {currency}
                            {f.retentionReleased ? `, rendue le ${formatDateFr(f.retentionReleased)}` : f.retentionDue ? `, à rendre le ${formatDateFr(f.retentionDue)}` : ''}{' '}
                            {may && f.retentionReleased && cfg?.retentionReleasedField && (
                              <Button size="sm" variant="ghost" disabled={runner.busy} onClick={() => void runner.run(() => call('items.update', { id: item!.id, rev: item!.rev, fields: { [cfg.retentionReleasedField!]: null } }), `Retenue de ${p.ref} de nouveau à rendre.`)}>
                                Retirer<span className="sr-only"> la date où la retenue de {p.ref} a été rendue</span>
                              </Button>
                            )}
                          </div>
                        )}
                      </td>
                      <td>
                        <StateBadge workflow={workflow} state={p.state} />
                        {p.raised && <div className="small muted">payée, mais il reste une somme à payer</div>}
                        {p.paidDate && <div className="small muted">{p.credit ? 'réglé' : 'payée'} le {formatDateFr(p.paidDate)}</div>}
                        {p.installments.length > 0 && (
                          <details className="small" data-invoice="installments">
                            <summary>{p.raised ? plural(p.installments.length, 'paiement', 'paiements') : plural(p.installments.length, 'paiement partiel', 'paiements partiels')}</summary>
                            <ul>
                              {p.installments.map((x, k) => (
                                <li key={k}>
                                  {formatDateFr(x.date)} : <Money value={x.amount} currency={currency} />{' '}
                                  {/* Augmentée après son paiement : il s'annule par le statut, ou juste dessous si la facture est annulée. */}
                                  {editable && !settled && !p.raised && (
                                    <Button size="sm" variant="ghost" disabled={runner.busy} onClick={() => void runner.run(() => withBatch((c) => removePart(c, cfg!, item, x, vat)), `Paiement du ${formatDateFr(x.date)} retiré.`)}>
                                      Retirer<span className="sr-only"> le paiement du {formatDateFr(x.date)}</span>
                                    </Button>
                                  )}
                                </li>
                              ))}
                            </ul>
                          </details>
                        )}
                        {p.excluded && editable && cfg?.paymentDateField && !!item.fields[cfg.paymentDateField] && (
                          <Button size="sm" variant="ghost" disabled={runner.busy} onClick={() => void runner.run(() => removeLast(call, cfg, item), `Paiement de ${p.ref} retiré.`)}>
                            Retirer le paiement du {formatDateFr(String(item.fields[cfg.paymentDateField]))}<span className="sr-only"> de {p.ref}</span>
                          </Button>
                        )}
                        {f.agreementChange && <AgreementNote change={f.agreementChange} currency={currency} piece={p} item={item} may={may} />}
                      </td>
                      {writable && (
                        <td>
                          {may && (
                            <div className="procurement-gestures">
                              {cfg?.paymentDateField && p.paidDate && !settled && doneLabel && f.approved !== false && !f.agreementChange && (
                                <Button
                                  size="sm"
                                  disabled={runner.busy}
                                  onClick={() => void runner.run(() => withBatch((c) => payInvoice(c, def, cfg, item!, f.left, p.paidDate!, vat)), `${p.ref} est au statut « ${doneLabel} ».`)}
                                >
                                  Passer à « {doneLabel} »<span className="sr-only"> {p.ref}</span>
                                </Button>
                              )}
                              {cfg?.paymentDateField && !p.paidDate && !settled && f.approved !== false && !f.agreementChange && (
                                <Button size="sm" onClick={ask('pay')}>
                                  {p.credit ? 'Régler…' : p.raised ? 'Payer le reste…' : 'Payer…'}<span className="sr-only"> {p.ref}</span>
                                </Button>
                              )}
                              {cfg?.retentionReleasedField && f.paid && f.retention > 0 && !f.retentionReleased && (
                                <Button size="sm" onClick={ask('retention')}>
                                  Rendre la retenue…<span className="sr-only"> {p.ref}</span>
                                </Button>
                              )}
                              {!settled && workflow && <TransitionButtons item={item!} openItem={ctx.openItem} targets={cfg?.paymentDateField ? open : undefined} workflow={workflow} />}
                              {cfg && !p.credit && type && p.amount !== null && (
                                <Button size="sm" variant="ghost" onClick={ask('credit')}>
                                  Ajouter un avoir…<span className="sr-only"> sur {p.ref}</span>
                                </Button>
                              )}
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
                <MoreRow slice={cut} what="factures" span={writable ? 6 : 5} />
              </tbody>
            </table>
          </div>
        </>
      )}
      {asked && target && targetItem && asked.kind === 'pay' && (
        <PayDialog ctx={ctx} cfg={cfgOf(target.p.typeKey)!} piece={target.p} follow={target.f} twins={s.pieces.filter((x) => target.f.sameNumber?.includes(x.id))} item={targetItem} currency={currency} onClose={close} />
      )}
      {asked && target && targetItem && asked.kind === 'credit' && <CreditNoteDialog ctx={ctx} cfg={cfgOf(target.p.typeKey)!} piece={target.p} item={targetItem} currency={s.currency} onClose={close} />}
      {asked && target && targetItem && asked.kind === 'retention' && (
        <DateDialog
          max={toIsoDate(new Date())}
          title={`Rendre la retenue de ${target.p.ref}`}
          label="Rendue le"
          submit="Écrire la date"
          success={`Retenue de ${target.p.ref} rendue.`}
          text={
            <p>
              Retenue de garantie : <Money value={target.f.retention} currency={currency} />.
            </p>
          }
          save={(date) => call('items.update', { id: targetItem.id, rev: targetItem.rev, fields: { [cfgOf(target.p.typeKey)!.retentionReleasedField!]: date } })}
          onClose={close}
        />
      )}
    </section>
  );
}
