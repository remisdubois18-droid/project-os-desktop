/**
 * Onglet « Commandes et réceptions » (D-773, D-776) : accord demandé puis donné, articles commandés, livraisons reçues en plusieurs fois,
 * reste à livrer et retards. Lecture de `procurement.summary` ; statuts par les transitions ordinaires.
 */
import type { SortColumns } from '../../../core/domain/table-sort';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { findType } from '../../../core/domain/method-model';
import { useState } from 'react';
import type { ProcurementConfig, ProcurementOrderFollowUp, ProcurementPieceRow, ProcurementSummary } from '../../../core/contracts/api/procurement';
import { formatDateFr } from '../../../core/domain/dates';
import { findWorkflow } from '../../../core/domain/method-model';
import { itemWritable } from '../../../core/domain/project-writable';
import { DELIVERY_STATUS_LABELS, deliveryTypes, quantityText } from '../../../core/procurement';
import { LateNote } from '../../components/overdue';
import { KeyFigures } from '../../components/KeyFigures';
import { useLateCount } from '../../components/late-days';
import { RegisterExportButton } from '../../components/print/RegisterExportButton';
import { PageActions } from '../../components/page-actions';
import { TransitionButtons } from '../../components/TransitionButtons';
import { Badge, Button, EmptyState, FormField } from '../../components/ui';
import { plural } from '../../components/text';
import { StateBadge } from '../projects/StateBadge';
import type { ProjectContext } from '../types';
import { AgreementNote } from './AgreementNote';
import { EquipmentDialog, OrderLinesDialog, ReceiveDialog } from './dialogs';
import { TakeLinesTotal } from './TakeLinesTotal';
import { Money } from '../../components/money';
import { MoreCards, useSliced } from '../../components/slice-row';

const DELIVERY_TONES = { waiting: 'neutral', partial: 'info', received: 'success', closed: 'neutral' } as const;
type Show = '' | 'pending' | 'late' | 'open';
/** Ce que compare chaque titre des articles d'une commande (D-1543). */
const LINE_SORTS: SortColumns<ProcurementSummary['orderLines'][number]> = {
  title: { value: (l) => l.title },
  quantity: { value: (l) => l.quantity, first: -1 },
  accepted: { value: (l) => l.accepted, first: -1 },
  refused: { value: (l) => l.refused || null, first: -1 },
  remaining: { value: (l) => l.remaining, first: -1 },
  expected: { value: (l) => l.expected },
  amount: { value: (l) => l.amount, first: -1 },
};

type Opened = { kind: 'lines' | 'receive'; orderId: string } | { kind: 'equipment'; orderId: string; lineId: string };

const percent = (n: number) => `${Math.round(n * 100)} %`;

function OrderCard({ ctx, s, config, order, follow, open }: { ctx: ProjectContext; s: ProcurementSummary; config: ProcurementConfig; order: ProcurementPieceRow; follow: ProcurementOrderFollowUp; open: (o: Opened) => void }) {
  const def = ctx.method.definition;
  const countLate = useLateCount();
  const item = ctx.items.find((i) => i.id === order.id);
  const types = deliveryTypes(def, config, order.typeKey);
  const may = (typeKey: string | undefined) => typeKey !== undefined && itemWritable(ctx.project, def, typeKey);
  const lines = s.orderLines.filter((l) => l.orderId === order.id && !l.excluded);
  const sort = useTableSort(`order-lines ${order.id}`, lines, LINE_SORTS);
  const receipts = s.receipts.filter((r) => r.orderId === order.id);
  const waiting = lines.filter((l) => l.status === 'waiting' || l.status === 'partial');
  const equipment = config.equipment?.[0];
  const pieceRef = (id: string | null) => s.orderLines.find((l) => l.id === id);
  const facts = [
    order.supplier ? order.supplier.label : null,
    follow.receivedShare !== null ? `reçu ${percent(follow.receivedShare)}` : null,
    follow.invoicedShare !== null ? `facturé ${percent(follow.invoicedShare)}` : null,
    follow.nextExpected && !order.pending ? `livraison attendue le ${formatDateFr(follow.nextExpected)}` : null,
  ].filter(Boolean);
  const gap = follow.linesTotal !== null && order.amount !== null && Math.abs(follow.linesTotal - order.amount) > (s.payCurrency ? 0.01 * lines.length + 0.001 : 0);
  // Sans montant, l'accord renvoie à la fiche : le total des articles est proposé avant (D-1410).
  const total = order.amount === null && !order.excluded ? follow.linesTotal : null;
  return (
    <section className="finance-block procurement-order" data-order={order.ref} aria-labelledby={`order-${order.id}`}>
      <h2 id={`order-${order.id}`}>
        <span className="ref">{order.ref}</span>{' '}
        <button type="button" className="link-button" onClick={() => ctx.openItem(order.id)}>
          {order.title}
        </button>{' '}
        <StateBadge workflow={findWorkflow(def, order.typeKey)} state={order.state} />
        {follow.delivery && !order.pending && !order.excluded && <Badge tone={DELIVERY_TONES[follow.delivery]}>{DELIVERY_STATUS_LABELS[follow.delivery]}</Badge>}
      </h2>
      <p className="small">
        <strong>
          <Money value={order.amount} currency={s.currency} />
        </strong>
        {facts.map((f) => ` · ${f}`)}
      </p>
      {(gap || total !== null) && (
        <p className="small muted">
          Le total des articles est de <Money value={follow.linesTotal} currency={s.currency} />.
        </p>
      )}
      {follow.agreementChange && <AgreementNote change={follow.agreementChange} currency={s.payCurrency ?? s.currency} piece={order} item={item} may={may(order.typeKey)} />}
      {!order.excluded && (
        <div className="finance-toolbar">
          {total !== null && item && may(order.typeKey) && <TakeLinesTotal ctx={ctx} config={config} item={item} lines={lines} />}
          {item && may(order.typeKey) && <TransitionButtons item={item} openItem={ctx.openItem} workflow={findWorkflow(def, order.typeKey)} />}
          {types.line && may(types.line.typeKey) && (
            <Button size="sm" onClick={() => open({ kind: 'lines', orderId: order.id })}>
              Ajouter des articles…<span className="sr-only"> {order.ref}</span>
            </Button>
          )}
          {types.receiptLine && !order.pending && waiting.length > 0 && may(types.receipt?.typeKey) && may(types.receiptLine.typeKey) && (
            <Button size="sm" onClick={() => open({ kind: 'receive', orderId: order.id })}>
              Recevoir une livraison…<span className="sr-only"> {order.ref}</span>
            </Button>
          )}
        </div>
      )}
      {lines.length > 0 && (
        <div className="table-wrap">
          <table className="table" aria-label={`Articles de ${order.ref}`}>
            <thead>
              <tr>
                <SortTh by={sort} id="title">Article</SortTh>
                <SortTh by={sort} id="quantity" className="finance-num">Commandé</SortTh>
                <SortTh by={sort} id="accepted" className="finance-num">Reçu</SortTh>
                <SortTh by={sort} id="refused" className="finance-num">Refusé</SortTh>
                <SortTh by={sort} id="remaining" className="finance-num">Reste</SortTh>
                <SortTh by={sort} id="expected">Attendu le</SortTh>
                <SortTh by={sort} id="amount" className="finance-num">Montant</SortTh>
                {equipment && <th scope="col">Matériel</th>}
              </tr>
            </thead>
            <tbody>
              {sort.rows.map((l) => {
                const linked = registered(s, l.id);
                return (
                  <tr key={l.id} data-item-ref={l.ref} data-delivery={l.status}>
                    <td>
                      <button type="button" className="link-button" onClick={() => ctx.openItem(l.id)}>
                        {l.title}
                      </button>
                      {l.status === 'closed' && <span className="small muted"> (soldé, incomplet)</span>}
                    </td>
                    <td className="finance-num">{l.quantity === null ? '—' : quantityText(l.quantity)}</td>
                    <td className="finance-num">{quantityText(l.accepted)}</td>
                    <td className="finance-num">{l.refused > 0 ? quantityText(l.refused) : '—'}</td>
                    <td className="finance-num">{l.remaining === null ? '—' : quantityText(l.remaining)}</td>
                    <td>
                      {l.expected ? formatDateFr(l.expected) : <span className="muted">—</span>}
                      {l.lateDays > 0 && <LateNote late={countLate(l.expected!, s.today, null)} />}
                    </td>
                    <td className="finance-num">
                      <Money value={l.amount} currency={s.currency} />
                    </td>
                    {equipment && (
                      <td>
                        {linked > 0 && `${quantityText(linked)} inscrit${linked > 1 ? 's' : ''} `}
                        {l.accepted > linked && may(equipment.typeKey) && (
                          <Button size="sm" variant="ghost" onClick={() => open({ kind: 'equipment', orderId: order.id, lineId: l.id })}>
                            Inscrire…<span className="sr-only"> {l.title}</span>
                          </Button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {receipts.length > 0 && (
        <details className="procurement-receipts">
          <summary>{plural(receipts.length, 'réception', 'réceptions')}</summary>
          <ul>
            {receipts.map((r) => {
              const own = ctx.items.find((i) => i.id === r.id);
              return (
                <li key={r.id} data-item-ref={r.ref} className={r.excluded ? 'finance-excluded' : undefined}>
                  <button type="button" className="link-button" onClick={() => ctx.openItem(r.id)}>
                    <span className="ref">{r.ref}</span> {r.title}
                  </button>{' '}
                  <StateBadge workflow={findWorkflow(def, r.typeKey)} state={r.state} />
                  {r.date && ` ${formatDateFr(r.date)}`}
                  {r.person && ` · reçu par ${r.person}`}
                  {r.hasFile && ' · bon joint'}
                  {r.lines.length > 0 && (
                    <span className="small">
                      {' : '}
                      {r.lines
                        .map((l) => `${pieceRef(l.orderLineId)?.title ?? 'article retiré'}, ${quantityText(l.delivered)}${l.refused > 0 ? ` dont ${quantityText(l.refused)} refusé${l.refused > 1 ? 's' : ''}${l.reason ? ` (${l.reason})` : ''}` : ''}`)
                        .join(' ; ')}
                    </span>
                  )}{' '}
                  {own && !r.excluded && may(r.typeKey) && <TransitionButtons item={own} openItem={ctx.openItem} workflow={findWorkflow(def, r.typeKey)} />}
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </section>
  );
}

/** Matériel déjà inscrit pour cette ligne, sans le matériel retiré. */
const registered = (s: ProcurementSummary, lineId: string): number => s.equipment.filter((e) => e.orderLineId === lineId && e.status !== 'retired').reduce((n, e) => n + e.quantity, 0);

export function OrdersPanel({ ctx, s, config }: { ctx: ProjectContext; s: ProcurementSummary; config: ProcurementConfig }) {
  const [show, setShow] = useState<Show>('');
  const [opened, setOpened] = useState<Opened | null>(null);
  const def = ctx.method.definition;
  const follow = new Map(s.orders.map((o) => [o.id, o]));
  const orders = s.pieces.filter((p) => p.kind === 'order');
  const counted = orders.filter((o) => !o.excluded);
  const isOpen = (o: ProcurementPieceRow) => ['waiting', 'partial'].includes(follow.get(o.id)?.delivery ?? '') && !o.pending && !o.excluded;
  const isLate = (o: ProcurementPieceRow) => (follow.get(o.id)?.lateDays ?? 0) > 0 && !o.excluded;
  const shown = orders.filter((o) => (show === 'pending' ? o.pending : show === 'late' ? isLate(o) : show === 'open' ? isOpen(o) : true));
  const cut = useSliced()(shown, show);
  const pendingTracked = (config.pieces ?? []).some((p) => p.kind === 'order' && p.pendingStates);
  const type = s.types.pieces.find((t) => t.kind === 'order' && itemWritable(ctx.project, def, t.typeKey));
  const late = counted.filter(isLate).length;
  const create = type && (
    <Button variant="primary" data-shortcut="new" onClick={() => ctx.createItem(type.typeKey)}>
      + {findType(def, type.typeKey)?.label ?? 'Commande'}
    </Button>
  );
  const order = opened && orders.find((o) => o.id === opened.orderId);
  const toRegister = (opened?.kind === 'equipment' && s.orderLines.find((l) => l.id === opened.lineId)) || null;
  const lines = order ? s.orderLines.filter((l) => l.orderId === order.id && !l.excluded && (l.status === 'waiting' || l.status === 'partial')) : [];
  return (
    <div className="finance procurement" data-procurement="commandes">
      <PageActions>
        {create}
        {orders.length > 0 && <RegisterExportButton register="procurement" project={ctx.project} />}
      </PageActions>
      {orders.length === 0 ? (
        <EmptyState title="Aucune commande dans ce projet">Une commande porte ses articles, son accord et ses livraisons.</EmptyState>
      ) : (
        <>
          <KeyFigures
            testId="commandes"
            label="Commandes en bref"
            figures={[
              ...(pendingTracked ? [{ key: 'pending', label: 'Pas encore passées', value: counted.filter((o) => o.pending).length }] : []),
              { key: 'open', label: 'À recevoir', value: counted.filter(isOpen).length },
              ...(late > 0 ? [{ key: 'late', label: 'Livraison en retard', value: late, tone: 'warning' as const }] : []),
            ]}
          />
          <FormField label="Montrer" htmlFor="procurement-orders-show">
            <select id="procurement-orders-show" value={show} onChange={(e) => setShow(e.target.value as Show)}>
              <option value="">Toutes les commandes</option>
              {pendingTracked && <option value="pending">Pas encore passées</option>}
              <option value="open">À recevoir</option>
              <option value="late">Livraison en retard</option>
            </select>
          </FormField>
          {shown.length === 0 && <p className="muted">Aucune commande dans ce cas.</p>}
          {cut.shown.map((o) => (
            <OrderCard key={o.id} ctx={ctx} s={s} config={config} order={o} follow={follow.get(o.id)!} open={setOpened} />
          ))}
          <MoreCards slice={cut} what="commandes" rows="[data-order]" />
        </>
      )}
      {order && opened?.kind === 'lines' && <OrderLinesDialog ctx={ctx} config={config} order={order} onClose={() => setOpened(null)} />}
      {order && opened?.kind === 'receive' && <ReceiveDialog ctx={ctx} config={config} order={order} lines={lines} onClose={() => setOpened(null)} />}
      {opened?.kind === 'equipment' && config.equipment?.[0] && <EquipmentDialog ctx={ctx} cfg={config.equipment[0]} line={toRegister} waiting={toRegister ? toRegister.accepted - registered(s, toRegister.id) : 0} onClose={() => setOpened(null)} />}
    </div>
  );
}
