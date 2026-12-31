/** Aides pures des écrans Marchés et achats (BAO-10, relance 1) : pièces hors marché, somme arrondie, ratio affiché, brouillon du Studio. */
import type { Issue } from '../contracts/errors';
import type { MethodDefinition } from '../contracts/method';
import type { DeliveryStatus, EquipmentStatus, ProcurementAlert, ProcurementContractRow, ProcurementInvoiceFollowUp, ProcurementPieceRow, ProcurementSummary } from '../contracts/api/procurement';
import { formatDateFr } from '../domain/dates';
import { validateMethodDefinition } from '../domain/method-validation';
import { formatMoney, roundAmount } from '../finance/format';
import { PROCUREMENT_MODULE_ID, resolveProcurementConfig, validateProcurementConfig } from './config';

/** Pièces non annulées dont le marché est absent, supprimé ou illisible pour le compte (le lien est alors vide). */
export function piecesWithoutReadableContract(s: Pick<ProcurementSummary, 'pieces'>): ProcurementPieceRow[] {
  return s.pieces.filter((p) => p.contractId === null && !p.excluded);
}

/** Où en est un matériel, dans les mots de l'écran et de l'export. */
export const EQUIPMENT_STATUS_LABELS: Record<EquipmentStatus, string> = { stock: 'En stock', handed: 'Remis', retired: 'Retiré' };

export const DELIVERY_STATUS_LABELS: Record<DeliveryStatus, string> = { waiting: 'À livrer', partial: 'Livrée en partie', received: 'Tout est reçu', closed: 'Soldée, incomplète' };

/** Étape 4 : types de facture du bloc (valide) qui désignent une date de paiement (`paymentDateField`). */
export function payableInvoiceTypes(def: MethodDefinition): Set<string> {
  const pieces = resolveProcurementConfig(def).config?.pieces ?? [];
  return new Set(pieces.filter((c) => c.kind === 'invoice' && c.paymentDateField).map((c) => c.typeKey));
}

/**
 * Étape 4 (D-270, D-271 réponse 10) : « Payée le JJ/MM/AAAA » ; « Non payée » pour une facture d'un type qui désigne la date de
 * paiement sans qu'elle soit remplie, « Payée en partie » si des paiements partiels sont écrits (D-818) ; un avoir est « Réglé » (D-1215) ; `null` (aucune mention) pour une autre nature ou un type qui ne la désigne pas.
 */
export function paymentMention(p: Pick<ProcurementPieceRow, 'kind' | 'typeKey' | 'paidDate' | 'installments' | 'credit'>, payable: ReadonlySet<string>): string | null {
  if (p.kind !== 'invoice' || !payable.has(p.typeKey)) return null;
  if (p.credit) return p.paidDate ? `Réglé le ${formatDateFr(p.paidDate)}` : 'Pas encore réglé';
  return p.paidDate ? `Payée le ${formatDateFr(p.paidDate)}` : p.installments.length > 0 ? 'Payée en partie' : 'Non payée';
}

/** Somme d'une colonne sur les marchés ouverts, arrondie au centime. */
export function openContractsTotal(contracts: ProcurementContractRow[], key: 'consumed' | 'invoiced'): number {
  return roundAmount(contracts.filter((c) => c.open).reduce((a, c) => a + c[key], 0));
}

/** Ratio (0,07) → pourcentage affiché (« 7 », « 12,5 ») ; sans ratio : chaîne vide. */
export function percentText(ratio: number | undefined): string {
  return ratio === undefined ? '' : String(Math.round(ratio * 1000) / 10).replace('.', ',');
}

/** Brouillon complet valide : la définition ET le bloc `modules.procurement` sont contrôlés ; sinon les problèmes. */
export function attemptProcurementDraft(next: MethodDefinition): { definition: MethodDefinition | null; issues: Issue[] } {
  const v = validateMethodDefinition(next);
  if (!v.ok) return { definition: null, issues: v.issues };
  const block = next.modules?.[PROCUREMENT_MODULE_ID];
  if (block !== undefined) {
    const b = validateProcurementConfig(block, next);
    if (b.issues.length > 0) return { definition: null, issues: b.issues };
  }
  return { definition: next, issues: [] };
}

/** Chiffres de l'encart « Marchés et achats » du tableau de bord (demande BAO-16-R3) : une seule règle pour l'encart et l'export. */
export interface ProcurementCockpitFigures {
  /** Nombre de marchés ouverts (ni terminés, ni annulés). */
  openContracts: number;
  /** Consommé et facturé des marchés ouverts, arrondis au centime (`openContractsTotal`). */
  consumed: number;
  invoiced: number;
  currency: string;
  /** Factures à payer, comme dans l'onglet « Factures » (D-1457) : leur nombre, ce qui en reste à payer, et à part celles encore à vérifier. `null` : la méthode ne suit pas leur échéance. */
  toPay: { count: number; amount: number; toCheck: number; /** TVA gérée : toujours en TTC. */ currency?: string } | null;
  /** Commandes passées dont la livraison n'est pas complète ; `null` sans ligne de commande. */
  toReceive: number | null;
  /** Alertes, « danger » d'abord, ordre du calcul gardé sinon. */
  alerts: ProcurementAlert[];
  alertCount: number;
  /** Ton de l'encart : `danger` si une alerte l'est, `warning` s'il y a des alertes, sinon `null`. */
  tone: 'danger' | 'warning' | null;
}

/** Où en est une facture : à vérifier avant son « bon à payer », à payer, payée ou annulée. Une seule règle pour l'onglet, le tableau de bord et son export. */
export const invoiceStage = (p: Pick<ProcurementPieceRow, 'excluded'> | undefined, f: Pick<ProcurementInvoiceFollowUp, 'paid' | 'approved'>): 'cancelled' | 'paid' | 'check' | 'pay' => (p?.excluded ? 'cancelled' : f.paid ? 'paid' : f.approved === false ? 'check' : 'pay');

/** « 2 (1 500,00 € ; 1 à vérifier) ». */
export function toPayText(t: NonNullable<ProcurementCockpitFigures['toPay']>, currency: string): string {
  const more = [...(t.count > 0 ? [`${formatMoney(t.amount)} ${t.currency ?? currency}`] : []), ...(t.toCheck > 0 ? [`${t.toCheck} à vérifier`] : [])];
  return `${t.count}${more.length > 0 ? ` (${more.join(' ; ')})` : ''}`;
}

/** Ce qu'une facture ajoute au total à payer : un acompte plus grand qu'elle ne baisse pas ce qui est dû aux autres, un avoir oui (D-1462). */
export const dueOf = (p: Pick<ProcurementPieceRow, 'credit'> | undefined, left: number | null): number => (p?.credit ? (left ?? 0) : Math.max(0, left ?? 0));

export function procurementCockpitFigures(s: Pick<ProcurementSummary, 'contracts' | 'alerts' | 'currency' | 'pieces' | 'orders' | 'invoices' | 'payCurrency'>): ProcurementCockpitFigures {
  const alerts = [...s.alerts.filter((a) => a.level === 'danger'), ...s.alerts.filter((a) => a.level !== 'danger')];
  const pieces = new Map(s.pieces.map((p) => [p.id, p]));
  const at = (stage: ReturnType<typeof invoiceStage>) => s.invoices.filter((f) => invoiceStage(pieces.get(f.id), f) === stage);
  const due = at('pay');
  const followed = s.orders.filter((o) => o.delivery !== null);
  return {
    toPay: s.invoices.some((f) => f.due !== null || f.approved !== null) ? { count: due.length, amount: roundAmount(due.reduce((a, f) => a + dueOf(pieces.get(f.id), (f.pay ?? f).left), 0)), toCheck: at('check').length, ...(s.payCurrency ? { currency: s.payCurrency } : {}) } : null,
    toReceive: followed.length === 0 ? null : followed.filter((o) => (o.delivery === 'waiting' || o.delivery === 'partial') && !pieces.get(o.id)?.pending && !pieces.get(o.id)?.excluded).length,
    openContracts: s.contracts.filter((c) => c.open).length,
    consumed: openContractsTotal(s.contracts, 'consumed'),
    invoiced: openContractsTotal(s.contracts, 'invoiced'),
    currency: s.currency,
    alerts,
    alertCount: alerts.length,
    tone: alerts.some((a) => a.level === 'danger') ? 'danger' : alerts.length ? 'warning' : null,
  };
}
