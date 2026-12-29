/**
 * Paiements partiels d'une facture (D-818). Donnée de l'outil portée par la facture, comme celles du dépassement de budget (D-271) : aucune
 * méthode n'a à la déclarer. Un paiement par ligne, « AAAA-MM-JJ : montant », lisible telle quelle dans l'historique.
 *
 * Le dernier paiement n'y est pas : la date de paiement de la facture vaut pour tout ce qui restait. Vider cette date ne perd donc aucun
 * paiement partiel, et une facture payée en une fois reste ce qu'elle était.
 */
import type { ProcurementInstallment } from '../contracts/api/procurement';
import type { FieldValues } from '../contracts/entities';
import type { FieldDef, MethodDefinition } from '../contracts/method';
import { isIsoDate } from '../domain/dates';
import { roundAmount } from '../finance/format';

export const PAYMENTS_FIELD = 'outil_paiements';
const PAYMENTS_DEF: FieldDef = { key: PAYMENTS_FIELD, label: 'Paiements partiels', type: 'longtext' };
const LINE = /^(\d{4}-\d{2}-\d{2}) : (\d{1,15}(?:\.\d{1,2})?)$/;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Définition de la donnée pour un type désigné comme facture, bloc lu tel qu'écrit ; ne lève jamais. */
export function paymentToolFields(def: MethodDefinition | undefined, typeKey: string): FieldDef[] {
  const block = isRecord(def?.modules) ? def.modules.procurement : undefined;
  const pieces = isRecord(block) && Array.isArray(block.pieces) ? block.pieces : [];
  if (!pieces.some((p) => isRecord(p) && p.kind === 'invoice' && p.typeKey === typeKey)) return [];
  return (def?.objectTypes ?? []).find((t) => t.key === typeKey)?.fields.some((f) => f.key === PAYMENTS_FIELD) ? [] : [{ ...PAYMENTS_DEF }];
}

export const paymentToolFieldDef = (key: string): FieldDef | undefined => (key === PAYMENTS_FIELD ? { ...PAYMENTS_DEF } : undefined);

/** Du plus ancien au plus récent ; une ligne illisible n'est pas un paiement. */
export function installmentsOf(fields: FieldValues): ProcurementInstallment[] {
  const text = fields[PAYMENTS_FIELD];
  if (typeof text !== 'string') return [];
  return text
    .split('\n')
    .flatMap((line) => {
      const m = LINE.exec(line.trim());
      return m && isIsoDate(m[1]) ? [{ date: m[1]!, amount: Number(m[2]) }] : [];
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** `null` : aucun paiement partiel, la donnée est retirée. */
export const installmentsText = (list: readonly ProcurementInstallment[]): string | null =>
  list.length === 0 ? null : [...list].sort((a, b) => a.date.localeCompare(b.date)).map((p) => `${p.date} : ${roundAmount(p.amount)}`).join('\n');

export const installmentsTotal = (list: readonly ProcurementInstallment[]): number => list.reduce((n, p) => roundAmount(n + p.amount), 0);
