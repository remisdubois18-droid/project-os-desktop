/**
 * Paiements partiels d'une facture (D-818). Donnée de l'outil portée par la facture, comme celles du dépassement de budget (D-271) : aucune
 * méthode n'a à la déclarer. Un paiement par ligne, « AAAA-MM-JJ : montant », lisible telle quelle dans l'historique.
 *
 * Le dernier paiement n'y est pas : la date de paiement de la facture vaut pour tout ce qui restait. Vider cette date ne perd donc aucun
 * paiement partiel, et une facture payée en une fois reste ce qu'elle était. Sa somme est notée à part (`outil_solde`, même écriture) : dans
 * une équipe, un paiement partiel arrivé d'ailleurs après elle se voit alors (« déjà payés pour… »). Elle ne vaut que pour sa date.
 *
 * Une facture augmentée après son dernier paiement reçoit de nouveau des paiements partiels (D-1455). Ce dernier paiement est alors recopié parmi eux,
 * avec la mention « (solde) » : si un collègue finit de payer au même moment, sa somme prend la place du dernier paiement sans effacer celui d'avant.
 * Tant que les deux écritures sont là, elles disent le même paiement (`withoutRepeat`).
 */
import type { ProcurementInstallment } from '../contracts/api/procurement';
import type { FieldValues } from '../contracts/entities';
import type { FieldDef, MethodDefinition } from '../contracts/method';
import { formatDateFr, isIsoDate } from '../domain/dates';
import { formatMoney, roundAmount } from '../finance/format';

export const PAYMENTS_FIELD = 'outil_paiements';
export const LAST_PAYMENT_FIELD = 'outil_solde';
const DEFS: readonly FieldDef[] = [
  { key: PAYMENTS_FIELD, label: 'Paiements partiels', type: 'longtext' },
  { key: LAST_PAYMENT_FIELD, label: 'Dernier paiement', type: 'text' },
];
/** Entre parenthèses : la somme payée en TTC, quand la TVA est gérée (D-1153), puis la mention d'un dernier paiement recopié. */
const LINE = /^(\d{4}-\d{2}-\d{2}) : (\d{1,15}(?:\.\d{1,4})?)(?: \((\d{1,15}(?:\.\d{1,2})?) TTC\))?( \(solde\))?$/;
/** Paiement tel qu'il s'écrit ; `last` : recopie du dernier paiement. */
type Written = ProcurementInstallment & { last?: true };

/** Quatre décimales : une somme payée TTC sur une facture écrite HT se relit au centime (D-1153). */
const fine = (n: number): number => Math.round((n + Number.EPSILON) * 10_000) / 10_000;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Définition de la donnée pour un type désigné comme facture, bloc lu tel qu'écrit ; ne lève jamais. */
export function paymentToolFields(def: MethodDefinition | undefined, typeKey: string): FieldDef[] {
  const block = isRecord(def?.modules) ? def.modules.procurement : undefined;
  const pieces = isRecord(block) && Array.isArray(block.pieces) ? block.pieces : [];
  if (!pieces.some((p) => isRecord(p) && p.kind === 'invoice' && p.typeKey === typeKey)) return [];
  const own = (def?.objectTypes ?? []).find((t) => t.key === typeKey)?.fields ?? [];
  return DEFS.filter((d) => !own.some((f) => f.key === d.key)).map((d) => ({ ...d }));
}

export function paymentToolFieldDef(key: string): FieldDef | undefined {
  const found = DEFS.find((d) => d.key === key);
  return found && { ...found };
}

const plain = ({ date, amount, gross }: Written): ProcurementInstallment => ({ date, amount, ...(gross === undefined ? {} : { gross }) });

/** Du plus ancien au plus récent ; une ligne illisible n'est pas un paiement. */
export const installmentsOf = (fields: FieldValues): ProcurementInstallment[] => read(fields[PAYMENTS_FIELD]).map(plain);

function read(text: unknown): Written[] {
  if (typeof text !== 'string') return [];
  return text
    .split('\n')
    .flatMap((line) => {
      const m = LINE.exec(line.trim());
      return m && isIsoDate(m[1]) ? [{ date: m[1]!, amount: Number(m[2]), ...(m[3] === undefined ? {} : { gross: Number(m[3]) }), ...(m[4] === undefined ? {} : { last: true as const }) }] : [];
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** `null` : aucun paiement partiel, la donnée est retirée. */
export const installmentsText = (list: readonly Written[]): string | null =>
  list.length === 0 ? null : [...list].sort((a, b) => a.date.localeCompare(b.date)).map((p) => `${p.date} : ${fine(p.amount)}${p.gross === undefined ? '' : ` (${p.gross} TTC)`}${p.last ? ' (solde)' : ''}`).join('\n');

/** Paiements tels qu'une personne les lit dans l'historique : « 30/12/2026 : 2 200,00 TTC » ; un texte qui n'en est pas reste tel quel. */
export function paymentsShown(text: string): string {
  const lines = text.split('\n').filter((l) => l.trim() !== '');
  const list = read(text);
  if (list.length === 0 || list.length < lines.length) return text;
  return list.map((p) => `${formatDateFr(p.date)} : ${formatMoney(p.gross ?? p.amount)}${p.gross === undefined ? '' : ' TTC'}`).join(', ');
}

export const installmentsTotal = (list: readonly ProcurementInstallment[]): number => roundAmount(list.reduce((n, p) => n + p.amount, 0));

/** Somme du dernier paiement ; `null` : pas écrite, ou écrite pour une autre date que celle de la facture. */
export const lastPaymentOf = (fields: FieldValues, paidDate: string | null): number | null => (paidDate === null ? null : (read(fields[LAST_PAYMENT_FIELD]).find((p) => p.date === paidDate)?.amount ?? null));

const lastWritten = (fields: FieldValues, paidDate: unknown): ProcurementInstallment | undefined => read(fields[LAST_PAYMENT_FIELD]).find((p) => p.date === paidDate);

/** Champs où le dernier paiement n'est écrit qu'une fois : sa recopie se retire tant qu'il est là, et redevient sinon un paiement comme les autres. */
export function withoutRepeat(fields: FieldValues, paidDate: unknown): FieldValues {
  const list = read(fields[PAYMENTS_FIELD]);
  if (!list.some((p) => p.last)) return fields;
  const last = lastWritten(fields, paidDate);
  const kept = list.filter((p) => !(p.last && last && p.date === last.date && p.amount === last.amount)).map(plain);
  return { ...fields, [PAYMENTS_FIELD]: installmentsText(kept) };
}

/** Paiements partiels à écrire quand la facture a déjà un dernier paiement : il y est recopié. */
export function withRepeat(fields: FieldValues, paidDate: unknown, more: ProcurementInstallment): string | null {
  const last = lastWritten(fields, paidDate);
  return installmentsText([...installmentsOf(withoutRepeat(fields, paidDate)), ...(last ? [{ ...last, last: true as const }] : []), more]);
}

/**
 * La date de paiement d'une facture vient de changer sans sa somme : une date corrigée garde sa somme, une date vidée la retire (« Annuler le paiement »),
 * et une date écrite de nouveau ne reprend pas celle d'un paiement annulé. Rend `after`, réglé.
 */
export function lastPaymentFollows(dateField: string, before: FieldValues, after: FieldValues): FieldValues {
  const [was, now] = [before[dateField] ?? null, after[dateField] ?? null];
  if (was === now || !after[LAST_PAYMENT_FIELD] || after[LAST_PAYMENT_FIELD] !== before[LAST_PAYMENT_FIELD]) return after;
  const out = { ...withoutRepeat(after, was) };
  const last = lastWritten(before, was);
  if (last && typeof now === 'string') out[LAST_PAYMENT_FIELD] = installmentsText([{ ...last, date: now }])!;
  else delete out[LAST_PAYMENT_FIELD];
  if (!out[PAYMENTS_FIELD]) delete out[PAYMENTS_FIELD];
  return out;
}

/** Lecture d'une facture dans une autre base. `toPayIn` : ce qui est à payer, dans la base dite. */
export interface PaymentTurn {
  from: 'ht' | 'ttc';
  to: 'ht' | 'ttc';
  turn(n: number, from: 'ht' | 'ttc', to: 'ht' | 'ttc'): number;
  toPayIn(basis: 'ht' | 'ttc'): number | null;
}

/**
 * Paiements d'une facture convertis (TVA, D-1153). Une somme payée en TTC reste ce qu'elle était quand le taux ou la base de la fiche change. Le
 * dernier paiement solde la facture : s'il valait tout le reste, il le vaut encore, sans centime d'écart.
 */
export function convertedPayments(fields: FieldValues, { from, to, turn, toPayIn }: PaymentTurn): FieldValues {
  const parts = installmentsOf(fields);
  const last = read(fields[LAST_PAYMENT_FIELD])[0];
  const seen = (p: ProcurementInstallment, basis: 'ht' | 'ttc') => roundAmount(p.gross === undefined ? turn(p.amount, from, basis) : turn(p.gross, 'ttc', basis));
  const turned = parts.map((p) => ({ date: p.date, amount: seen(p, to) }));
  const out: FieldValues = {};
  if (parts.length > 0) out[PAYMENTS_FIELD] = installmentsText(turned);
  if (last) {
    // Jugé dans la base où la personne a payé : la seule où les sommes tombent juste.
    const paidIn = last.gross === undefined ? from : 'ttc';
    const due = toPayIn(paidIn);
    const whole = due !== null && Math.abs(due - parts.reduce((n, p) => n + seen(p, paidIn), 0) - seen(last, paidIn)) < 0.006;
    out[LAST_PAYMENT_FIELD] = installmentsText([{ date: last.date, amount: whole ? Math.max(0, roundAmount(toPayIn(to)! - installmentsTotal(turned))) : seen(last, to) }]);
  }
  return out;
}
