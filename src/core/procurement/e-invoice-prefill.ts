/**
 * De la facture électronique lue à la facture du projet (D-1331, D-1332) : ce qui se retrouve seul (fournisseur, commande, marché, double) et ce qui
 * s'écrit. Rien n'est deviné au-delà d'une même écriture : dans le doute, la personne choisit.
 */
import type { EInvoice, ProcurementPieceTypeConfig, ProcurementSummary } from '../contracts/api/procurement';
import type { SupplierCard } from '../contracts/api/suppliers';
import type { FieldValues, Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { findType } from '../domain/method-model';
import { searchFold } from '../domain/search-text';
import { roundAmount } from '../finance/format';
import { SupplierDirectory, supplierKey } from '../suppliers';
import { bareCurrency, convert, fineAmount, ITEM_VAT, type Vat, type VatBasis } from '../vat';
import type { CreditNoteInput } from './credit-notes';
import { values } from './gestures';

const EINVOICE_TITLES = { invoice: 'Facture', deposit: 'Facture d’acompte', corrected: 'Facture rectificative', credit: 'Avoir' } as const;
export const eInvoiceTitle = (inv: Pick<EInvoice, 'kind' | 'number'>): string => `${EINVOICE_TITLES[inv.kind]} ${inv.number}`;

/**
 * Champ du numéro de facture : la configuration des achats n'en désigne pas. Celui de l'exemple et des méthodes fournies, sinon un champ de texte de
 * ce nom. Le titre de la facture porte toujours le numéro.
 */
export function invoiceNumberField(def: MethodDefinition, typeKey: string): string | undefined {
  const texts = (findType(def, typeKey)?.fields ?? []).filter((f) => f.type === 'text' && !f.formula);
  return (texts.find((f) => f.key === 'numero_facture') ?? texts.find((f) => /^(numero|n°) de (la )?facture$/.test(searchFold(f.label).trim())))?.key;
}

/* ------------------------------------------------------------------ Rapprochements */

const SIGNS: Record<string, readonly string[]> = { EUR: ['€', 'eur', 'euro', 'euros'], USD: ['$', 'usd'], GBP: ['£', 'gbp'], CHF: ['chf'] };
/** La devise du projet est un texte libre : seules les écritures connues comptent, « k€ » n'est donc pas l'euro. */
export function sameCurrency(code: string, shown: string): boolean {
  const own = bareCurrency(shown).trim().toLowerCase();
  return own === code.toLowerCase() || (SIGNS[code]?.includes(own) ?? false);
}

const folded = (text: string): string => searchFold(text).trim();
/** `text` cite cette référence en entier : « F-118 » n'est pas dans « F-1184 », ni « 118 » dans « F-118 ». */
export function cites(text: string, reference: string): boolean {
  const [whole, part] = [folded(text), folded(reference)];
  if (part.length < 3) return whole === part && part !== '';
  const joined = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}/_-]/u.test(c);
  for (let i = whole.indexOf(part); i >= 0; i = whole.indexOf(part, i + 1)) if (!joined(whole[i - 1]) && !joined(whole[i + part.length])) return true;
  return false;
}

export interface EInvoiceGuess {
  supplierId: string | null;
  orderId: string | null;
  contractId: string | null;
  /** Facture déjà dans le projet, avec ce numéro et ce fournisseur. */
  double: { id: string; ref: string } | null;
  /** Avoir : la facture du projet qu'il cite. */
  originalId: string | null;
}

const only = <T,>(list: readonly T[]): T | null => (list.length === 1 ? list[0]! : null);

export function guessEInvoice(def: MethodDefinition, s: Pick<ProcurementSummary, 'pieces' | 'suppliers' | 'contracts'>, items: readonly Pick<Item, 'id' | 'fields'>[], cards: readonly SupplierCard[], inv: EInvoice): EInvoiceGuess {
  const directory = new SupplierDirectory(cards);
  /** Deux écritures réunies dans l'annuaire désignent le même fournisseur. */
  const identity = (name: string): string => directory.find(name)?.id ?? supplierKey(name);
  const sellers = [inv.seller, inv.sellerOther].flatMap((n) => (n === null ? [] : [identity(n)]));
  const supplierId = sellers.map((k) => only(s.suppliers.filter((x) => identity(x.title) === k))).find((x) => x !== null)?.id ?? null;
  const live = s.pieces.filter((p) => !p.excluded);
  const order = inv.order === null ? null : only(live.filter((p) => p.kind === 'order' && (folded(p.ref) === folded(inv.order!) || cites(p.title, inv.order!))));
  const contract = inv.contract === null ? null : only(s.contracts.filter((c) => !c.excluded && [c.ref, c.number ?? ''].some((x) => folded(x) === folded(inv.contract!))));
  const fieldsOf = new Map(items.map((i) => [i.id, i.fields]));
  const numbered = (number: string, credit: boolean) => (p: (typeof live)[number]): boolean => {
    if (p.kind !== 'invoice' || (p.credit === true) !== credit) return false;
    const field = invoiceNumberField(def, p.typeKey);
    const own = field ? fieldsOf.get(p.id)?.[field] : undefined;
    const same = typeof own === 'string' && own.trim() !== '' ? folded(own) === folded(number) : cites(p.title, number);
    // Deux fournisseurs peuvent avoir le même numéro ; sans fournisseur écrit d'un côté, mieux vaut prévenir.
    return same && (p.supplier === null || sellers.length === 0 || sellers.includes(identity(p.supplier.label)));
  };
  const credit = inv.kind === 'credit';
  const double = live.find(numbered(inv.number, credit));
  const original = credit && inv.previous !== null ? only(live.filter(numbered(inv.previous, false))) : null;
  return { supplierId, orderId: order?.id ?? null, contractId: order?.contractId ?? contract?.id ?? null, double: double ? { id: double.id, ref: double.ref } : null, originalId: original?.id ?? null };
}

/* ------------------------------------------------------------------ Écriture */

/** Saisie de la facture : celle du projet quand il gère la TVA, sinon celle que la personne choisit. Sans HT dans le fichier, le TTC. */
export const eInvoiceBasis = (inv: Pick<EInvoice, 'net'>, vat: Vat | null, chosen: VatBasis): VatBasis => (inv.net === null ? 'ttc' : (vat?.entered ?? chosen));

/** Acompte à déduire. Une facture déjà payée en entier garde son montant : son paiement s'écrit ensuite, avec sa date. */
export const eInvoiceDeposit = (inv: Pick<EInvoice, 'prepaid' | 'toPay'>): number => (inv.prepaid > 0 && inv.toPay > 0 ? inv.prepaid : 0);

/** Ce que la facture dit de sa TVA : un seul taux qui tombe juste s'écrit comme un taux, sinon la TVA exacte. */
export function eInvoiceVatMarks(inv: Pick<EInvoice, 'net' | 'gross' | 'rates'>, basis: VatBasis): FieldValues {
  const { net, gross } = inv;
  const marks: FieldValues = { [ITEM_VAT.entered]: basis };
  if (net === null || net <= 0) return marks;
  const share = (gross - net) / net;
  if (share < 0 || share > 1) return marks;
  const rate = only(inv.rates);
  const ratio = 1 + (rate ?? 0) / 100;
  const exact = rate !== null && (basis === 'ht' ? roundAmount(convert(net, 'ht', 'ttc', ratio)) === gross : roundAmount(convert(gross, 'ttc', 'ht', ratio)) === net);
  return exact ? { ...marks, [ITEM_VAT.rate]: rate } : { ...marks, [ITEM_VAT.amount]: roundAmount(gross - net) };
}

export interface EInvoiceChoice {
  /** Fiche du fournisseur, ou son nom quand la méthode le garde en texte. */
  supplier: string | null;
  orderId: string | null;
  contractId: string | null;
  budgetLineId: string | null;
  basis: VatBasis;
  /** Faux : autre devise que le projet, aucun montant n'est écrit. */
  amounts: boolean;
  deposit: boolean;
}

/** Champs de la facture à créer ; un champ calculé ou que la méthode n'a pas n'est jamais écrit. */
export function eInvoiceFields(def: MethodDefinition, cfg: ProcurementPieceTypeConfig, vat: Vat | null, inv: EInvoice, choice: EInvoiceChoice): FieldValues {
  const basis = eInvoiceBasis(inv, vat, choice.basis);
  const marks = eInvoiceVatMarks(inv, basis);
  const paid = choice.deposit ? eInvoiceDeposit(inv) : 0;
  // L'acompte versé est en TTC : il s'écrit dans la saisie de la facture, avec son propre rapport entre HT et TTC.
  const deposit = paid === 0 || basis === 'ttc' || !inv.net ? paid : fineAmount(convert(paid, 'ttc', 'ht', inv.gross / inv.net));
  const writable = new Set((findType(def, cfg.typeKey)?.fields ?? []).filter((f) => !f.formula).map((f) => f.key));
  const own = values([
    [cfg.supplierField, choice.supplier],
    [cfg.orderField, choice.orderId],
    [cfg.contractField, choice.contractId],
    [cfg.budgetLineField, choice.budgetLineId],
    [invoiceNumberField(def, cfg.typeKey), inv.number],
    [cfg.dateField, inv.date],
    [cfg.dueField, inv.due],
    ...(choice.amounts ? ([[cfg.amountField, basis === 'ht' ? inv.net : inv.gross], [cfg.depositField, deposit || null]] as const) : []),
  ]);
  return { ...Object.fromEntries(Object.entries(own).filter(([k]) => writable.has(k))), ...(choice.amounts ? marks : {}) };
}

/** Un avoir lu, pour `addCreditNote` (D-1215), qui reprend le reste de la facture d'origine et écrit le signe moins. */
export function eInvoiceCredit(def: MethodDefinition, cfg: ProcurementPieceTypeConfig, vat: Vat | null, inv: EInvoice, choice: Omit<EInvoiceChoice, 'amounts' | 'deposit'>): CreditNoteInput {
  const basis = eInvoiceBasis(inv, vat, choice.basis);
  const marks = eInvoiceVatMarks(inv, basis);
  return {
    title: eInvoiceTitle(inv),
    amount: basis === 'ht' ? inv.net! : inv.gross,
    basis,
    rate: marks[ITEM_VAT.rate] as number | undefined,
    tax: marks[ITEM_VAT.amount] as number | undefined,
    fields: eInvoiceFields(def, cfg, vat, inv, { ...choice, amounts: false, deposit: false }),
  };
}
