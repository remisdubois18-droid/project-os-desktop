/**
 * Largeur des colonnes d'un tableau Word d'après ce qu'elles contiennent (D-1422). Un tableau rempli par une liste a souvent des colonnes
 * égales : « Référence » et les dates s'y coupaient, à côté d'une colonne presque vide. Une largeur choisie par la personne reste. Logique pure.
 */
import { putRunProp, setWidths } from './wordml-table';
import { attr, el, elements, firstElement, innerText, rootElement, walk, type XmlDocument, type XmlElement } from './xml';

/**
 * Partage une largeur entre des colonnes. `least` : de quoi écrire le mot le plus long sans le couper ; `wanted` : de quoi écrire le texte le plus
 * long sur une ligne. Quand tout ne tient pas, les colonnes courtes gardent leur place et les longues se partagent le reste.
 */
export function shareWidths(least: readonly number[], wanted: readonly number[], total: number): number[] {
  const need = least.reduce((a, b) => a + b, 0);
  if (need < total) {
    const more = least.map((w, i) => Math.max(1, wanted[i]! - w));
    const all = more.reduce((a, b) => a + b, 0);
    return least.map((w, i) => Math.floor(w + ((total - need) * more[i]!) / all));
  }
  const out = new Map<number, number>();
  for (;;) {
    const open = least.map((_, i) => i).filter((i) => !out.has(i));
    const each = (total - [...out.values()].reduce((a, b) => a + b, 0)) / Math.max(1, open.length);
    const short = open.filter((i) => least[i]! < each);
    if (short.length === 0) return least.map((_, i) => Math.floor(out.get(i) ?? each));
    for (const i of short) out.set(i, least[i]!);
  }
}

/** Marges d'une case, et un peu d'air : les polices n'ont pas toutes la même largeur. */
const MARGINS = 226;
/** Part de l'estimation qui suffit à une police étroite, comme celle de Word, et celle qu'il faut à une police large. */
const [TIGHT, EASY] = [0.8, 1.08];
/** Au-delà, un mot (une adresse, un nom de fichier) se coupe plutôt que de prendre toute la page. */
const LONGEST_WORD = 24;
const LONGEST_TEXT = 60;
/** Corps du texte quand ni la case ni le fichier ne le disent, en demi-points. */
export const USUAL_SIZE = 22;
/** Texte réduit d'un tableau trop serré, en demi-points : de 9 à 7,5 points, jamais moins. */
const SMALLER = { most: 18, least: 15 } as const;

/** Corps du texte d'un tableau d'après les styles du fichier, en demi-points ; `style` : celui du tableau. */
export type StyleSizes = (style: string | undefined) => number;

/**
 * Lit les tailles de `word/styles.xml`. La plus petite de celles qui s'appliquent (document, texte courant, style du tableau et ceux dont il
 * hérite) : un texte ne doit jamais grossir.
 */
export function styleSizes(doc: XmlDocument): StyleSizes {
  const root = rootElement(doc);
  const sizeIn = (e: XmlElement | undefined): number => Number(attr((e && firstElement(firstElement(e, 'w:rPr') ?? e, 'w:sz')) ?? root, 'w:val')) || 0;
  const defaults = firstElement(firstElement(root, 'w:docDefaults') ?? root, 'w:rPrDefault');
  const styles = elements(root, 'w:style');
  const normal = styles.find((s) => attr(s, 'w:type') === 'paragraph' && attr(s, 'w:default') === '1');
  const byId = new Map(styles.map((s) => [attr(s, 'w:styleId'), s]));
  return (style) => {
    const found = [sizeIn(defaults), sizeIn(normal)];
    for (let s = style ? byId.get(style) : undefined, depth = 0; s && depth < 10; depth += 1) {
      found.push(sizeIn(s));
      s = byId.get(attr(firstElement(s, 'w:basedOn') ?? s, 'w:val'));
    }
    const written = found.filter((n) => n > 0);
    return written.length > 0 ? Math.min(...written) : USUAL_SIZE;
  };
}

/** Largeur d'un texte en vingtièmes de point, pour une police ordinaire : un « i » et un « M » ne prennent pas la même place. Les chiffres
 * d'une date varient peu d'une police à l'autre : ils comptent plus. */
function measure(text: string, size: number, bold: boolean): number {
  let units = 0;
  for (const c of text) units += /[iljI.,:;'’|! \u00a0\u202f]/.test(c) ? 0.28 : /[frt()"-]/.test(c) ? 0.36 : /[mwMW@%…]/.test(c) ? 0.88 : /[A-ZÀ-Þ]/.test(c) ? 0.68 : /[\d/]/.test(c) ? 0.56 : 0.53;
  return units * size * 10 * (bold ? 1.06 : 1);
}

interface CellSize {
  word: number;
  text: number;
}
/** Place que demande une case ; `null` : elle contient autre chose que du texte (image, autre tableau). */
function cellSize(cell: XmlElement, usual: number): CellSize | null {
  let [plain, size, bold] = [true, 0, false];
  const lines: string[] = [];
  walk(cell, (e) => {
    if (e.name === 'w:tbl' || e.name === 'w:drawing' || e.name === 'w:pict' || e.name === 'w:object') plain = false;
    else if (e.name === 'w:p') lines.push('');
    else if (e.name === 'w:t') lines[Math.max(0, lines.length - 1)] = `${lines.at(-1) ?? ''}${innerText(e)}`;
    else if (e.name === 'w:br') lines.push('');
    else if (e.name === 'w:tab') lines[Math.max(0, lines.length - 1)] = `${lines.at(-1) ?? ''} `;
    else if (e.name === 'w:sz') size = Math.max(size, Number(attr(e, 'w:val')) || 0);
    else if (e.name === 'w:b') bold = true;
    return plain;
  });
  if (!plain) return null;
  const widest = (all: readonly string[], most: number) => all.reduce((n, t) => Math.max(n, measure(t.slice(0, most), size || usual, bold)), 0);
  // Un nombre et son unité ne se coupent pas : seuls l'espace ordinaire et le trait d'union passent à la ligne (D-1491).
  return { word: widest(lines.flatMap((l) => l.split(/(?:[^\S\u00a0\u202f]|-)+/)), LONGEST_WORD), text: widest(lines, LONGEST_TEXT) };
}

/** Largeurs égales écrites dans le fichier ; `null` : quelqu'un les a choisies, ou elles se mesurent autrement. */
function equalWidths(table: XmlElement, rows: readonly XmlElement[]): number[] | null {
  const layout = firstElement(firstElement(table, 'w:tblPr') ?? table, 'w:tblLayout');
  if (layout && attr(layout, 'w:type') === 'fixed') return null;
  const grid = firstElement(table, 'w:tblGrid');
  const wide = grid ? elements(grid, 'w:gridCol').map((c) => Number(attr(c, 'w:w'))) : [];
  const total = wide.reduce((a, b) => a + b, 0);
  const even = (list: readonly number[]) => list.every((w) => w > 0) && Math.max(...list) - Math.min(...list) <= total / 100;
  if (wide.length < 2 || !(total > 0) || !even(wide)) return null;
  for (const r of rows) {
    const [own, cells] = [firstElement(r, 'w:trPr'), elements(r, 'w:tc')];
    if (cells.length !== wide.length || (own && (firstElement(own, 'w:gridBefore') || firstElement(own, 'w:gridAfter')))) return null;
    const written: number[] = [];
    for (const c of cells) {
      const p = firstElement(c, 'w:tcPr');
      if (p && ['w:gridSpan', 'w:vMerge', 'w:hMerge'].some((n) => firstElement(p, n))) return null;
      const w = p && firstElement(p, 'w:tcW');
      if (w && (attr(w, 'w:type') ?? 'dxa') !== 'auto') {
        if ((attr(w, 'w:type') ?? 'dxa') !== 'dxa') return null;
        written.push(Number(attr(w, 'w:w')));
      }
    }
    if (written.length > 0 && !even(written)) return null;
  }
  return wide;
}

/** Écrit un texte plus petit dans tout le tableau ; `false` : une taille ou un style y est déjà choisi, il reste. */
function writeSmaller(table: XmlElement, size: number): boolean {
  let chosen = false;
  const runs: XmlElement[] = [];
  walk(table, (e) => {
    if (['w:sz', 'w:pStyle', 'w:rStyle'].includes(e.name)) chosen = true;
    else if (e.name === 'w:r') runs.push(e);
    return !chosen;
  });
  if (chosen) return false;
  for (const r of runs) {
    let props = firstElement(r, 'w:rPr');
    if (!props) r.children.unshift((props = el('w:rPr')));
    for (const name of ['w:sz', 'w:szCs']) putRunProp(props, el(name, { 'w:val': String(size) }));
  }
  return true;
}

/**
 * Donne à chaque colonne la place de son contenu, la largeur du tableau restant la même. Quand les mots ne tiennent pas, le texte se réduit un
 * peu avant de se couper. Sans effet sur des largeurs choisies.
 */
export function fitColumns(table: XmlElement, sizeOf: StyleSizes = () => USUAL_SIZE): void {
  const rows = elements(table, 'w:tr');
  const wide = equalWidths(table, rows);
  if (!wide) return;
  const usual = sizeOf(attr(firstElement(firstElement(table, 'w:tblPr') ?? table, 'w:tblStyle') ?? table, 'w:val'));
  const columns = wide.map(() => ({ word: 0, text: 0 }));
  for (const r of rows) {
    for (const [i, c] of elements(r, 'w:tc').entries()) {
      const s = cellSize(c, usual);
      if (!s) return;
      columns[i] = { word: Math.max(columns[i]!.word, s.word), text: Math.max(columns[i]!.text, s.text) };
    }
  }
  const total = wide.reduce((a, b) => a + b, 0);
  const room = (total - MARGINS * columns.length) / columns.reduce((a, c) => a + c.word, 0);
  const size = Math.max(SMALLER.least, Math.min(SMALLER.most, Math.floor(usual * room)));
  // Un texte déjà petit le reste : il n'est jamais agrandi.
  const ratio = room < 1 && size < usual && writeSmaller(table, size) ? size / usual : 1;
  // Un peu serré selon l'estimation : chaque mot cède la même part, au lieu de couper les plus longs. De la place : un peu d'aise pour chacun.
  const ease = room / ratio >= TIGHT ? Math.min(EASY, room / ratio) : 1;
  setWidths(table, shareWidths(columns.map((c) => c.word * ratio * ease + MARGINS), columns.map((c) => c.text * ratio * ease + MARGINS), total));
}
