/**
 * Nombres et dates d'un modèle de classeur (D-670). Une donnée du projet seule dans sa case devient un vrai nombre ou une vraie date, avec
 * le format qui l'écrit comme à l'écran. Un calcul ne vient que de ce que la personne a tapé dans son modèle (`calc.ts`) : un texte venu
 * d'une donnée reste toujours un texte. Logique pure.
 */
import { el, elements, escapeXml, parseXml, rootElement, serializeXml, type XmlElement } from '../documents/xml';
import { dateToSerial } from '../connectors/xlsx-sheet';
import { formatDateFr, isIsoDate } from '../domain/dates';
import { numberFormatStyles } from './sheet-cells';

/** Valeur d'une case et format du tableur ; `code` nul : format général. Un pourcentage garde ici sa valeur affichée (12,5 pour 12,5 %). */
export type TypedCell = { kind: 'number' | 'percent'; value: number; code: string | null } | { kind: 'date'; iso: string; code: string };

const DATE_CODE = 'dd/mm/yyyy';
const WRITTEN = /^(-?)(\d[\d\s]*)(?:,(\d+))?(?:\s*(%)|\s+(\D.*))?$/u;

interface Written {
  value: number;
  decimals: number;
  grouped: boolean;
  unit: string;
}

/** Nombre écrit à la française, avec son unité ; `null` : autre chose qu'un nombre, ou plus long qu'un tableur ne le garde (un code). */
function written(text: string, limit = 1e15): Written | null {
  const m = WRITTEN.exec(text.trim());
  if (!m) return null;
  const whole = m[2]!.trim();
  const grouped = /\s/.test(whole);
  if (grouped && !/^\d{1,3}(?:\s\d{3})+$/.test(whole)) return null;
  const value = Number(`${m[1]}${whole.replace(/\s/g, '')}${m[3] ? `.${m[3]}` : ''}`);
  return Number.isFinite(value) && Math.abs(value) < limit ? { value, decimals: m[3]?.length ?? 0, grouped, unit: m[4] ?? m[5] ?? '' } : null;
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
  // La donnée est déjà un nombre : même très grand, il reste un nombre et se compte (D-878).
  const w = written(text, Infinity);
  return w && Math.abs(w.value - raw) <= 0.5 * 10 ** -w.decimals + Math.max(1e-9, Math.abs(raw) * 1e-14) ? numberCell({ ...w, grouped: w.grouped || Math.abs(raw) >= 10_000 }, raw) : null;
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
