/**
 * D-288, tranche Doc-G (T-XLSX, S14-a en partie) — grille des cellules modifiables d'une feuille d'un classeur reçu, et valeurs
 * à écrire. Logique pure, sans second lecteur ni écrivain :
 * - valeurs lues par l'import (`readSheet`, `core/imports/xlsx.ts`), bornées par les lignes et colonnes de l'édition ; une
 *   feuille au-delà de la borne est dite non modifiable, jamais tronquée en silence ;
 * - cellules calculées : **une seule règle**, celle de l'écrivain des connecteurs (`editSheetXml`,
 *   `core/connectors/xlsx-sheet.ts`), appelé « à blanc » sur toutes les cellules de la grille : sa liste `blocked` donne les
 *   cellules verrouillées (formule, formule partagée, plage matricielle ou dynamique, table de données) ;
 * - verrouillées par prudence (choix de la session, à confirmer) : texte enrichi, cellule masquée d'une plage fusionnée,
 *   en-tête d'un objet « Tableau », booléen, erreur, date ISO enregistrée telle quelle, date avec heure ; feuille protégée ou
 *   masquée : toute la feuille ;
 * - nombres écrits et saisis à la française (espaces de milliers, virgule décimale), dates au format JJ/MM/AAAA.
 */
import { columnLetters, columnOfRef, dateToSerial, editSheetXml, parseRange, type XlsxCellEdit } from '../connectors/xlsx-sheet';
import { parseXml, rootElement, type XmlElement } from '../documents/xml';
import { readSheet } from '../imports/xlsx';

export interface SheetCellContext {
  strings: string[];
  /** Index des textes partagés mis en forme par passages (texte enrichi). */
  rich: ReadonlySet<number>;
  dates: ReadonlySet<number>;
  date1904: boolean;
  /** Styles au format texte, pourcentage ou fraction (`numberFormatStyles`) ; absent : aucun. */
  formats?: { text: ReadonlySet<number>; percent: ReadonlySet<number>; fraction: ReadonlySet<number> };
}

export interface SheetInput {
  name: string;
  xml: string;
  hidden: boolean;
  /** Objets « Tableau » de la feuille : plage et nombre de lignes d'en-tête. */
  tables: { ref: string; headerRows: number }[];
}

export interface SheetGridCell {
  ref: string;
  text: string;
  kind: 'text' | 'number' | 'date' | 'empty';
  locked: string | null;
}

export interface SheetGrid {
  name: string;
  locked: string | null;
  columns: number;
  rows: { line: number; cells: SheetGridCell[] }[];
}

/** Refus d'une valeur ou d'une demande : rien n'est écrit. */
export class SheetCellError extends Error {}

export const SHEET_LOSSES: readonly string[] = [
  'Les résultats des formules ne sont recalculés qu’à l’ouverture dans un tableur (Excel, LibreOffice Calc) : la valeur affichée ici reste l’ancienne.',
  'Les listes de validation ne sont pas contrôlées ici : une valeur hors de la liste est acceptée.',
  'Les valeurs sont montrées sans leur format d’affichage (monnaie, séparateurs) ; les cellules en pourcentage ou en fraction restent verrouillées.',
  'Seules les valeurs des cellules se modifient ici : formules, mises en forme, lignes, colonnes et fusions sont gardées à l’identique ; un texte saisi est enregistré sans mise en forme par passages.',
];

export const LOCK_COMPUTED = 'cellule calculée (formule) : son résultat est recalculé par le tableur';
export const LOCK_RICH = 'texte mis en forme par passages';
export const LOCK_MERGED = 'cellule masquée par une fusion';
export const LOCK_TABLE_HEADER = 'en-tête d’un objet « Tableau »';
export const LOCK_BOOLEAN = 'valeur logique (VRAI ou FAUX)';
export const LOCK_ERROR = 'valeur d’erreur du tableur';
export const LOCK_ISO_DATE = 'date enregistrée au format ISO, gardée telle quelle';
export const LOCK_DATE_TIME = 'date avec heure';
export const LOCK_PERCENT = 'nombre affiché en pourcentage : la valeur enregistrée diffère de l’affichage';
export const LOCK_FRACTION = 'nombre affiché en fraction : la valeur enregistrée diffère de l’affichage';
export const LOCK_CHART_SHEET = 'feuille de graphique, non modifiable ici';

const localName = (name: string) => (name.includes(':') ? name.slice(name.indexOf(':') + 1) : name);
const kids = (e: XmlElement, name: string) => e.children.filter((c): c is XmlElement => c.type === 'element' && localName(c.name) === name);
const attrOf = (e: XmlElement, name: string) => e.attrs.find((a) => localName(a.name) === name && !a.name.startsWith('xmlns'))?.raw;
function descendants(e: XmlElement, name: string): XmlElement[] {
  const out: XmlElement[] = [];
  const visit = (x: XmlElement) => {
    for (const c of x.children) {
      if (c.type !== 'element') continue;
      if (localName(c.name) === name) out.push(c);
      visit(c);
    }
  };
  visit(e);
  return out;
}

/** Référence `B3` → ligne 3, colonne 1 ; `null` si illisible (colonne lue par `columnOfRef` de l'écrivain, CH-12). */
export function parseRef(ref: string): { line: number; col: number } | null {
  const m = /^([A-Z]{1,3})([1-9]\d{0,6})$/.exec(ref);
  const col = m ? columnOfRef(m[1]!) : null;
  return m && col !== null ? { line: Number(m[2]), col } : null;
}

/** Formats de nombre intégrés : texte (`@`), pourcentage, fraction. */
const BUILTIN_TEXT = new Set([49]);
const BUILTIN_PERCENT = new Set([9, 10]);
const BUILTIN_FRACTION = new Set([12, 13]);

/**
 * Index des styles de cellule (`cellXfs`) dont le format de nombre est le texte, un pourcentage ou une fraction (Doc-G, relance 1 :
 * une valeur brute « 0,4 » d'une cellule affichée « 40 % » serait mal comprise ; ces cellules sont verrouillées, choix prudent).
 */
export function numberFormatStyles(stylesXml: string): { text: Set<number>; percent: Set<number>; fraction: Set<number> } {
  const out = { text: new Set<number>(), percent: new Set<number>(), fraction: new Set<number>() };
  const root = rootElement(parseXml(stylesXml));
  const custom = new Map<number, string>();
  for (const f of descendants(root, 'numFmt')) custom.set(Number(attrOf(f, 'numFmtId')), attrOf(f, 'formatCode') ?? '');
  const xfs = descendants(root, 'cellXfs')[0];
  if (!xfs) return out;
  kids(xfs, 'xf').forEach((xf, i) => {
    const id = Number(attrOf(xf, 'numFmtId') ?? 0);
    // Code sans texte entre guillemets, crochets ni caractères échappés (règle de `isDateFormat`).
    const code = (custom.get(id) ?? '').replace(/&quot;[^&]*&quot;|"[^"]*"/g, '').replace(/\[[^\]]*\]?/g, (b) => (b.endsWith(']') ? '' : b)).replace(/\\./g, '');
    if (BUILTIN_TEXT.has(id) || code.trim() === '@') out.text.add(i);
    else if (BUILTIN_PERCENT.has(id) || code.includes('%')) out.percent.add(i);
    else if (BUILTIN_FRACTION.has(id) || /[#?0]\s*\/\s*[#?0-9]/.test(code)) out.fraction.add(i);
  });
  return out;
}

/** Index des textes partagés mis en forme par passages (`si` qui porte des `r`). */
export function richStringIndexes(sharedStringsXml: string): Set<number> {
  const out = new Set<number>();
  kids(rootElement(parseXml(sharedStringsXml)), 'si').forEach((si, i) => {
    if (kids(si, 'r').length > 0) out.add(i);
  });
  return out;
}

/** Nombre écrit à la française (« 1 234,5 », « -12 ») ; `null` sinon (un point décimal est refusé : ambigu). */
export function parseFrenchNumber(text: string): number | null {
  const t = text.replace(/[  ]/g, ' ').trim();
  if (!/^-?(?:\d{1,3}(?: \d{3})+|\d+)(?:,\d+)?$/.test(t)) return null;
  const n = Number(t.replace(/ /g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/** Nombre enregistré → texte à la française (virgule décimale, sans séparateur de milliers). */
function frenchNumber(raw: string): string {
  if (/^-?\d+(\.\d+)?$/.test(raw)) return raw.replace('.', ',');
  const n = Number(raw);
  return Number.isFinite(n) ? String(n).replace('.', ',') : raw;
}

const frenchDate = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
};

interface CellInfo {
  type: string;
  style: number;
  rich: boolean;
}

/** Nature et verrouillage d'une cellule d'après son élément (sans la règle des cellules calculées). */
function classify(info: CellInfo | undefined, text: string, ctx: SheetCellContext): { kind: SheetGridCell['kind']; text: string; locked: string | null } {
  if (!info) return { kind: 'empty', text: '', locked: null };
  const date = ctx.dates.has(info.style);
  const f = ctx.formats;
  switch (info.type) {
    case 's':
    case 'inlineStr':
    case 'str':
      return { kind: 'text', text, locked: info.rich ? LOCK_RICH : null };
    case 'b':
      return { kind: 'text', text, locked: LOCK_BOOLEAN };
    case 'e':
      return { kind: 'text', text, locked: LOCK_ERROR };
    case 'd':
      return { kind: 'date', text, locked: LOCK_ISO_DATE };
    default:
      // Cellule au format Texte : reçoit toujours du texte (zéros de tête gardés).
      if (f?.text.has(info.style)) return { kind: 'text', text, locked: null };
      if (f?.percent.has(info.style)) return { kind: 'number', text: text === '' ? '' : frenchNumber(text), locked: LOCK_PERCENT };
      if (f?.fraction.has(info.style)) return { kind: 'number', text: text === '' ? '' : frenchNumber(text), locked: LOCK_FRACTION };
      if (text === '') return { kind: date ? 'date' : 'empty', text: '', locked: null };
      if (date) return text.includes(' ') ? { kind: 'date', text, locked: LOCK_DATE_TIME } : { kind: 'date', text: frenchDate(text), locked: null };
      return { kind: 'number', text: frenchNumber(text), locked: null };
  }
}

/**
 * Grille d'une feuille : lignes 1 à la dernière ligne lue, colonnes A à la dernière colonne lue ; chaque cellule avec son texte
 * à la française, sa nature et son motif de verrouillage. Feuille masquée, protégée, au-delà des bornes ou illisible : `locked`,
 * sans cellule.
 */
export function readSheetGrid(sheet: SheetInput, ctx: SheetCellContext, limits: { rows: number; columns: number }): SheetGrid {
  const locked = (why: string): SheetGrid => ({ name: sheet.name, locked: why, columns: 0, rows: [] });
  if (sheet.hidden) return locked('feuille masquée');
  let root: XmlElement;
  try {
    root = rootElement(parseXml(sheet.xml));
  } catch {
    return locked('feuille illisible');
  }
  if (localName(root.name) === 'chartsheet') return locked(LOCK_CHART_SHEET);
  const protection = kids(root, 'sheetProtection')[0];
  // `sheet` vaut « faux » par défaut (schéma OOXML) : seule une feuille dont la protection est active est verrouillée.
  if (protection && ['1', 'true'].includes(attrOf(protection, 'sheet') ?? '0')) return locked('feuille protégée');
  const tooManyRows = locked(`feuille de plus de ${limits.rows.toLocaleString('fr-FR')} lignes : modifiable seulement dans un tableur`);
  let read: ReturnType<typeof readSheet>;
  try {
    read = readSheet(sheet.xml, ctx.strings, new Set(ctx.dates), ctx.date1904, { maxRows: limits.rows, maxCells: limits.rows * limits.columns });
  } catch {
    // Borne de cellules de la lecture dépassée (colonnes très éloignées) : jamais lue en partie.
    return locked('feuille trop grande : modifiable seulement dans un tableur');
  }
  if (read.truncated && !read.blankTail) return tooManyRows;
  // Dernière ligne qui porte une valeur : une ligne vide mise en forme ne compte pas (même règle que pour les colonnes).
  const lastLine = read.records.reduce((m, r) => (r.cells.some((c) => c !== '') ? Math.max(m, r.line) : m), 0);
  if (lastLine > limits.rows) return tooManyRows;

  // Éléments des cellules (type, style, texte enrichi en ligne), par référence.
  const infos = new Map<string, CellInfo>();
  let expected = 1;
  const sheetData = kids(root, 'sheetData')[0];
  let maxCol = -1;
  for (const row of sheetData ? kids(sheetData, 'row') : []) {
    const line = Number(attrOf(row, 'r') ?? expected);
    expected = line + 1;
    let next = 0;
    for (const c of kids(row, 'c')) {
      const ref = attrOf(c, 'r');
      const col = (ref ? columnOfRef(/^[A-Z]{1,3}/.exec(ref.toUpperCase())?.[0] ?? 'A') : null) ?? next;
      next = col + 1;
      const type = attrOf(c, 't') ?? 'n';
      const v = kids(c, 'v')[0];
      const raw = v ? v.children.map((x) => (x.type === 'text' ? x.raw : '')).join('') : '';
      const is = kids(c, 'is')[0];
      const rich = (type === 's' && ctx.rich.has(Number(raw))) || (type === 'inlineStr' && !!is && kids(is, 'r').length > 0);
      infos.set(`${columnLetters(col)}${line}`, { type, style: Number(attrOf(c, 's') ?? 0), rich });
      // Largeur : cellules qui portent une valeur ou une formule seulement (une cellule vide mise en forme ne compte pas).
      if (line <= lastLine && (v || is || kids(c, 'f').length > 0)) maxCol = Math.max(maxCol, col);
    }
  }
  const width = maxCol + 1;
  if (width > limits.columns) return locked(`feuille de plus de ${limits.columns} colonnes : modifiable seulement dans un tableur`);

  // Cellules calculées : règle unique de l'écrivain, appelé « à blanc » sur toutes les cellules de la grille (rien n'est gardé).
  const all: XlsxCellEdit[] = [];
  for (let line = 1; line <= lastLine; line++) for (let col = 0; col < width; col++) all.push({ line, col, value: 'x' });
  let blocked: Set<string>;
  try {
    blocked = new Set(editSheetXml(sheet.xml, { cells: all, appended: [], cleared: [] }, { dates: ctx.dates, date1904: ctx.date1904 }).blocked);
  } catch {
    return locked('feuille illisible');
  }

  const merged = kids(kids(root, 'mergeCells')[0] ?? root, 'mergeCell').map((m) => parseRange(attrOf(m, 'ref') ?? '')).filter((r) => r !== null);
  const hiddenByMerge = (line: number, col: number) => merged.some((g) => line >= g.r1 && line <= g.r2 && col >= g.c1 && col <= g.c2 && !(line === g.r1 && col === g.c1));
  const headers = sheet.tables.map((t) => ({ range: parseRange(t.ref), rows: t.headerRows })).filter((t) => t.range !== null && t.rows > 0);
  const isHeader = (line: number, col: number) => headers.some((t) => line >= t.range!.r1 && line < t.range!.r1 + t.rows && col >= t.range!.c1 && col <= t.range!.c2);

  const texts = new Map(read.records.map((r) => [r.line, r.cells]));
  const rows: SheetGrid['rows'] = [];
  for (let line = 1; line <= lastLine; line++) {
    const values = texts.get(line) ?? [];
    const cells: SheetGridCell[] = [];
    for (let col = 0; col < width; col++) {
      const ref = `${columnLetters(col)}${line}`;
      const c = classify(infos.get(ref), values[col] ?? '', ctx);
      const lock = blocked.has(ref) ? LOCK_COMPUTED : hiddenByMerge(line, col) ? LOCK_MERGED : isHeader(line, col) ? LOCK_TABLE_HEADER : c.locked;
      cells.push({ ref, text: c.text, kind: c.kind, locked: lock });
    }
    rows.push({ line, cells });
  }
  return { name: sheet.name, locked: null, columns: width, rows };
}

const numberMotif = (ref: string) => `Cellule ${ref} : écrivez un nombre à la française (par exemple 1 234,5).`;
/** Nombre écrit avec un point décimal (« 12.5 », « 1 234.5 ») : refusé, ambigu (choix 6 de la note). */
const DOT_DECIMAL = /^-?(?:\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)\.\d+$/;

/**
 * Valeurs à écrire d'une demande sur une feuille lue par `readSheetGrid` : nombre (saisi à la française) pour une cellule
 * numérique, date (JJ/MM/AAAA) pour une cellule de date, texte sinon ; cellule vide : nombre si la saisie en est un, texte sinon ;
 * `''` vide la cellule (style gardé). Toute la demande est contrôlée : cellule verrouillée, hors de la feuille, visée deux fois,
 * nombre ou date illisibles → `SheetCellError`, rien n'est écrit.
 */
export function cellValues(grid: SheetGrid, edits: readonly { ref: string; value: string }[], date1904 = false): XlsxCellEdit[] {
  if (grid.locked) throw new SheetCellError(`Feuille « ${grid.name} » : ${grid.locked}.`);
  const byRef = new Map(grid.rows.flatMap((r) => r.cells.map((c) => [c.ref, { c, line: r.line }] as const)));
  const seen = new Set<string>();
  return edits.map((e) => {
    const found = byRef.get(e.ref);
    const at = parseRef(e.ref);
    if (!found || !at) throw new SheetCellError(`Cellule ${e.ref} : hors de la feuille « ${grid.name} » lue.`);
    if (seen.has(e.ref)) throw new SheetCellError(`Cellule ${e.ref} : visée deux fois.`);
    seen.add(e.ref);
    const { c } = found;
    if (c.locked) throw new SheetCellError(`Cellule ${e.ref} : ${c.locked}.`);
    const value = e.value;
    if (value === '') return { line: at.line, col: at.col, value: '' };
    if (c.kind === 'number') {
      const n = parseFrenchNumber(value);
      if (n === null) throw new SheetCellError(numberMotif(e.ref));
      return { line: at.line, col: at.col, value: n };
    }
    if (c.kind === 'date') {
      const serial = dateToSerial(value.trim(), date1904);
      // Système 1904 : une date antérieure au 1er janvier 1904 donnerait un numéro de série négatif.
      if (serial === null || serial < 0) throw new SheetCellError(`Cellule ${e.ref} : écrivez une date existante au format JJ/MM/AAAA (par exemple 15/03/2026).`);
      return { line: at.line, col: at.col, value: value.trim() };
    }
    if (c.kind === 'empty') {
      // Zéro de tête (« 01234 », « 0612345678 ») : un code, gardé en texte. Point décimal : refusé comme pour un nombre.
      if (/^-?0\d/.test(value.trim())) return { line: at.line, col: at.col, value };
      if (DOT_DECIMAL.test(value.trim())) throw new SheetCellError(numberMotif(e.ref));
      const n = parseFrenchNumber(value);
      return { line: at.line, col: at.col, value: n ?? value };
    }
    return { line: at.line, col: at.col, value };
  });
}
