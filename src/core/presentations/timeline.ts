/**
 * Frise d'une diapositive libre (D-694) : une ligne et un groupe de formes, répété pour chaque élément de la liste à la génération. Les
 * repères sont à intervalles égaux : la date est écrite, l'écart réel entre deux dates n'est pas dessiné. Logique pure.
 */
import type { FreeBlock } from '../contracts/api/documents-template-editor';
import type { RenderModel } from '../documents/wordml';
import { attr, cloneNode, el, elements, firstElement, textNode, walk, type XmlElement } from '../documents/xml';
import { para, textBox, type Box } from './deck-shapes';

/** Nom du groupe qui se répète : lui seul le fait, un groupe dessiné ailleurs reste entier. */
const ITEM = 'Élément de la frise';
const DATE = 'Date';
/** Repères au plus : au-delà, le dernier dit combien il en reste. */
export const TIMELINE_MAX = 12;
const MARK = 228600;

type Rows = RenderModel['lists'][string]['rows'];

const group = (id: number, name: string, at: Box, inside: string) => {
  const rect = (pos: string, size: string) => `<a:${pos} x="${at.x}" y="${at.y}"/><a:${size} cx="${at.w}" cy="${at.h}"/>`;
  return `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm>${rect('off', 'ext')}${rect('chOff', 'chExt')}</a:xfrm></p:grpSpPr>${inside}</p:grpSp>`;
};

/** Formes de la frise d'un modèle : un seul élément, qui porte les données de la liste. */
export function timelineShapes(id: number, b: Extract<FreeBlock, { kind: 'timeline' }>, at: Box): string {
  const lineY = at.y + Math.round(at.h * 0.38);
  const above = Math.max(1, lineY - MARK / 2 - at.y);
  const below = lineY + MARK / 2;
  const item =
    textBox(id + 3, DATE, at.x, at.y, at.w, above, para(b.date, 1400, { bold: true, align: 'center' })).replace('<a:bodyPr wrap="square"', '<a:bodyPr wrap="square" anchor="b"') +
    `<p:sp><p:nvSpPr><p:cNvPr id="${id + 4}" name="Repère"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${at.x + Math.round((at.w - MARK) / 2)}" y="${lineY - MARK / 2}"/><a:ext cx="${MARK}" cy="${MARK}"/></a:xfrm><a:prstGeom prst="ellipse"><a:avLst/></a:prstGeom><a:solidFill><a:schemeClr val="accent1"/></a:solidFill><a:ln w="28575"><a:solidFill><a:schemeClr val="lt1"/></a:solidFill></a:ln></p:spPr></p:sp>` +
    textBox(id + 5, 'Texte', at.x, below, at.w, Math.max(1, at.y + at.h - below), para(b.label, 1400, { align: 'center' }) + (b.detail ? para(b.detail, 1200, { align: 'center' }) : ''));
  const line = `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="${id + 1}" name="Ligne de la frise"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr><a:xfrm><a:off x="${at.x}" y="${lineY}"/><a:ext cx="${at.w}" cy="0"/></a:xfrm><a:prstGeom prst="line"><a:avLst/></a:prstGeom><a:ln w="28575"><a:solidFill><a:schemeClr val="accent2"/></a:solidFill></a:ln></p:spPr></p:cxnSp>`;
  return group(id, 'Frise', at, line + group(id + 2, ITEM, at, item));
}

const nameOf = (e: XmlElement, props: string): string => attr(firstElement(firstElement(e, props) ?? el('x'), 'p:cNvPr') ?? el('x'), 'name') ?? '';

/** Groupe d'une frise écrite par Project OS, à répéter. */
export const isTimelineItem = (e: XmlElement): boolean => e.name === 'p:grpSp' && nameOf(e, 'p:nvGrpSpPr') === ITEM;

/** Zone de la date : la première donnée qui y est écrite donne l'ordre des repères. */
export const timelineDate = (item: XmlElement): XmlElement | undefined => elements(item, 'p:sp').find((s) => nameOf(s, 'p:nvSpPr') === DATE);

/** Lignes montrées, dans l'ordre des dates. L'ordre de la liste reste s'il suit déjà les dates : une étape sans date garde sa place. */
export function timelineRows(rows: Rows, dateColumn: string | null, max = TIMELINE_MAX): { shown: Rows; more: number } {
  const date = (r: Rows[number]) => {
    const typed = dateColumn === null ? undefined : r.cells[dateColumn]?.typed;
    return typed?.kind === 'date' ? typed.iso : null;
  };
  const known = rows.map(date).filter((d) => d !== null);
  const sorted = known.every((d, i) => i === 0 || known[i - 1]! <= d) ? rows : [...rows].sort((a, b) => (date(a) ?? '9999').localeCompare(date(b) ?? '9999'));
  return sorted.length <= max ? { shown: sorted, more: 0 } : { shown: sorted.slice(0, max - 1), more: sorted.length - max + 1 };
}

const num = (e: XmlElement | undefined, name: string) => Number((e && attr(e, name)) ?? 0) || 0;
const set = (e: XmlElement | undefined, name: string, value: number) => {
  const a = e?.attrs.find((x) => x.name === name);
  if (a) a.raw = String(value);
};

/** Taille du plus long mot d'une zone : signes et corps du texte, en points. */
export interface TimelineWord {
  signs: number;
  size: number;
}

const EMU_PER_POINT = 12_700;
/** Marge de chaque côté d'un texte rapetissé, en points. */
const INSET = 2;
/** Largeur moyenne d'un signe, en part du corps ; un mot très long se coupe plutôt que de vider la frise. */
const SIGN = 0.6;
const LONG_WORD = 12;
const SMALLEST = 9;

/**
 * Repères qui tiennent sans couper une date ni un mot courant, et réduction du texte (SD-14). Un bloc étroit montre moins de repères ; le
 * dernier dit alors combien il en reste.
 */
export function timelineRoom(item: XmlElement, count: number, words: readonly TimelineWord[]): { max: number; scale: number } {
  const width = num(firstElement(firstElement(firstElement(item, 'p:grpSpPr') ?? el('x'), 'a:xfrm') ?? el('x'), 'a:ext'), 'cx') / EMU_PER_POINT;
  const need = Math.max(1, ...words.map((w) => Math.min(w.signs, LONG_WORD) * w.size * SIGN));
  const floor = SMALLEST / Math.max(SMALLEST, ...words.map((w) => w.size));
  for (let n = Math.min(count, TIMELINE_MAX); ; n--) {
    const scale = Math.min(n <= 5 ? 1 : n <= 8 ? 0.86 : 0.72, (width / n - 2 * INSET) / need);
    if (scale >= floor || n <= 2) return { max: Math.max(n, 1), scale: Math.max(scale, floor) };
  }
}

/** Range des éléments remplis côte à côte sur la largeur du premier, et rapetisse leur texte s'ils sont nombreux. */
export function layTimeline(items: readonly XmlElement[], shrink: number, nextId: () => number): void {
  const frame = (e: XmlElement) => {
    const xfrm = firstElement(firstElement(e, e.name === 'p:grpSp' ? 'p:grpSpPr' : 'p:spPr') ?? el('x'), 'a:xfrm') ?? el('x');
    return { off: firstElement(xfrm, 'a:off'), ext: firstElement(xfrm, 'a:ext'), chOff: firstElement(xfrm, 'a:chOff'), chExt: firstElement(xfrm, 'a:chExt') };
  };
  if (items.length < 2) return;
  const first = frame(items[0]!);
  // Les formes se placent dans le repère intérieur du groupe, que PowerPoint peut décaler de l'extérieur.
  const inner = { x: num(first.chOff, 'x'), w: num(first.chExt, 'cx') };
  const outer = { x: num(first.off, 'x'), w: num(first.ext, 'cx') };
  const n = items.length;
  const slot = (from: { x: number; w: number }, i: number) => ({ x: Math.round(from.x + (from.w * i) / n), w: Math.floor(from.w / n) });
  items.forEach((item, i) => {
    const own = frame(item);
    const [o, c] = [slot(outer, i), slot(inner, i)];
    for (const s of elements(item)) {
      const f = frame(s);
      if (!f.off) continue;
      // Une zone aussi large que l'élément le reste ; le repère garde sa taille, au milieu.
      const w = num(f.ext, 'cx') >= inner.w * 0.9 ? c.w : num(f.ext, 'cx');
      set(f.off, 'x', Math.round(c.x + (c.w - w) / 2));
      set(f.ext, 'cx', w);
    }
    set(own.off, 'x', o.x);
    set(own.ext, 'cx', o.w);
    set(own.chOff, 'x', c.x);
    set(own.chExt, 'cx', c.w);
    walk(item, (e) => {
      if (shrink < 1 && e.name === 'a:rPr') set(e, 'sz', Math.floor((num(e, 'sz') * shrink) / 50) * 50);
      if (shrink < 1 && e.name === 'a:bodyPr') e.attrs = [...e.attrs.filter((a) => a.name !== 'lIns' && a.name !== 'rIns'), ...['lIns', 'rIns'].map((name) => ({ name, raw: String(INSET * EMU_PER_POINT) }))];
      if (i > 0 && e.name === 'p:cNvPr') set(e, 'id', nextId());
    });
  });
}

/** Dernier élément d'une frise trop longue : « et 5 autres », sans date. */
export function moreItem(filled: XmlElement, more: number): XmlElement {
  const item = cloneNode(filled);
  walk(item, (e) => {
    if (e.name !== 'p:txBody') return;
    const paragraphs = elements(e, 'a:p');
    const rPr = firstElement(firstElement(paragraphs[0] ?? el('x'), 'a:r') ?? el('x'), 'a:rPr');
    const pPr = firstElement(paragraphs[0] ?? el('x'), 'a:pPr');
    const text = e === firstElement(timelineDate(item) ?? el('x'), 'p:txBody') ? '…' : `et ${more} autres`;
    e.children = [...e.children.filter((c) => c.type !== 'element' || c.name !== 'a:p'), el('a:p', {}, [...(pPr ? [cloneNode(pPr)] : []), el('a:r', {}, [...(rPr ? [cloneNode(rPr)] : []), el('a:t', {}, [textNode(text)])])])];
    return false;
  });
  return item;
}
