/**
 * Lecture d'une date écrite en chiffres (D-1437) : « 15/1/27 », « 05.01.2027 », « 2027-01-15 ». La seule de l'application : les champs de
 * date (`shell/date-fields.ts`) y passent touche après touche, la phrase d'ajout rapide (`quick-date.ts`) d'un seul coup.
 */

/** Année d'un projet, et non des chiffres mal rangés. */
export const likely = (year: string): boolean => /^(?:19|20|21)\d\d$/.test(year);

/** Ordre du jour et du mois dans les champs du poste. */
const dayFirst = (locale: string): boolean => {
  const order = new Intl.DateTimeFormat(locale).formatToParts(new Date(0)).map((p) => p.type);
  return order.indexOf('day') < order.indexOf('month');
};

/** Date entière ; vide si elle n'existe pas, comme dans le champ (« 31/02/2027 »). */
function real(year: string, month: string, day: string): string {
  const iso = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return Number(year) >= 1000 && !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso) ? iso : '';
}

/**
 * Année à quatre chiffres. Retour arrière vide toute l'année dans le champ : la personne la retape en entier (« 202|2028 »), en deux chiffres
 * (« 202|28 »), ou reprend au chiffre effacé (« 202|8 »).
 */
function yearOf(digits: string): string {
  const last = digits.slice(-4);
  if (digits.length === 4 || digits.length > 5 || likely(last)) return last;
  return `${digits.length === 5 ? digits.slice(0, 2) : '20'}${digits.slice(-2)}`;
}

export interface TypedState {
  /** La personne quitte le champ. Avant cela, « 2026-1-2 » peut encore devenir le 25, et « 5/1/20 » l'année 2027. */
  done?: boolean;
  /** Une touche a été reprise par Retour arrière. */
  erased?: boolean;
  locale?: string;
}

/** Date que veut dire une suite de touches, vide si elle n'existe pas ; `null` si le champ la lit bien seul, ou si elle n'est pas entière. */
export function typedDate(type: string, typed: string, { done = false, erased = false, locale = 'fr-FR' }: TypedState = {}): string | null {
  if (type === 'month') {
    const m = /^(\d{4})[-/.](\d\d)$/.exec(typed);
    return m && real(m[1]!, m[2]!, '01').slice(0, 7);
  }
  if (type !== 'date') return null;
  const inOrder = (first: string, second: string, year: string) => (dayFirst(locale) ? real(year, second, first) : real(year, first, second));
  const yearFirst = (done ? /^(\d{4})([-/.])(\d\d?)\2(\d\d?)$/ : /^(\d{4})([-/.])(\d\d?)\2(\d\d)$/).exec(typed);
  if (yearFirst) return real(yearFirst[1]!, yearFirst[3]!, yearFirst[4]!);
  // Une année reprise en route n'est sûre qu'à la sortie du champ.
  if (erased && !done) return null;
  const digits = /^(\d\d)(\d\d)(\d{4,})$/.exec(typed);
  if (digits) {
    // « 20261215 » : l'an 1215 n'est pas celui d'un projet.
    const iso = typed.length === 8 && !likely(digits[3]!) && likely(typed.slice(0, 4)) ? real(typed.slice(0, 4), typed.slice(4, 6), typed.slice(6)) : '';
    return iso || (erased ? inOrder(digits[1]!, digits[2]!, yearOf(digits[3]!)) : null);
  }
  const parts = (erased ? /^(\d\d?)([-/.])(\d\d?)\2(\d{2,8})$/ : done ? /^(\d\d?)([-/.])(\d\d?)\2(\d{4}|\d\d)$/ : /^(\d\d?)([-/.])(\d\d?)\2(\d{4})$/).exec(typed);
  // « 05/01/27 » : le champ a bien lu le jour et le mois, seul le siècle manque (`withCentury`).
  if (!parts || (!erased && typed.length === 8 && parts[4]!.length === 2)) return null;
  return inOrder(parts[1]!, parts[3]!, yearOf(parts[4]!));
}

/** « 27 » tapé pour l'année donne l'an 27 : c'est 2027. `null` si l'année du champ n'est pas celle qui vient d'être tapée. */
export function withCentury(value: string, typed: string): string | null {
  const [, year, rest] = /^00(\d\d)(-.+)$/.exec(value) ?? [];
  return year !== undefined && typed.endsWith(year) ? `20${year}${rest!}` : null;
}

/** Date écrite d'un coup dans un texte, jour d'abord ou année d'abord ; `null` si elle n'est pas entière ou n'existe pas. */
export const writtenDate = (text: string): string | null => typedDate('date', text, { done: true, erased: true }) || null;
