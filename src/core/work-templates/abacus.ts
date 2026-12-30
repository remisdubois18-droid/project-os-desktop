/**
 * Abaque (D-1345 à D-1347 ; UC-16, UC-18) : une charge par taille et par complexité, et l'estimation qu'on en tire. Noyau pur, sans base ni horloge.
 *
 * L'abaque appartient à l'Espace de travail : il ne cite aucun projet. Une estimation est un geste de la personne : elle remplit la charge d'un
 * élément une fois, et changer l'abaque ensuite ne change aucune charge déjà saisie.
 */
import { z } from 'zod';
import { COMMENT_TEXT_MAX } from '../domain/card-notes';
import { plural } from '../domain/text';
import { formatAmount, roundAmount, sumAmounts } from '../finance/format';
import { unitKind } from '../timesheets/convert';

export const ABACUS_LIMITS = { sizes: 30, levels: 10, label: 60, unit: 20, note: 1000, load: 100_000, count: 9_999 } as const;

const label = z.string().trim().min(1).max(ABACUS_LIMITS.label);
export const abacusSchema = z.strictObject({
  kind: z.literal('abacus'),
  /** Unité des charges, dans les mots de la personne : « j », « h », « points ». */
  unit: z.string().trim().min(1).max(ABACUS_LIMITS.unit),
  /** Ce que les charges comprennent. */
  note: z.string().max(ABACUS_LIMITS.note),
  sizes: z.array(label).min(1).max(ABACUS_LIMITS.sizes),
  levels: z.array(label).min(1).max(ABACUS_LIMITS.levels),
  /** Une ligne par taille, une case par complexité ; `null` : pas prévu. */
  loads: z.array(z.array(z.number().positive().max(ABACUS_LIMITS.load).nullable())),
});
export type Abacus = z.infer<typeof abacusSchema>;

const fold = (s: string) => s.trim().toLocaleLowerCase('fr');
const twice = (labels: readonly string[]): string | null => labels.find((l, i) => labels.findIndex((x) => fold(x) === fold(l)) !== i) ?? null;

/** Ce qui rend un abaque incohérent, en une phrase ; `null` s'il est bon. */
export function abacusIssue(a: Abacus): string | null {
  const size = twice(a.sizes);
  if (size !== null) return `deux tailles s’appellent « ${size} ».`;
  const level = twice(a.levels);
  if (level !== null) return `deux complexités s’appellent « ${level} ».`;
  if (a.loads.length !== a.sizes.length || a.loads.some((r) => r.length !== a.levels.length)) return 'il manque des cases.';
  return a.loads.flat().some((v) => v !== null && roundAmount(v) !== v) ? 'une charge a plus de deux décimales.' : null;
}

/** Une case choisie, et combien de fois. */
export interface EstimateLine {
  size: number;
  level: number;
  count: number;
}

export type Estimate = { ok: true; parts: number[]; total: number } | { ok: false; reason: 'empty' | 'count' | 'cell' };

export const isCount = (n: number): boolean => Number.isInteger(n) && n >= 1 && n <= ABACUS_LIMITS.count;

/** Total des cases choisies, dans l'unité de l'abaque. */
export function estimate(a: Abacus, lines: readonly EstimateLine[]): Estimate {
  if (lines.length === 0) return { ok: false, reason: 'empty' };
  if (!lines.every((l) => isCount(l.count))) return { ok: false, reason: 'count' };
  const parts = lines.map((l) => {
    const load = a.loads[l.size]?.[l.level] ?? null;
    return load === null ? null : roundAmount(load * l.count);
  });
  return parts.every((p) => p !== null) ? { ok: true, parts, total: sumAmounts(parts) } : { ok: false, reason: 'cell' };
}

const sameUnit = (a: string, b: string): boolean => fold(a) === fold(b) || (unitKind(a) !== null && unitKind(a) === unitKind(b));

/** Passer d'une unité à l'autre : rien à faire, un nombre d'heures par jour à dire, ou impossible. */
export function conversion(from: string, to: string): 'same' | 'hours' | 'none' {
  if (sameUnit(from, to)) return 'same';
  return unitKind(from) !== null && unitKind(to) !== null ? 'hours' : 'none';
}

/** Charge dans l'unité du projet ; `null` si les unités ne se convertissent pas. */
export function convertLoad(total: number, from: string, to: string, dayHours: number): number | null {
  const how = conversion(from, to);
  if (how === 'same') return total;
  if (how === 'none' || !(dayHours > 0)) return null;
  return roundAmount(unitKind(from) === 'days' ? total * dayHours : total / dayHours);
}

/** Le détail de l'estimation, gardé en commentaire. */
export function estimateText({ title, abacus, lines, load, unit, dayHours }: { title: string; abacus: Abacus; lines: readonly EstimateLine[]; load: number; unit: string; dayHours: number }): string {
  const e = estimate(abacus, lines);
  const parts = e.ok ? e.parts : [];
  const converted = conversion(abacus.unit, unit) === 'hours' && e.ok;
  const all = lines.map((l, i) => `- ${l.count} × ${abacus.sizes[l.size]}, ${abacus.levels[l.level]} : ${formatAmount(parts[i] ?? 0)} ${abacus.unit}`);
  // Un commentaire a une longueur bornée : le total reste, les cases en trop se comptent.
  let kept = all.length;
  while (all.slice(0, kept).join('\n').length > COMMENT_TEXT_MAX - 400) kept -= 1;
  return [
    `Charge estimée à ${formatAmount(load)} ${unit} avec l’abaque « ${title} ».`,
    ...all.slice(0, kept),
    ...(kept < all.length ? [`… et ${plural(all.length - kept, 'autre case', 'autres cases')}.`] : []),
    ...(converted ? [`Total de ${formatAmount(e.total)} ${abacus.unit}, compté à ${formatAmount(dayHours)} h par jour.`] : []),
  ].join('\n');
}

/** L'abaque en texte : une ligne par taille. */
export function abacusOutline(a: Abacus): string {
  return [
    ...a.sizes.map((s, i) => `${s} : ${a.levels.map((l, j) => `${l} ${a.loads[i]?.[j] == null ? '—' : `${formatAmount(a.loads[i]![j]!)} ${a.unit}`}`).join(' | ')}`),
    `Unité : ${a.unit}`,
    a.note.trim(),
  ]
    .filter(Boolean)
    .join('\n');
}

/* --------------------------------------------------------------------------------------------------------- Saisie */

/** L'abaque pendant sa saisie : les charges telles que tapées. */
export interface AbacusDraft {
  unit: string;
  note: string;
  sizes: string[];
  levels: string[];
  cells: string[][];
}

export const draftOf = (a: Abacus): AbacusDraft => ({ unit: a.unit, note: a.note, sizes: a.sizes, levels: a.levels, cells: a.loads.map((r) => r.map((v) => (v === null ? '' : formatAmount(v)))) });

/** Charge tapée : `null` si la case est vide, `undefined` si elle ne se lit pas. */
export function readLoad(text: string): number | null | undefined {
  const t = text.replace(/\s/g, '').replace(',', '.');
  if (t === '') return null;
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return undefined;
  const n = Number(t);
  return n > 0 && n <= ABACUS_LIMITS.load ? n : undefined;
}

/** L'abaque prêt à garder, ou ce qui manque. */
export function readDraft(d: AbacusDraft): { ok: true; abacus: Abacus } | { ok: false; problem: string } {
  const refuse = (problem: string) => ({ ok: false as const, problem });
  if (!d.unit.trim()) return refuse('Dites en quoi les charges sont comptées, par exemple « j ».');
  if (d.sizes.some((s) => !s.trim())) return refuse('Une taille n’a pas de nom. Donnez-lui un nom ou retirez la ligne.');
  if (d.levels.some((l) => !l.trim())) return refuse('Une complexité n’a pas de nom. Donnez-lui un nom ou retirez la colonne.');
  const sizes = d.sizes.map((s) => s.trim());
  const levels = d.levels.map((l) => l.trim());
  const loads: (number | null)[][] = [];
  for (const [i, row] of d.cells.entries()) {
    const read = row.map(readLoad);
    const wrong = read.indexOf(undefined);
    if (wrong >= 0) return refuse(`La charge « ${row[wrong]} » (${sizes[i]}, ${levels[wrong]}) ne se lit pas. Écrivez un nombre plus grand que zéro, avec deux décimales au plus.`);
    loads.push(read as (number | null)[]);
  }
  const abacus: Abacus = { kind: 'abacus', unit: d.unit.trim(), note: d.note, sizes, levels, loads };
  const issue = abacusIssue(abacus);
  return issue ? refuse(`${issue.charAt(0).toUpperCase()}${issue.slice(1)} Donnez-leur deux noms différents.`) : { ok: true, abacus };
}

const swap = <T,>(list: readonly T[], a: number, b: number): T[] => list.map((x, i) => (i === a ? list[b]! : i === b ? list[a]! : x));
const without = <T,>(list: readonly T[], at: number): T[] => list.filter((_, i) => i !== at);
const put = <T,>(list: readonly T[], at: number, v: T): T[] => list.map((x, i) => (i === at ? v : x));

/** Gestes de la grille ; `row` : les tailles, `column` : les complexités. */
export type Axis = 'row' | 'column';
export const renamed = (d: AbacusDraft, axis: Axis, at: number, name: string): AbacusDraft => (axis === 'row' ? { ...d, sizes: put(d.sizes, at, name) } : { ...d, levels: put(d.levels, at, name) });
export const filled = (d: AbacusDraft, size: number, level: number, text: string): AbacusDraft => ({ ...d, cells: put(d.cells, size, put(d.cells[size]!, level, text)) });
export const added = (d: AbacusDraft, axis: Axis): AbacusDraft =>
  axis === 'row' ? { ...d, sizes: [...d.sizes, ''], cells: [...d.cells, d.levels.map(() => '')] } : { ...d, levels: [...d.levels, ''], cells: d.cells.map((r) => [...r, '']) };
export const removed = (d: AbacusDraft, axis: Axis, at: number): AbacusDraft =>
  axis === 'row' ? { ...d, sizes: without(d.sizes, at), cells: without(d.cells, at) } : { ...d, levels: without(d.levels, at), cells: d.cells.map((r) => without(r, at)) };
export const moved = (d: AbacusDraft, axis: Axis, at: number, to: number): AbacusDraft =>
  axis === 'row' ? { ...d, sizes: swap(d.sizes, at, to), cells: swap(d.cells, at, to) } : { ...d, levels: swap(d.levels, at, to), cells: d.cells.map((r) => swap(r, at, to)) };
