/** Gestes d'une composition (D-623) : lignes, colonnes, feuilles, diapositives, et liste posée au bon endroit. Logique pure, sans écran. */
import { FREE_GRID, FREE_MIN, TEMPLATE_DESIGN_LIMITS as LIMITS, type DeckDesign, type FreeBlock, type SheetCellDesign, type SheetChartDesign, type SheetDesign, type SheetRuleDesign, type SlideDesign, type WorkbookDesign } from '../contracts/api/documents-template-editor';
import { parseCsv } from '../imports/csv';
import { columnLetters } from '../connectors/xlsx-sheet';
import { calcIssue, loopedCalcs, shiftCalc, shiftRange, swapLines } from '../spreadsheets/calc';
import { chartCovers, chartLines, chartZones } from '../spreadsheets/sheet-charts';
import { readZone, ruleIssue } from '../spreadsheets/sheet-rules';
import { cellNumber, typedText } from '../spreadsheets/typed-cells';
import { PLACEHOLDER_RE, parsePlaceholder } from './wordml-slots';

/** Ligne d'une liste : un de ses champs vise une colonne (`{{taches.nom}}`). */
export const isListRow = (row: readonly SheetCellDesign[] | undefined): boolean => !!row?.some((c) => [...c.text.matchAll(PLACEHOLDER_RE)].some((m) => !!parsePlaceholder(m[1]!)?.column));

/** Numéro (à partir de 1) de la ligne qui se répète ; `null` : la feuille n'a pas de liste. */
export const listLineOf = (s: SheetDesign): number | null => {
  const at = s.rows.findIndex(isListRow);
  return at < 0 ? null : at + 1;
};

/** Calculs de la feuille qui ne donneront pas de résultat, avec la raison. */
export function calcIssues(s: SheetDesign): { cell: string; why: string }[] {
  const list = listLineOf(s);
  const cells = s.rows.flatMap((row, i) => row.map((c, col) => ({ line: i + 1, col, text: c.text }))).filter((c) => c.text.trim().startsWith('='));
  const looped = loopedCalcs(cells, list);
  return cells.flatMap((c) => {
    const why = calcIssue(c.text, c.line, c.col, list) ?? (looped.has(`${c.line}:${c.col}`) ? 'Ces calculs se comptent l’un l’autre : Excel ne saura pas les faire.' : null);
    return why ? [{ cell: `${columnLetters(c.col)}${c.line}`, why }] : [];
  });
}

/** Les calculs suivent les cases qu'ils comptent quand une ligne ou une colonne `at` s'ajoute ou s'en va. */
const shifted = (rows: readonly SheetCellDesign[][], axis: 'row' | 'column', at: number, by: 1 | -1): SheetCellDesign[][] => rows.map((row) => row.map((c) => (c.text.trimStart().startsWith('=') ? { ...c, text: shiftCalc(c.text, axis, at, by) } : c)));

/** Couleurs, graphiques et logo suivent de même leurs cases ; ceux qui n'ont plus rien à montrer s'en vont. */
function shiftedVisuals(s: SheetDesign, axis: 'row' | 'column', at: number, by: 1 | -1): Pick<SheetDesign, 'rules' | 'charts' | 'logo'> {
  const move = (zone: string): string | null => (readZone(zone) ? shiftRange(zone, axis, at, by) : zone);
  const rules = s.rules?.flatMap((r): SheetRuleDesign[] => {
    const on = move(r.on);
    return on === null ? [] : [{ ...r, on, ...(r.value === undefined ? {} : { value: shiftCalc(r.value, axis, at, by) }) }];
  });
  const charts = s.charts?.flatMap((c): SheetChartDesign[] => {
    const [names, values] = [move(c.names), move(c.values)];
    // La case d'accroche peut disparaître : le graphique reste à la même place.
    return names === null || values === null ? [] : [{ ...c, names, values, at: move(c.at) ?? c.at }];
  });
  return { ...(rules ? { rules } : {}), ...(charts ? { charts } : {}), ...(s.logo ? { logo: { ...s.logo, at: move(s.logo.at) ?? s.logo.at } } : {}) };
}

/** Couleurs et graphiques qui ne se verront pas, ou mal, avec la raison. */
export function ruleIssues(s: SheetDesign): (string | null)[] {
  const list = listLineOf(s);
  return (s.rules ?? []).map((r) => ruleIssue(r, list));
}
export function chartIssues(s: SheetDesign): (string | null)[] {
  const list = listLineOf(s);
  return (s.charts ?? []).map((c) => {
    const zones = chartZones(c, list);
    if ('why' in zones) return zones.why;
    const covered = chartCovers(s, c, list);
    return covered ? `Ce graphique cacherait la case ${covered} : choisissez une autre place ou une autre taille.` : null;
  });
}

const valued = (t: string) => { const typed = typedText(t); return typed !== null && cellNumber(typed) !== null; };
/** Valeurs d'une colonne autour de la ligne `r` : la ligne de la liste, sinon les cases remplies qui se suivent, sans l'en-tête ni leur total. */
export function columnZone(s: SheetDesign, r: number, c: number): string {
  const said = (from: number, to: number) => `${columnLetters(c)}${from + 1}:${columnLetters(c)}${to + 1}`;
  const list = listLineOf(s);
  const text = (i: number) => s.rows[i]?.[c]?.text ?? '';
  if (list !== null && (r >= list - 2 || text(r) === '')) return said(list - 1, list - 1);
  const counted = (i: number) => text(i) !== '' && !['header', 'title'].includes(s.rows[i]?.[c]?.look ?? '');
  let top = counted(r) ? r : r + 1;
  if (!counted(top)) return said(r, r);
  let end = top;
  while (top > 0 && counted(top - 1)) top--;
  while (counted(end + 1)) end++;
  // Un en-tête resté sans aspect, puis le total de ces mêmes cases, ne sont pas des valeurs de la colonne.
  const words = (i: number) => { const t = text(i); return !/^\s*=|\{\{/.test(t) && !valued(t); };
  if (top < end && words(top) && !words(top + 1)) top++;
  if (top < end && /^\s*=/.test(text(end)) && text(end).includes(said(top, end - 1))) end--;
  return said(top, end);
}

export const newRule = (s: SheetDesign, r: number, c: number): SheetRuleDesign => ({ on: columnZone(s, r, c), when: 'above', value: '', tone: 'red' });
/** Graphique de la colonne choisie, nommé par la première colonne, posé à droite du tableau. */
export function newChart(s: SheetDesign, r: number, c: number): SheetChartDesign {
  const col = c === 0 && s.widths.length > 1 ? 1 : c;
  const values = columnZone(s, r, col);
  // Sous les graphiques déjà posés : aucun n'en cache un autre.
  const below = (s.charts ?? []).map((x) => (readZone(x.at)?.r1 ?? 1) + chartLines(x.size) + 1);
  return { form: 'column', title: '', names: values.replace(/[A-Z]+/g, 'A'), values, at: `${columnLetters(s.widths.length + 1)}${Math.max(2, ...below)}`, size: 'medium' };
}

const blank = (n: number): SheetCellDesign[] => Array.from({ length: n }, () => ({ text: '' }));

export function withCell(s: SheetDesign, r: number, c: number, cell: SheetCellDesign): SheetDesign {
  return { ...s, rows: s.rows.map((row, i) => (i === r ? [...row, ...blank(Math.max(0, c + 1 - row.length))].map((x, k) => (k === c ? cell : x)) : row)) };
}

/** Ligne vide au rang `at`, qui prend l'aspect de tableau de sa voisine du dessus. */
export function rowAdded(s: SheetDesign, at: number): SheetDesign {
  const above = s.rows[at - 1] ?? [];
  const row = blank(s.widths.length).map((x, k): SheetCellDesign => (above[k]?.look === 'cell' || above[k]?.look === 'header' ? { ...x, look: 'cell' } : x));
  const rows = shifted(s.rows, 'row', at, 1);
  return { ...s, ...shiftedVisuals(s, 'row', at, 1), rows: [...rows.slice(0, at), row, ...rows.slice(at)] };
}
export const rowRemoved = (s: SheetDesign, at: number): SheetDesign => ({ ...s, ...shiftedVisuals(s, 'row', at, -1), rows: shifted(s.rows.filter((_, i) => i !== at), 'row', at, -1) });
export function rowMoved(s: SheetDesign, at: number, by: -1 | 1): SheetDesign {
  if (!s.rows[at + by]) return s;
  const swap = (text: string) => swapLines(text, at, at + by);
  const rows = s.rows.map((row) => row.map((c) => (c.text.trimStart().startsWith('=') ? { ...c, text: swap(c.text) } : c)));
  [rows[at], rows[at + by]] = [rows[at + by]!, rows[at]!];
  return { ...s, ...(s.rules ? { rules: s.rules.map((r) => ({ ...r, on: swap(r.on), ...(r.value?.trimStart().startsWith('=') ? { value: swap(r.value) } : {}) })) } : {}), ...(s.charts ? { charts: s.charts.map((c) => ({ ...c, names: swap(c.names), values: swap(c.values) })) } : {}), rows };
}

/**
 * Petit tableau neuf, un en-tête et deux lignes, à partir de la case choisie ; s'il en recouvrait d'autres, sous ce qui est déjà écrit.
 * Une liste garde son en-tête contre sa ligne : le tableau passe alors au-dessus d'elle. Rend aussi sa première case ; `null` : plus de place.
 */
export function tableAdded(s: SheetDesign, r: number, c: number): { sheet: SheetDesign; r: number; c: number } | null {
  const [lines, columns] = [3, 3];
  let next = s;
  while (next.widths.length < c + columns && next.widths.length < LIMITS.columns) next = columnAdded(next, next.widths.length);
  const from = Math.min(c, Math.max(0, next.widths.length - columns));
  const written = (i: number) => next.rows[i]!.some((x) => x.text !== '' || !!x.look);
  const own = next.rows.length - (isListRow(next.rows.at(-1)) ? 1 : 0);
  const free = (i: number) => i >= next.rows.length || (i < own && next.rows[i]!.slice(from, from + columns).every((x) => x.text === '' && !x.look));
  let top = r;
  const insert = (at: number, count: number) => { for (let i = 0; i < count; i++) next = rowAdded(next, at); };
  if (!Array.from({ length: lines }, (_, i) => r + i).every(free)) {
    if (own < next.rows.length) {
      top = own;
      while (top > 0 && written(top - 1)) top--;
      if (top === 0) top = Math.max(0, own - 1);
      if (next.rows.length + lines + 1 > LIMITS.rows) return null;
      insert(top, lines + 1);
    } else {
      let end = own;
      while (end > 0 && !written(end - 1)) end--;
      top = end > 0 ? end + 1 : 0;
    }
  }
  if (top + lines > LIMITS.rows) return null;
  if (next.rows.length < top + lines) insert(next.rows.length, top + lines - next.rows.length);
  for (let i = 0; i < lines; i++) for (let k = 0; k < Math.min(columns, next.widths.length); k++) next = withCell(next, top + i, from + k, i === 0 ? { text: `Colonne ${k + 1}`, look: 'header' } : { text: '', look: 'cell' });
  return { sheet: next, r: top, c: from };
}

export function columnAdded(s: SheetDesign, at: number): SheetDesign {
  const near = Math.max(0, at - 1);
  return {
    ...s,
    ...shiftedVisuals(s, 'column', at, 1),
    widths: [...s.widths.slice(0, at), s.widths[near] ?? 18, ...s.widths.slice(at)],
    rows: shifted(s.rows, 'column', at, 1).map((row) => {
      const look = row[near]?.look;
      if (row.length < at) return row;
      return [...row.slice(0, at), { text: '', ...(look === 'cell' || look === 'header' ? { look } : {}) }, ...row.slice(at)];
    }),
  };
}
export const columnRemoved = (s: SheetDesign, at: number): SheetDesign => ({ ...s, ...shiftedVisuals(s, 'column', at, -1), widths: s.widths.filter((_, k) => k !== at), rows: shifted(s.rows.map((row) => row.filter((_, k) => k !== at)), 'column', at, -1) });

/**
 * Tableau collé depuis un tableur, une valeur par case à partir de la case choisie : la feuille grandit s'il le faut, et la ligne d'une
 * liste reste la dernière. `null` : une seule valeur, le collage ordinaire suffit. `cut` : tout n'a pas trouvé sa place.
 */
export function pasted(s: SheetDesign, r: number, c: number, text: string): { sheet: SheetDesign; cut: boolean } | null {
  if (!/[\t\n]/.test(text.replace(/\r?\n$/, ''))) return null;
  const read = parseCsv(text.replace(/\r?\n$/, ''), '\t', { maxRecords: LIMITS.rows, maxRecordCells: Number.POSITIVE_INFINITY });
  const lines: string[][] = [];
  // Les lignes vides du tableau collé gardent leur place.
  for (const x of read.records) lines[x.line - (read.records[0]?.line ?? 1)] = x.cells;
  const grid = Array.from(lines, (x) => x ?? []);
  const width = Math.max(0, ...grid.map((x) => x.length));
  let next = s;
  let cut = !!read.truncated;
  while (next.widths.length < c + width && next.widths.length < LIMITS.columns) next = columnAdded(next, next.widths.length);
  const room = () => next.rows.length - (isListRow(next.rows.at(-1)) ? 1 : 0);
  while (room() < r + grid.length && next.rows.length < LIMITS.rows) next = rowAdded(next, room());
  grid.forEach((cells, i) =>
    cells.forEach((value, k) => {
      if (r + i >= room() || c + k >= next.widths.length || value.length > LIMITS.text) cut = cut || value !== '';
      else next = withCell(next, r + i, c + k, { ...(next.rows[r + i]![c + k] ?? {}), text: value });
    }),
  );
  return { sheet: next, cut };
}

/** Apostrophes courbes : interdites dans un nom de feuille, Excel y perd ses liens dès qu'une case contient un emoji (D-758). */
const CURLY = /[\u2018\u2019\uff07]/g;

/** Nom de feuille accepté par Excel et libre dans ce classeur ; `otherwise` si rien n'en reste. */
export function sheetName(wanted: string, taken: readonly string[], otherwise: string): string {
  const clean = wanted.replace(/[[\]:*?/\\]/g, ' ').replace(/\s+/g, ' ').replace(CURLY, "'").trim().slice(0, 31).replace(/^[' ]+|[' ]+$/g, '') || otherwise;
  // « History » est un nom réservé par Excel.
  const used = new Set(['history', ...taken.map((t) => t.replace(CURLY, "'").toLowerCase())]);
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

/**
 * Une liste dans une présentation : un tableau de plus sur la diapositive libre montrée, sinon une diapositive de tableau après elle.
 */
export function placeListInDeck(d: DeckDesign, at: number, list: { label: string; header: readonly string[]; row: readonly string[] }): { design: DeckDesign; slide: number } | null {
  const shown = d.slides[at];
  if (shown?.kind === 'free') {
    if (shown.blocks.length >= LIMITS.blocks) return null;
    const next = withBlock(shown, { kind: 'table', ...FREE_SPOT, w: 1360, h: freeTableHeight(1), columns: [...list.header], rows: [[...list.row]] });
    return { design: { ...d, slides: d.slides.map((s, i) => (i === at ? next : s)) }, slide: at };
  }
  if (d.slides.length >= LIMITS.slides) return null;
  const made: SlideDesign = { kind: 'table', title: list.label, columns: [...list.header], rows: [[...list.row]] };
  return { design: { ...d, slides: [...d.slides.slice(0, at + 1), made, ...d.slides.slice(at + 1)] }, slide: at + 1 };
}

export function newSlide(kind: SlideDesign['kind']): SlideDesign {
  if (kind === 'title') return { kind, title: '', subtitle: '' };
  if (kind === 'bullets') return { kind, title: '', items: [''] };
  if (kind === 'table') return { kind, title: '', columns: ['', '', ''], rows: [['', '', ''], ['', '', '']] };
  if (kind === 'image') return { kind, title: '', caption: '' };
  if (kind === 'free') return { kind, title: '', blocks: [] };
  return { kind, title: '', value: '', detail: '' };
}

/* ------------------------------------------------------------------ Diapositive libre (D-693) */

export type FreeSlideDesign = Extract<SlideDesign, { kind: 'free' }>;
type Frame = Pick<FreeBlock, 'x' | 'y' | 'w' | 'h'>;

/** Première place d'un bloc : sous le titre, dans la marge. */
const FREE_SPOT = { x: 120, y: 200 } as const;
/** Hauteur d'un tableau dans la grille : ses lignes ont celle du fichier produit. */
export const freeTableHeight = (rows: number): number => Math.min(FREE_GRID.height, Math.round((rows + 1) * 48.7));

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

/** Cadre ramené dans la diapositive, à des mesures entières. */
export function heldFrame(f: Frame): Frame {
  const w = Math.round(clamp(f.w, FREE_MIN.w, FREE_GRID.width));
  const h = Math.round(clamp(f.h, FREE_MIN.h, FREE_GRID.height));
  return { w, h, x: Math.round(clamp(f.x, 0, FREE_GRID.width - w)), y: Math.round(clamp(f.y, 0, FREE_GRID.height - h)) };
}

const GAP = 20;
/** Place libre pour un bloc de cette taille, de haut en bas puis de gauche à droite ; `null` : il en couvrirait un autre. */
function freePlace(s: FreeSlideDesign, w: number, h: number): Frame | null {
  const covers = (x: number, y: number) => s.blocks.some((b) => x < b.x + b.w + GAP && b.x < x + w + GAP && y < b.y + b.h + GAP && b.y < y + h + GAP);
  for (let y = s.title.trim() || s.blocks.length ? 190 : 60; y + h <= FREE_GRID.height - 40; y += GAP) for (let x = 60; x + w <= FREE_GRID.width - 60; x += GAP) if (!covers(x, y)) return { x, y, w, h };
  return null;
}

/** Un bloc de plus : là où il ne cache rien, plus petit s'il le faut ; sinon dessus les autres, un peu décalé. */
export function withBlock(s: FreeSlideDesign, block: FreeBlock): FreeSlideDesign {
  const covered = s.blocks.some((b) => block.x < b.x + b.w && b.x < block.x + block.w && block.y < b.y + b.h && b.y < block.y + block.h);
  let at = heldFrame(block);
  if (covered) {
    const sizes = block.kind === 'table' ? [1] : [1, 0.75, 0.5];
    const found = sizes.reduce<Frame | null>((f, k) => f ?? freePlace(s, Math.round(block.w * k), Math.round(block.h * k)), null);
    if (found) at = heldFrame(found);
    else for (let i = 0; i < s.blocks.length && s.blocks.some((b) => b.x === at.x && b.y === at.y); i++) at = heldFrame({ ...at, x: at.x + 40, y: at.y + 40 });
  }
  return { ...s, blocks: [...s.blocks, { ...block, ...at }] };
}

/** Bloc changé ; un tableau garde la hauteur de ses lignes. */
export function blockChanged(s: FreeSlideDesign, at: number, next: FreeBlock): FreeSlideDesign {
  const sized = next.kind === 'table' ? { ...next, h: freeTableHeight(next.rows.length) } : next;
  return { ...s, blocks: s.blocks.map((b, i) => (i === at ? { ...sized, ...heldFrame(sized) } : b)) };
}
export const blockRemoved = (s: FreeSlideDesign, at: number): FreeSlideDesign => ({ ...s, blocks: s.blocks.filter((_, i) => i !== at) });
/**
 * La même diapositive, en blocs à déplacer (D-756) : chaque texte, image ou tableau garde la place et la taille qu'il a dans le fichier.
 * Le titre d'une page de titre devient un bloc : celui d'une diapositive libre est toujours en haut.
 */
export function freed(s: SlideDesign): FreeSlideDesign {
  if (s.kind === 'free') return s;
  const body = { x: 60, y: 180, w: 1480, h: 660 };
  const made = (title: string, blocks: (FreeBlock | null)[]): FreeSlideDesign => ({ kind: 'free', title, blocks: blocks.filter((b) => b !== null), ...(s.notes === undefined ? {} : { notes: s.notes }) });
  const text = (value: string | undefined, block: Omit<Extract<FreeBlock, { kind: 'text' }>, 'kind' | 'text'>): FreeBlock | null => (value?.trim() ? { kind: 'text', text: value, ...block } : null);
  if (s.kind === 'title') return made('', [text(s.title, { x: 60, y: 300, w: 1480, h: 180, size: 40, bold: true, color: 'accent' }), text(s.subtitle, { x: 60, y: 492, w: 1480, h: 120, size: 20 })]);
  if (s.kind === 'table') return made(s.title, [{ kind: 'table', ...body, h: freeTableHeight(s.rows.length), columns: s.columns, rows: s.rows }]);
  if (s.kind === 'figure') return made(s.title, [text(s.value, { ...body, h: 200, size: 60, bold: true, color: 'accent' }), text(s.detail, { ...body, y: 390, h: 120, size: 20 })]);
  if (s.kind === 'image') return made(s.title, [{ kind: 'image', ...body, ...(s.caption?.trim() ? { h: 588 } : {}), ...(s.picture ? { picture: s.picture } : {}) }, text(s.caption, { ...body, y: 768, h: 72, size: 14 })]);
  const items = s.items.filter((x) => x.trim() !== '');
  // Un bloc de texte a sa longueur la plus grande : des puces très longues en remplissent plusieurs, l'un sous l'autre.
  const parts: string[] = [];
  for (const x of items) {
    const joined = parts.length === 0 ? x : `${parts.at(-1)}\n${x}`;
    if (parts.length > 0 && joined.length <= LIMITS.text) parts[parts.length - 1] = joined;
    else parts.push(x);
  }
  const h = Math.floor(body.h / Math.max(1, parts.length));
  return made(s.title, [
    ...parts.map((part, i) => text(part, { ...body, y: body.y + i * h, h, ...(s.picture ? { w: 829 } : {}), size: items.length <= 6 ? 24 : 18, bullets: true })),
    s.picture ? { kind: 'image', x: 919, y: 192, w: 621, h: 648, picture: s.picture } : null,
  ]);
}
/** Passe un bloc devant ou derrière son voisin. */
export function blockRaised(s: FreeSlideDesign, at: number, by: -1 | 1): FreeSlideDesign {
  if (!s.blocks[at + by]) return s;
  const blocks = [...s.blocks];
  [blocks[at], blocks[at + by]] = [blocks[at + by]!, blocks[at]!];
  return { ...s, blocks };
}

/** Distance, dans la grille, à laquelle un bord se cale. */
export const SNAP = 10;
export interface Snapped {
  frame: Frame;
  /** Repères à montrer : abscisses et ordonnées. */
  guides: { x: number[]; y: number[] };
}
/**
 * Cale un bloc déplacé ou agrandi sur les marges, le milieu de la diapositive et les bords ou le milieu des autres blocs. `resize` :
 * seuls ses bords droit et bas bougent.
 */
export function snapped(f: Frame, others: readonly Frame[], resize: boolean): Snapped {
  const axis = (start: number, size: number, whole: number, near: readonly [number, number][]) => {
    const lines = [60, whole / 2, whole - 60, ...near.flatMap(([a, n]) => [a, a + n / 2, a + n])];
    const own = resize ? [start + size] : [start, start + size / 2, start + size];
    let best: { by: number; line: number } | null = null;
    for (const line of lines) for (const o of own) if (Math.abs(line - o) <= SNAP && (!best || Math.abs(line - o) < Math.abs(best.by))) best = { by: line - o, line };
    return best;
  };
  const x = axis(f.x, f.w, FREE_GRID.width, others.map((o) => [o.x, o.w]));
  const y = axis(f.y, f.h, FREE_GRID.height, others.map((o) => [o.y, o.h]));
  const moved = resize ? { ...f, w: f.w + (x?.by ?? 0), h: f.h + (y?.by ?? 0) } : { ...f, x: f.x + (x?.by ?? 0), y: f.y + (y?.by ?? 0) };
  return { frame: heldFrame(moved), guides: { x: x ? [x.line] : [], y: y ? [y.line] : [] } };
}
