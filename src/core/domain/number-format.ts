/**
 * Présentation d'un nombre et contrôle d'un texte court selon `FieldDef.format`, `unit` et `decimals` (D-595). Fonctions pures :
 * l'écran écrit avec `formatNumber`, et `withoutUnit` rend relisible ce qu'il a écrit. Un export de vue garde le nombre exact.
 */
import { fifteenDigits, roundDecimal } from './decimal';
import { NUMBER_FORMATS, TEXT_FORMATS, type Expression, type FieldDef, type FieldFormat, type FieldType } from '../contracts/method';

/** Entre un nombre et son unité : ils restent sur la même ligne (D-1491). */
const NO_BREAK = '\u00a0';
export const RATING_MAX = 5;
/** Note la plus haute qu'une méthode puisse choisir : au-delà, un nombre se lit mieux qu'une rangée d'étoiles. */
export const RATING_LIMIT = 10;
export const DEFAULT_CURRENCY = '€';

export const FORMAT_LABELS: Record<FieldFormat, string> = {
  amount: 'Montant',
  percent: 'Pourcentage',
  rating: 'Note (étoiles)',
  progress: 'Avancement (barre)',
  email: 'Adresse électronique',
  phone: 'Téléphone',
};

/** Présentations possibles pour un type de champ. */
export function formatsFor(type: FieldType): readonly FieldFormat[] {
  return type === 'number' ? NUMBER_FORMATS : type === 'text' ? TEXT_FORMATS : [];
}

/** Bornes d'un nombre : celles du champ, à défaut celles de sa présentation. */
export function numberBounds(def: Pick<FieldDef, 'format' | 'min' | 'max'>): { min?: number; max?: number } {
  const min = def.min ?? (def.format === 'rating' || def.format === 'progress' ? 0 : undefined);
  const max = def.max ?? (def.format === 'rating' ? RATING_MAX : def.format === 'progress' ? 100 : undefined);
  return { ...(min !== undefined ? { min } : {}), ...(max !== undefined ? { max } : {}) };
}

/** Texte écrit après le nombre ; vide s'il n'y en a pas. */
export function unitOf(def: Pick<FieldDef, 'format' | 'unit' | 'max'>): string {
  if (def.format === 'percent' || def.format === 'progress') return '%';
  if (def.format === 'rating') return `sur ${def.max ?? RATING_MAX}`;
  return def.unit ?? (def.format === 'amount' ? DEFAULT_CURRENCY : '');
}

/** Le champ demande-t-il une présentation ? Sinon le nombre s'écrit comme avant. */
export function isFormattedNumber(def: Pick<FieldDef, 'type' | 'format' | 'unit' | 'decimals'>): boolean {
  return def.type === 'number' && (def.format !== undefined || def.unit !== undefined || def.decimals !== undefined);
}

/** Décimales des calculs qui peuvent donner le résultat ; vide : il est seulement recopié (un champ, un coefficient d'une table). */
function placesOf(e: Expression): number[] {
  if (!('op' in e) || e.op === 'lookup') return [];
  if (e.op === 'round') return [e.digits ?? 0];
  if (e.op === 'if') return [...placesOf(e.then), ...placesOf(e.else)];
  if (e.op === 'coalesce' || e.op === 'if_error' || e.op === 'min' || e.op === 'max' || e.op === 'abs') return e.args.flatMap(placesOf);
  if (e.op === 'round_up') return [e.args[1] && 'value' in e.args[1] ? Number(e.args[1].value) || 0 : 0];
  return [2];
}

/**
 * Résultat d'un calcul tel qu'il se lit quand la méthode n'a pas choisi ses décimales : deux, ou celles que le calcul arrondit lui-même.
 * Un très petit résultat garde deux chiffres utiles (« 0,0033 ») : écrit « 0 », il passerait pour nul. La valeur enregistrée ne change pas.
 */
function readable(def: Pick<FieldDef, 'decimals' | 'formula'>, value: number): number {
  if (!def.formula || def.decimals !== undefined) return fifteenDigits(value);
  const places = placesOf(def.formula);
  if (places.length === 0) return fifteenDigits(value);
  const size = Math.abs(value);
  return size > 0 && size < 0.01 ? Number(value.toPrecision(2)) : roundDecimal(value, Math.max(2, ...places));
}

/** Unité de monnaie, seule ou suivie d'une précision : « € », « € HT », « €/jour ». « k€ » n'en est pas une : « 1,5 k€ » n'a pas de centimes. */
const MONEY_UNIT = /^(?:[€$£]|(?:eur|euros?|chf|usd|gbp)(?![\p{L}\d]))/iu;

/** Le nombre s'écrit-il en argent, sans décimales ou avec ses centimes ? Une présentation « Montant », ou une unité de monnaie (D-1492). */
export const isMoney = (def: Pick<FieldDef, 'format' | 'unit' | 'decimals'>): boolean =>
  def.decimals === undefined && (def.format === 'amount' || (def.format === undefined && MONEY_UNIT.test(def.unit?.trim() ?? '')));

/** « 1 250,50 € », « 40 % », « 3 sur 5 », « 12 jours ». Sans nombre de décimales choisi, aucune n'est perdue (montant : 0 ou 2). */
export function formatNumber(def: Pick<FieldDef, 'format' | 'unit' | 'decimals' | 'max' | 'formula'>, exact: number): string {
  const value = readable(def, exact);
  const amount = def.format === 'amount' && def.decimals === undefined;
  const cents = isMoney(def) && !Number.isInteger(value) ? 2 : 0;
  const text = new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: def.decimals ?? cents,
    maximumFractionDigits: def.decimals ?? (amount ? Math.max(cents, 2) : 6),
  }).format(value);
  const unit = unitOf(def);
  return unit ? `${text}${NO_BREAK}${unit}` : text;
}

/** Nombre d'un texte calculé ou proposé : sa présentation ; sans présentation, le nombre exact avec une virgule. */
export function writtenNumber(def: Pick<FieldDef, 'type' | 'format' | 'unit' | 'decimals' | 'max' | 'formula'>, value: number): string {
  return isFormattedNumber(def) ? formatNumber(def, value) : String(readable(def, value)).replace('.', ',');
}

/** Forme de comparaison d'une unité : sans casse, espaces insécables ramenés à l'espace. */
const plainUnit = (text: string): string => text.replace(/[\u00a0\u202f]/g, ' ').toLocaleLowerCase('fr-FR');

/** Nombre d'un champ sans présentation : « 10 000 », « 0,1 ». Quatre chiffres restent collés : une année (« 2026 ») se lit encore. */
export function formatPlainNumber(value: number, def: Pick<FieldDef, 'decimals' | 'formula'> = {}): string {
  return new Intl.NumberFormat('fr-FR', { useGrouping: 'min2', maximumFractionDigits: 20 }).format(readable(def, value));
}

/** Retire l'unité d'un texte à relire comme nombre (« 40 % » → « 40 ») ; tout autre texte est rendu tel quel. */
export function withoutUnit(def: Pick<FieldDef, 'type' | 'format' | 'unit' | 'decimals' | 'max'>, raw: string): string {
  if (!isFormattedNumber(def)) return raw;
  const text = raw.trim();
  const unit = unitOf(def);
  return unit && plainUnit(text).endsWith(plainUnit(unit)) ? text.slice(0, -unit.length).trim() : raw;
}

const EMAIL = /^[^\s@<>(),;:"[\]\\]+@[^\s@<>(),;:"[\]\\.]+(\.[^\s@<>(),;:"[\]\\.]+)+$/u;
const PHONE = /^\+?[\d\s().\-/]+$/u;

/** Phrase de refus d'un texte qui n'a pas la forme demandée ; `null` : il convient. */
export function textFormatIssue(def: Pick<FieldDef, 'format' | 'label'>, value: string): string | null {
  if (def.format === 'email' && !EMAIL.test(value)) return `« ${def.label} » doit être une adresse électronique, par exemple prenom.nom@exemple.fr.`;
  if (def.format === 'phone' && !(PHONE.test(value) && value.replace(/\D/g, '').length >= 3)) return `« ${def.label} » doit être un numéro de téléphone.`;
  return null;
}
