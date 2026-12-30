/** Dans la fiche d'une facture (AR-11, D-1223) : ce qui est à payer, ce qui l'est déjà et le reste, comme dans la liste des factures. */
import type { ChangeNotice, Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { formatDateFr } from '../../../core/domain/dates';
import { isCreditNote } from '../../../core/procurement/credit-notes';
import { paymentToolFields } from '../../../core/procurement/payments';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Money } from '../../components/money';

export function ItemPayments({ projectId, item, def }: { projectId: string; item: Item; def: MethodDefinition }) {
  // Seules les factures désignées par la méthode portent des paiements ; un avoir se règle en une fois.
  return paymentToolFields(def, item.typeKey).length > 0 && !isCreditNote(item.fields) ? <Payments projectId={projectId} id={item.id} /> : null;
}

function Payments({ projectId, id }: { projectId: string; id: string }) {
  const q = useQuery(() => call('procurement.summary', { projectId }), [projectId], (n: ChangeNotice[]) => n.some((x) => x.projectId === projectId));
  const s = q.data;
  const piece = s?.pieces.find((p) => p.id === id);
  const follow = s?.invoices.find((f) => f.id === id);
  if (!s || !piece || piece.excluded || !follow) return null;
  const f = { ...follow, ...follow.pay };
  const parts = follow.pay?.installments ?? piece.installments;
  const last = follow.pay ? follow.pay.lastPaid : piece.lastPaid;
  // Une facture simple dit déjà tout dans ses champs.
  if (f.toPay === null || (parts.length === 0 && s.payCurrency === undefined && f.retention === 0)) return null;
  const currency = s.payCurrency ?? s.currency;
  return (
    <section className="item-vat" aria-label="Paiements de cette facture" data-testid="item-payments">
      <p>
        À payer : <Money value={f.toPay} currency={currency} />
        {f.retention > 0 && (
          <>
            , sans la retenue de garantie de <Money value={f.retention} currency={currency} />
          </>
        )}
        .
      </p>
      {parts.length > 0 && (
        <ul className="small">
          {parts.map((p, i) => (
            <li key={i}>
              Payé le {formatDateFr(p.date)} : <Money value={p.amount} currency={currency} />
            </li>
          ))}
        </ul>
      )}
      <p>
        {f.paid ? (
          <>
            Payée{piece.paidDate ? ` le ${formatDateFr(piece.paidDate)}` : ''}
            {parts.length > 0 && last !== null && (
              <>
                , dernier paiement de <Money value={last} currency={currency} />
              </>
            )}
            .
          </>
        ) : (
          <>
            Reste à payer : <strong data-invoice="left"><Money value={f.left} currency={currency} /></strong>
          </>
        )}
      </p>
    </section>
  );
}
