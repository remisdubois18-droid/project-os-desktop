/**
 * Réduction d'une réponse `procurement.summary` aux objets qu'un compte lit (UC-08, BAO-10) : marchés, avenants, pièces
 * et fournisseurs illisibles retirés ; liens vers un objet illisible remis à vide ; alertes d'un objet illisible retirées.
 * Les explications ne désignent aucun objet (nombres et libellés de champs) : elles restent. Les montants d'un marché
 * restent ceux du projet entier (même limite écrite que le budget, en attente de D9).
 */
import type { ProcurementSummary, ProcurementSupplierRef } from '../contracts/api/procurement';

/** Identifiants désignés par la réponse : à donner au lecteur des droits avant `reduceProcurementSummary`. */
export function procurementSummaryIds(s: ProcurementSummary): string[] {
  const ids = new Set<string>();
  const add = (id: string | null | undefined) => void (id && ids.add(id));
  for (const c of s.contracts) {
    add(c.id);
    add(c.supplier?.itemId);
  }
  for (const a of s.amendments) {
    add(a.id);
    add(a.contractId);
  }
  for (const p of s.pieces) {
    add(p.id);
    add(p.contractId);
    add(p.budgetLineId);
    add(p.previousId);
    add(p.supplier?.itemId);
  }
  for (const x of s.suppliers) add(x.id);
  for (const a of s.alerts) add(a.itemId);
  return [...ids];
}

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
    alerts: s.alerts.filter((a) => reads(a.itemId)),
  };
}
