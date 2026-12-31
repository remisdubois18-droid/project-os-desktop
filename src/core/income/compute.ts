/**
 * Argent à recevoir (D-795, D-796) : accordé, demandé, reçu, reste à recevoir, retards et justificatifs. Calcul pur sur les éléments du projet ;
 * l'écran, l'export, l'encart et les rappels lisent tous ce résultat.
 *
 * Un financement au premier statut d'une méthode qui en a un autre avant l'accord n'est pas encore demandé (D-867) : il est compté à part.
 * Un financement compte comme accordé quand son statut n'est plus « à faire » ; un type sans statuts compte tout de suite. Une somme à recevoir
 * est soldée par son statut terminé, ou quand ce qui est reçu atteint son montant. Une somme reçue compte toujours, quel que soit le reste.
 */
import { bareCurrency } from '../vat';
import type { BudgetSummary } from '../contracts/api/finance';
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { dayNumber, isIsoDate } from '../domain/dates';
import { linkedIds } from '../domain/link-fields';
import { findState, findWorkflow, stateCategory } from '../domain/method-model';
import { formatMoney, roundAmount, sumAmounts } from '../finance/format';
import { procurementCurrency } from '../procurement/compute';
import { assigneeOf } from '../reminders/work';
import { DEFAULT_PROOF_NOTICE_DAYS, type IncomeConfig } from './config';

/** `planned` : prévue ; `asked` : demandée ou facturée ; `partial` : reçue en partie ; `dropped` : annulée, ou financement refusé. */
export type PaymentStatus = 'planned' | 'asked' | 'partial' | 'received' | 'dropped';
/** `toAsk` : pas encore demandé ; `wanted` : pas encore accordé ; `closed` : soldé ; `dropped` : refusé. */
export type FundingStatus = 'toAsk' | 'wanted' | 'granted' | 'closed' | 'dropped';
export type ProofStatus = 'none' | 'waiting' | 'soon' | 'late' | 'sent';

interface Row {
  id: string;
  ref: string;
  title: string;
  state: string | null;
  stateLabel: string | null;
  owner: string | null;
}

export interface PaymentRow extends Row {
  /** Financement lisible du projet ; `null` : aucun, ou supprimé. */
  fundingId: string | null;
  status: PaymentStatus;
  /** Montant écrit, sinon jours × prix de la journée ; `null` : inconnu. */
  amount: number | null;
  fromDays: boolean;
  days: number | null;
  number: string | null;
  asked: string | null;
  expected: string | null;
  received: number;
  receivedOn: string | null;
  /** Ce qui est encore attendu ; 0 une fois soldée ou annulée. */
  remaining: number;
  /** Attendue pour de bon : financement accordé ou soldé, ou somme qui n'en a jamais désigné. */
  firm: boolean;
  late: boolean;
  proof: ProofStatus;
  proofDue: string | null;
  proofSent: string | null;
}

export interface FundingRow extends Row {
  status: FundingStatus;
  payer: string | null;
  /** Montant écrit, sinon somme de ses lignes. */
  amount: number | null;
  /** Aucun montant écrit : celui de ses lignes est pris. */
  fromPayments: boolean;
  dayPrice: number | null;
  /** Total de ses lignes, annulées exclues. */
  planned: number;
  received: number;
  remaining: number;
  /** Montant − lignes prévues : positif, il reste à prévoir ; négatif, les lignes dépassent le montant. */
  unplanned: number;
  payments: PaymentRow[];
}

export interface IncomeOverview {
  currency: string;
  funding: FundingRow[];
  payments: PaymentRow[];
  /** Lignes sans financement lisible. */
  orphans: PaymentRow[];
  totals: { granted: number; wanted: number; toAsk: number; received: number; remaining: number; late: number };
  counts: { late: number; proofs: number; proofsLate: number };
}

const dateOf = (fields: Item['fields'], key: string | undefined): string | null => {
  const v = key ? fields[key] : null;
  return isIsoDate(v) ? v : null;
};
const numberOf = (fields: Item['fields'], key: string | undefined): number | null => {
  const v = key ? fields[key] : null;
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
};
const textOf = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);
const byRef = (a: { ref: string }, b: { ref: string }) => a.ref.localeCompare(b.ref, 'fr', { numeric: true });
/** Ce qui manque pour atteindre le montant, sans jamais changer de signe (un avoir est négatif). */
export const leftOf = (amount: number, received: number): number => roundAmount(amount >= 0 ? Math.max(0, amount - received) : Math.min(0, amount - received));
/** Ce qui est reçu en plus du montant attendu, toujours positif ou nul ; un avoir est négatif dans les deux. */
export const overOf = (amount: number, received: number): number => roundAmount(amount >= 0 ? Math.max(0, received - amount) : Math.max(0, amount - received));

const head = (def: MethodDefinition, i: Item): Row => ({ id: i.id, ref: i.ref, title: i.title, state: i.state, stateLabel: findState(findWorkflow(def, i.typeKey), i.state)?.label ?? null, owner: assigneeOf(def, i) });

function fundingStatus(def: MethodDefinition, item: Item): FundingStatus {
  const category = stateCategory(def, item.typeKey, item.state);
  if (category === 'cancelled') return 'dropped';
  if (category === 'done') return 'closed';
  const workflow = findWorkflow(def, item.typeKey);
  if (category !== 'todo' || !workflow) return 'granted';
  return item.state === workflow.initial && workflow.states.some((s) => s.category === 'todo' && s.key !== workflow.initial) ? 'toAsk' : 'wanted';
}

export function incomeCurrency(def: MethodDefinition, config: IncomeConfig | null): string {
  return config?.currency ?? procurementCurrency(def, null);
}

export function incomeOverview(def: MethodDefinition, config: IncomeConfig, items: readonly Item[], today: string): IncomeOverview {
  const { funding: fc, payments: pc } = config;
  const live = items.filter((i) => !i.deletedAt);
  const byId = new Map(live.map((i) => [i.id, i]));
  const sources = new Map(live.filter((i) => i.typeKey === fc.typeKey).map((i) => [i.id, { item: i, status: fundingStatus(def, i), dayPrice: numberOf(i.fields, fc.dayPriceField) }]));
  const notice = config.noticeDays ?? DEFAULT_PROOF_NOTICE_DAYS;

  const payments = live
    .filter((i) => i.typeKey === pc.typeKey)
    .map((item): PaymentRow => {
      const f = item.fields;
      const link = linkedIds(f[pc.fundingField])[0];
      const source = link === undefined ? undefined : sources.get(link);
      // Financement supprimé : rien ne dit qu'il était accordé, seul l'argent reçu compte.
      const firm = source ? source.status === 'granted' || source.status === 'closed' : link === undefined;
      const category = stateCategory(def, item.typeKey, item.state);
      const days = numberOf(f, pc.daysField);
      const written = numberOf(f, pc.amountField);
      const fromDays = written === null && days !== null && source?.dayPrice != null;
      const amount = fromDays ? roundAmount(days! * source!.dayPrice!) : written === null ? null : roundAmount(written);
      const noted = numberOf(f, pc.receivedField);
      const dropped = category === 'cancelled' || source?.status === 'dropped';
      // Statut terminé sans somme écrite : la personne dit que tout est arrivé.
      const received = roundAmount(noted ?? (category === 'done' ? (amount ?? 0) : 0));
      const full = amount !== null && amount !== 0 && received !== 0 && leftOf(amount, received) === 0;
      const status: PaymentStatus = category === 'done' || (full && !dropped) ? 'received' : dropped ? 'dropped' : received !== 0 ? 'partial' : category === 'active' ? 'asked' : 'planned';
      const open = status !== 'received' && status !== 'dropped';
      const expected = dateOf(f, pc.expectedField);
      const proofDue = dateOf(f, pc.proofDueField);
      const proofSent = dateOf(f, pc.proofSentField);
      const left = proofDue ? dayNumber(proofDue) - dayNumber(today) : 0;
      return {
        ...head(def, item),
        fundingId: source?.item.id ?? null,
        status,
        amount,
        fromDays,
        days,
        number: textOf(pc.numberField && f[pc.numberField]),
        asked: dateOf(f, pc.askedField),
        expected,
        received,
        receivedOn: dateOf(f, pc.receivedOnField),
        remaining: open && amount !== null ? leftOf(amount, received) : 0,
        firm,
        late: open && firm && expected !== null && expected < today,
        proof: proofSent ? 'sent' : status === 'dropped' || !proofDue ? 'none' : left < 0 ? 'late' : left <= notice ? 'soon' : 'waiting',
        proofDue,
        proofSent,
      };
    })
    // Par date attendue ; sans date à la fin.
    .sort((a, b) => (a.expected ?? '9999').localeCompare(b.expected ?? '9999') || byRef(a, b));

  const own = new Map<string, PaymentRow[]>();
  for (const p of payments) if (p.fundingId) own.set(p.fundingId, [...(own.get(p.fundingId) ?? []), p]);

  const funding = [...sources.values()]
    .map(({ item, status, dayPrice }): FundingRow => {
      const rows = own.get(item.id) ?? [];
      const planned = sumAmounts(rows.filter((p) => p.status !== 'dropped').map((p) => p.amount ?? p.received));
      const received = sumAmounts(rows.map((p) => p.received));
      const written = numberOf(item.fields, fc.amountField);
      const amount = written === null ? (rows.length > 0 ? planned : null) : roundAmount(written);
      const expected = sumAmounts(rows.map((p) => p.remaining));
      const payer = fc.payerField ? item.fields[fc.payerField] : null;
      return {
        ...head(def, item),
        status,
        payer: (typeof payer === 'string' && byId.get(payer)?.title) || textOf(payer),
        amount,
        fromPayments: written === null && rows.length > 0,
        dayPrice,
        planned,
        received,
        // Soldé : seules les lignes encore ouvertes restent attendues.
        remaining: status === 'dropped' ? 0 : status === 'closed' || amount === null || written === null ? expected : leftOf(amount, received),
        unplanned: status === 'closed' || status === 'dropped' || written === null ? 0 : roundAmount(written - planned),
        payments: rows,
      };
    })
    .sort(byRef);

  const orphans = payments.filter((p) => p.fundingId === null);
  const firm = funding.filter((f) => f.status === 'granted');
  const waiting = (status: FundingStatus) => sumAmounts(funding.filter((f) => f.status === status).map((f) => leftOf(f.amount ?? 0, f.received)));
  const late = payments.filter((p) => p.late);
  const remaining = sumAmounts([...funding.filter((f) => f.status === 'granted' || f.status === 'closed').map((f) => f.remaining), ...orphans.filter((p) => p.firm).map((p) => p.remaining)]);
  const received = sumAmounts(payments.map((p) => p.received));
  return {
    currency: incomeCurrency(def, config),
    funding,
    payments,
    orphans,
    totals: {
      // Un financement accordé compte pour son montant ; ailleurs, seul ce qui est reçu ou encore attendu est sûr.
      granted: sumAmounts([
        ...firm.map((f) => f.amount ?? 0),
        ...funding.filter((f) => f.status !== 'granted').map((f) => (f.status === 'closed' ? f.received + f.remaining : f.received)),
        ...orphans.map((p) => p.received + (p.firm ? p.remaining : 0)),
      ]),
      wanted: waiting('wanted'),
      toAsk: waiting('toAsk'),
      received,
      remaining,
      late: sumAmounts(late.map((p) => p.remaining)),
    },
    counts: { late: late.length, proofs: payments.filter((p) => p.proof === 'soon' || p.proof === 'late').length, proofsLate: payments.filter((p) => p.proof === 'late').length },
  };
}

/** Face au budget (D-796) : ce qui reste à financer, et l'avance ou le retard de l'argent reçu sur l'argent dépensé. */
export interface IncomeBalance {
  /** Devise du budget : elle dit HT ou TTC quand la TVA y est gérée (D-1154). */
  currency: string;
  spending: number;
  granted: number;
  /** Dépenses prévues − accordé ; négatif : l'accordé dépasse les dépenses. */
  toFund: number;
  /** Dépenses payées ; `null` : la méthode ne les suit pas. */
  paid: number | null;
  /** Reçu − payé ; négatif : le projet a avancé l'argent. */
  cash: number | null;
}

/** `null` : pas de budget, une autre monnaie, ou aucune dépense prévue : rien à comparer. */
export function incomeBalance(o: IncomeOverview, budget: Pick<BudgetSummary, 'configured' | 'currency' | 'measures' | 'totals'> | null): IncomeBalance | null {
  if (!budget?.configured || bareCurrency(budget.currency) !== bareCurrency(o.currency)) return null;
  const has = (key: 'planned' | 'actual') => budget.measures.some((m) => m.key === key && m.available);
  if (!has('planned') || (budget.totals.planned === 0 && budget.totals.actual === 0)) return null;
  const paid = has('actual') ? budget.totals.actual : null;
  return { currency: budget.currency, spending: budget.totals.planned, granted: o.totals.granted, toFund: roundAmount(budget.totals.planned - o.totals.granted), paid, cash: paid === null ? null : roundAmount(o.totals.received - paid) };
}

/** Jours déjà facturés ; tous les financements au temps passé partagent les mêmes jours. */
export const daysBilled = (o: IncomeOverview): number => roundAmount(o.payments.filter((p) => p.status !== 'dropped').reduce((n, p) => n + (p.days ?? 0), 0));
/** Jours passés sur le projet et pas encore facturés. */
export const daysToBill = (o: IncomeOverview, spent: number): number => Math.max(0, roundAmount(spent - daysBilled(o)));

/* ------------------------------------------------------------------ Mots communs à l'écran, au fichier et à l'encart */

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = { planned: 'Prévue', asked: 'Demandée ou facturée', partial: 'Reçue en partie', received: 'Reçue', dropped: 'Annulée' };
export const FUNDING_STATUS_LABELS: Record<FundingStatus, string> = { toAsk: 'Pas encore demandé', wanted: 'Pas encore accordé', granted: 'Accordé', closed: 'Soldé', dropped: 'Refusé' };
export const PROOF_STATUS_LABELS: Record<ProofStatus, string> = { none: '—', waiting: 'À remettre', soon: 'Bientôt à remettre', late: 'En retard', sent: 'Remis' };

export interface IncomeFigure {
  key: string;
  label: string;
  value: string | number;
  tone?: 'warning' | 'danger';
}

export function incomeFigures(o: IncomeOverview): IncomeFigure[] {
  const money = (v: number) => `${formatMoney(v)} ${o.currency}`;
  return [
    { key: 'granted', label: 'Accordé', value: money(o.totals.granted) },
    ...(o.totals.wanted > 0 ? [{ key: 'wanted', label: 'Demandé, pas encore accordé', value: money(o.totals.wanted) }] : []),
    ...(o.totals.toAsk > 0 ? [{ key: 'toAsk', label: 'Pas encore demandé', value: money(o.totals.toAsk) }] : []),
    { key: 'received', label: 'Reçu', value: money(o.totals.received) },
    { key: 'remaining', label: 'Reste à recevoir', value: money(o.totals.remaining) },
    { key: 'late', label: 'En retard', value: o.counts.late === 0 ? 0 : money(o.totals.late), ...(o.counts.late > 0 ? { tone: 'warning' as const } : {}) },
  ];
}
