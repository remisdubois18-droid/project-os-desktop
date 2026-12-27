/** Gestes d'une composition (D-623) : lignes, colonnes, feuilles, diapositives, et liste posée au bon endroit. Logique pure, sans écran. */
import { TEMPLATE_DESIGN_LIMITS as LIMITS, type DeckDesign, type SheetCellDesign, type SheetDesign, type SlideDesign, type WorkbookDesign } from '../contracts/api/documents-template-editor';
import { PLACEHOLDER_RE, parsePlaceholder } from './wordml-slots';

/** Ligne d'une liste : un de ses champs vise une colonne (`{{taches.nom}}`). */
export const isListRow = (row: readonly SheetCellDesign[] | undefined): boolean => !!row?.some((c) => [...c.text.matchAll(PLACEHOLDER_RE)].some((m) => !!parsePlaceholder(m[1]!)?.column));

const blank = (n: number): SheetCellDesign[] => Array.from({ length: n }, () => ({ text: '' }));

export function withCell(s: SheetDesign, r: number, c: number, cell: SheetCellDesign): SheetDesign {
  return { ...s, rows: s.rows.map((row, i) => (i === r ? [...row, ...blank(Math.max(0, c + 1 - row.length))].map((x, k) => (k === c ? cell : x)) : row)) };
}

/** Ligne vide au rang `at`, qui prend l'aspect de tableau de sa voisine du dessus. */
export function rowAdded(s: SheetDesign, at: number): SheetDesign {
  const above = s.rows[at - 1] ?? [];
  const row = blank(s.widths.length).map((x, k): SheetCellDesign => (above[k]?.look === 'cell' || above[k]?.look === 'header' ? { ...x, look: 'cell' } : x));
  return { ...s, rows: [...s.rows.slice(0, at), row, ...s.rows.slice(at)] };
}
export const rowRemoved = (s: SheetDesign, at: number): SheetDesign => ({ ...s, rows: s.rows.filter((_, i) => i !== at) });
export function rowMoved(s: SheetDesign, at: number, by: -1 | 1): SheetDesign {
  if (!s.rows[at + by]) return s;
  const rows = [...s.rows];
  [rows[at], rows[at + by]] = [rows[at + by]!, rows[at]!];
  return { ...s, rows };
}

export function columnAdded(s: SheetDesign, at: number): SheetDesign {
  const near = Math.max(0, at - 1);
  return {
    ...s,
    widths: [...s.widths.slice(0, at), s.widths[near] ?? 18, ...s.widths.slice(at)],
    rows: s.rows.map((row) => {
      const look = row[near]?.look;
      if (row.length < at) return row;
      return [...row.slice(0, at), { text: '', ...(look === 'cell' || look === 'header' ? { look } : {}) }, ...row.slice(at)];
    }),
  };
}
export const columnRemoved = (s: SheetDesign, at: number): SheetDesign => ({ ...s, widths: s.widths.filter((_, k) => k !== at), rows: s.rows.map((row) => row.filter((_, k) => k !== at)) });

/** Nom de feuille accepté par Excel et libre dans ce classeur ; `otherwise` si rien n'en reste. */
export function sheetName(wanted: string, taken: readonly string[], otherwise: string): string {
  const clean = wanted.replace(/[[\]:*?/\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31).replace(/^[' ]+|[' ]+$/g, '') || otherwise;
  // « History » est un nom réservé par Excel.
  const used = new Set(['history', ...taken.map((t) => t.toLowerCase())]);
  if (!used.has(clean.toLowerCase())) return clean;
  for (let n = 2; ; n++) {
    const next = `${clean.slice(0, 31 - String(n).length - 1).trim()} ${n}`;
    if (!used.has(next.toLowerCase())) return next;
  }
}

export function addSheet(d: WorkbookDesign): WorkbookDesign {
  const name = sheetName(`Feuille ${d.sheets.length + 1}`, d.sheets.map((s) => s.name), 'Feuille');
  return { ...d, sheets: [...d.sheets, { name, widths: [28, 18, 18, 18], rows: Array.from({ length: 6 }, () => blank(4)) }] };
}

/**
 * Une liste dans un classeur : son en-tête et sa ligne à la fin de la feuille montrée, ou dans une feuille neuve si celle-ci a déjà une
 * liste. Rend aussi la feuille à montrer ; `null` : plus de place.
 */
export function placeListInWorkbook(d: WorkbookDesign, at: number, list: { label: string; header: readonly string[]; row: readonly string[] }): { design: WorkbookDesign; sheet: number } | null {
  const table: SheetCellDesign[][] = [list.header.map((text) => ({ text, look: 'header' })), list.row.map((text) => ({ text, look: 'cell' }))];
  const widths = (known: readonly number[]) => Array.from({ length: Math.max(known.length, list.header.length) }, (_, k) => known[k] ?? 18);
  const sheet = d.sheets[at]!;
  const rows = [...sheet.rows];
  while (rows.length > 0 && rows.at(-1)!.every((c) => c.text === '')) rows.pop();
  if (!rows.some(isListRow) && rows.length + 3 <= LIMITS.rows) {
    const next: SheetDesign = { ...sheet, widths: widths(sheet.widths), rows: [...rows, ...(rows.length ? [blank(sheet.widths.length)] : []), ...table] };
    return { design: { ...d, sheets: d.sheets.map((s, i) => (i === at ? next : s)) }, sheet: at };
  }
  if (d.sheets.length >= LIMITS.sheets) return null;
  const made: SheetDesign = { name: sheetName(list.label, d.sheets.map((s) => s.name), 'Liste'), widths: widths([]), rows: [[{ text: list.label, look: 'title' }], blank(list.header.length), ...table] };
  return { design: { ...d, sheets: [...d.sheets, made] }, sheet: d.sheets.length };
}

/** Une liste dans une présentation : une diapositive de tableau, après celle qui est montrée. */
export function placeListInDeck(d: DeckDesign, at: number, list: { label: string; header: readonly string[]; row: readonly string[] }): { design: DeckDesign; slide: number } | null {
  if (d.slides.length >= LIMITS.slides) return null;
  const made: SlideDesign = { kind: 'table', title: list.label, columns: [...list.header], rows: [[...list.row]] };
  return { design: { ...d, slides: [...d.slides.slice(0, at + 1), made, ...d.slides.slice(at + 1)] }, slide: at + 1 };
}

export function newSlide(kind: SlideDesign['kind']): SlideDesign {
  if (kind === 'title') return { kind, title: '', subtitle: '' };
  if (kind === 'bullets') return { kind, title: '', items: [''] };
  if (kind === 'table') return { kind, title: '', columns: ['', '', ''], rows: [['', '', ''], ['', '', '']] };
  return { kind, title: '', value: '', detail: '' };
}
