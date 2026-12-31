/**
 * Lecture commune des paragraphes de l'éditeur natif (D-590) : mises en forme d'un passage et numéros d'une liste. Employée par
 * l'écran, la comparaison, l'impression et les exports, pour que tous montrent la même chose. Logique pure.
 */
import { NATIVE_ALIGNS, NATIVE_FORMATS, type NativeBlock, type NativeFormat, type NativeLink, type NativeSpan } from '../contracts/api/documents-native';

/** Mises en forme d'un passage, dans l'ordre de `NATIVE_FORMATS`. */
export const spanFormats = (s: Pick<NativeSpan, 'kind' | 'plus'>): NativeFormat[] => NATIVE_FORMATS.filter((f) => s.kind === f || s.plus?.includes(f));

/** Couleurs (D-608) et taille (D-754) d'un passage. */
export type Paint = Pick<NativeSpan, 'color' | 'fill' | 'size'>;
export const paintOf = ({ color, fill, size }: Paint): Paint => ({ ...(color ? { color } : {}), ...(fill ? { fill } : {}), ...(size ? { size } : {}) });

/** Couleurs et taille d'un passage en déclarations de style ; vide s'il n'en a pas, ou si elles n'en sont pas. */
export const paintCss = ({ color, fill, size }: Paint): string =>
  [...[['color', color], ['background-color', fill]].flatMap(([name, value]) => (value && /^[\dA-F]{6}$/i.test(value) ? [`${name}: #${value}`] : [])), ...(typeof size === 'number' && size > 0 ? [`font-size: ${size}pt`] : [])].join('; ');
/** Alignement en déclaration de style ; vide : à gauche. */
export const alignCss = (align: string | undefined): string => ((NATIVE_ALIGNS as readonly (string | undefined)[]).includes(align) ? `text-align: ${align}` : '');
/** Une image dite en texte. */
export const imageText = (alt: string): string => (alt.trim() ? `[Image : ${oneLineText(alt)}]` : '[Image]');

/** Passage écrit de la façon attendue par le contrat : première mise en forme dans `kind`, les autres dans `plus`. */
export function spanOf(text: string, formats: readonly NativeFormat[], href?: string, paint: Paint = {}): NativeSpan {
  const on = NATIVE_FORMATS.filter((f) => formats.includes(f));
  if (href !== undefined) return { kind: 'link', text, href, ...(on.length ? { plus: on } : {}), ...paintOf(paint) };
  return on.length === 0 ? { kind: 'text', text, ...paintOf(paint) } : { kind: on[0]!, text, ...(on.length > 1 ? { plus: on.slice(1) } : {}), ...paintOf(paint) };
}

/** Deux passages ont-ils le même aspect (mise en forme, lien, couleurs) ? */
export const sameSpanLook = (a: Omit<NativeSpan, 'text'>, b: Omit<NativeSpan, 'text'>): boolean => a.href === b.href && a.color === b.color && a.fill === b.fill && a.size === b.size && spanFormats(a).join() === spanFormats(b).join();

/** Passages voisins de même mise en forme réunis, passages vides retirés. */
export function joinSpans(spans: readonly NativeSpan[]): NativeSpan[] {
  const out: NativeSpan[] = [];
  for (const s of spans) {
    if (s.text === '') continue;
    const prev = out[out.length - 1];
    if (prev && sameSpanLook(prev, s)) prev.text += s.text;
    else out.push(spanOf(s.text, spanFormats(s), s.href, s));
  }
  return out;
}

/** Où sont écrites les valeurs reliées d'un texte, dans l'ordre ; `null` : l'une est introuvable à sa place. */
export function linkPlaces(text: string, links: readonly NativeLink[]): { from: number; to: number; link: NativeLink }[] | null {
  const out: { from: number; to: number; link: NativeLink }[] = [];
  let after = 0;
  for (const link of links) {
    if (link.text === '') continue;
    const from = link.at ?? text.indexOf(link.text, after);
    if (from < after || !text.startsWith(link.text, from)) return null;
    after = from + link.text.length;
    out.push({ from, to: after, link });
  }
  return out;
}

/** Passages d'un texte dont une valeur reliée est mise en forme (D-1493) ; `null` : aucune ne l'est, ou le texte a changé depuis. */
export function linkedSpans(text: string, links: readonly NativeLink[]): NativeSpan[] | null {
  const places = links.some((l) => l.spans) ? linkPlaces(text, links) : null;
  if (!places) return null;
  const plain = (t: string): NativeSpan => ({ kind: 'text', text: t });
  let at = 0;
  const out = places.flatMap(({ from, to, link }) => {
    const before = text.slice(at, from);
    at = to;
    const spans = link.spans?.map((s) => s.text).join('') === link.text ? link.spans : [plain(link.text)];
    return [plain(before), ...spans];
  });
  return joinSpans([...out, plain(text.slice(at))]);
}

/** Texte ramené à une ligne : chaque saut de ligne devient une espace. */
export const oneLineText = (text: string): string => text.split('\n').map((l) => l.trim()).filter(Boolean).join(' ');

type Listed = Pick<Extract<NativeBlock, { kind: 'text' }>, 'role' | 'depth' | 'list'>;

/**
 * Numéro de chaque élément numéroté, `null` ailleurs. Une liste de Word (`list`) continue après une interruption ; une liste sans
 * numéro de liste recommence à 1 après tout bloc qui n'est pas un élément de liste.
 */
export function listNumbers(blocks: readonly NativeBlock[]): (number | null)[] {
  const known = new Map<string, number[]>();
  let current: number[] = [];
  return blocks.map((b) => {
    const { role, depth = 0, list }: Listed = b.kind === 'text' ? b : {};
    if (role !== 'number') {
      if (role === undefined || role === 'quote' || role === 'callout' || role === 'code') current = [];
      else current.length = Math.min(current.length, depth + 1);
      return null;
    }
    if (list !== undefined) {
      if (!known.has(list)) known.set(list, []);
      current = known.get(list)!;
    }
    current.length = Math.min(current.length, depth + 1);
    current[depth] = (current[depth] ?? 0) + 1;
    return current[depth]!;
  });
}

const ROMAN: [number, string][] = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];

/** Repère écrit devant un élément numéroté : 1. puis a. puis i., selon le retrait (comme la liste écrite dans le fichier Word). */
export function numberMark(n: number, depth: number): string {
  if (depth % 3 === 1) {
    let s = '';
    for (let k = n; k > 0; k = Math.floor((k - 1) / 26)) s = String.fromCharCode(97 + ((k - 1) % 26)) + s;
    return `${s}.`;
  }
  if (depth % 3 === 2) {
    let rest = n;
    let s = '';
    for (const [value, sign] of ROMAN) for (; rest >= value; rest -= value) s += sign;
    return `${s}.`;
  }
  return `${n}.`;
}

export const BULLET_MARKS = ['•', '–', '▪'] as const;
/** Repère d'un élément de liste ou d'une case, en texte ; `null` : paragraphe sans repère. */
export function blockMark(b: NativeBlock, number: number | null): string | null {
  if (b.kind !== 'text') return null;
  if (b.role === 'bullet') return BULLET_MARKS[(b.depth ?? 0) % BULLET_MARKS.length]!;
  if (b.role === 'number') return numberMark(number ?? 1, b.depth ?? 0);
  if (b.role === 'todo') return '☐';
  if (b.role === 'done') return '☒';
  return null;
}
