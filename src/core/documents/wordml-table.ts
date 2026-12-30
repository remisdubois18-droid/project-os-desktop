/**
 * Aspect d'un tableau Word (D-754) : fond de l'en-tête, traits, première ligne ordinaire, part de chaque colonne. Lu seulement quand il
 * est écrit d'une façon que Project OS sait montrer, et réécrit seulement là où la personne l'a changé : le reste du tableau garde ses
 * propriétés. Logique pure.
 */
import type { NativeTableLook } from '../contracts/api/documents-native';
import { ordered, RUN_ORDER, type NativeLook, type RunProp } from './wordml-look';
import { attr, el, elements, firstElement, type XmlElement } from './xml';

const SIDES = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'] as const;
const LINE = '808080';
const WHITE: RunProp = { name: 'w:color', xml: '<w:color w:val="FFFFFF"/>' };
const BOLD: RunProp = { name: 'w:b', xml: '<w:b/>' };
/** Ordre des propriétés voulu par le schéma. */
const TABLE_ORDER = ['tblStyle', 'tblpPr', 'tblOverlap', 'bidiVisual', 'tblStyleRowBandSize', 'tblStyleColBandSize', 'tblW', 'jc', 'tblCellSpacing', 'tblInd', 'tblBorders', 'shd', 'tblLayout', 'tblCellMar', 'tblLook', 'tblCaption', 'tblDescription', 'tblPrChange'].map((n) => `w:${n}`);
const CELL_ORDER = ['cnfStyle', 'tcW', 'gridSpan', 'hMerge', 'vMerge', 'tcBorders', 'shd', 'noWrap', 'tcMar', 'textDirection', 'tcFitText', 'vAlign', 'hideMark', 'cellIns', 'cellDel', 'cellMerge', 'tcPrChange'].map((n) => `w:${n}`);

/** Place une propriété à son rang ; `null` : la retire. */
function put(parent: XmlElement, name: string, made: XmlElement | null, order: readonly string[]): void {
  parent.children = parent.children.filter((c) => !(c.type === 'element' && c.name === name));
  if (!made) return;
  const rank = order.indexOf(name);
  const at = parent.children.findIndex((c) => c.type === 'element' && order.indexOf(c.name) > rank);
  parent.children.splice(at < 0 ? parent.children.length : at, 0, made);
}

/** Pose une propriété de caractère à son rang. */
export const putRunProp = (props: XmlElement, made: XmlElement): void => put(props, made.name, made, RUN_ORDER);

/** Un fond sombre demande un texte blanc (luminance relative, seuil où blanc et noir se lisent aussi bien). */
export function darkFill(fill: string): boolean {
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(fill.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! < 0.179;
}

const rowsOf = (table: XmlElement) => elements(table, 'w:tr');
const cellPropsOf = (row: XmlElement | undefined) => (row ? elements(row, 'w:tc').map((c) => firstElement(c, 'w:tcPr')) : []);
const isBold = (look: NativeLook) => look.rPr.some((p) => p.name === 'w:b' && !/w:val="(?:0|false|off)"/.test(p.xml));

function linesOf(tblPr: XmlElement | undefined): NativeTableLook['lines'] {
  const borders = tblPr && firstElement(tblPr, 'w:tblBorders');
  if (!borders) return undefined;
  const drawn = SIDES.filter((s) => !['none', 'nil'].includes(attr(firstElement(borders, `w:${s}`) ?? el('x', { 'w:val': 'none' }), 'w:val') ?? 'none'));
  if (drawn.length === 0) return 'none';
  return drawn.includes('insideH') && !drawn.some((s) => s === 'insideV' || s === 'left' || s === 'right') ? 'rows' : undefined;
}

function widthsOf(table: XmlElement): number[] | undefined {
  const grid = firstElement(table, 'w:tblGrid');
  const wide = grid ? elements(grid, 'w:gridCol').map((c) => Number(attr(c, 'w:w'))) : [];
  const total = wide.reduce((a, b) => a + b, 0);
  if (wide.length < 2 || !(total > 0) || wide.some((w) => !(w > 0)) || wide.length !== cellPropsOf(rowsOf(table)[0]).length) return undefined;
  const parts = wide.map((w) => Math.max(1, Math.round((w / total) * 100)));
  return Math.max(...parts) - Math.min(...parts) <= 1 ? undefined : parts;
}

/** Aspect lu dans le fichier. `heads` : mise en forme gardée des cellules d'en-tête. */
export function readTableLook(table: XmlElement, heads: readonly (NativeLook | undefined)[]): NativeTableLook | undefined {
  const tblPr = firstElement(table, 'w:tblPr');
  const fills = cellPropsOf(rowsOf(table)[0]).map((p) => attr((p && firstElement(p, 'w:shd')) ?? el('x'), 'w:fill'));
  const fill = fills[0] && /^[\dA-Fa-f]{6}$/.test(fills[0]) && fills.every((f) => f === fills[0]) ? fills[0].toUpperCase() : undefined;
  const flags = tblPr && firstElement(tblPr, 'w:tblLook');
  const plain = flags && attr(flags, 'w:firstRow') === '0' && !heads.some((h) => h && isBold(h));
  const [lines, widths] = [linesOf(tblPr), widthsOf(table)];
  const even = !widths && tblPr && attr(firstElement(tblPr, 'w:tblLayout') ?? el('x'), 'w:type') === 'fixed';
  const look: NativeTableLook = { ...(fill ? { fill } : {}), ...(lines ? { lines } : {}), ...(plain ? { plain } : {}), ...(widths ? { widths } : {}), ...(even ? { even } : {}) };
  return Object.keys(look).length ? look : undefined;
}

/** Vrai si la mise en forme gardée d'une cellule d'en-tête n'est que celle que `headLook` écrit. */
export const isOwnHead = (h: NativeLook): boolean => h.pPr.length === 0 && !h.lead && !h.trail && h.rPr.every((p) => p.xml === BOLD.xml || p.xml === WHITE.xml);

/** Mise en forme d'une cellule d'en-tête quand l'aspect passe de `was` à `now` ; `undefined` : celle d'un en-tête ordinaire. */
export function headLook(own: NativeLook | undefined, was: NativeTableLook, now: NativeTableLook): NativeLook | undefined {
  if (was.fill === now.fill && !!was.plain === !!now.plain) return own;
  let rPr = own ? own.rPr : was.plain ? [] : [BOLD];
  if (!!was.plain !== !!now.plain) rPr = now.plain ? rPr.filter((p) => p.name !== 'w:b' && p.name !== 'w:bCs') : ordered(rPr, ['strong'], false);
  if (was.fill !== now.fill) {
    rPr = rPr.filter((p) => p.xml !== WHITE.xml);
    if (now.fill && darkFill(now.fill) && !rPr.some((p) => p.name === 'w:color')) rPr = ordered(rPr, [], false, { color: 'FFFFFF' });
  }
  const made: NativeLook = { ...(own ?? { pPr: [], linkRPr: [], complex: false, lead: '', trail: '' }), rPr };
  return rPr.length === 1 && rPr[0]!.xml === BOLD.xml && isOwnHead(made) ? undefined : made;
}

const line = (side: string, on: boolean) => el(`w:${side}`, on ? { 'w:val': 'single', 'w:sz': '4', 'w:space': '0', 'w:color': LINE } : { 'w:val': 'nil' });

/** Écrit sur le tableau ce qui change entre `was` et `now`. */
export function dressTable(table: XmlElement, was: NativeTableLook, now: NativeTableLook): void {
  let tblPr = firstElement(table, 'w:tblPr');
  if (!tblPr) {
    tblPr = el('w:tblPr');
    table.children.unshift(tblPr);
  }
  const rows = rowsOf(table);
  const propsOf = (cell: XmlElement): XmlElement => {
    const found = firstElement(cell, 'w:tcPr');
    if (found) return found;
    const made = el('w:tcPr');
    cell.children.unshift(made);
    return made;
  };
  if (was.lines !== now.lines) {
    const on = (side: string) => now.lines === undefined || (now.lines === 'rows' && !['left', 'right', 'insideV'].includes(side));
    put(tblPr, 'w:tblBorders', el('w:tblBorders', {}, SIDES.map((s) => line(s, on(s)))), TABLE_ORDER);
    // Un trait posé sur une cellule cacherait celui du tableau.
    for (const r of rows) for (const p of cellPropsOf(r)) if (p) put(p, 'w:tcBorders', null, CELL_ORDER);
  }
  if (was.fill !== now.fill) for (const c of rows[0] ? elements(rows[0], 'w:tc') : []) put(propsOf(c), 'w:shd', now.fill ? el('w:shd', { 'w:val': 'clear', 'w:color': 'auto', 'w:fill': now.fill }) : null, CELL_ORDER);
  if (!!was.plain !== !!now.plain) put(tblPr, 'w:tblLook', el('w:tblLook', { 'w:val': now.plain ? '0400' : '0420', 'w:firstRow': now.plain ? '0' : '1', 'w:lastRow': '0', 'w:firstColumn': '0', 'w:lastColumn': '0', 'w:noHBand': '0', 'w:noVBand': '1' }), TABLE_ORDER);
  if (!!was.even !== !!now.even) put(tblPr, 'w:tblLayout', now.even ? el('w:tblLayout', { 'w:type': 'fixed' }) : null, TABLE_ORDER);
  if (JSON.stringify(was.widths ?? []) !== JSON.stringify(now.widths ?? [])) {
    const count = rows[0] ? elements(rows[0], 'w:tc').length : 0;
    const parts = now.widths?.length === count ? now.widths : Array.from({ length: count }, () => 1);
    const grid = firstElement(table, 'w:tblGrid');
    const total = (grid ? elements(grid, 'w:gridCol').reduce((a, c) => a + (Number(attr(c, 'w:w')) || 0), 0) : 0) || 9000;
    setWidths(table, parts.map((p) => Math.floor((p * total) / parts.reduce((a, b) => a + b, 0))));
  }
}

/** Largeur de chaque colonne, en vingtièmes de point. Une cellule fusionnée prend celle des colonnes qu'elle couvre ; une largeur en part de la page reste. */
export function setWidths(table: XmlElement, widths: readonly number[]): void {
  const grid = firstElement(table, 'w:tblGrid');
  if (grid) grid.children = widths.map((w) => el('w:gridCol', { 'w:w': String(w) }));
  const span = (props: XmlElement | undefined, name: string, usual: number) => {
    const found = props && firstElement(props, name);
    const n = found ? Number(attr(found, 'w:val')) : usual;
    return Number.isInteger(n) && n >= 0 ? n : usual;
  };
  for (const r of rowsOf(table)) {
    let at = span(firstElement(r, 'w:trPr'), 'w:gridBefore', 0);
    for (const c of elements(r, 'w:tc')) {
      const p = firstElement(c, 'w:tcPr');
      const over = widths.slice(at, (at += Math.max(1, span(p, 'w:gridSpan', 1))));
      const own = p && firstElement(p, 'w:tcW');
      if (p && over.length > 0 && (!own || (attr(own, 'w:type') ?? 'dxa') === 'dxa')) put(p, 'w:tcW', el('w:tcW', { 'w:w': String(over.reduce((a, b) => a + b, 0)), 'w:type': 'dxa' }), CELL_ORDER);
    }
  }
}
