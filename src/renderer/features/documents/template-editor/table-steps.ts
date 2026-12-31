/** Gestes sur un tableau de page Word (D-755) : lignes, colonnes, largeurs. Chaque ligne et chaque colonne garde son rang de départ. Logique pure. */
import { NATIVE_LIMITS, type NativeTableLook } from '../../../../core/contracts/api/documents-native';
import type { TableBlock, TableRanks } from '../../../../core/documents/native-draft';

export type TableData = { block: TableBlock } & TableRanks;

const ranksOf = ({ block, rowsFrom, columnsFrom }: TableData) => ({ rows: rowsFrom ?? block.rows.map(() => null), cols: columnsFrom ?? block.columns.map(() => null) });
const at = <T,>(list: readonly T[], i: number, x: T): T[] => [...list.slice(0, i), x, ...list.slice(i)];
const without = <T,>(list: readonly T[], i: number): T[] => list.filter((_, n) => n !== i);

/** Plus petite part d'une colonne : cinq pour cent, moins quand elles sont nombreuses. */
export const minWidth = (columns: number): number => Math.min(5, Math.floor(100 / Math.max(1, columns)));
/** Largeurs dont la somme fait cent, aucune trop étroite ; toutes égales : aucune à écrire. */
export function evened(widths: readonly number[]): number[] | undefined {
  const total = widths.reduce((a, b) => a + b, 0);
  const least = minWidth(widths.length);
  const parts = widths.map((w) => Math.max(least, Math.round((w / total) * 100)));
  // L'arrondi se rattrape sur les plus larges, sans en rendre une trop étroite.
  for (let left = 100 - parts.reduce((a, b) => a + b, 0); left !== 0; ) {
    const widest = parts.indexOf(Math.max(...parts));
    const step = left > 0 ? left : Math.max(left, Math.min(-1, least - parts[widest]!));
    parts[widest]! += step;
    left -= step;
  }
  return Math.max(...parts) - Math.min(...parts) <= 1 ? undefined : parts;
}
export const widthsOf = (b: TableBlock): number[] => (b.look?.widths?.length === b.columns.length ? b.look.widths : b.columns.map(() => 100 / b.columns.length));

export function lookOf(b: TableBlock, change: { [K in keyof NativeTableLook]?: NativeTableLook[K] | undefined }): TableBlock {
  const look = Object.fromEntries(Object.entries({ ...b.look, ...change }).filter(([, v]) => v !== undefined)) as NativeTableLook;
  return { ...b, look };
}
/** Des largeurs réglées à la main et finalement égales restent égales (D-1422). */
export function withWidths(b: TableBlock, widths: readonly number[]): TableBlock {
  const parts = evened(widths);
  return lookOf(b, { widths: parts, even: parts ? undefined : true });
}

/** Donne à une colonne cette part de la largeur ; les autres se partagent le reste, dans leurs proportions. */
export function columnWidth(b: TableBlock, col: number, part: number): TableBlock {
  const now = widthsOf(b);
  const rest = now.reduce((a, w, i) => (i === col ? a : a + w), 0);
  const wanted = Math.min(Math.max(part, minWidth(now.length)), 100 - minWidth(now.length) * (now.length - 1));
  return withWidths(b, now.map((w, i) => (i === col ? wanted : (w / rest) * (100 - wanted))));
}

export const setCell = (d: TableData, row: number, col: number, text: string): TableData => ({
  ...d,
  block: row < 0
    ? { ...d.block, columns: d.block.columns.map((c, i) => (i === col ? text : c)) }
    : { ...d.block, rows: d.block.rows.map((r, n) => (n === row ? { ...r, cells: r.cells.map((c, m) => (m === col ? text : c)) } : r)) },
});

export function addRow(d: TableData, i: number): TableData {
  if (d.block.rows.length >= NATIVE_LIMITS.rows) return d;
  const { rows, cols } = ranksOf(d);
  return { block: { ...d.block, rows: at(d.block.rows, i, { cells: d.block.columns.map(() => ''), links: d.block.columns.map(() => []) }) }, rowsFrom: at(rows, i, null), columnsFrom: cols };
}
export function removeRow(d: TableData, i: number): TableData {
  const { rows, cols } = ranksOf(d);
  return { block: { ...d.block, rows: without(d.block.rows, i) }, rowsFrom: without(rows, i), columnsFrom: cols };
}
export function addColumn(d: TableData, i: number): TableData {
  const { block: b } = d;
  if (b.columns.length >= NATIVE_LIMITS.columns) return d;
  const { rows, cols } = ranksOf(d);
  const now = widthsOf(b);
  const block = { ...b, columns: at(b.columns, i, ''), rows: b.rows.map((r) => ({ cells: at(r.cells, i, ''), links: at(r.links, i, []) })) };
  return { block: b.look?.widths ? withWidths(block, at(now, i, 100 / now.length)) : block, rowsFrom: rows, columnsFrom: at(cols, i, null) };
}
export function removeColumn(d: TableData, i: number): TableData {
  const { block: b } = d;
  if (b.columns.length <= 1) return d;
  const { rows, cols } = ranksOf(d);
  const now = widthsOf(b);
  const block = { ...b, columns: without(b.columns, i), rows: b.rows.map((r) => ({ cells: without(r.cells, i), links: without(r.links, i) })) };
  return { block: b.look?.widths ? withWidths(block, without(now, i)) : block, rowsFrom: rows, columnsFrom: without(cols, i) };
}
