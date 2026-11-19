/** Aides pures des écrans Marchés et achats (BAO-10, relance 1) : pièces hors marché, somme arrondie, ratio affiché, brouillon du Studio. */
import type { Issue } from '../contracts/errors';
import type { MethodDefinition } from '../contracts/method';
import type { ProcurementContractRow, ProcurementPieceRow, ProcurementSummary } from '../contracts/api/procurement';
import { validateMethodDefinition } from '../domain/method-validation';
import { roundAmount } from '../finance/format';
import { PROCUREMENT_MODULE_ID, validateProcurementConfig } from './config';

/** Pièces non annulées dont le marché est absent, supprimé ou illisible pour le compte (le lien est alors vide). */
export function piecesWithoutReadableContract(s: Pick<ProcurementSummary, 'pieces'>): ProcurementPieceRow[] {
  return s.pieces.filter((p) => p.contractId === null && !p.excluded);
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
