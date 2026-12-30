/**
 * Montants d'un projet lus dans une même base (D-1151) : chaque élément est rendu avec ses montants en HT ou en TTC, puis tous les calculs du
 * budget et des achats s'appliquent sans rien savoir de la TVA. Les éléments donnés ne sont jamais modifiés, et rien n'est enregistré.
 */
import { BUDGET_LINE_TOOL_FIELDS } from '../contracts/api/finance';
import type { ProcurementPieceTypeConfig } from '../contracts/api/procurement';
import type { FieldValues, Item } from '../contracts/entities';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { resolveFinanceConfig } from '../finance/config';
import { roundAmount } from '../finance/format';
import { invoiceAmounts } from '../procurement/amounts';
import { resolveProcurementConfig } from '../procurement/config';
import { convertedPayments } from '../procurement/payments';
import { convert, fineAmount, ITEM_VAT, ITEM_VAT_DEFS, itemVat, PIECE_VAT_DEF, PROJECT_VAT_DEFS, vatOf, type ItemVat, type Vat, type VatBasis } from './convert';

/** Ce qu'une sorte d'élément porte comme argent. */
export interface MoneyPlan {
  /** Montants, au centime. */
  amounts: string[];
  /** Prix unitaires, gardés avec leurs décimales. */
  prices: string[];
  /** Répartition écrite « année : montant ». */
  split?: string;
  /** Montant auquel se rapporte une TVA exacte (pièces d'achat). */
  main?: string;
  /** Champ qui désigne l'élément dont la saisie et le taux valent à défaut (commande d'une ligne, marché d'un avenant). */
  parent?: string;
  /** Montant de cet autre élément : sa TVA exacte vaut alors aussi ici. */
  parentMain?: string;
  /** Devise du budget ou des achats, pour un champ qui n'écrit pas la sienne. */
  currency?: string;
  /** Facture : ses paiements suivent. */
  invoice?: ProcurementPieceTypeConfig;
}

const keys = (...list: (string | undefined)[]): string[] => list.filter((k): k is string => k !== undefined);

export const piecePlan = (cfg: ProcurementPieceTypeConfig): MoneyPlan => ({
  amounts: keys(cfg.amountField, cfg.depositField, cfg.penaltyField, cfg.retentionField),
  prices: [],
  ...(cfg.amountField ? { main: cfg.amountField } : {}),
  ...(cfg.kind === 'invoice' ? { invoice: cfg } : {}),
});

const PLANS = new WeakMap<MethodDefinition, ReadonlyMap<string, MoneyPlan>>();

/** Sortes d'éléments à montants d'une méthode : lignes du budget, virements, marchés, avenants, pièces et lignes de commande. */
export function moneyPlans(def: MethodDefinition): ReadonlyMap<string, MoneyPlan> {
  const known = PLANS.get(def);
  if (known) return known;
  const plans = new Map<string, MoneyPlan>();
  let currency: string | undefined;
  const add = (typeKey: string, own: MoneyPlan) => {
    const plan = currency === undefined ? own : { ...own, currency };
    const before = plans.get(typeKey);
    plans.set(typeKey, before ? { ...before, ...plan, amounts: [...new Set([...before.amounts, ...plan.amounts])], prices: [...new Set([...before.prices, ...plan.prices])] } : plan);
  };
  const budget = resolveFinanceConfig(def).config?.budget;
  const T = BUDGET_LINE_TOOL_FIELDS;
  currency = budget?.currency;
  for (const c of budget?.types ?? []) {
    add(c.typeKey, {
      amounts: keys(c.plannedField, c.committedField, c.actualField, c.quoteAmountField, c.forecastField, c.overrunCostField, T.cost, T.treated, T.committed),
      prices: keys(c.unitPriceField),
      ...(c.plannedSplitField ? { split: c.plannedSplitField } : {}),
    });
  }
  if (budget?.transfers) add(budget.transfers.typeKey, { amounts: [budget.transfers.amountField], prices: [] });
  const buying = resolveProcurementConfig(def).config;
  currency = buying?.currency;
  for (const c of buying?.contracts ?? []) add(c.typeKey, { amounts: keys(c.initialAmountField, c.ceilingField), prices: [] });
  for (const c of buying?.amendments ?? []) add(c.typeKey, { amounts: keys(c.amountField), prices: [], ...(c.contractField ? { parent: c.contractField } : {}) });
  for (const c of buying?.pieces ?? []) add(c.typeKey, piecePlan(c));
  for (const c of buying?.orderLines ?? []) {
    if (!c.unitPriceField) continue;
    const orderType = def.objectTypes.find((t) => t.key === c.typeKey)?.fields.find((f) => f.key === c.orderField)?.refType;
    const parentMain = buying?.pieces?.find((p) => p.typeKey === orderType)?.amountField;
    add(c.typeKey, { amounts: [], prices: [c.unitPriceField], ...(c.orderField ? { parent: c.orderField, ...(parentMain ? { parentMain } : {}) } : {}) });
  }
  PLANS.set(def, plans);
  return plans;
}

/* ------------------------------------------------------------------ Données de l'outil */

const undeclared = (own: readonly FieldDef[], defs: readonly FieldDef[]): FieldDef[] => defs.filter((d) => !own.some((f) => f.key === d.key)).map((d) => ({ ...d }));

/** Ne lève jamais : une méthode mal formée n'a simplement pas de TVA. */
export function vatToolFields(def: MethodDefinition | undefined, typeKey: string): FieldDef[] {
  if (!def) return [];
  try {
    const plan = moneyPlans(def).get(typeKey);
    return plan ? undeclared(def.objectTypes.find((t) => t.key === typeKey)?.fields ?? [], plan.main ? [...ITEM_VAT_DEFS, PIECE_VAT_DEF] : ITEM_VAT_DEFS) : [];
  } catch {
    return [];
  }
}

export const vatToolFieldDef = (key: string): FieldDef | undefined => {
  const found = [...ITEM_VAT_DEFS, PIECE_VAT_DEF].find((d) => d.key === key);
  return found && { ...found };
};

/** Champs de la fiche du projet, avec le réglage de la TVA quand la méthode suit un budget ou des achats. */
export function projectSheetFields(def: MethodDefinition): FieldDef[] {
  let money = false;
  try {
    money = moneyPlans(def).size > 0;
  } catch {
    money = false;
  }
  return money ? [...def.projectFields, ...undeclared(def.projectFields, PROJECT_VAT_DEFS)] : def.projectFields;
}

/** Types de la méthode avec la TVA de leurs éléments : une copie ou un déplacement l'emporte. */
export const typesWithVat = (def: MethodDefinition): ObjectTypeDef[] =>
  def.objectTypes.map((t) => {
    const more = vatToolFields(def, t.key);
    return more.length > 0 ? { ...t, fields: [...t.fields, ...more] } : t;
  });

/* ------------------------------------------------------------------ Conversion */

/** Même écriture que la lecture du budget (`budget-years.ts`) : une liste qu'il refuse ne devient pas lisible ici. */
const ENTRY = /^(\s*\d{4}\s*:\s*)(\d{1,3}(?:[\u0020\u00a0\u202f]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)((?:[\u0020\u00a0\u202f\u2009]?€)?\s*)$/;

/** Répartition par année : chaque part suit, et leur somme reste celle du total converti. Une liste illisible reste telle quelle. */
function convertedSplit(text: string, turn: (n: number) => number): string {
  const parts = text.split(/[;\n\r]+/).filter((p) => p.trim() !== '');
  let [before, after] = [0, 0];
  const out: string[] = [];
  for (const part of parts) {
    const m = ENTRY.exec(part);
    if (!m) return text;
    before += Number(m[2]!.replace(/[\u0020\u00a0\u202f]/g, '').replace(',', '.'));
    const sum = roundAmount(turn(before));
    out.push(`${m[1]!.trim()} ${roundAmount(sum - after)}`);
    after = sum;
  }
  return out.join(' ; ');
}

/** Champs d'un élément, ses montants dans la base demandée. */
export function convertedFields(plan: MoneyPlan, fields: FieldValues, x: ItemVat, to: VatBasis): FieldValues {
  const out = amountsIn(plan, fields, x, to);
  const invoice = plan.invoice;
  if (!invoice) return out;
  const toPayIn = (basis: VatBasis) => invoiceAmounts(invoice, basis === to ? out : amountsIn(plan, fields, x, basis)).toPay;
  return { ...out, ...convertedPayments(fields, { from: x.entered, to, turn: (n, a, b) => convert(n, a, b, x.ratio), toPayIn }) };
}

function amountsIn(plan: MoneyPlan, fields: FieldValues, x: ItemVat, to: VatBasis): FieldValues {
  if (x.entered === to || x.ratio === 1) return fields;
  const turn = (n: number) => convert(n, x.entered, to, x.ratio);
  const out: FieldValues = { ...fields };
  for (const k of plan.amounts) if (typeof fields[k] === 'number') out[k] = roundAmount(turn(fields[k] as number));
  for (const k of plan.prices) if (typeof fields[k] === 'number') out[k] = turn(fields[k] as number);
  if (plan.split && typeof fields[plan.split] === 'string') out[plan.split] = convertedSplit(fields[plan.split] as string, turn);
  return out;
}

type Fielded = Pick<Item, 'id' | 'typeKey' | 'fields'>;
type ParentOf = (id: string) => FieldValues | undefined;

/** Saisie et taux d'un élément à montants ; `null` : cette sorte d'élément n'en porte pas. */
export function vatOfItem(def: MethodDefinition, vat: Vat, item: Pick<Item, 'typeKey' | 'fields'>, parentOf?: ParentOf): ItemVat | null {
  const plan = moneyPlans(def).get(item.typeKey);
  if (!plan) return null;
  const parent = plan.parent ? item.fields[plan.parent] : undefined;
  return itemVat(vat, item.fields, plan.main, typeof parent === 'string' ? parentOf?.(parent) : undefined, plan.parentMain);
}

export function convertedItem<T extends Fielded>(def: MethodDefinition, vat: Vat, item: T, to: VatBasis, parentOf?: ParentOf): T {
  const plan = moneyPlans(def).get(item.typeKey);
  const x = plan && vatOfItem(def, vat, item, parentOf);
  return plan && x ? { ...item, fields: convertedFields(plan, item.fields, x, to) } : item;
}

/** Tous les éléments, montants dans la base du suivi ; sans réglage, les mêmes éléments. */
export function trackedItems<T extends Fielded>(def: MethodDefinition, items: readonly T[], vat: Vat | null): T[] {
  if (!vat) return items as T[];
  const parentOf = parentsIn(items);
  return items.map((i) => convertedItem(def, vat, i, vat.tracked, parentOf));
}

/** Éléments dont les montants changent de base à la lecture, donc arrondis à part (D-1216). */
export function convertedIds(def: MethodDefinition, items: readonly Fielded[], vat: Vat | null): ReadonlySet<string> {
  if (!vat) return new Set();
  const parentOf = parentsIn(items);
  const turned = (i: Fielded) => {
    const x = vatOfItem(def, vat, i, parentOf);
    return x !== null && x.entered !== vat.tracked && x.ratio !== 1;
  };
  return new Set(items.filter(turned).map((i) => i.id));
}

export function parentsIn(items: readonly Fielded[]): ParentOf {
  let byId: Map<string, FieldValues> | undefined;
  return (id) => (byId ??= new Map(items.map((i) => [i.id, i.fields]))).get(id);
}

/** Montant calculé dans la base du suivi, tel qu'il s'écrit sur l'élément. */
export function writtenAmount(def: MethodDefinition, vat: Vat | null, item: Pick<Item, 'typeKey' | 'fields'>, n: number): number {
  const x = vat && vatOfItem(def, vat, item);
  return !vat || !x || x.entered === vat.tracked || x.ratio === 1 ? n : fineAmount(convert(n, vat.tracked, x.entered, x.ratio));
}

/** Montant écrit dans la saisie habituelle du projet, pour un élément neuf : l'inverse de la lecture. */
export const newAmount = (vat: Vat | null, n: number, from: VatBasis | undefined = vat?.tracked): number =>
  !vat || from === undefined || from === vat.entered ? n : roundAmount(convert(n, from, vat.entered, 1 + vat.rate / 100));

/**
 * Élément qui quitte son projet : sa saisie et son taux sont écrits sur lui, car le réglage de l'autre projet peut différer. Sans TVA gérée
 * ici, rien n'est ajouté : personne n'a dit ce que valent ses montants.
 */
export function withOwnVat<T extends Fielded>(def: MethodDefinition, projectFields: FieldValues, item: T, parentOf?: ParentOf): T {
  const vat = vatOf(projectFields);
  const x = vat && vatOfItem(def, vat, item, parentOf);
  if (!x) return item;
  const rate = item.fields[ITEM_VAT.rate] ?? (x.exact === null ? x.rate : vat!.rate);
  return { ...item, fields: { ...item.fields, [ITEM_VAT.entered]: x.entered, [ITEM_VAT.rate]: rate } };
}
