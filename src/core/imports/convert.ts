/**
 * Conversion des valeurs lues dans un fichier vers les valeurs de champs de la méthode (UC-06).
 * Règle : aucune correction silencieuse. Une valeur est convertie seulement si sa lecture est sans ambiguïté ;
 * sinon, une erreur explique le motif (jamais de valeur devinée). Les formats reconnus sont documentés ici.
 */
import type { FieldValue } from '../contracts/entities';
import type { FieldDef } from '../contracts/method';
import { isIsoDate } from '../domain/dates';
import { displayValue, normalizeFieldValue } from '../domain/fields';

/** Forme de comparaison d'un libellé : sans accents, sans casse, ponctuation et espaces réduits. */
export function normalizeLabel(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/œ/gi, 'oe')
    .replace(/æ/gi, 'ae')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

const SPACES = /[   ]/;

/**
 * Nombres : `1234`, `-12`, `1234,5` (virgule décimale), `1234.5`, `1 234,5` (espaces, y compris insécables, entre
 * groupes de trois chiffres), `1.234,5`, `1,234.5`, `1.234.567`, notation scientifique `1,5E+3`, symbole `€` final.
 * Refusés : pourcentages, textes, séparateurs incohérents.
 */
export function parseNumber(raw: string): Parsed<number> {
  let s = raw.trim().replace(/^\+/, '');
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

const TRUE_WORDS = new Set(['oui', 'vrai', 'true', 'yes', '1']);
const FALSE_WORDS = new Set(['non', 'faux', 'false', 'no', '0']);

/** Booléens : oui/non, vrai/faux, true/false, yes/no, 1/0 (sans casse ni accents). */
export function parseBoolean(raw: string): Parsed<boolean> {
  const k = normalizeLabel(raw);
  if (TRUE_WORDS.has(k)) return { ok: true, value: true };
  if (FALSE_WORDS.has(k)) return { ok: true, value: false };
  return { ok: false, error: `« ${raw.trim()} » n’est pas reconnu comme oui ou non (valeurs acceptées : oui/non, vrai/faux, 1/0).` };
}

/** Correspondance automatique d'une valeur lue avec une liste (états, phases, options) : libellé ou clé identiques. */
export function autoMatch(values: { key: string; label: string }[], raw: string): string | null {
  const k = normalizeLabel(raw);
  if (!k) return null;
  const byLabel = values.filter((v) => normalizeLabel(v.label) === k);
  if (byLabel.length === 1) return byLabel[0]!.key;
  const byKey = values.filter((v) => normalizeLabel(v.key) === k);
  return byKey.length === 1 ? byKey[0]!.key : null;
}

/** Valeur choisie pour `raw` : correspondance humaine (`''` = vide) sinon automatique ; `undefined` = inconnue. */
export function resolveChoice(values: { key: string; label: string }[], raw: string, human: Record<string, string> | undefined): string | null | undefined {
  const r = raw.trim();
  if (human && Object.prototype.hasOwnProperty.call(human, r)) {
    const chosen = human[r]!;
    if (chosen === '') return null;
    if (values.some((v) => v.key === chosen)) return chosen;
  }
  return autoMatch(values, r) ?? undefined;
}

/** Valeur lue dans une colonne de statut, de phase ou d'option, et ses correspondances. */
export interface ColumnValueChoice {
  /** Valeur lue (espaces de bord retirés ; une option multiple par valeur). */
  raw: string;
  /** Nombre de cellules (ou de valeurs d'options multiples) qui la portent. */
  count: number;
  /** Correspondance automatique (libellé ou clé identiques), sinon `null`. */
  automatic: string | null;
  /** Correspondance choisie par l'humain pour cette valeur (`''` = laisser vide), sinon `null`. */
  chosen: string | null;
  /** Valeur retenue (`resolveChoice`) : clé, `null` = laisser vide, `undefined` = inconnue (ligne en erreur). */
  resolved: string | null | undefined;
}

/**
 * Valeurs lues dans une colonne de choix, dans l'ordre de leur première apparition, avec leurs correspondances :
 * règle unique de l'import et des connecteurs (revue de la relance 1 de J, NOUVEAU-J-1 ; CH-31).
 */
export function columnValueChoices(
  cells: Iterable<string>,
  candidates: { key: string; label: string }[],
  opts: { multi: boolean; human?: Record<string, string> | undefined },
): ColumnValueChoice[] {
  const byRaw = new Map<string, ColumnValueChoice>();
  for (const cell of cells) {
    const text = cell.trim();
    if (!text) continue;
    for (const raw of opts.multi ? splitMulti(text) : [text]) {
      let choice = byRaw.get(raw);
      if (!choice) {
        const human = opts.human;
        const chosen = human && Object.prototype.hasOwnProperty.call(human, raw) ? human[raw]! : null;
        choice = { raw, count: 0, automatic: autoMatch(candidates, raw), chosen, resolved: resolveChoice(candidates, raw, human) };
        byRaw.set(raw, choice);
      }
      choice.count++;
    }
  }
  return [...byRaw.values()];
}

/** Découpe d'une cellule à valeurs multiples : `;`, `,`, `|` ou retour à la ligne. */
export function splitMulti(raw: string): string[] {
  return raw
    .split(/[;,|\n]/)
    .map((x) => x.trim())
    .filter((x) => x !== '');
}

export interface ConvertContext {
  /** Correspondances de valeurs choisies par l'humain pour ce champ. */
  valueMap?: Record<string, string> | undefined;
  /** Recherche d'un objet du projet par sa référence lisible (champs `reference`). */
  lookupRef?: ((ref: string) => { id: string; typeKey: string } | null) | undefined;
}

export interface Converted {
  /** Valeur convertie ; `null` = vide. */
  value: FieldValue;
  display: string;
  error: string | null;
  /** Valeurs d'options non reconnues (pour proposer une correspondance). */
  unknown: string[];
}

/** Convertit une cellule selon la définition du champ. Une cellule vide donne `null`. */
export function convertCell(def: FieldDef, raw: string, ctx: ConvertContext = {}): Converted {
  const label = `« ${def.label} »`;
  const text = def.type === 'longtext' ? raw.replace(/\r\n?/g, '\n').replace(/^\s+|\s+$/g, '') : raw.trim();
  const ok = (value: FieldValue): Converted => {
    const n = normalizeFieldValue(def, value);
    if (n.issue) return { value: null, display: '', error: n.issue, unknown: [] };
    return { value: n.value, display: displayValue(def, n.value), error: null, unknown: [] };
  };
  const ko = (error: string, unknown: string[] = []): Converted => ({ value: null, display: '', error, unknown });
  if (text === '') return { value: null, display: '', error: null, unknown: [] };
  switch (def.type) {
    case 'text':
    case 'longtext':
    case 'person':
    case 'url':
      return ok(text);
    case 'number': {
      const p = parseNumber(text);
      return p.ok ? ok(p.value) : ko(`${label} : ${p.error}`);
    }
    case 'date': {
      const p = parseDate(text);
      return p.ok ? ok(p.value) : ko(`${label} : ${p.error}`);
    }
    case 'boolean': {
      const p = parseBoolean(text);
      return p.ok ? ok(p.value) : ko(`${label} : ${p.error}`);
    }
    case 'enum': {
      const options = def.options ?? [];
      const key = resolveChoice(options, text, ctx.valueMap);
      if (key === undefined) {
        return ko(`${label} : option inconnue « ${text} » (options : ${options.map((o) => o.label).join(', ')}).`, [text]);
      }
      return key === null ? { value: null, display: '', error: null, unknown: [] } : ok(key);
    }
    case 'multienum': {
      const options = def.options ?? [];
      const keys: string[] = [];
      const unknown: string[] = [];
      for (const part of splitMulti(text)) {
        const key = resolveChoice(options, part, ctx.valueMap);
        if (key === undefined) unknown.push(part);
        else if (key !== null) keys.push(key);
      }
      if (unknown.length) {
        return ko(`${label} : option(s) inconnue(s) ${unknown.map((u) => `« ${u} »`).join(', ')} (options : ${options.map((o) => o.label).join(', ')}).`, unknown);
      }
      return keys.length ? ok(keys) : { value: null, display: '', error: null, unknown: [] };
    }
    case 'reference': {
      const found = ctx.lookupRef?.(text) ?? null;
      if (!found) return ko(`${label} : aucun élément de référence « ${text} » dans le projet.`);
      if (def.refType && found.typeKey !== def.refType) return ko(`${label} : « ${text} » n’est pas du type attendu.`);
      return { value: found.id, display: text.toUpperCase(), error: null, unknown: [] };
    }
  }
}
