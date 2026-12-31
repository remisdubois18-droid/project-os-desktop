/**
 * Réduction d'une réponse `procurement.summary` aux objets qu'un compte lit (UC-08, BAO-10) : marchés, avenants, pièces
 * et fournisseurs illisibles retirés ; liens vers un objet illisible remis à vide ; alertes d'un objet illisible retirées.
 * Les explications ne désignent aucun objet (nombres et libellés de champs) : elles restent. Les montants d'un marché
 * restent ceux du projet entier (même limite écrite que le budget, en attente de D9).
 */
import type { ProcurementSummary, ProcurementSupplierRef } from '../contracts/api/procurement';

export function reduceProcurementSummary(s: ProcurementSummary, reads: (id: string) => boolean): ProcurementSummary {
  const link = (id: string | null) => (id !== null && reads(id) ? id : null);
  const supplier = (x: ProcurementSupplierRef | null) => (x === null || x.itemId === null || reads(x.itemId) ? x : null);
  return {
    ...s,
    contracts: s.contracts
      .filter((c) => reads(c.id))
      .map((c) => ({ ...c, supplier: supplier(c.supplier), amendmentIds: c.amendmentIds.filter(reads), pieceIds: c.pieceIds.filter(reads) })),
    amendments: s.amendments.filter((a) => reads(a.id)).map((a) => ({ ...a, contractId: link(a.contractId) })),
    pieces: s.pieces
      .filter((p) => reads(p.id))
      .map((p) => ({ ...p, contractId: link(p.contractId), budgetLineId: link(p.budgetLineId), previousId: link(p.previousId), supplier: supplier(p.supplier) })),
    suppliers: s.suppliers.filter((x) => reads(x.id)),
    orders: s.orders.filter((o) => reads(o.id)),
    invoices: s.invoices
      .filter((f) => reads(f.id))
      .map(({ sameNumber, ...f }) => {
        const same = (sameNumber ?? []).filter(reads);
        return same.length > 0 ? { ...f, sameNumber: same } : f;
      }),
    orderLines: s.orderLines.filter((l) => reads(l.id)).map((l) => ({ ...l, orderId: link(l.orderId) })),
    receipts: s.receipts
      .filter((x) => reads(x.id))
      .map((x) => ({ ...x, orderId: link(x.orderId), lines: x.lines.filter((l) => reads(l.id)).map((l) => ({ ...l, orderLineId: link(l.orderLineId) })) })),
    equipment: s.equipment
      .filter((e) => reads(e.id))
      .map((e) => ({
        ...e,
        orderLineId: link(e.orderLineId),
        ...(e.placeItemId !== null && !reads(e.placeItemId) ? { place: null, placeItemId: null } : {}),
        ...(e.oldItemId !== null && !reads(e.oldItemId) ? { old: null, oldItemId: null } : {}),
      })),
    alerts: s.alerts.filter((a) => reads(a.itemId)),
  };
}
