/**
 * Conversion d'un texte saisi ou lu en valeur (nombre, date, oui/non) : règle unique du noyau (CH-06, décision de la
 * coordination du 2026-09-27 : la règle de l'import fait référence). Aucune correction silencieuse : une valeur est
 * convertie seulement si sa lecture est sans ambiguïté ; sinon, une erreur explique le motif. Utilisée par l'import,
 * la relecture des documents et la normalisation des champs.
 */
import { isIsoDate } from './dates';
import { normalizeLabel } from './text';

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

const SPACES = /[   ]/;

/**
 * Nombres : `1234`, `-12`, `1234,5` (virgule décimale), `1234.5`, `1 234,5` (espaces, y compris insécables, entre
 * groupes de trois chiffres), `1.234,5`, `1,234.5`, `1.234.567`, notation scientifique `1,5E+3`, symbole `€` final.
 * Le signe moins typographique (`−12`) vaut celui du clavier.
 * Refusés : pourcentages, textes, séparateurs incohérents.
 */
export function parseNumber(raw: string): Parsed<number> {
  let s = raw.trim().replace(/^\+/, '').replace(/^\u2212/, '-');
  if (s.endsWith('€')) s = s.slice(0, -1).trim();
  const fail = (why: string): Parsed<number> => ({ ok: false, error: `« ${raw.trim()} » n’est pas un nombre reconnu${why}.` });
  if (s.endsWith('%')) return fail(' (pourcentage : saisissez la valeur sans le symbole %)');
  const sp = SPACES.source;
  const patterns: [RegExp, (x: string) => string][] = [
    [/^-?\d+$/, (x) => x],
    [/^-?\d+,\d+$/, (x) => x.replace(',', '.')],
    [/^-?\d+\.\d+$/, (x) => x],
    [new RegExp(`^-?\\d{1,3}(${sp}\\d{3})+(,\\d+)?$`), (x) => x.replace(new RegExp(sp, 'g'), '').replace(',', '.')],
    [new RegExp(`^-?\\d{1,3}(${sp}\\d{3})+\\.\\d+$`), (x) => x.replace(new RegExp(sp, 'g'), '')],
    [/^-?\d{1,3}(\.\d{3})+,\d+$/, (x) => x.replace(/\./g, '').replace(',', '.')],
    [/^-?\d{1,3}(\.\d{3}){2,}$/, (x) => x.replace(/\./g, '')],
    [/^-?\d{1,3}(,\d{3})+\.\d+$/, (x) => x.replace(/,/g, '')],
    [/^-?\d{1,3}(,\d{3}){2,}$/, (x) => x.replace(/,/g, '')],
    [/^-?\d+([.,]\d+)?[eE][+-]?\d+$/, (x) => x.replace(',', '.')],
  ];
  for (const [re, fix] of patterns) {
    if (re.test(s)) {
      const n = Number(fix(s));
      return Number.isFinite(n) ? { ok: true, value: n } : fail('');
    }
  }
  return fail('');
}

function isoFrom(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/**
 * Dates : `JJ/MM/AAAA` (aussi `J/M/AAAA`, séparateurs `.` ou `-`), `AAAA-MM-JJ`, `AAAA/MM/JJ`, éventuellement suivies
 * d'une heure égale à minuit (`00:00`, `00:00:00`, exports de tableur). Refusées : année sur deux chiffres (ambiguë),
 * date inexistante (31/02), heure différente de minuit (l'heure serait perdue), format anglo-saxon ambigu.
 */
export function parseDate(raw: string): Parsed<string> {
  const s = raw.trim();
  const fail = (why: string): Parsed<string> => ({ ok: false, error: `« ${s} » : ${why}` });
  const m = /^(\d{1,4})([/.-])(\d{1,2})\2(\d{1,4})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/.exec(s);
  if (!m) return fail('date non reconnue (formats acceptés : JJ/MM/AAAA ou AAAA-MM-JJ).');
  const [, a, , b, c, hh, mm, ss] = m;
  if (hh !== undefined && (Number(hh) !== 0 || Number(mm) !== 0 || Number(ss ?? 0) !== 0)) {
    return fail('la valeur contient une heure ; seule la date peut être importée (heure différente de minuit).');
  }
  let iso: string;
  if (a!.length === 4) {
    iso = isoFrom(Number(a), Number(b), Number(c));
  } else if (c!.length === 4 && a!.length <= 2) {
    iso = isoFrom(Number(c), Number(b), Number(a));
  } else if (c!.length === 2 || a!.length === 2) {
    return fail('année sur deux chiffres : ambiguë, indiquez l’année complète (AAAA).');
  } else {
    return fail('date non reconnue (formats acceptés : JJ/MM/AAAA ou AAAA-MM-JJ).');
  }
  if (!isIsoDate(iso)) return fail('cette date n’existe pas.');
  return { ok: true, value: iso };
}

/**
 * Date à barre oblique lisible dans les deux sens (`10/09/2026` : 10 septembre ou 9 octobre) : jour et mois valent 12
 * ou moins et sont différents. `parseDate` la lit toujours JJ/MM ; ce test sert seulement à avertir (D-47).
 */
export function isAmbiguousSlashDate(raw: string): boolean {
  const m = /^(\d{1,2})\/(\d{1,2})\/\d{4}$/.exec(raw.trim());
  if (!m) return false;
  const a = Number(m[1]);
  const b = Number(m[2]);
  return a >= 1 && a <= 12 && b >= 1 && b <= 12 && a !== b;
}

/** Date à barre oblique qui ne se lit que dans un sens : son premier nombre (jour en tête) ou le second (mois en tête) dépasse 12 ; sinon `null`. */
export function slashDateOrder(raw: string): 'day-first' | 'month-first' | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/\d{4}$/.exec(raw.trim());
  if (!m) return null;
  const a = Number(m[1]);
  const b = Number(m[2]);
  if (a > 12 && a <= 31 && b >= 1 && b <= 12) return 'day-first';
  return b > 12 && b <= 31 && a >= 1 && a <= 12 ? 'month-first' : null;
}

/**
 * Nombre à un seul séparateur suivi de trois chiffres (« 1.500 », « 1,500 € ») : lu 1,5, il peut vouloir dire 1500 dans le fichier d'origine.
 * « 0.500 » et « 01.500 » n'ont qu'une lecture.
 */
export function isAmbiguousThousands(raw: string): boolean {
  return /^[-+\u2212]?[1-9]\d{0,2}[.,]\d{3}\s*€?$/.test(raw.trim());
}

const TRUE_WORDS = new Set(['oui', 'vrai', 'true', 'yes', '1']);
const FALSE_WORDS = new Set(['non', 'faux', 'false', 'no', '0']);

/** Booléens : oui/non, vrai/faux, true/false, yes/no, 1/0 (sans casse ni accents). */
export function parseBoolean(raw: string): Parsed<boolean> {
  const k = normalizeLabel(raw);
  if (TRUE_WORDS.has(k)) return { ok: true, value: true };
  if (FALSE_WORDS.has(k)) return { ok: true, value: false };
  return { ok: false, error: `« ${raw.trim()} » n’est pas reconnu comme oui ou non (valeurs acceptées : oui/non, vrai/faux, 1/0).` };
}
