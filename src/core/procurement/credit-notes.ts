/**
 * Avoir d'un fournisseur (D-1215) : une facture dont le montant est négatif, marquée par une donnée de l'outil, comme les paiements partiels
 * (D-818). Le budget, le marché, les listes et les fichiers l'additionnent donc sans règle à part, et aucune méthode n'a à le déclarer : la marque
 * lève le minimum de 0 que les méthodes donnent au montant d'une facture (`domain/signed-amount.ts`).
 */
import type { ProcurementPieceTypeConfig } from '../contracts/api/procurement';
import type { FieldValues, Item } from '../contracts/entities';
import { PosError } from '../contracts/errors';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { definitionsFor, type SigningFieldDef } from '../domain/signed-amount';
import { roundAmount } from '../finance/format';
import { ITEM_VAT, itemVat, vatMarks, type Vat, type VatBasis } from '../vat/convert';
import { num } from './amounts';
import type { GestureCall } from './gestures';

export const CREDIT_FIELD = 'outil_avoir';
export const CREDIT_LABEL = 'Avoir';
const DEF: FieldDef = { key: CREDIT_FIELD, label: CREDIT_LABEL, type: 'boolean' };
/** Lien simple, montré dans « Éléments reliés » des deux fiches. */
const LINK = 'relates';
export const CREDIT_AMOUNT_HINT = 'Somme rendue par le fournisseur, écrite avec le signe moins. Exemple : −200.';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Bloc lu tel qu'écrit ; ne lève jamais. */
export function creditToolFields(def: MethodDefinition | undefined, typeKey: string): FieldDef[] {
  const block = isRecord(def?.modules) ? def.modules.procurement : undefined;
  const pieces = isRecord(block) && Array.isArray(block.pieces) ? block.pieces : [];
  const cfg: unknown = pieces.find((p) => isRecord(p) && p.kind === 'invoice' && p.typeKey === typeKey);
  const own = (def?.objectTypes ?? []).find((t) => t.key === typeKey)?.fields ?? [];
  if (!isRecord(cfg) || typeof cfg.amountField !== 'string' || own.some((f) => f.key === CREDIT_FIELD)) return [];
  const mark: SigningFieldDef = { ...DEF, turns: cfg.amountField };
  return [mark];
}

export const creditToolFieldDef = (key: string): FieldDef | undefined => (key === CREDIT_FIELD ? { ...DEF } : undefined);

export const isCreditNote = (fields: FieldValues): boolean => fields[CREDIT_FIELD] === true;

/** Facture ou avoir d'une même commande ou d'une même ligne : ce qu'il compte, avec son signe. */
export interface Billed {
  amount: number;
  credit: boolean;
  orderId: string | null;
}

/**
 * Parmi ces pièces, la somme (positive) des avoirs qui **baissent le prix** : ce qui est commandé ne sera pas payé en entier. Un avoir du montant
 * d'une facture de la même commande l'annule, d'ordinaire pour la refaire : la commande reste alors à facturer, et lui ne baisse rien.
 */
export function priceCredits(list: readonly Billed[]): number {
  const bills = list.filter((x) => !x.credit && x.amount > 0);
  let sum = 0;
  for (const credit of list.filter((x) => x.credit && x.amount < 0)) {
    // Un centime : l'arrondi de la TVA, chacun converti de son côté.
    const same = bills.findIndex((b) => b.orderId === credit.orderId && Math.abs(b.amount + credit.amount) < 0.011);
    if (same >= 0) bills.splice(same, 1);
    else sum = roundAmount(sum - credit.amount);
  }
  return sum;
}

/** Le type tel qu'il vaut pour cet élément : un avoir porte son nom, et son montant s'écrit avec le signe moins. Le même type pour tout autre élément. */
export function typeForItem(def: MethodDefinition, type: ObjectTypeDef, fields: FieldValues): ObjectTypeDef {
  if (!isCreditNote(fields)) return type;
  const mark = creditToolFields(def, type.key)[0] as SigningFieldDef | undefined;
  if (!mark) return type;
  return { ...type, label: CREDIT_LABEL, fields: definitionsFor([...type.fields, mark], fields).slice(0, -1).map((f) => (f.key === mark.turns ? { ...f, description: CREDIT_AMOUNT_HINT } : f)) };
}

export interface CreditNoteInput {
  title: string;
  /** Somme rendue, **positive** ; l'avoir l'écrit avec le signe moins. */
  amount: number;
  /** En quoi elle est écrite ; absent : comme la facture d'origine, sinon comme le projet. Sans TVA gérée, sans effet. */
  basis?: VatBasis | undefined;
  /** Taux en pour cent, et TVA exacte (positive) si l'avoir en porte plusieurs ; absents : ceux de la facture d'origine. */
  rate?: number | undefined;
  tax?: number | undefined;
  /** Date de l'avoir. */
  date?: string | undefined;
  /** Autres informations de la méthode ; elles passent avant celles de la facture d'origine. */
  fields?: FieldValues | undefined;
}

/** Ce que l'avoir reprend de sa facture : marché, commande, fournisseur, ligne de budget. */
const sharedKeys = (cfg: ProcurementPieceTypeConfig): string[] => [cfg.contractField, cfg.orderField, cfg.supplierField, cfg.budgetLineField].filter((k): k is string => k !== undefined);

const defined = (fields: FieldValues): FieldValues => Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== null && v !== undefined && v !== ''));

/** Valeurs de l'avoir, telles qu'elles s'écrivent. */
export function creditNoteFields(cfg: ProcurementPieceTypeConfig, invoice: Pick<Item, 'fields'> | null, input: CreditNoteInput, vat: Vat | null): FieldValues {
  const amount = roundAmount(input.amount);
  if (!Number.isFinite(input.amount) || amount <= 0) throw new PosError('VALIDATION', 'Écrivez la somme de l’avoir, plus grande que zéro.');
  const fields: FieldValues = {
    ...defined(Object.fromEntries(sharedKeys(cfg).map((k) => [k, invoice?.fields[k] ?? null]))),
    ...(cfg.dateField && input.date ? { [cfg.dateField]: input.date } : {}),
    ...defined(input.fields ?? {}),
    [cfg.amountField]: -amount,
    [CREDIT_FIELD]: true,
  };
  // Même saisie et même taux que la facture ; ce qu'elle laisse au réglage du projet, l'avoir l'y laisse aussi.
  const own = vatMarks(invoice?.fields ?? {});
  const exact = num(own, ITEM_VAT.amount);
  delete own[ITEM_VAT.amount];
  Object.assign(fields, own);
  if (input.basis !== undefined) fields[ITEM_VAT.entered] = input.basis;
  if (input.rate !== undefined) fields[ITEM_VAT.rate] = input.rate;
  if (input.tax !== undefined) fields[ITEM_VAT.amount] = -roundAmount(input.tax);
  else if (exact !== null && input.rate === undefined) {
    // Une facture à plusieurs taux : l'avoir porte la même part de sa TVA exacte ; écrit dans l'autre base, il en garde le taux.
    const from = vat && itemVat(vat, invoice!.fields, cfg.amountField);
    const billed = num(invoice!.fields, cfg.amountField);
    if (from && input.basis !== undefined && input.basis !== from.entered) fields[ITEM_VAT.rate] = from.rate;
    else if (billed) fields[ITEM_VAT.amount] = -roundAmount((exact * amount) / billed);
  }
  return fields;
}

/** Ce que désigne la facture est à la corbeille ou effacé : l'avoir ne peut pas le désigner. `free` : un fournisseur peut être un simple texte, jamais « parti ». */
async function isGone(call: GestureCall, value: FieldValues[string] | undefined, free: boolean): Promise<boolean> {
  if (typeof value !== 'string' || value === '') return false;
  try {
    return !!(await call('items.get', { id: value })).deletedAt;
  } catch (e) {
    if (free) return false;
    if ((e as { code?: unknown }).code === 'NOT_FOUND') return true;
    throw e;
  }
}

/** Ce que la facture désigne et que l'avoir n'a pas pu reprendre, à dire à la personne : clés de champ. */
export const leftOnInvoice = (cfg: ProcurementPieceTypeConfig, invoice: Pick<Item, 'fields'>, made: Pick<Item, 'fields'>): string[] =>
  Object.keys(defined(Object.fromEntries(sharedKeys(cfg).map((k) => [k, invoice.fields[k] ?? null])))).filter((k) => made.fields[k] === undefined || made.fields[k] === null);

/**
 * Ajoute un avoir, relié à sa facture quand elle est connue (`invoice`, du même projet). Deux écritures : l'appelant passe l'appel d'un lot. La
 * facture n'est pas modifiée : l'avoir se vérifie puis se règle comme elle, remboursé ou déduit d'un paiement.
 */
export async function addCreditNote(call: GestureCall, projectId: string, cfg: ProcurementPieceTypeConfig, invoice: Pick<Item, 'id' | 'fields'> | null, input: CreditNoteInput, vat: Vat | null = null): Promise<Item> {
  if (cfg.kind !== 'invoice') throw new PosError('VALIDATION', 'Un avoir s’ajoute sur une facture.');
  const fields = creditNoteFields(cfg, invoice, input, vat);
  for (const key of sharedKeys(cfg)) if (input.fields?.[key] === undefined && (await isGone(call, fields[key], key === cfg.supplierField))) delete fields[key];
  const made = await call('items.create', { projectId, typeKey: cfg.typeKey, title: input.title, fields });
  if (invoice) await call('links.create', { projectId, fromId: made.id, toId: invoice.id, kind: LINK });
  return made;
}
