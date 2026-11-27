/** Aides pures des écrans Marchés et achats (BAO-10, relance 1) : pièces hors marché, somme arrondie, ratio affiché, brouillon du Studio. */
import type { Issue } from '../contracts/errors';
import type { MethodDefinition } from '../contracts/method';
import type { ProcurementAlert, ProcurementContractRow, ProcurementPieceRow, ProcurementSummary } from '../contracts/api/procurement';
import { formatDateFr } from '../domain/dates';
import { validateMethodDefinition } from '../domain/method-validation';
import { roundAmount } from '../finance/format';
import { PROCUREMENT_MODULE_ID, resolveProcurementConfig, validateProcurementConfig } from './config';

/** Pièces non annulées dont le marché est absent, supprimé ou illisible pour le compte (le lien est alors vide). */
export function piecesWithoutReadableContract(s: Pick<ProcurementSummary, 'pieces'>): ProcurementPieceRow[] {
  return s.pieces.filter((p) => p.contractId === null && !p.excluded);
}

/** Étape 4 : types de facture du bloc (valide) qui désignent une date de paiement (`paymentDateField`). */
export function payableInvoiceTypes(def: MethodDefinition): Set<string> {
  const pieces = resolveProcurementConfig(def).config?.pieces ?? [];
  return new Set(pieces.filter((c) => c.kind === 'invoice' && c.paymentDateField).map((c) => c.typeKey));
}

/**
 * Étape 4 (D-270, D-271 réponse 10) : « Payée le JJ/MM/AAAA » ; « Non payée » pour une facture d'un type qui désigne la date de
 * paiement sans qu'elle soit remplie ; `null` (aucune mention) pour une autre nature ou un type qui ne la désigne pas.
 */
export function paymentMention(p: Pick<ProcurementPieceRow, 'kind' | 'typeKey' | 'paidDate'>, payable: ReadonlySet<string>): string | null {
  if (p.kind !== 'invoice' || !payable.has(p.typeKey)) return null;
  return p.paidDate ? `Payée le ${formatDateFr(p.paidDate)}` : 'Non payée';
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
  /** Alertes, « danger » d'abord, ordre du calcul gardé sinon. */
  alerts: ProcurementAlert[];
  alertCount: number;
  /** Ton de l'encart : `danger` si une alerte l'est, `warning` s'il y a des alertes, sinon `null`. */
  tone: 'danger' | 'warning' | null;
}

export function procurementCockpitFigures(s: Pick<ProcurementSummary, 'contracts' | 'alerts' | 'currency'>): ProcurementCockpitFigures {
  const alerts = [...s.alerts.filter((a) => a.level === 'danger'), ...s.alerts.filter((a) => a.level !== 'danger')];
  return {
    openContracts: s.contracts.filter((c) => c.open).length,
    consumed: openContractsTotal(s.contracts, 'consumed'),
    invoiced: openContractsTotal(s.contracts, 'invoiced'),
    currency: s.currency,
    alerts,
    alertCount: alerts.length,
    tone: alerts.some((a) => a.level === 'danger') ? 'danger' : alerts.length ? 'warning' : null,
  };
}
