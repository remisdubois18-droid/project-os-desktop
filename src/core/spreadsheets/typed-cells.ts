/**
 * Nombres, dates et calculs d'un modèle de classeur (D-670). Une donnée du projet seule dans sa case devient un vrai nombre ou une vraie
 * date, avec le format qui l'écrit comme à l'écran. Un calcul ne vient que de ce que la personne a tapé dans son modèle, parmi cinq
 * formes connues : un texte venu d'une donnée reste toujours un texte. Logique pure.
 */
import { el, elements, escapeXml, parseXml, rootElement, serializeXml, type XmlElement } from '../documents/xml';
import { columnLetters, dateToSerial, parseRange } from '../connectors/xlsx-sheet';
import { formatDateFr, isIsoDate } from '../domain/dates';
import { serialToIso } from '../imports/xlsx';
import { numberFormatStyles } from './sheet-cells';

/** Valeur d'une case et format du tableur ; `code` nul : format général. Un pourcentage garde ici sa valeur affichée (12,5 pour 12,5 %). */
export type TypedCell = { kind: 'number' | 'percent'; value: number; code: string | null } | { kind: 'date'; iso: string; code: string };

const DATE_CODE = 'dd/mm/yyyy';
/** Dernière ligne d'une feuille : une liste se répète jusque-là. */
const LAST_LINE = 1_048_576;
const WRITTEN = /^(-?)(\d[\d\s]*)(?:,(\d+))?(?:\s*(%)|\s+(\D.*))?$/u;

interface Written {
  value: number;
  decimals: number;
  grouped: boolean;
  unit: string;
}

/** Nombre écrit à la française, avec son unité ; `null` : autre chose qu'un nombre. */
function written(text: string): Written | null {
  const m = WRITTEN.exec(text.trim());
  if (!m) return null;
  const whole = m[2]!.trim();
  const grouped = /\s/.test(whole);
  if (grouped && !/^\d{1,3}(?:\s\d{3})+$/.test(whole)) return null;
  const value = Number(`${m[1]}${whole.replace(/\s/g, '')}${m[3] ? `.${m[3]}` : ''}`);
  return Number.isFinite(value) && Math.abs(value) < 1e15 ? { value, decimals: m[3]?.length ?? 0, grouped, unit: m[4] ?? m[5] ?? '' } : null;
}

function codeOf(w: Written): string | null {
  const grouped = w.grouped || (w.unit !== '' && w.unit !== '%');
  const digits = `${grouped ? '#,##0' : '0'}${w.decimals ? `.${'0'.repeat(w.decimals)}` : ''}`;
  if (w.unit === '%') return `${digits}\\ %`;
  const unit = w.unit.replace(/["\\\u0000-\u001F\u007F]/g, '').slice(0, 20);
  if (unit) return `${digits}\\ "${unit}"`;
  return digits === '0' ? null : digits;
}

const numberCell = (w: Written, value: number): TypedCell => ({ kind: w.unit === '%' ? 'percent' : 'number', value, code: codeOf(w) });

/** Donnée du projet : sa valeur exacte si son texte est bien celui d'un nombre ou d'une date ; `null` : elle reste un texte. */
export function typedData(raw: unknown, text: string | null): TypedCell | null {
  if (text === null) return null;
  if (typeof raw === 'string') return isIsoDate(raw.slice(0, 10)) && formatDateFr(raw.slice(0, 10)) === text ? { kind: 'date', iso: raw.slice(0, 10), code: DATE_CODE } : null;
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return null;
  const w = written(text);
  return w && Math.abs(w.value - raw) <= 0.5 * 10 ** -w.decimals + 1e-9 ? numberCell({ ...w, grouped: w.grouped || Math.abs(raw) >= 10_000 }, raw) : null;
}

/**
 * Valeur relue telle que le tableur la range (« 30000 », « 2026-12-07 »), quand le fichier n'a plus le texte écrit à la génération :
 * LibreOffice le retire en enregistrant. La même valeur redit ce texte ; une date nouvelle s'écrit à la française.
 */
export function restated(read: string | null, generated: { text: string | null; raw?: unknown }): string | null {
  if (read === null) return null;
  const was = typedData(generated.raw, generated.text);
  if (was?.kind === 'date') return read === was.iso ? generated.text : isIsoDate(read) ? formatDateFr(read) : read;
  if (!was) return read;
  const value = Number(read.replace(/\s*%$/, '').replace(',', '.'));
  return read.trim() !== '' && Math.abs(value - was.value) <= Math.abs(was.value) * 1e-12 ? generated.text : read;
}

/** Texte tapé dans une case d'un modèle : « 1 250,50 », « 12 % », « 40 € » et « 27/12/2026 » ; « 007 » et un code restent du texte. */
export function typedText(text: string): TypedCell | null {
  const date = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim());
  if (date) {
    const iso = `${date[3]}-${date[2]}-${date[1]}`;
    return isIsoDate(iso) && dateToSerial(iso, false) !== null ? { kind: 'date', iso, code: DATE_CODE } : null;
  }
  const w = written(text);
  if (!w || /^-?0\d/.test(text.trim()) || (w.unit !== '' && w.unit !== '%' && w.unit !== '€')) return null;
  return numberCell(w, w.value);
}

/** Valeur rangée dans la case : un pourcentage y est divisé par cent, une date est un numéro de jour. */
export function cellNumber(t: TypedCell, date1904 = false): number | null {
  return t.kind === 'date' ? dateToSerial(t.iso, date1904) : t.kind === 'percent' ? Number((t.value / 100).toPrecision(15)) : t.value;
}

/** Nombre tel que son format l'écrit, pour l'aperçu. */
export function shownNumber(value: number, code: string | null): string {
  const decimals = code ? (/\.(0+)/.exec(code)?.[1]?.length ?? 0) : undefined;
  const text = new Intl.NumberFormat('fr-FR', { useGrouping: !!code?.includes('#,##0'), ...(decimals === undefined ? { maximumFractionDigits: 6 } : { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) }).format(code?.endsWith('%') ? value * 100 : value);
  const unit = code?.endsWith('%') ? '%' : (/"([^"]*)"/.exec(code ?? '')?.[1] ?? '');
  return unit ? `${text} ${unit}` : text;
}

/* ------------------------------------------------------------------ Formats du classeur */

const local = (e: XmlElement) => e.name.replace(/^.*:/, '');
const attr = (e: XmlElement, name: string) => e.attrs.find((a) => a.name === name)?.raw;

/** `xl/styles.xml` d'un classeur, avec des formats de nombre ajoutés sans rien changer aux aspects existants. */
export class CellStyles {
  private readonly doc: ReturnType<typeof parseXml>;
  private readonly root: XmlElement;
  private readonly xfs: XmlElement | undefined;
  private readonly made = new Map<string, number>();
  private changed = false;
  private readonly kinds: ReturnType<typeof numberFormatStyles>;

  constructor(private readonly source: string) {
    this.doc = parseXml(source);
    this.root = rootElement(this.doc);
    this.xfs = elements(this.root).find((e) => local(e) === 'cellXfs');
    this.kinds = numberFormatStyles(source);
  }

  /** Format de nombre choisi par l'auteur du classeur pour cet aspect ; 0 : aucun. */
  formatId(style: number): number {
    const xf = this.xfs && elements(this.xfs)[style];
    return Number((xf && attr(xf, 'numFmtId')) ?? 0) || 0;
  }

  /** L'auteur a voulu du texte ou une fraction : un nombre n'y va pas. */
  takesNumber(style: number): boolean {
    return !this.kinds.text.has(style) && !this.kinds.fraction.has(style);
  }

  isPercent(style: number): boolean {
    return this.kinds.percent.has(style);
  }

  /** Code d'un format ajouté au classeur ; `null` : format du tableur. */
  codeAt(style: number): string | null {
    const id = this.formatId(style);
    const found = elements(this.root).filter((e) => local(e) === 'numFmts').flatMap((e) => elements(e)).find((f) => Number(attr(f, 'numFmtId')) === id);
    return found ? (attr(found, 'formatCode') ?? '').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&') : null;
  }

  /** Aspect `style` avec le format `code` ; `null` : ce classeur ne permet pas d'en ajouter. */
  withFormat(style: number, code: string): number | null {
    if (!this.xfs) return null;
    const key = `${style}\u0000${code}`;
    const known = this.made.get(key);
    if (known !== undefined) return known;
    const all = elements(this.xfs);
    const base = all[style];
    if (!base || all.length >= 60_000) return null;
    const prefix = this.root.name.includes(':') ? this.root.name.slice(0, this.root.name.indexOf(':') + 1) : '';
    let formats = elements(this.root).find((e) => local(e) === 'numFmts');
    if (!formats) {
      formats = el(`${prefix}numFmts`);
      this.root.children.splice(0, 0, formats);
    }
    const raw = escapeXml(code);
    const same = elements(formats).find((f) => attr(f, 'formatCode') === raw);
    const id = same ? Number(attr(same, 'numFmtId')) : Math.max(163, ...elements(formats).map((f) => Number(attr(f, 'numFmtId')) || 0)) + 1;
    if (!same) formats.children.push(el(`${prefix}numFmt`, { numFmtId: String(id), formatCode: code }));
    const copy: XmlElement = { ...base, attrs: [...base.attrs.filter((a) => a.name !== 'numFmtId' && a.name !== 'applyNumberFormat'), { name: 'numFmtId', raw: String(id) }, { name: 'applyNumberFormat', raw: '1' }] };
    this.xfs.children.push(copy);
    for (const [e, n] of [[formats, elements(formats).length], [this.xfs, all.length + 1]] as const) {
      e.attrs = [...e.attrs.filter((a) => a.name !== 'count'), { name: 'count', raw: String(n) }];
    }
    this.made.set(key, all.length);
    this.changed = true;
    return all.length;
  }

  xml(): string {
    return this.changed ? serializeXml(this.doc) : this.source;
  }
}

/* ------------------------------------------------------------------ Calculs tapés dans un modèle */

const CALCS = { SOMME: 'SUM', MOYENNE: 'AVERAGE', NB: 'COUNT', MIN: 'MIN', MAX: 'MAX' } as const;
type CalcName = keyof typeof CALCS;
export const CALC_HELP = '=SOMME(B2:B10), =MOYENNE(…), =NB(…), =MIN(…) ou =MAX(…)';

export interface Calc {
  name: CalcName;
  c1: number;
  r1: number;
  c2: number;
  r2: number;
}

/** Calcul reconnu ; `null` : ce texte n'en est pas un. */
export function readCalc(text: string): Calc | null {
  const m = /^=\s*([A-Z]+)\s*\(\s*([A-Z]{1,3}[1-9]\d{0,6}(?:\s*:\s*[A-Z]{1,3}[1-9]\d{0,6})?)\s*\)\s*$/i.exec(text.trim());
  const name = m?.[1]!.toUpperCase();
  const range = m ? parseRange(m[2]!.replace(/\s/g, '')) : null;
  return range && name && name in CALCS ? { name: name as CalcName, ...range } : null;
}

export const writeCalc = (c: Calc): string => `=${c.name}(${columnLetters(c.c1)}${c.r1}:${columnLetters(c.c2)}${c.r2})`;

/** Pourquoi un texte qui commence par « = » ne calculera pas ; `null` : tout va bien. `line` et `col` : sa case (ligne à partir de 1). */
export function calcIssue(text: string, line: number, col: number, listLine: number | null): string | null {
  if (!text.trim().startsWith('=')) return null;
  const c = readCalc(text);
  if (!c) return `Ce calcul restera du texte. Calculs possibles ici : ${CALC_HELP}. Les autres s’ajoutent dans Excel.`;
  const end = listLine !== null && c.r2 >= listLine ? LAST_LINE : c.r2;
  return line >= c.r1 && line <= end && col >= c.c1 && col <= c.c2 ? 'Ce calcul se compte lui-même : il restera du texte. Placez-le hors des cases qu’il additionne.' : null;
}

/** Case d'un calcul qui, par d'autres calculs, revient à se compter elle-même. */
export function loopedCalcs(cells: readonly { line: number; col: number; text: string }[]): Set<string> {
  const calcs = cells.flatMap((c) => { const calc = readCalc(c.text); return calc ? [{ id: `${c.line}:${c.col}`, ...c, calc }] : []; });
  const reads = new Map(calcs.map((c) => [c.id, calcs.filter((x) => x.line >= c.calc.r1 && x.line <= c.calc.r2 && x.col >= c.calc.c1 && x.col <= c.calc.c2).map((x) => x.id)]));
  const looped = new Set<string>();
  for (const { id } of calcs) {
    const seen = new Set<string>();
    const todo = [...reads.get(id)!];
    while (todo.length > 0) {
      const at = todo.pop()!;
      if (at === id) { looped.add(id); break; }
      if (!seen.has(at)) { seen.add(at); todo.push(...reads.get(at)!); }
    }
  }
  return looped;
}

/** Formule du fichier ; une plage qui touche la ligne d'une liste va jusqu'au bas de la feuille, avec toutes les lignes ajoutées. */
export function calcFormula(text: string, line: number, col: number, listLine: number | null): string | null {
  const c = readCalc(text);
  if (!c || calcIssue(text, line, col, listLine)) return null;
  const range = `${columnLetters(c.c1)}${c.r1}:${columnLetters(c.c2)}${listLine !== null && c.r2 >= listLine ? LAST_LINE : c.r2}`;
  return c.name === 'MOYENNE' ? `IF(COUNT(${range})=0,"",AVERAGE(${range}))` : `${CALCS[c.name]}(${range})`;
}

/** Calcul après l'ajout (`by` 1) ou le retrait (-1) de la ligne ou de la colonne `at` (à partir de 0). */
export function shiftCalc(text: string, axis: 'row' | 'column', at: number, by: 1 | -1): string {
  const c = readCalc(text);
  if (!c) return text;
  const [from, to] = axis === 'row' ? [c.r1 - 1, c.r2 - 1] : [c.c1, c.c2];
  const start = by === 1 ? (from >= at ? from + 1 : from) : from > at ? from - 1 : from;
  const end = by === 1 ? (to >= at ? to + 1 : to) : to >= at ? to - 1 : to;
  if (end < start) return '';
  return writeCalc(axis === 'row' ? { ...c, r1: start + 1, r2: end + 1 } : { ...c, c1: start, c2: end });
}

const CELL_CALC = /^(?:IF\(COUNT\([A-Z0-9:]+\)=0,"",)?(SUM|AVERAGE|COUNT|MIN|MAX)\(([A-Z]+\d+:[A-Z]+\d+)\)\)?$/;

/**
 * Résultat des calculs d'une feuille produite, écrit à côté de leur formule : un aperçu ou un lecteur sans calcul le montre aussi. Un
 * total prend le format de la première case qu'il compte. Rend l'XML et ce que montre chaque total (« ligne:colonne »).
 */
export function withResults(sheetXml: string, styles: CellStyles, date1904 = false): { xml: string; shown: Map<string, string> } {
  const shown = new Map<string, string>();
  const doc = parseXml(sheetXml);
  const data = elements(rootElement(doc)).find((e) => local(e) === 'sheetData');
  if (!data) return { xml: sheetXml, shown };
  interface Cell { e: XmlElement; line: number; col: number; value: number | null; range: ReturnType<typeof parseRange>; name: string; state: 0 | 1 | 2; sure: boolean; had: boolean }
  const cells: Cell[] = [];
  for (const row of elements(data)) {
    for (const e of elements(row)) {
      const at = parseRange(attr(e, 'r') ?? '');
      if (!at) continue;
      const inner = (name: string) => elements(e).find((x) => local(x) === name)?.children.map((x) => (x.type === 'text' ? x.raw : '')).join('') ?? '';
      const f = CELL_CALC.exec(inner('f').replace(/&quot;/g, '"'));
      const v = inner('v');
      // Un total déjà calculé dans le modèle date d'avant les données : il se refait. Une formule sur plusieurs cases reste telle quelle.
      const calc = f && (elements(e).find((x) => local(x) === 'f')?.attrs.length ?? 0) === 0;
      const other = !calc && inner('f') !== '';
      cells.push({ e, line: at.r1, col: at.c1, value: !calc && v !== '' && (attr(e, 't') ?? 'n') === 'n' && Number.isFinite(Number(v)) ? Number(v) : null, range: calc ? parseRange(f[2]!) : null, name: calc ? f[1]! : '', state: calc ? 0 : 2, sure: !other, had: v !== '' });
    }
  }
  const calcs = cells.filter((c) => c.range);
  if (calcs.length === 0) return { xml: sheetXml, shown };
  const solve = (c: Cell): void => {
    if (c.state !== 0) return;
    c.state = 1;
    const g = c.range!;
    const counted = cells.filter((x) => x !== c && x.line >= g.r1 && x.line <= g.r2 && x.col >= g.c1 && x.col <= g.c2);
    for (const x of counted) solve(x);
    // Une case comptée vient d'une formule que l'on ne sait pas refaire : le tableur calculera tout à l'ouverture.
    if (counted.some((x) => !x.sure)) {
      c.state = 2;
      c.sure = false;
      return;
    }
    const known = counted.filter((x) => x.value !== null);
    const n = known.map((x) => x.value!);
    const sum = n.reduce((a, b) => a + b, 0);
    const result = c.name === 'COUNT' ? n.length : c.name === 'SUM' ? sum : n.length === 0 ? (c.name === 'AVERAGE' ? null : 0) : c.name === 'AVERAGE' ? sum / n.length : c.name === 'MIN' ? n.reduce((a, b) => Math.min(a, b)) : n.reduce((a, b) => Math.max(a, b));
    c.state = 2;
    // Quinze chiffres, comme le tableur : 0,1 + 0,2 donne 0,3.
    c.value = result === null ? null : Number(result.toPrecision(15));
    const own = Number(attr(c.e, 's') ?? 0);
    const like = c.name === 'COUNT' || c.had || styles.formatId(own) !== 0 ? null : known.map((x) => styles.codeAt(Number(attr(x.e, 's') ?? 0))).find((x) => x !== null) ?? null;
    const code = like && c.name === 'AVERAGE' && !like.includes('.') && !like.includes('yy') ? like.replace(/0(?!.*0)/, '0.00') : like;
    const style = code ? styles.withFormat(own, code) : null;
    if (style !== null) c.e.attrs = [...c.e.attrs.filter((a) => a.name !== 's'), { name: 's', raw: String(style) }];
    if (c.value === null) return;
    if (c.had) {
      c.e.children = c.e.children.filter((x) => !(x.type === 'element' && local(x) === 'v'));
      c.e.attrs = c.e.attrs.filter((a) => a.name !== 't');
    }
    c.e.children.push(el(c.e.name.replace(/c$/, 'v'), {}, [{ type: 'text', raw: String(c.value) }]));
    const written = code ?? styles.codeAt(own);
    shown.set(`${c.line}:${c.col}`, written?.includes('yy') ? formatDateFr(serialToIso(c.value, date1904).slice(0, 10)) : shownNumber(c.value, written));
  };
  for (const c of calcs) solve(c);
  return { xml: serializeXml(doc), shown };
}
