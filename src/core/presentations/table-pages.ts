/**
 * Une longue liste dans un tableau de diapositive continue sur des diapositives suivantes (D-671) : en-tête répété, titre suivi de
 * « (suite) ». La hauteur d'une ligne est estimée d'après son texte ; un tableau à cases fusionnées en hauteur reste entier. Logique pure.
 */
import { stripMarkers } from '../documents/pptx-divergence';
import { attr, elements, el, firstElement, innerText, rootElement, serializeXml, textNode, walk, type XmlDocument, type XmlElement } from '../documents/xml';

/** Lignes nées d'une liste dans un tableau : rang de la première, et nombre. */
export interface GrownRows {
  table: XmlElement;
  from: number;
  count: number;
}

const POINT = 12_700;
const BOTTOM = 457_200;
const num = (e: XmlElement | undefined, name: string) => Number((e && attr(e, name)) ?? 0) || 0;

function descendant(e: XmlElement, name: string): XmlElement | undefined {
  let found: XmlElement | undefined;
  walk(e, (x) => {
    if (!found && x.name === name) found = x;
    return !found;
  });
  return found;
}

/** Texte d'un paragraphe, sans les repères invisibles. */
function textOf(p: XmlElement): string {
  let out = '';
  walk(p, (x) => {
    if (x.name === 'a:t') out += innerText(x);
  });
  return stripMarkers(out);
}

/** Hauteur d'une ligne : la sienne, ou celle qu'il faut à sa case la plus longue. */
function rowHeight(tr: XmlElement, widths: readonly number[]): number {
  let height = num(tr, 'h');
  elements(tr, 'a:tc').forEach((tc, i) => {
    const size = Math.max(0, ...sizes(tc)) || 1800;
    const line = (size / 100) * POINT;
    const perLine = Math.max(1, Math.floor(((widths[i] ?? 0) - 182_880) / (line * 0.5)));
    const lines = elements(firstElement(tc, 'a:txBody') ?? el('x'), 'a:p').reduce((n, p) => n + Math.max(1, Math.ceil(textOf(p).length / perLine)), 0);
    height = Math.max(height, Math.ceil(lines * line * 1.2) + 91_440);
  });
  return height;
}

function sizes(tc: XmlElement): number[] {
  const out: number[] = [];
  walk(tc, (x) => {
    if (x.name === 'a:rPr' && attr(x, 'sz')) out.push(num(x, 'sz'));
  });
  return out;
}

function isTitle(sp: XmlElement): boolean {
  const ph = descendant(sp, 'p:ph');
  return !!ph && ['title', 'ctrTitle'].includes(attr(ph, 'type') ?? '');
}

/** XML de chaque diapositive : une seule si le tableau tient. `max` : diapositives au plus, la dernière garde alors tout le reste. */
export function pagedSlide(doc: XmlDocument, grown: readonly GrownRows[], slideHeight: number, max: number): string[] {
  const whole = () => [serializeXml(doc)];
  const root = rootElement(doc);
  const list = grown[0];
  if (!list || max < 2) return whole();
  let frame: XmlElement | undefined;
  walk(root, (x) => {
    if (x.name === 'p:graphicFrame' && descendant(x, 'a:tbl') === list.table) frame = x;
  });
  const xfrm = frame && firstElement(frame, 'p:xfrm');
  const rows = elements(list.table, 'a:tr');
  if (!xfrm || rows.some((r) => elements(r, 'a:tc').some((c) => attr(c, 'rowSpan') || attr(c, 'vMerge')))) return whole();
  const widths = elements(firstElement(list.table, 'a:tblGrid') ?? el('x'), 'a:gridCol').map((g) => num(g, 'w'));
  const heights = rows.map((r) => rowHeight(r, widths));
  const total = (from: number, to: number) => heights.slice(from, to).reduce((a, b) => a + b, 0);
  const room = slideHeight - BOTTOM - num(firstElement(xfrm, 'a:off'), 'y');
  if (total(0, rows.length) <= room) return whole();
  // L'en-tête se répète ; ce qui suit la liste ferme la dernière diapositive.
  const head = total(0, list.from);
  const end = list.from + list.count;
  // Tableau posé trop bas : il donnerait une diapositive par ligne. Il reste entier, comme son auteur l'a placé.
  if (room - head < slideHeight / 4) return whole();
  const pages: [number, number][] = [];
  let from = list.from;
  while (from < end) {
    let to = from + 1;
    while (to < end && head + total(from, to + 1) <= room) to++;
    if (pages.length === max - 1) to = end;
    pages.push([from, to]);
    from = to;
  }
  const last = pages.at(-1)!;
  if (end < rows.length && pages.length < max && last[1] - last[0] > 1 && head + total(last[0], rows.length) > room) {
    const cut = last[1] - 1;
    pages.splice(-1, 1, [last[0], cut], [cut, end]);
  }
  if (pages.length < 2) return whole();

  const all = list.table.children;
  const first = all.findIndex((c) => c.type === 'element' && c.name === 'a:tr');
  const around = all.filter((c) => !(c.type === 'element' && c.name === 'a:tr'));
  const ext = firstElement(xfrm, 'a:ext');
  const cy = ext?.attrs.find((a) => a.name === 'cy');
  const cyWas = cy?.raw;
  let title: XmlElement | undefined;
  walk(root, (x) => {
    if (!title && x.name === 'p:sp' && isTitle(x)) title = elements(firstElement(x, 'p:txBody') ?? el('x'), 'a:p').filter((p) => textOf(p).trim() !== '').at(-1);
  });
  const titleWas = title?.children;
  const out = pages.map(([a, b], i) => {
    const kept = [...rows.slice(0, list.from), ...rows.slice(a, b), ...(i === pages.length - 1 ? rows.slice(end) : [])];
    list.table.children = [...around.slice(0, first), ...kept, ...around.slice(first)];
    if (cy) cy.raw = String(kept.reduce((n, r) => n + heights[rows.indexOf(r)]!, 0));
    if (title && titleWas && i > 0) {
      const runs = titleWas.filter((c): c is XmlElement => c.type === 'element' && c.name === 'a:r');
      const props = runs.at(-1) && firstElement(runs.at(-1)!, 'a:rPr');
      const at = titleWas.findLastIndex((c) => c.type === 'element' && c.name !== 'a:endParaRPr') + 1;
      title.children = [...titleWas.slice(0, at), el('a:r', {}, [...(props ? [props] : []), el('a:t', {}, [textNode(' (suite)')])]), ...titleWas.slice(at)];
    }
    return serializeXml(doc);
  });
  list.table.children = all;
  if (cy && cyWas !== undefined) cy.raw = cyWas;
  if (title && titleWas) title.children = titleWas;
  return out;
}
