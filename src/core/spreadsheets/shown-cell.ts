/**
 * Valeur d'une case telle que le tableur l'affiche en français (D-1490) : « 03/02/2027 », « 09:30 », « 1 234,50 € », « 12,5 % », « 01000 ».
 *
 * Lecture d'un code de format de nombre d'un classeur XLSX : sections (positif ; négatif ; zéro ; texte), conditions entre crochets, chiffres
 * `0 # ?` mêlés à du texte (code postal, téléphone), milliers, pourcentage, notation scientifique, dates, heures et durées. Une fraction
 * s'écrit en nombre décimal. Sert à un texte destiné à une personne (courriers depuis une liste, aperçu d'un classeur) ; une donnée se lit
 * toujours par sa valeur interne (`core/imports/xlsx.ts`). Logique pure.
 */
import { attr, elements, parseXml, rootElement, type XmlElement } from '../documents/xml';
import { formatDateFr } from '../domain/dates';
import { fifteenDigits, roundDecimal } from '../domain/decimal';
import type { CellWriter } from '../imports/xlsx';

/** Séparateur des milliers, et espace qui garde un nombre sur une seule ligne. */
const THIN = '\u202f';
const NO_BREAK = '\u00a0';
/** Un code plus long, ou un nombre plus grand, ne vient pas d'un tableur (255 signes au plus dans Excel) : la valeur s'écrit sans son format. */
const MAX_CODE = 255;
const MAX_NUMBER = 1e15;
const MAX_DECIMALS = 15;
/** 31/12/9999, dernière date d'un tableur. */
const MAX_SERIAL = 2_958_466;

/** Formats intégrés, tels qu'un tableur français les affiche ; un classeur n'en écrit que le numéro. */
const BUILTIN: Record<number, string> = {
  1: '0',
  2: '0.00',
  3: '#,##0',
  4: '#,##0.00',
  5: '#,##0\\ "€"',
  6: '#,##0\\ "€"',
  7: '#,##0.00\\ "€"',
  8: '#,##0.00\\ "€"',
  9: '0%',
  10: '0.00%',
  11: '0.00E+00',
  12: '# ?/?',
  13: '# ??/??',
  14: 'dd/mm/yyyy',
  15: 'd-mmm-yy',
  16: 'd-mmm',
  17: 'mmm-yy',
  18: 'h:mm AM/PM',
  19: 'h:mm:ss AM/PM',
  20: 'hh:mm',
  21: 'hh:mm:ss',
  22: 'dd/mm/yyyy hh:mm',
  37: '#,##0',
  38: '#,##0',
  39: '#,##0.00',
  40: '#,##0.00',
  41: '#,##0;-#,##0;"-"',
  42: '#,##0\\ "€";-#,##0\\ "€";"-"\\ "€"',
  43: '#,##0.00;-#,##0.00;"-"',
  44: '#,##0.00\\ "€";-#,##0.00\\ "€";"-"\\ "€"',
  45: 'mm:ss',
  46: '[h]:mm:ss',
  47: 'mm:ss.0',
  48: '##0.0E+0',
  49: '@',
};
for (const id of [27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 50, 51, 52, 53, 54, 55, 56, 57, 58]) BUILTIN[id] = 'dd/mm/yyyy';

type DatePart = { kind: 'date'; unit: 'd' | 'm' | 'min' | 'y' | 'h' | 's'; size: number } | { kind: 'elapsed'; unit: 'h' | 'min' | 's'; size: number } | { kind: 'half' } | { kind: 'fraction'; size: number };
type NumberPart = { kind: 'digit'; char: '0' | '#' | '?' } | { kind: 'point' } | { kind: 'comma' } | { kind: 'percent' } | { kind: 'exponent'; size: number; plus: boolean } | { kind: 'slash' };
type Part = { kind: 'text'; text: string } | { kind: 'general' } | { kind: 'at' } | DatePart | NumberPart;

interface Section {
  parts: Part[];
  /** `date` : jour, mois, année ou heure ; `number` : chiffres ; `text` : ni l'un ni l'autre. */
  type: 'date' | 'number' | 'text';
  condition: { op: string; value: number } | null;
  /** Langue des noms de mois et de jours. */
  lang: string;
  /** Format « date longue » ou « heure » du système : `[$-F800]`, `[$-F400]`. */
  system: 'date' | 'time' | null;
}

const LANGS: Record<number, string> = { 0x07: 'de', 0x09: 'en', 0x0a: 'es', 0x10: 'it', 0x13: 'nl', 0x16: 'pt' };

/** Coupe un code en sections, hors guillemets, crochets et caractères échappés. */
function splitSections(code: string): string[] {
  const out: string[] = [];
  let start = 0;
  let close = '';
  for (let i = 0; i < code.length; i++) {
    const c = code[i]!;
    if (close !== '') {
      if (c === close) close = '';
    } else if (c === '"') close = '"';
    else if (c === '[') close = ']';
    else if (c === '\\' || c === '_' || c === '*') i++;
    else if (c === ';') {
      out.push(code.slice(start, i));
      start = i + 1;
    }
  }
  out.push(code.slice(start));
  return out;
}

function readBracket(inside: string, s: Section): void {
  const condition = /^(<=|>=|<>|<|>|=)\s*(-?\d+(?:\.\d+)?)$/.exec(inside);
  if (condition) {
    s.condition = { op: condition[1]!, value: Number(condition[2]) };
    return;
  }
  const elapsed = /^(h+|m+|s+)$/i.exec(inside);
  if (elapsed) {
    const unit = elapsed[1]![0]!.toLowerCase();
    s.parts.push({ kind: 'elapsed', unit: unit === 'm' ? 'min' : (unit as 'h' | 's'), size: elapsed[1]!.length });
    return;
  }
  // `[$€-40C]` : symbole, puis langue ; toute autre indication (couleur) ne change pas le texte.
  const locale = /^\$([^-]*)(?:-([0-9A-Fa-f]+))?/.exec(inside);
  if (!locale) return;
  if (locale[1]) s.parts.push({ kind: 'text', text: locale[1] });
  const id = (locale[2] ?? '').toUpperCase();
  if (id === 'F800') s.system = 'date';
  else if (id === 'F400') s.system = 'time';
  else if (id !== '') s.lang = LANGS[parseInt(id.slice(-4), 16) & 0x3ff] ?? 'fr';
}

function readSection(code: string): Section {
  const s: Section = { parts: [], type: 'text', condition: null, lang: 'fr', system: null };
  const text = (t: string) => {
    const last = s.parts[s.parts.length - 1];
    if (last?.kind === 'text') last.text += t;
    else s.parts.push({ kind: 'text', text: t });
  };
  let i = 0;
  while (i < code.length) {
    const rest = code.slice(i, i + 40);
    const c = code[i]!;
    let m: RegExpExecArray | null;
    if (c === '"') {
      const end = code.indexOf('"', i + 1);
      text(code.slice(i + 1, end < 0 ? undefined : end));
      i = end < 0 ? code.length : end + 1;
    } else if (c === '[') {
      const end = code.indexOf(']', i);
      // Code abîmé : le nombre s'écrit sans lui.
      if (end < 0) return { ...s, parts: [{ kind: 'general' }], type: 'number' };
      readBracket(code.slice(i + 1, end), s);
      i = end + 1;
    } else if (c === '\\') {
      text(code[i + 1] ?? '');
      i += 2;
    } else if (c === '_' || c === '*') i += 2; // espace de la largeur d'un signe, remplissage : rien à écrire
    else if ((m = /^(?:general|standard)/i.exec(rest))) {
      s.parts.push({ kind: 'general' });
      i += m[0].length;
    } else if ((m = /^(?:am\/pm|a\/p)/i.exec(rest))) {
      s.parts.push({ kind: 'half' });
      i += m[0].length;
    } else if ((m = /^(?:d+|m+|y+|h+|s+)/i.exec(rest))) {
      s.parts.push({ kind: 'date', unit: c.toLowerCase() as 'd' | 'm' | 'y' | 'h' | 's', size: m[0].length });
      i += m[0].length;
    } else if ((m = /^\.0+/.exec(rest)) && ((last) => (last?.kind === 'date' || last?.kind === 'elapsed') && last.unit === 's')(s.parts[s.parts.length - 1])) {
      s.parts.push({ kind: 'fraction', size: Math.min(3, m[0].length - 1) });
      i += m[0].length;
    } else if ((m = /^E([+-])([0#?]+)/i.exec(rest))) {
      s.parts.push({ kind: 'exponent', size: m[2]!.length, plus: m[1] === '+' });
      i += m[0].length;
    } else {
      if (c === '0' || c === '#' || c === '?') s.parts.push({ kind: 'digit', char: c });
      else if (c === '.') s.parts.push({ kind: 'point' });
      else if (c === ',') s.parts.push({ kind: 'comma' });
      else if (c === '%') s.parts.push({ kind: 'percent' });
      else if (c === '@') s.parts.push({ kind: 'at' });
      else if (c === '/') s.parts.push({ kind: 'slash' });
      else text(c);
      i++;
    }
  }
  const is = (...kinds: Part['kind'][]) => s.parts.some((p) => kinds.includes(p.kind));
  s.type = s.system || is('date', 'elapsed', 'half') ? 'date' : is('digit', 'general') ? 'number' : 'text';
  if (s.type === 'date') nameMinutes(s.parts);
  return s;
}

/** « m » se lit minutes après une heure ou avant des secondes, mois sinon. */
function nameMinutes(parts: Part[]): void {
  const timed = parts.filter((p): p is Extract<Part, { kind: 'date' | 'elapsed' }> => p.kind === 'date' || p.kind === 'elapsed');
  timed.forEach((p, i) => {
    if (p.kind === 'date' && p.unit === 'm' && p.size <= 2 && (timed[i - 1]?.unit === 'h' || timed[i + 1]?.unit === 's')) p.unit = 'min';
  });
}

/* ------------------------------------------------------------------ Nombres */

/** Chiffres d'un nombre positif arrondi : partie entière sans zéro devant (vide pour zéro), décimales. */
function digitsOf(value: number, decimals: number): [string, string] {
  const [whole = '', part = ''] = roundDecimal(value, decimals).toFixed(decimals).split('.');
  return [whole === '0' ? '' : whole, part];
}

/** Nombre sans format, ou dont le format n'est pas lu : quinze chiffres, comme le tableur, avec une virgule. */
export function plainShown(value: number): string {
  const n = fifteenDigits(value);
  const text = String(n);
  if (!text.includes('e')) return text.replace('.', ',');
  return Math.abs(n) < 1 ? n.toFixed(20).replace(/0+$/, '').replace(/\.$/, '').replace('.', ',') : text.replace('.', ',');
}

function writeNumber(parts: Part[], abs: number): string {
  const point = parts.findIndex((p) => p.kind === 'point');
  const exponent = parts.find((p): p is Extract<Part, { kind: 'exponent' }> => p.kind === 'exponent');
  const digitAt = (i: number) => parts[i]!.kind === 'digit';
  const wholeAt = parts.map((_, i) => i).filter((i) => digitAt(i) && (point < 0 || i < point));
  const partAt = parts.map((_, i) => i).filter((i) => digitAt(i) && point >= 0 && i > point);
  const lastWhole = wholeAt[wholeAt.length - 1] ?? -1;
  const commas = parts.map((_, i) => i).filter((i) => parts[i]!.kind === 'comma');
  const grouped = commas.some((i) => wholeAt.length > 1 && i > wholeAt[0]! && i < lastWhole);
  // Une virgule après le dernier chiffre divise par mille : « 1 250 » milliers.
  const scale = commas.filter((i) => i > (partAt[partAt.length - 1] ?? lastWhole) || (point >= 0 && i > lastWhole && i < point)).length;
  let value = fifteenDigits(abs * 100 ** parts.filter((p) => p.kind === 'percent').length) / 1000 ** scale;
  let power = 0;
  if (exponent) {
    power = Number(value.toExponential().split('e')[1]);
    value = roundDecimal(value / 10 ** power, Math.min(MAX_DECIMALS, partAt.length));
    if (value >= 10) {
      value /= 10;
      power++;
    }
  }
  const [whole, part] = digitsOf(value, Math.min(MAX_DECIMALS, partAt.length));

  const out: string[] = parts.map((p) => (p.kind === 'text' ? p.text : p.kind === 'percent' ? '%' : p.kind === 'slash' ? '/' : ''));
  let left = whole.length;
  let written = 0;
  const separate = (digit: string) => {
    const s = grouped && written > 0 && written % 3 === 0 ? digit + THIN : digit;
    written++;
    return s;
  };
  for (let k = wholeAt.length - 1; k >= 0; k--) {
    const i = wholeAt[k]!;
    const char = (parts[i] as { char: string }).char;
    let text = '';
    if (left > 0) text = separate(whole[--left]!);
    else if (char === '0') text = separate('0');
    // Les chiffres de plus que les places prévues passent devant la première.
    if (k === 0) while (left > 0) text = separate(whole[--left]!) + text;
    out[i] = text;
  }
  const kept = part.replace(/0+$/, '').length;
  let decimals = '';
  partAt.forEach((i, k) => {
    const digit = k < part.length && (k < kept || (parts[i] as { char: string }).char === '0') ? part[k]! : '';
    out[i] = digit;
    decimals += digit;
  });
  if (point >= 0 && decimals !== '') out[point] = ',';
  if (exponent) out[parts.indexOf(exponent)] = `E${power < 0 ? '-' : exponent.plus ? '+' : ''}${String(Math.abs(power)).padStart(exponent.size, '0')}`;
  return out.join('');
}

/** Un nombre et son unité, ou un numéro coupé par des espaces, restent sur une seule ligne. */
function joined(shown: string): string {
  const text = shown.trim();
  const digit = text.search(/\d/);
  return text.replace(/ +/g, (_, at: number) => (digit >= 0 && at > digit ? NO_BREAK : ' '));
}

/* ------------------------------------------------------------------ Dates, heures et durées */

const pad = (n: number, size: number) => String(n).padStart(size, '0');

interface Moment {
  day: number;
  month: number;
  year: number;
  weekday: number;
  /** Secondes depuis minuit, arrondies à la précision écrite. */
  seconds: number;
  /** Secondes de toute la durée, jours compris. */
  elapsed: number;
}

function momentOf(serial: number, date1904: boolean, decimals: number): Moment {
  const unit = 10 ** decimals;
  const elapsed = Math.round(serial * 86400 * unit) / unit;
  const days = Math.floor(elapsed / 86400);
  const seconds = Math.round((elapsed - days * 86400) * unit) / unit;
  if (!date1904 && days === 0) return { day: 0, month: 1, year: 1900, weekday: 6, seconds, elapsed };
  // Le tableur compte un 29 février 1900 qui n'a pas existé.
  if (!date1904 && days === 60) return { day: 29, month: 2, year: 1900, weekday: 3, seconds, elapsed };
  const base = date1904 ? Date.UTC(1904, 0, 1) : days < 60 ? Date.UTC(1899, 11, 31) : Date.UTC(1899, 11, 30);
  const d = new Date(base + days * 86_400_000);
  return { day: d.getUTCDate(), month: d.getUTCMonth() + 1, year: d.getUTCFullYear(), weekday: d.getUTCDay(), seconds, elapsed };
}

const names = new Map<string, string>();
/** Nom d'un mois ou d'un jour, dans la langue du format. */
function nameOf(lang: string, what: 'month' | 'weekday', length: 'long' | 'short', index: number): string {
  const key = `${lang} ${what} ${length} ${index}`;
  let name = names.get(key);
  if (name === undefined) {
    // Le 1er janvier 2023 est un dimanche.
    const date = what === 'month' ? new Date(Date.UTC(2023, index - 1, 1)) : new Date(Date.UTC(2023, 0, 1 + index));
    name = new Intl.DateTimeFormat(lang, { [what]: length, timeZone: 'UTC' }).format(date);
    names.set(key, name);
  }
  return name;
}

function writeDate(s: Section, serial: number, date1904: boolean): string {
  const decimals = s.parts.reduce((n, p) => (p.kind === 'fraction' ? Math.max(n, p.size) : n), 0);
  const at = momentOf(serial, date1904, decimals);
  if (s.system === 'date') return `${nameOf('fr', 'weekday', 'long', at.weekday)} ${at.day} ${nameOf('fr', 'month', 'long', at.month)} ${at.year}`;
  const hours = Math.floor(at.seconds / 3600);
  const minutes = Math.floor((at.seconds % 3600) / 60);
  const whole = Math.floor(at.seconds % 60);
  if (s.system === 'time') return `${pad(hours, 2)}:${pad(minutes, 2)}:${pad(whole, 2)}`;
  const half = s.parts.some((p) => p.kind === 'half');
  const two = (n: number, size: number) => pad(n, Math.min(size, 2));
  return s.parts
    .map((p) => {
      if (p.kind === 'text') return p.text;
      if (p.kind === 'slash') return '/';
      if (p.kind === 'point') return '.';
      if (p.kind === 'comma') return ',';
      if (p.kind === 'half') return hours < 12 ? 'AM' : 'PM';
      if (p.kind === 'fraction') return `,${pad(Math.round((at.seconds - Math.floor(at.seconds)) * 10 ** p.size), p.size)}`;
      if (p.kind === 'elapsed') return pad(Math.floor(at.elapsed / (p.unit === 'h' ? 3600 : p.unit === 'min' ? 60 : 1)), p.size);
      if (p.kind !== 'date') return '';
      if (p.unit === 'd') return p.size <= 2 ? two(at.day, p.size) : nameOf(s.lang, 'weekday', p.size === 3 ? 'short' : 'long', at.weekday);
      if (p.unit === 'm') return p.size <= 2 ? two(at.month, p.size) : p.size === 5 ? nameOf(s.lang, 'month', 'long', at.month).slice(0, 1).toLocaleUpperCase('fr') : nameOf(s.lang, 'month', p.size === 3 ? 'short' : 'long', at.month);
      if (p.unit === 'y') return p.size <= 2 ? pad(at.year % 100, 2) : pad(at.year, 4);
      if (p.unit === 'h') return two(half ? hours % 12 || 12 : hours, p.size);
      return two(p.unit === 'min' ? minutes : whole, p.size);
    })
    .join('')
    .trim();
}

/* ------------------------------------------------------------------ Choix de la section */

const meets = (c: { op: string; value: number }, v: number): boolean =>
  c.op === '<' ? v < c.value : c.op === '<=' ? v <= c.value : c.op === '>' ? v > c.value : c.op === '>=' ? v >= c.value : c.op === '=' ? v === c.value : v !== c.value;

/** La section ne reçoit que des nombres négatifs : elle écrit elle-même le signe (« -5 », « (5) »). */
const onlyNegative = (c: { op: string; value: number }): boolean => (c.op === '<' && c.value <= 0) || ((c.op === '<=' || c.op === '=') && c.value < 0);

/** Section qui écrit ce nombre, et si le signe moins reste à écrire devant ; `null` : aucune. */
function chosen(sections: Section[], value: number): { section: Section; sign: boolean } | null {
  const [first, second, third] = sections;
  if (!first) return null;
  const pick = (section: Section | undefined, sign: boolean) => (section ? { section, sign: sign && value < 0 } : null);
  if (!second) return first.condition && !meets(first.condition, value) ? null : pick(first, !first.condition || !onlyNegative(first.condition));
  if (!first.condition && !second.condition) return value > 0 || (value === 0 && !third) ? pick(first, false) : value < 0 ? pick(second, false) : pick(third, false);
  if (first.condition ? meets(first.condition, value) : value > 0) return pick(first, !first.condition || !onlyNegative(first.condition));
  if (!third) return pick(second, true);
  if (second.condition ? meets(second.condition, value) : value < 0) return pick(second, second.condition !== null && !onlyNegative(second.condition));
  return pick(third, true);
}

const compiled = new Map<string, Section[]>();
function sectionsOf(code: string): Section[] {
  let sections = compiled.get(code);
  if (!sections) {
    sections = splitSections(code).map(readSection);
    // La dernière section d'un format qui porte « @ » n'écrit que des textes.
    if (sections.length > 1 && sections[sections.length - 1]!.parts.some((p) => p.kind === 'at')) sections.pop();
    if (compiled.size > 500) compiled.clear();
    compiled.set(code, sections);
  }
  return sections;
}

/** Nombre d'une case, écrit avec le code de format du classeur. */
export function shownWithCode(value: number, code: string, date1904 = false): string {
  if (code === '' || code.length > MAX_CODE || !Number.isFinite(value)) return plainShown(value);
  const found = chosen(sectionsOf(code), value);
  if (!found) return plainShown(value);
  const { section, sign } = found;
  if (section.type === 'date') return value < 0 || value >= MAX_SERIAL ? plainShown(value) : writeDate(section, value, date1904);
  if (section.parts.some((p) => p.kind === 'at')) return plainShown(value);
  if (Math.abs(value) >= MAX_NUMBER && !section.parts.some((p) => p.kind === 'exponent')) return plainShown(value);
  // Une fraction (« 1 1/2 ») s'écrit en nombre décimal.
  if (section.type === 'number' && section.parts.some((p) => p.kind === 'slash')) return plainShown(value);
  const abs = Math.abs(value);
  const text = section.parts.some((p) => p.kind === 'general')
    ? section.parts.map((p) => (p.kind === 'text' ? p.text : p.kind === 'general' ? plainShown(abs) : p.kind === 'percent' ? '%' : '')).join('')
    : writeNumber(section.parts, abs);
  return `${sign && /[1-9]/.test(text) ? '-' : ''}${joined(text)}`;
}

/* ------------------------------------------------------------------ Aspects d'un classeur */

const local = (e: XmlElement) => e.name.replace(/^.*:/, '');

/** Code de format de chaque aspect (`cellXfs`) de `xl/styles.xml` ; vide : format général. */
export function numberCodes(stylesXml: string): string[] {
  const root = rootElement(parseXml(stylesXml));
  const child = (e: XmlElement, name: string) => elements(e).filter((x) => local(x) === name);
  const custom = new Map<number, string>();
  for (const list of child(root, 'numFmts')) for (const f of child(list, 'numFmt')) custom.set(Number(attr(f, 'numFmtId')), attr(f, 'formatCode') ?? '');
  const xfs = child(root, 'cellXfs')[0];
  return xfs
    ? child(xfs, 'xf').map((xf) => {
        const id = Number(attr(xf, 'numFmtId') ?? 0);
        return custom.get(id) ?? BUILTIN[id] ?? '';
      })
    : [];
}

/** Écriture des cases d'un classeur (`readSheet`, option `show`). */
export function cellWriter(stylesXml: string | null | undefined, date1904: boolean): CellWriter {
  const codes = stylesXml ? numberCodes(stylesXml) : [];
  return {
    number: (value, style) => shownWithCode(value, codes[style] ?? '', date1904),
    isoDate: shownIsoDate,
  };
}

/** « 03/02/2027 », suivi de l'heure quand il y en a une : « 03/02/2027 09:30 ». */
export function shownIsoDate(day: string, time: string | null): string {
  const date = formatDateFr(day) || day;
  return time && time !== '00:00:00' ? `${date} ${time.endsWith(':00') ? time.slice(0, 5) : time}` : date;
}
