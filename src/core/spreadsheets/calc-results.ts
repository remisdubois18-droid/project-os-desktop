/**
 * Résultat des calculs d'une feuille produite (D-670, D-711), écrit à côté de leur formule : un aperçu ou un lecteur sans calcul le montre
 * aussi. Seules les formules de la grammaire commune (`calc.ts`) sont refaites, avec les règles du tableur. Au moindre doute, le résultat
 * n'est pas écrit : le tableur le calcule à l'ouverture. Logique pure.
 */
import { encodeXstring, parseRange } from '../connectors/xlsx-sheet';
import { formatDateFr } from '../domain/dates';
import { addDecimal, fifteenDigits, roundDecimal } from '../domain/decimal';
import { readValue } from '../documents/missing-marker';
import { el, elements, escapeXml, innerText, parseXml, rootElement, serializeXml, type XmlElement } from '../documents/xml';
import { decodeXstring, serialToIso } from '../imports/xlsx';
import { readFileCalc, type CalcNode, type CellRef } from './calc';
import { cellNumber, shownNumber, typedText, type CellStyles } from './typed-cells';

/** Contenu d'une case ; `null` : vide. */
export type CellValue = number | string | boolean | null;
/** Le tableur afficherait une erreur (#DIV/0!, #VALEUR!) : `IFERROR` la remplace. */
class Failed extends Error {}
/** Ce programme ne sait pas le dire comme le tableur : il n'écrit rien. */
class Unsure extends Error {}

const local = (e: XmlElement) => e.name.replace(/^.*:/, '');
const attr = (e: XmlElement, name: string) => e.attrs.find((a) => a.name === name)?.raw;

export interface ReadCell {
  e: XmlElement;
  line: number;
  col: number;
  style: number;
  /** Valeur écrite ; absente : une formule, ou une valeur que l'on ne sait pas lire. */
  value?: CellValue;
  /** Formule écrite dans la case. */
  formula: string | null;
}

/** Texte en ligne d'une case, mises en forme réunies ; la prononciation (`rPh`) n'en fait pas partie. */
const inlineText = (e: XmlElement): string => elements(e).map((x) => (local(x) === 't' ? innerText(x) : local(x) === 'r' ? inlineText(x) : '')).join('');

/** Cases d'une feuille, avec leur vraie valeur. */
export function sheetCells(root: XmlElement, strings: readonly string[]): ReadCell[] {
  const out: ReadCell[] = [];
  for (const data of elements(root).filter((e) => local(e) === 'sheetData')) {
    for (const row of elements(data)) {
      for (const e of elements(row)) {
        const at = parseRange(attr(e, 'r') ?? '');
        if (!at) continue;
        const inner = (name: string) => elements(e).find((x) => local(x) === name);
        const v = inner('v') ? innerText(inner('v')!) : '';
        const f = inner('f');
        const kind = attr(e, 't') ?? 'n';
        let value: CellValue | undefined;
        if (kind === 'inlineStr') value = inner('is') ? decodeXstring(inlineText(inner('is')!)) : null;
        else if (v === '') value = kind === 'str' ? '' : f ? undefined : null;
        else if (kind === 'n') value = Number.isFinite(Number(v)) ? Number(v) : undefined;
        else if (kind === 's') value = strings[Number(v)];
        else if (kind === 'str') value = decodeXstring(v);
        else if (kind === 'b') value = v === '1';
        out.push({ e, line: at.r1, col: at.c1, style: Number(attr(e, 's') ?? 0) || 0, formula: f ? innerText(f) : null, ...(value === undefined ? {} : { value }) });
      }
    }
  }
  return out;
}

/* ------------------------------------------------------------------ Calcul */

type Range = Extract<CalcNode, { kind: 'range' }>;
/** Ce que comptent les fonctions d'une plage ; `filled` : cases non vides, texte compris. */
interface Totals { filled: number; count: number; sum: number; min: number; max: number }
function totalsOf(values: readonly CellValue[]): Totals {
  const t: Totals = { filled: 0, count: 0, sum: 0, min: Infinity, max: -Infinity };
  for (const v of values) {
    if (v === null) continue;
    t.filled++;
    if (typeof v !== 'number') continue;
    t.count++;
    t.sum += v;
    if (v < t.min) t.min = v;
    if (v > t.max) t.max = v;
  }
  return t;
}
interface Grid {
  one(ref: CellRef): CellValue;
  /** Cases remplies d'une zone, sans les vides. */
  zone(from: CellRef, to: CellRef): { line: number; col: number; value: CellValue }[];
  totals(from: CellRef, to: CellRef): Totals;
}

const same = (a: string, b: string) => a.localeCompare(b, 'fr', { sensitivity: 'accent' }) === 0;

function toNumber(v: CellValue): number {
  if (typeof v === 'number') return v;
  if (v === null) return 0;
  if (typeof v === 'boolean') return v ? 1 : 0;
  // « À compléter » n'est pas un nombre ; un texte qui porte un chiffre peut en être un pour le tableur, selon sa langue.
  if (/\d/.test(v) && readValue(v) !== null) throw new Unsure();
  throw new Failed();
}

function compared(a: CellValue, b: CellValue): number {
  const blank = (x: CellValue, y: CellValue): CellValue => (x !== null ? x : typeof y === 'string' ? '' : typeof y === 'boolean' ? false : 0);
  const [l, r] = [blank(a, b), blank(b, a)];
  const rank = (x: CellValue) => (typeof x === 'number' ? 0 : typeof x === 'string' ? 1 : 2);
  if (rank(l) !== rank(r)) return rank(l) - rank(r);
  if (typeof l === 'string' && typeof r === 'string') return same(l, r) ? 0 : l.localeCompare(r, 'fr');
  return fifteenDigits(Number(l)) - fifteenDigits(Number(r));
}

/** Texte comparé avec « * » et « ? ». Sans expression régulière : plusieurs « * » sur un long texte y prendraient des minutes. */
function jokers(said: string): (text: string) => boolean {
  const wanted = Array.from(said.toLowerCase().matchAll(/~([*?~])|([*?])|[^]/gu), (m) => ({ any: m[2] === '*', one: m[2] === '?', char: m[1] ?? m[0] }));
  return (text) => {
    const chars = Array.from(text.toLowerCase());
    let [at, w, star, from] = [0, 0, -1, 0];
    while (at < chars.length) {
      const x = wanted[w];
      if (x?.any) [star, from] = [w++, at];
      else if (x && (x.one || x.char === chars[at])) { at++; w++; }
      else if (star >= 0) { w = star + 1; at = ++from; }
      else return false;
    }
    return wanted.slice(w).every((x) => x.any);
  };
}

/** Nombre tel que le tableur le lit dans un texte, « 1e3 » compris ; `null` : le texte n'en est pas un. */
function numberIn(text: string): number | null {
  const typed = typedText(text);
  if (typed) return cellNumber(typed);
  return /^-?\d+(?:[.,]\d+)?(?:e[+-]?\d{1,3})?$/i.test(text.trim()) ? Number(text.trim().replace(',', '.')) : null;
}

/** Condition de NB.SI et de SOMME.SI : « >100 », « <>Fait », « Fait », avec les jokers « * » et « ? ». */
function criterion(wanted: CellValue): (v: CellValue) => boolean {
  if (typeof wanted === 'boolean') throw new Unsure();
  const m = /^(<=|>=|<>|<|>|=)?(.*)$/s.exec(wanted === null ? '0' : String(wanted))!;
  const [op, said] = [m[1] ?? '', m[2]!];
  const number = typeof wanted === 'number' ? wanted : numberIn(said);
  if (op === '' || op === '=' || op === '<>') {
    const not = op === '<>';
    if (said === '') return (v) => (not ? v !== null : v === null || (op === '' && v === ''));
    if (number !== null) return (v) => {
      // Le même nombre écrit en texte est compté par un tableur et pas par un autre ; un nombre différent ne l'est par aucun (D-878).
      if (typeof v === 'string' && numberIn(v) === number) throw new Unsure();
      return (typeof v === 'number' && fifteenDigits(v) === fifteenDigits(number)) !== not;
    };
    const matches = jokers(said);
    return (v) => (typeof v === 'string' && matches(v)) !== not;
  }
  if (number === null) throw new Unsure();
  return (v) => typeof v === 'number' && (op === '>' ? v > number : op === '<' ? v < number : op === '>=' ? v >= number : v <= number);
}

const wantedOf = (n: CalcNode, grid: Grid) => criterion(n.kind === 'binary' && n.op === '&' && n.left.kind === 'text' && n.right.kind === 'number' ? `${n.left.value}${n.right.value}` : solved(n, grid));
const surface = (r: Range) => (r.to.line - r.from.line + 1) * (r.to.col - r.from.col + 1);

function solved(n: CalcNode, grid: Grid): CellValue {
  switch (n.kind) {
    case 'number':
    case 'text': return n.value;
    case 'ref': return grid.one(n.ref);
    case 'range': throw new Unsure();
    case 'negative':
    case 'percent': {
      const v = toNumber(solved(n.of, grid));
      return n.kind === 'percent' ? v / 100 : -v;
    }
    case 'binary': {
      const [a, b] = [solved(n.left, grid), solved(n.right, grid)];
      if (n.op === '&') {
        // Un nombre à virgule s'écrit selon la langue du tableur ; `wantedOf` lit à part le nombre d'une condition.
        if ([a, b].some((v) => typeof v === 'boolean' || (typeof v === 'number' && !Number.isInteger(v)))) throw new Unsure();
        return `${a ?? ''}${b ?? ''}`;
      }
      if (n.op === '+' || n.op === '-' || n.op === '*' || n.op === '/') {
        const [l, r] = [toNumber(a), toNumber(b)];
        if (n.op === '/' && r === 0) throw new Failed();
        if (n.op === '*' || n.op === '/') return n.op === '*' ? l * r : l / r;
        return addDecimal(l, n.op === '+' ? r : -r);
      }
      const c = compared(a, b);
      return n.op === '=' ? c === 0 : n.op === '<>' ? c !== 0 : n.op === '<' ? c < 0 : n.op === '>' ? c > 0 : n.op === '<=' ? c <= 0 : c >= 0;
    }
    case 'call': return called(n.name, n.args, grid);
  }
}

/** Ce qu'un SI retient ; `undefined` : condition fausse, sans « sinon ». */
const branch = (args: CalcNode[], truth: (n: CalcNode) => boolean): CalcNode | undefined => (truth(args[0]!) ? args[1] : args[2]);

function called(name: string, args: CalcNode[], grid: Grid): CellValue {
  const truth = (n: CalcNode): boolean => {
    const v = solved(n, grid);
    if (typeof v === 'string') throw new Failed();
    return typeof v === 'boolean' ? v : toNumber(v) !== 0;
  };
  if (name === 'IFERROR') {
    try {
      return solved(args[0]!, grid);
    } catch (e) {
      if (e instanceof Failed) return solved(args[1]!, grid);
      throw e;
    }
  }
  if (name === 'IF') {
    const kept = branch(args, truth);
    return kept ? solved(kept, grid) : false;
  }
  if (name === 'AND' || name === 'OR') {
    // Une case vide ou en texte n'y compte pas pour le tableur : rare, laissé au tableur.
    if (args.some((a) => a.kind === 'ref')) throw new Unsure();
    const all = args.map(truth);
    return name === 'AND' ? all.every(Boolean) : all.some(Boolean);
  }
  if (name === 'ABS' || name === 'ROUND') {
    const [v, places] = [toNumber(solved(args[0]!, grid)), args[1] ? toNumber(solved(args[1], grid)) : 0];
    if (name === 'ABS') return Math.abs(v);
    const p = Math.trunc(places);
    if (Math.abs(p) > 12) throw new Unsure();
    return roundDecimal(v, p);
  }
  if (name === 'COUNTIFS' || name === 'COUNTIF') {
    const pairs = Array.from({ length: args.length / 2 }, (_, i) => ({ zone: args[2 * i] as Range, wanted: wantedOf(args[2 * i + 1]!, grid) }));
    const first = pairs[0]!.zone;
    if (pairs.some((p) => surface(p.zone) !== surface(first) || p.zone.to.line - p.zone.from.line !== first.to.line - first.from.line)) throw new Unsure();
    const read = pairs.map((p) => new Map(grid.zone(p.zone.from, p.zone.to).map((x) => [`${x.line - p.zone.from.line}:${x.col - p.zone.from.col}`, x.value])));
    const places = new Set(read.flatMap((m) => [...m.keys()]));
    const kept = (at: string | null) => pairs.every((p, i) => p.wanted(at === null ? null : (read[i]!.get(at) ?? null)));
    return [...places].filter(kept).length + (kept(null) ? surface(first) - places.size : 0);
  }
  if (name === 'SUMIF' || name === 'AVERAGEIF') {
    const [zone, wanted, other] = [args[0] as Range, wantedOf(args[1]!, grid), (args[2] ?? args[0]) as Range];
    if (zone.to.line - zone.from.line !== other.to.line - other.from.line || zone.to.col - zone.from.col !== other.to.col - other.from.col) throw new Unsure();
    const tested = new Map(grid.zone(zone.from, zone.to).map((x) => [`${x.line - zone.from.line}:${x.col - zone.from.col}`, x.value]));
    const values = grid.zone(other.from, other.to).filter((x) => wanted(tested.get(`${x.line - other.from.line}:${x.col - other.from.col}`) ?? null)).map((x) => x.value);
    const numbers = values.filter((x) => typeof x === 'number');
    const sum = numbers.reduce((a, b) => a + b, 0);
    if (name === 'AVERAGEIF' && numbers.length === 0) throw new Failed();
    return name === 'SUMIF' ? sum : sum / numbers.length;
  }
  // SOMME, MOYENNE, NB, NBVAL, MIN et MAX : dans des cases, seuls les vrais nombres comptent.
  const all = args
    .map((given): Totals => {
      // Un SI qui choisit une case la donne elle-même : son texte est passé, comme celui d'une case nommée directement.
      let a = given;
      while (a.kind === 'call' && a.name === 'IF' && name !== 'COUNT' && name !== 'COUNTA') {
        const kept = branch(a.args, truth);
        if (!kept) break;
        a = kept;
      }
      if (a.kind === 'range') return grid.totals(a.from, a.to);
      if (a.kind === 'ref') return grid.totals(a.ref, a.ref);
      // Un calcul dans NB ou NBVAL : ses erreurs s'y comptent autrement, laissé au tableur.
      if ((name === 'COUNT' || name === 'COUNTA') && a.kind !== 'number') throw new Unsure();
      return totalsOf([toNumber(solved(a, grid))]);
    })
    .reduce((a, b) => ({ filled: a.filled + b.filled, count: a.count + b.count, sum: a.sum + b.sum, min: Math.min(a.min, b.min), max: Math.max(a.max, b.max) }));
  if (name === 'COUNTA') return all.filled;
  if (name === 'COUNT') return all.count;
  if (name === 'SUM') return all.sum;
  if (name === 'AVERAGE' && all.count === 0) throw new Failed();
  if (name === 'AVERAGE') return all.sum / all.count;
  if (name === 'MIN' || name === 'MAX') return all.count === 0 ? 0 : name === 'MIN' ? all.min : all.max;
  throw new Unsure();
}

/* ------------------------------------------------------------------ Écriture du résultat */

/** Format d'un résultat, d'après les cases qu'il compte ; `codeOf` : format d'une zone. */
function resultCode(n: CalcNode, codeOf: (from: CellRef, to: CellRef) => string | null): string | null {
  const code = (x: CalcNode | undefined): string | null => (x ? resultCode(x, codeOf) : null);
  const percent = (c: string | null) => !!c?.endsWith('%');
  const dated = (c: string | null) => !!c?.includes('yy');
  switch (n.kind) {
    case 'ref': return codeOf(n.ref, n.ref);
    case 'range': return codeOf(n.from, n.to);
    case 'negative': return code(n.of);
    case 'binary': {
      const [l, r] = [code(n.left), code(n.right)];
      if (n.op === '-' && dated(l) && dated(r)) return null;
      if (n.op === '+' || n.op === '-') return l ?? r;
      if (n.op === '*') return [l, r].find((c) => c !== null && !percent(c) && !dated(c)) ?? null;
      // Un montant divisé par un nombre reste un montant ; deux montants donnent un rapport.
      return n.op === '/' ? (l !== null && !percent(l) && !dated(l) && r === null ? l : '0.00') : null;
    }
    case 'call': {
      if (['COUNT', 'COUNTA', 'COUNTIF', 'COUNTIFS', 'AND', 'OR'].includes(n.name)) return null;
      if (n.name === 'IF') return code(n.args[1]) ?? code(n.args[2]);
      if (n.name === 'SUMIF' || n.name === 'AVERAGEIF') return averaged(code(n.args[2] ?? n.args[0]), n.name === 'AVERAGEIF');
      return averaged(n.args.map(code).find((c) => c !== null) ?? null, n.name === 'AVERAGE');
    }
    default: return null;
  }
}
/** Une moyenne de nombres entiers a deux décimales. */
const averaged = (code: string | null, mean: boolean) => (code && mean && !code.includes('.') && !code.includes('yy') ? code.replace(/0(?!.*0)/, '0.00') : code);

/** Cases lues au plus dans les plages d'une feuille : au-delà, le tableur fera le reste à l'ouverture. */
const MAX_READS = 3_000_000;

/**
 * Résultat des calculs d'une feuille produite. Un résultat prend le format des cases qu'il compte, sauf si l'auteur en a choisi un. Rend
 * l'XML et ce que montre chaque calcul (« ligne:colonne »).
 */
export function withResults(sheetXml: string, styles: CellStyles, date1904 = false, strings: readonly string[] = []): { xml: string; shown: Map<string, string> } {
  const shown = new Map<string, string>();
  if (!/<(?:[A-Za-z_][\w.-]*:)?f[\s>/]/.test(sheetXml)) return { xml: sheetXml, shown };
  const doc = parseXml(sheetXml);
  const cells = sheetCells(rootElement(doc), strings).map((c) => {
    // Une formule sur plusieurs cases, ou d'une autre grammaire, reste telle quelle : ce qui en dépend aussi.
    const f = c.formula === null ? undefined : elements(c.e).find((x) => local(x) === 'f');
    const calc = f && f.attrs.length === 0 ? readFileCalc(c.formula!) : null;
    return { ...c, calc, state: calc ? 0 : 2, sure: calc !== null || (c.formula === null && c.value !== undefined), had: elements(c.e).some((x) => local(x) === 'v' && innerText(x) !== '') };
  });
  type Cell = (typeof cells)[number];
  if (!cells.some((c) => c.calc)) return { xml: sheetXml, shown };
  const byColumn = new Map<number, Cell[]>();
  for (const c of cells) {
    const column = byColumn.get(c.col);
    if (column) column.push(c);
    else byColumn.set(c.col, [c]);
  }
  for (const column of byColumn.values()) column.sort((a, b) => a.line - b.line);
  let reads = 0;
  const inZone = (from: CellRef, to: CellRef): Cell[] => {
    const out: Cell[] = [];
    for (const [col, column] of byColumn) {
      if (col < from.col || col > to.col) continue;
      let low = 0;
      let high = column.length;
      while (low < high) {
        const mid = (low + high) >> 1;
        if (column[mid]!.line < from.line) low = mid + 1;
        else high = mid;
      }
      for (let i = low; i < column.length && column[i]!.line <= to.line; i++) {
        // Une case citée seule se lit toujours.
        if (from !== to && ++reads > MAX_READS) throw new Unsure();
        out.push(column[i]!);
      }
    }
    return out;
  };
  let depth = 0;
  const valueOf = (c: Cell): CellValue => {
    if (c.state === 0) solve(c);
    if (c.state !== 2 || !c.sure || c.value === undefined) throw new Unsure();
    return c.value;
  };
  /** Une plage fixe, citée par chaque ligne d'une liste, ne se compte qu'une fois. */
  const known = new Map<string, Totals>();
  const grid: Grid = {
    one: (ref) => {
      const c = inZone(ref, ref)[0];
      return c ? valueOf(c) : null;
    },
    zone: (from, to) => inZone(from, to).map((c) => ({ line: c.line, col: c.col, value: valueOf(c) })).filter((x) => x.value !== null),
    totals: (from, to) => {
      const key = from.lineFixed && to.lineFixed ? `${from.line}:${from.col}:${to.line}:${to.col}` : null;
      const found = (key && known.get(key)) || totalsOf(inZone(from, to).map(valueOf));
      if (key) known.set(key, found);
      return found;
    },
  };
  const codes = new Map<string, string | null>();
  const codeOf = (from: CellRef, to: CellRef): string | null => {
    const key = `${from.line}:${from.col}:${to.line}:${to.col}`;
    const found = codes.get(key);
    if (found !== undefined) return found;
    const code = inZone(from, to).map((c) => (typeof c.value === 'number' ? styles.codeAt(c.style) : null)).find((x) => x !== null) ?? null;
    codes.set(key, code);
    return code;
  };
  const solve = (c: Cell): void => {
    c.state = 1;
    let code: string | null = null;
    try {
      if (++depth > 200) throw new Unsure();
      const found = solved(c.calc!, grid);
      // Une case vide citée seule vaut zéro ; quinze chiffres, comme le tableur : 0,1 + 0,2 donne 0,3.
      c.value = found === null ? 0 : typeof found === 'number' ? fifteenDigits(found) : found;
      if (typeof c.value === 'number' && !Number.isFinite(c.value)) throw new Unsure();
      if (typeof c.value === 'number' && !c.had && styles.formatId(c.style) === 0) code = resultCode(c.calc!, codeOf);
    } catch (e) {
      if (!(e instanceof Unsure || e instanceof Failed)) throw e;
      c.sure = false;
      delete c.value;
      return;
    } finally {
      c.state = 2;
      depth--;
    }
    const style = code ? styles.withFormat(c.style, code) : null;
    if (style !== null) {
      c.e.attrs = [...c.e.attrs.filter((a) => a.name !== 's'), { name: 's', raw: String(style) }];
      c.style = style;
    }
    const kind = typeof c.value === 'string' ? 'str' : typeof c.value === 'boolean' ? 'b' : null;
    c.e.attrs = [...c.e.attrs.filter((a) => a.name !== 't'), ...(kind ? [{ name: 't', raw: kind }] : [])];
    const raw = typeof c.value === 'string' ? escapeXml(encodeXstring(c.value)) : String(Number(c.value));
    c.e.children = [...c.e.children.filter((x) => !(x.type === 'element' && local(x) === 'v')), el(c.e.name.replace(/c$/, 'v'), {}, [{ type: 'text', raw }])];
    const format = styles.codeAt(c.style);
    shown.set(`${c.line}:${c.col}`, typeof c.value === 'string' ? c.value : typeof c.value === 'boolean' ? (c.value ? 'VRAI' : 'FAUX') : format?.includes('yy') ? formatDateFr(serialToIso(c.value!, date1904).slice(0, 10)) : shownNumber(c.value!, format));
  };
  for (const c of cells) if (c.state === 0) solve(c);
  return { xml: serializeXml(doc), shown };
}
