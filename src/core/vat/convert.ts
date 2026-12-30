/**
 * TVA (D-1150 à D-1154) : règles de conversion entre hors taxes et toutes taxes comprises. Fonctions pures, sans configuration de méthode.
 *
 * - Un montant écrit n'est jamais réécrit : la conversion se fait à la lecture, d'après ce que la fiche et le projet disent de lui.
 * - Le projet dit comment il suit ses montants, ce que valent les montants sans précision, et le taux habituel. Sans ce réglage, rien ne change.
 * - Un élément peut dire autre chose : sa saisie (HT ou TTC), son taux, ou la TVA exacte d'une pièce qui porte plusieurs taux.
 * - Un montant se convertit au centime ; un prix unitaire garde ses décimales, c'est la ligne qui s'arrondit.
 */
import type { VatRoundings } from '../contracts/api/finance';
import type { FieldValues } from '../contracts/entities';
import type { FieldDef } from '../contracts/method';
import { roundAmount } from '../finance/format';

export type { VatRoundings };

export type VatBasis = 'ht' | 'ttc';
export const VAT_BASIS_LABELS: Record<VatBasis, string> = { ht: 'HT', ttc: 'TTC' };
export const VAT_RATE_MAX = 100;
/** Écart admis entre deux montants convertis chacun de leur côté. */
export const VAT_SLACK = 0.01;
/**
 * Écart admis entre deux sommes dont `converted` montants ont été convertis puis arrondis chacun de leur côté (D-1216) : un demi-centime pour
 * chacun. Sans montant converti, aucun écart n'est admis.
 */
export const vatSlack = (converted: number): number => Math.ceil(converted / 2) / 100;
/** Écart admis entre deux mesures : leurs seuls arrondis, jamais ceux d'une troisième. */
export const slackBetween = (r: VatRoundings | undefined, a: keyof VatRoundings, b: keyof VatRoundings): number => vatSlack((r?.[a] ?? 0) + (r?.[b] ?? 0));
/** Arrondis de plusieurs lignes ou pièces, mesure par mesure ; absent s'il n'y en a aucun. */
export function sumRoundings(list: Iterable<VatRoundings | undefined>): VatRoundings | undefined {
  const out: VatRoundings = {};
  for (const r of list) for (const k of Object.keys(r ?? {}) as (keyof VatRoundings)[]) if (r![k]) out[k] = (out[k] ?? 0) + r![k]!;
  return Object.keys(out).length > 0 ? out : undefined;
}
/** Vrai dépassement : au-delà de l'écart que l'arrondi de la TVA explique. */
export const exceeds = (amount: number, limit: number, slack = 0): boolean => (slack > 0 ? amount - limit > slack + 0.001 : amount > limit);
/** Reste à montrer : un manque que l'arrondi de la TVA explique est un reste nul. */
export const remainder = (rest: number, slack = 0): number => (rest < 0 && !exceeds(0, rest, slack) ? 0 : rest);

/** Données de l'outil sur la fiche du projet : aucune méthode n'a à les déclarer. */
export const PROJECT_VAT = { tracked: 'outil_tva_suivi', entered: 'outil_tva_saisie', rate: 'outil_tva_taux' } as const;
/** Données de l'outil sur un élément qui porte un montant. */
export const ITEM_VAT = { entered: 'outil_tva_saisi', rate: 'outil_tva_taux', amount: 'outil_tva_montant' } as const;

const options = [
  { key: 'ht', label: 'Hors taxes (HT)' },
  { key: 'ttc', label: 'Toutes taxes comprises (TTC)' },
];
export const PROJECT_VAT_DEFS: readonly FieldDef[] = [
  { key: PROJECT_VAT.tracked, label: 'TVA : montants suivis en', type: 'enum', options },
  { key: PROJECT_VAT.entered, label: 'TVA : montants sans précision', type: 'enum', options },
  { key: PROJECT_VAT.rate, label: 'TVA : taux habituel (%)', type: 'number', min: 0, max: VAT_RATE_MAX },
];
export const ITEM_VAT_DEFS: readonly FieldDef[] = [
  { key: ITEM_VAT.entered, label: 'TVA : montants écrits en', type: 'enum', options },
  { key: ITEM_VAT.rate, label: 'TVA : taux (%)', type: 'number', min: 0, max: VAT_RATE_MAX },
];
/** Seulement sur une pièce d'achat : une facture peut porter plusieurs taux. */
export const PIECE_VAT_DEF: FieldDef = { key: ITEM_VAT.amount, label: 'TVA : montant exact', type: 'number' };

export interface Vat {
  /** Ce que montrent le budget et les achats. */
  tracked: VatBasis;
  /** Ce que vaut un montant dont la fiche ne dit rien, enveloppe du projet comprise. */
  entered: VatBasis;
  /** Taux habituel, en pour cent. */
  rate: number;
}

const basisIn = (v: unknown): VatBasis | null => (v === 'ht' || v === 'ttc' ? v : null);
const rateIn = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= VAT_RATE_MAX ? v : null);
const amountIn = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Réglage du projet ; `null` : la TVA n'y est pas gérée, chaque montant compte tel qu'écrit. */
export function vatOf(projectFields: FieldValues | undefined): Vat | null {
  const tracked = basisIn(projectFields?.[PROJECT_VAT.tracked]);
  const rate = rateIn(projectFields?.[PROJECT_VAT.rate]);
  if (tracked === null || rate === null) return null;
  return { tracked, entered: basisIn(projectFields![PROJECT_VAT.entered]) ?? tracked, rate };
}

/** Devise sans « HT » ni « TTC » : une méthode a pu l'écrire elle-même dans sa devise. */
export const bareCurrency = (currency: string): string => currency.replace(/\s+(?:HT|TTC)$/u, '');
export const basisCurrency = (currency: string, basis: VatBasis): string => `${bareCurrency(currency)} ${VAT_BASIS_LABELS[basis]}`;
/** Devise des montants suivis : elle dit toujours s'ils sont HT ou TTC quand la TVA est gérée. */
export const trackedCurrency = (currency: string, vat: Vat | null): string => (vat ? basisCurrency(currency, vat.tracked) : currency);

/** Ce que l'on sait d'un élément : sa saisie, et combien de TTC pour 1 de HT. */
export interface ItemVat {
  entered: VatBasis;
  /** Taux appliqué, en pour cent (celui que donne la TVA exacte, si elle vaut). */
  rate: number;
  ratio: number;
  /** TVA exacte écrite et retenue. */
  exact: number | null;
  /** TVA exacte écrite, mais impossible pour ce montant : le taux compte à sa place. */
  wrongAmount: boolean;
}

/** TVA exacte possible : de même sens que le montant hors taxes, et au plus égale à lui. */
function exactRatio(entered: VatBasis, amount: number, tax: number): number | null {
  const net = entered === 'ht' ? amount : amount - tax;
  if (net === 0) return null;
  const share = tax / net;
  return share >= 0 && share <= VAT_RATE_MAX / 100 ? 1 + share : null;
}

/** `main` : montant auquel se rapporte la TVA exacte ; `parent` : fiche dont l'élément reprend la saisie et le taux s'il n'en dit rien, TVA exacte de `parentMain` comprise. */
export function itemVat(vat: Vat, fields: FieldValues, main?: string, parent?: FieldValues, parentMain?: string): ItemVat {
  const above = parent && itemVat(vat, parent, parentMain);
  const entered = basisIn(fields[ITEM_VAT.entered]) ?? above?.entered ?? vat.entered;
  const own = rateIn(fields[ITEM_VAT.rate]);
  const rate = own ?? above?.rate ?? vat.rate;
  const ratio = own === null && above ? above.ratio : 1 + rate / 100;
  const tax = main === undefined ? null : amountIn(fields[ITEM_VAT.amount]);
  const amount = main === undefined ? null : amountIn(fields[main]);
  if (tax !== null && amount !== null) {
    const known = exactRatio(entered, amount, tax);
    if (known !== null) return { entered, rate: roundAmount((known - 1) * 100), ratio: known, exact: tax, wrongAmount: false };
    return { entered, rate, ratio, exact: null, wrongAmount: true };
  }
  return { entered, rate, ratio, exact: null, wrongAmount: false };
}

/** Sans arrondi au centime ; seul le bruit du calcul binaire est retiré (3 × 1,055 donnerait 3,16499…, donc 3,16 au lieu de 3,17). */
export const convert = (n: number, from: VatBasis, to: VatBasis, ratio: number): number => (from === to ? n : Number((to === 'ttc' ? n * ratio : n / ratio).toPrecision(13)));
const FINE = 10_000;
/**
 * Valeur à écrire dans l'autre base : quatre décimales, pour qu'elle se relise au centime près dans la base d'où elle vient. Une somme de
 * 100,05 € TTC à 20 % s'écrit 83,375 et non 83,38, qui se relirait 100,06.
 */
export const fineAmount = (n: number): number => Math.round((n + Number.EPSILON) * FINE) / FINE;

/** Montant sans fiche à lui (enveloppe, demande de changement, coût d'un risque), dans la base du suivi. */
export function trackedEnvelope<T extends number | null>(vat: Vat | null, value: T): T {
  return vat === null || value === null || vat.entered === vat.tracked ? value : (roundAmount(convert(value, vat.entered, vat.tracked, 1 + vat.rate / 100)) as T);
}

/** Ce que la fiche dit de sa TVA : ses montants ne vont pas ailleurs sans lui. */
export const vatMarks = (fields: FieldValues): FieldValues => Object.fromEntries(Object.values(ITEM_VAT).flatMap((k) => (fields[k] === undefined || fields[k] === null ? [] : [[k, fields[k]]])));
