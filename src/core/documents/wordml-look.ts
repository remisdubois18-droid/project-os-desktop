/**
 * Paragraphes mis en forme d'un document Word (D-590) : titres à niveaux, listes, cases à cocher, citations, encadrés, code, liens, et
 * paragraphes d'un fichier écrit dans Word (style, police, taille). D-608 : alignement et couleurs simples, montrés et changés.
 * Logique pure.
 *
 * Règle « sans perte ou verrouillé » : la mise en forme d'un paragraphe (`NativeLook`) est relue telle qu'écrite et recopiée à la
 * réécriture. Un paragraphe dont le texte porte plusieurs mises en forme que l'éditeur ne montre pas (deux polices, deux tailles…)
 * est refusé : l'éditeur ne saurait pas laquelle donner au texte saisi.
 */
import type { NativeFormat, NativeLevel, NativeRole } from '../contracts/api/documents';
import { NATIVE_FORMATS, NATIVE_TEXT_SIZE, type NativeAlign } from '../contracts/api/documents-native';
import { safeRichLink } from '../domain/rich-text-links';
import { anchoredId, citeAddress, citeAnchor, citedId } from './citations';
import { sameSpanLook, spanOf, type Paint } from './native-spans';
import { nativeSegmentsXml, type NativeRun } from './wordml-build';
import { charterStyleOf } from './charter-styles';
import type { NativeParts } from './wordml-parts';
import { attr, elements, firstElement, innerText, serializeNode, type XmlElement } from './xml';

/** Propriété de caractère : nom de l'élément et son écriture. */
export interface RunProp {
  name: string;
  xml: string;
}

/** Mise en forme d'un paragraphe, à recopier à la réécriture. */
export interface NativeLook {
  /** Propriétés du paragraphe, dans l'ordre du fichier. */
  pPr: readonly RunProp[];
  /** Propriétés communes à tout le texte, hors gras, italique, souligné et barré. */
  rPr: readonly RunProp[];
  /** Propriétés communes au texte des liens. */
  linkRPr: readonly RunProp[];
  /** Le fichier note aussi le gras et l'italique des écritures complexes (`w:bCs`, `w:iCs`), comme le fait Word. */
  complex: boolean;
  /** Repères sans texte (signets) avant et après le texte. */
  lead: string;
  trail: string;
  /** Case à cocher de Word, et le blanc qui la sépare du texte. */
  box?: { xml: string; gap: string };
}

/** Ce qu'est un paragraphe mis en forme. */
export type StyledShape = { kind: 'title' } | { kind: 'heading'; level: NativeLevel } | { kind: 'text'; role?: NativeRole; depth?: number; list?: string } | { kind: 'divider'; page?: true };

export interface StyledParagraph {
  shape: StyledShape;
  runs: NativeRun[];
  look: NativeLook;
  align?: NativeAlign;
  /** Faux si Project OS aurait écrit exactement la même mise en forme. */
  styled: boolean;
}

type Refusal = { reason: string };
const refuse = (reason: string): Refusal => ({ reason });
export const isRefusal = (x: unknown): x is Refusal => typeof x === 'object' && x !== null && 'reason' in x;

const NO_LOOK: NativeLook = { pPr: [], rPr: [], linkRPr: [], complex: false, lead: '', trail: '' };
const MIXED = 'plusieurs mises en forme dans le paragraphe';
const PARTICULAR_CHARACTERS = 'mise en forme de caractères (police, couleur, style…)';

/** Propriétés de paragraphe recopiées telles quelles. Les autres (cadre, section, révision) verrouillent le paragraphe. */
const PARAGRAPH_PROPS = new Set(
  ['pStyle', 'keepNext', 'keepLines', 'pageBreakBefore', 'widowControl', 'numPr', 'suppressLineNumbers', 'pBdr', 'shd', 'tabs', 'suppressAutoHyphens', 'kinsoku', 'wordWrap', 'overflowPunct', 'topLinePunct',
    'autoSpaceDE', 'autoSpaceDN', 'bidi', 'adjustRightInd', 'snapToGrid', 'spacing', 'ind', 'contextualSpacing', 'mirrorIndents', 'suppressOverlap', 'jc', 'textDirection', 'textAlignment', 'outlineLvl', 'cnfStyle', 'rPr'].map((n) => `w:${n}`),
);
/** Ordre des propriétés de caractère voulu par le schéma. */
export const RUN_ORDER = ['rStyle', 'rFonts', 'b', 'bCs', 'i', 'iCs', 'caps', 'smallCaps', 'strike', 'dstrike', 'outline', 'shadow', 'emboss', 'imprint', 'noProof', 'snapToGrid', 'vanish', 'webHidden', 'color', 'spacing', 'w',
  'kern', 'position', 'sz', 'szCs', 'highlight', 'u', 'effect', 'bdr', 'shd', 'fitText', 'vertAlign', 'rtl', 'cs', 'em', 'lang', 'eastAsianLayout', 'specVanish', 'oMath', 'rPrChange'].map((n) => `w:${n}`);
const FORMAT_PROP: Record<NativeFormat, string> = { strong: 'w:b', em: 'w:i', u: 'w:u', s: 'w:strike' };
const COMPLEX_PROP: Partial<Record<NativeFormat, string>> = { strong: 'w:bCs', em: 'w:iCs' };
/** Repères sans texte, recopiés à leur place avant ou après le texte. */
const MARKS = new Set(['w:bookmarkStart', 'w:bookmarkEnd']);
const DROPPABLE = new Set(['w:proofErr', 'w:lastRenderedPageBreak']);

const isOff = (e: XmlElement) => ['0', 'false', 'off', 'none'].includes(attr(e, 'w:val') ?? '');
const prop = (e: XmlElement): RunProp => ({ name: e.name, xml: serializeNode(e) });
const keyOf = (props: readonly RunProp[]) => props.map((p) => p.xml).join('');
const NS_R = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const NS_W14 = 'xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"';

/* ------------------------------------------------------------------ Lecture */

interface ReadPiece {
  text: string;
  formats: NativeFormat[];
  /** `null` : ni gras ni italique, rien à comparer. */
  complex: boolean | null;
  rPr: RunProp[];
  href?: string;
}

/** Un run : son texte, ses mises en forme et le reste de ses propriétés ; `'page'` : un saut de page seul. */
function readPiece(r: XmlElement, unsupported: (name: string) => string): ReadPiece | 'page' | Refusal {
  const out: ReadPiece = { text: '', formats: [], complex: null, rPr: [] };
  let page = false;
  for (const c of r.children) {
    if (c.type !== 'element' || DROPPABLE.has(c.name)) continue;
    if (c.name === 'w:rPr') {
      const props = elements(c);
      const on = new Set(props.filter((p) => !isOff(p)).map((p) => p.name));
      for (const f of NATIVE_FORMATS) if (on.has(FORMAT_PROP[f])) out.formats.push(f);
      const paired: boolean[] = [];
      for (const f of ['strong', 'em'] as const) if (out.formats.includes(f)) paired.push(on.has(COMPLEX_PROP[f]!));
      if (new Set(paired).size > 1) return refuse(PARTICULAR_CHARACTERS);
      out.complex = paired[0] ?? null;
      for (const p of props) {
        const format = NATIVE_FORMATS.find((f) => FORMAT_PROP[f] === p.name);
        if (format === 'u' && !isOff(p) && (attr(p, 'w:val') !== 'single' || p.attrs.length > 1)) return refuse('soulignement particulier');
        if (format && !isOff(p)) continue;
        const complexOf = NATIVE_FORMATS.find((f) => COMPLEX_PROP[f] === p.name);
        if (complexOf && !isOff(p) && out.formats.includes(complexOf)) continue;
        out.rPr.push(prop(p));
      }
    } else if (c.name === 'w:t') out.text += innerText(c);
    else if (c.name === 'w:tab') out.text += '\t';
    else if (c.name === 'w:cr') out.text += '\n';
    else if (c.name === 'w:br') {
      const type = attr(c, 'w:type');
      if (type === 'page') page = true;
      else if (type && type !== 'textWrapping') return refuse('saut de page ou de colonne');
      else out.text += '\n';
    } else return refuse(unsupported(c.name));
  }
  if (page) return out.text === '' ? 'page' : refuse('saut de page ou de colonne');
  return out;
}

/** Case à cocher de Word en tête du paragraphe : cochée ou non ; `null` : un autre contrôle. */
function readBox(sdt: XmlElement): boolean | null {
  const pr = firstElement(sdt, 'w:sdtPr');
  const box = pr && elements(pr).find((e) => e.name.endsWith(':checkbox'));
  if (!box) return null;
  // Case reliée à une donnée du fichier, ou contenu protégé : la changer ici serait défait par Word à l'ouverture.
  if (elements(pr!).some((e) => e.name.endsWith(':dataBinding') || (e.name === 'w:lock' && /content/i.test(attr(e, 'w:val') ?? '')))) return null;
  const checked = elements(box).find((e) => e.name.endsWith(':checked'));
  return checked ? ['1', 'true', 'on'].includes(checked.attrs.find((a) => a.name.endsWith(':val'))?.raw ?? '1') : false;
}

/* D-608 — couleurs et alignement. */

/** Couleurs de surlignage qui ont un nom dans Word. */
const HIGHLIGHTS: Record<string, string> = {
  yellow: 'FFFF00', green: '00FF00', cyan: '00FFFF', magenta: 'FF00FF', blue: '0000FF', red: 'FF0000', darkBlue: '000080', darkCyan: '008080', darkGreen: '008000', darkMagenta: '800080',
  darkRed: '800000', darkYellow: '808000', darkGray: '808080', lightGray: 'C0C0C0', black: '000000', white: 'FFFFFF',
};
/** Couleurs écrites simplement dans un run. Une couleur du thème, ou une trame, reste dans les propriétés gardées. */
function paintIn(rPr: readonly RunProp[]): { paint: Paint; rest: RunProp[] } {
  const paint: Paint = {};
  // La taille des écritures complexes suit celle du texte : si elle en diffère, les deux restent dans les propriétés gardées.
  const sizeOf = (name: string) => new RegExp(`^<${name} w:val="(\\d{1,3})"/>$`).exec(rPr.find((p) => p.name === name)?.xml ?? '')?.[1];
  const [half, complex] = [sizeOf('w:sz'), sizeOf('w:szCs')];
  const sized = half !== undefined && (complex === undefined ? !rPr.some((p) => p.name === 'w:szCs') : complex === half) && Number(half) / 2 >= NATIVE_TEXT_SIZE.min && Number(half) / 2 <= NATIVE_TEXT_SIZE.max;
  if (sized) paint.size = Number(half) / 2;
  const rest = rPr.filter((p) => {
    const color = p.name === 'w:color' ? /^<w:color w:val="([\dA-Fa-f]{6})"\/>$/.exec(p.xml)?.[1] : undefined;
    const named = p.name === 'w:highlight' ? HIGHLIGHTS[/^<w:highlight w:val="(\w+)"\/>$/.exec(p.xml)?.[1] ?? ''] : undefined;
    const shade = p.name === 'w:shd' && !rPr.some((x) => x.name === 'w:highlight') ? /^<w:shd w:val="clear"(?: w:color="auto")? w:fill="([\dA-Fa-f]{6})"\/>$/.exec(p.xml)?.[1] : undefined;
    if (color) paint.color = color.toUpperCase();
    const fill = named ?? shade?.toUpperCase();
    if (fill) paint.fill = fill;
    return !color && !fill && !(sized && (p.name === 'w:sz' || p.name === 'w:szCs'));
  });
  return { paint, rest };
}
const paintProps = ({ color, fill, size: points }: Paint): RunProp[] => {
  const name = fill && Object.keys(HIGHLIGHTS).find((k) => HIGHLIGHTS[k] === fill);
  return [
    ...(color ? [{ name: 'w:color', xml: `<w:color w:val="${color}"/>` }] : []),
    ...(fill ? [name ? { name: 'w:highlight', xml: `<w:highlight w:val="${name}"/>` } : { name: 'w:shd', xml: `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` }] : []),
    ...(points ? ['w:sz', 'w:szCs'].map((n) => ({ name: n, xml: `<${n} w:val="${points * 2}"/>` })) : []),
  ];
};

/** Alignements que l'éditeur montre et change ; les autres (texte réparti, langues d'Asie) restent tels quels. */
const JC: Record<string, NativeAlign | 'left'> = { left: 'left', start: 'left', center: 'center', right: 'right', end: 'right', both: 'justify' };
export const alignOfJc = (jc: string | null): NativeAlign | undefined => {
  const found = jc !== null && Object.hasOwn(JC, jc) ? JC[jc] : undefined;
  return found === 'left' ? undefined : found;
};
export const isPlainJc = (jc: string): boolean => Object.hasOwn(JC, jc);
export const jcOfAlign = (align: NativeAlign | undefined): string => (align === 'justify' ? 'both' : (align ?? 'left'));

/** Alignement d'un paragraphe : celui qui se voit, et celui qu'il aurait sans réglage à lui (style, puis réglages du fichier). */
export function alignment(pPr: readonly RunProp[], parts: NativeParts): { now: NativeAlign | undefined; inherited: NativeAlign | undefined } {
  const style = /w:val="([^"]*)"/.exec(pPr.find((p) => p.name === 'w:pStyle')?.xml ?? '')?.[1];
  const inherited = alignOfJc(style === undefined ? parts.defaultJc : (parts.style(style)?.jc ?? null));
  // Écrit de droite à gauche : gauche et droite y sont inversées, rien n'est dit.
  if (pPr.some((p) => p.name === 'w:bidi' && !/w:val="(?:0|false|off)"/.test(p.xml))) return { now: undefined, inherited: undefined };
  const own = pPr.find((p) => p.name === 'w:jc');
  return { now: own ? alignOfJc(/w:val="([^"]*)"/.exec(own.xml)?.[1] ?? null) : inherited, inherited };
}

/** Propriétés placées après `w:jc` dans le schéma. */
const AFTER_JC = new Set(['textDirection', 'textAlignment', 'textboxTightWrap', 'outlineLvl', 'divId', 'cnfStyle', 'rPr', 'sectPr', 'pPrChange'].map((n) => `w:${n}`));
/** Mêmes propriétés de paragraphe, avec cet alignement ; inchangées s'il est déjà celui qui se voit. */
export function alignedProps(pPr: readonly RunProp[], want: NativeAlign | undefined, parts: NativeParts): readonly RunProp[] {
  const { now, inherited } = alignment(pPr, parts);
  if (now === want) return pPr;
  const rest = pPr.filter((p) => p.name !== 'w:jc');
  if (want === inherited) return rest;
  const at = rest.findIndex((p) => AFTER_JC.has(p.name));
  return rest.toSpliced(at < 0 ? rest.length : at, 0, { name: 'w:jc', xml: `<w:jc w:val="${jcOfAlign(want)}"/>` });
}

/**
 * Lecture d'un paragraphe mis en forme, ou motif de son verrouillage. `unsupported` : motif d'un contenu que l'éditeur ne lit pas.
 * `colors` : couleurs rendues avec les passages (jamais dans un titre ni dans une cellule, qui les gardent sans les montrer).
 */
export function readStyledParagraph(p: XmlElement, parts: NativeParts, unsupported: (name: string) => string, colors = true): StyledParagraph | Refusal {
  let pPr: RunProp[] = [];
  let pPrElement: XmlElement | undefined;
  const pieces: ReadPiece[] = [];
  let lead = '';
  let trail = '';
  let pages = 0;
  let box: { xml: string; done: boolean } | null = null;
  for (const c of p.children) {
    if (c.type !== 'element' || DROPPABLE.has(c.name)) continue;
    if (c.name === 'w:pPr') {
      pPrElement = c;
      const other = elements(c).find((x) => !PARAGRAPH_PROPS.has(x.name));
      if (other) return refuse(other.name === 'w:sectPr' ? 'saut de section' : 'mise en forme de paragraphe (cadre, section…)');
      pPr = elements(c).map(prop);
    } else if (MARKS.has(c.name)) {
      if (pieces.length === 0 && pages === 0 && !box) lead += serializeNode(c);
      else trail += serializeNode(c);
    } else if (c.name === 'w:r' || c.name === 'w:hyperlink') {
      let href: string | undefined;
      if (c.name === 'w:hyperlink') {
        const id = c.attrs.find((a) => a.name.endsWith(':id'))?.raw;
        const known = c.attrs.filter((a) => a.name !== 'w:history' && !a.name.startsWith('xmlns'));
        // D-1080 : fiche du projet citée, un renvoi interne et rien d'autre.
        const cited = known.length === 1 && known[0]!.name === 'w:anchor' ? anchoredId(known[0]!.raw) : null;
        const extra = known.some((a) => !a.name.endsWith(':id'));
        const safe = id !== undefined && !extra ? safeRichLink(parts.linkTarget(id) ?? '') : null;
        // L'adresse est réécrite par sa relation : elle doit être exactement celle que l'éditeur rendra.
        if (!cited && (!safe || safe.href !== parts.linkTarget(id!))) return refuse('lien');
        href = cited ? citeAddress(cited) : safe!.href;
      }
      for (const r of href === undefined ? [c] : elements(c)) {
        if (DROPPABLE.has(r.name)) continue;
        if (r.name !== 'w:r') return refuse(href === undefined ? unsupported(r.name) : 'lien');
        const piece = readPiece(r, unsupported);
        if (isRefusal(piece)) return piece;
        if (piece === 'page') {
          pages++;
          continue;
        }
        if (piece.text === '') continue;
        if (trail) return refuse('signet (cible possible d’un renvoi)');
        if (href !== undefined && piece.text.includes('\n')) return refuse('lien');
        pieces.push(href === undefined ? piece : { ...piece, href });
      }
    } else if (c.name === 'w:sdt' && !box && pieces.length === 0 && pages === 0) {
      const done = readBox(c);
      if (done === null) return refuse('contrôle de contenu');
      box = { xml: serializeNode(c), done };
    } else return refuse(c.name === 'w:sdt' ? 'contrôle de contenu' : unsupported(c.name));
  }
  // Signet ouvert ici et fermé ailleurs : le paragraphe ne pourrait plus bouger sans le casser.
  const ids = (xml: string, name: string) => [...xml.matchAll(new RegExp(`<w:${name} [^>]*w:id="([^"]*)"`, 'g'))].map((m) => m[1]).sort().join();
  if (ids(lead + trail, 'bookmarkStart') !== ids(lead + trail, 'bookmarkEnd')) return refuse('signet (cible possible d’un renvoi)');
  if (pages > 0 && (pages > 1 || pieces.length > 0 || box || pPr.length > 0 || lead || trail)) return refuse('saut de page ou de colonne');
  if (pages === 1) return { shape: { kind: 'divider', page: true }, runs: [], look: NO_LOOK, styled: false };

  const same = (list: readonly ReadPiece[]): RunProp[] | null => (new Set(list.map((x) => keyOf(x.rPr))).size > 1 ? null : (list[0]?.rPr ?? []));
  const mark = pPrElement && firstElement(pPrElement, 'w:rPr');
  // Paragraphe vide : le texte saisi prend la mise en forme de la marque de paragraphe, comme dans Word.
  const shown = pieces.map((x) => ({ ...x, ...(colors ? paintIn(x.rPr) : { paint: {} as Paint, rest: x.rPr }) }));
  const bare = (linked: boolean) => same(shown.filter((x) => (x.href !== undefined) === linked).map((x) => ({ ...x, rPr: x.rest })));
  let rPr = pieces.length === 0 ? (mark ? elements(mark).map(prop) : []) : bare(false);
  let linkRPr = bare(true);
  const complexes = new Set(pieces.flatMap((x) => (x.complex === null ? [] : [x.complex])));
  if (rPr === null || linkRPr === null || complexes.size > 1) return refuse(MIXED);

  const shape = shapeOf(pPrElement, parts, rPr, pieces.length === 0 && !box);
  if (isRefusal(shape)) return shape;
  const align = alignment(pPr, parts).now;
  const aligned = align ? { align } : {};
  if (shape.kind === 'title' || shape.kind === 'heading') {
    rPr = pieces.length === 0 ? rPr : same(pieces.filter((x) => x.href === undefined));
    if (rPr === null) return refuse('mise en forme d’une partie du titre');
  } else if (colors && shape.kind === 'text') {
    const own = ownLook(shape);
    /** Couleur commune gardée dans la mise en forme : celle que Project OS donne à ce genre de texte, pour qu'un passage sans couleur la retrouve. */
    const settle = (linked: boolean, base: readonly RunProp[], ownColor: string | undefined, ownForm: boolean): RunProp[] => {
      const list = shown.filter((x) => (x.href !== undefined) === linked);
      const found = list.map((x) => x.paint.color);
      const all = found.length > 0 && found.every((c) => c !== undefined);
      const common = all && ownColor && (ownForm || found.includes(ownColor)) ? ownColor : all && found.every((c) => c === '000000') ? '000000' : undefined;
      for (const x of list) if (x.paint.color === common) delete x.paint.color;
      const kept = common ? ordered(base, [], false, { color: common }) : [...base];
      // Une taille commune reste aussi celle du paragraphe : le texte ajouté la prend. Celle que Project OS donne à ce genre (code) ne se dit pas.
      const points = new Set(list.map((x) => x.paint.size));
      const size = points.size === 1 ? list[0]!.paint.size : undefined;
      if (size === undefined) return kept;
      if (size === paintIn(own.rPr).paint.size) for (const x of list) delete x.paint.size;
      const complexSize = list.some((x) => x.rPr.some((y) => y.name === 'w:szCs'));
      return ordered(kept, [], false, { size }).filter((p) => p.name !== 'w:szCs' || complexSize);
    };
    const colorIn = (list: readonly RunProp[]) => paintIn(list).paint.color;
    rPr = settle(false, rPr, colorIn(own.rPr), keyOf(own.pPr) === keyOf(pPr.filter((x) => x.name !== 'w:jc')));
    linkRPr = settle(true, linkRPr, colorIn(own.linkRPr), !linkRPr.some((x) => x.name === 'w:rStyle'));
  }
  const look: NativeLook = { pPr, rPr, linkRPr, complex: complexes.has(true), lead, trail };
  if (box) {
    if (shape.kind !== 'text' || shape.role) return refuse('contrôle de contenu');
    const first = shown[0];
    const gap = first && /^[ \t\u00a0]/.test(first.text) ? first.text[0]! : '';
    if (gap) first!.text = first!.text.slice(1);
    look.box = { xml: box.xml, gap };
    shape.role = box.done ? 'done' : 'todo';
    const indent = pPrElement && firstElement(pPrElement, 'w:ind');
    const depth = Math.min(8, Math.max(0, Math.round(Number((indent && (attr(indent, 'w:left') ?? attr(indent, 'w:start'))) ?? 0) / 360) - 1));
    if (depth > 0) shape.depth = depth;
  }
  if (shape.kind === 'title' || shape.kind === 'heading') {
    // Un titre se saisit en texte simple : sa mise en forme entière est commune à tout son texte.
    if (new Set(pieces.map((x) => x.formats.join())).size > 1 || pieces.some((x) => x.href !== undefined)) return refuse('mise en forme d’une partie du titre');
    const formats = pieces[0]?.formats ?? [];
    look.rPr = ordered(rPr, formats, look.complex);
    look.complex = false;
    return { shape, runs: [{ kind: 'text', text: pieces.map((x) => x.text).join('') }], look, ...aligned, styled: !isOwnLook(shape, look, parts) };
  }
  const runs: NativeRun[] = [];
  for (const x of shown) {
    if (x.text === '') continue;
    const run = spanOf(x.text, x.formats, x.href, x.paint);
    const prev = runs[runs.length - 1];
    if (prev && sameSpanLook(prev, run)) prev.text += run.text;
    else runs.push(run);
  }
  return { shape, runs, look, ...(shape.kind === 'text' ? aligned : {}), styled: !isOwnLook(shape, look, parts) };
}

/** Paragraphe dont tout le texte a la même mise en forme, gras compris (cellule d'un tableau) ; ou motif du verrouillage. */
export function readUniformParagraph(p: XmlElement, parts: NativeParts, unsupported: (name: string) => string): { text: string; look: NativeLook } | Refusal {
  const read = readStyledParagraph(p, parts, unsupported, false);
  if (isRefusal(read)) return read;
  if (read.shape.kind === 'divider' || (read.shape.kind === 'text' && read.shape.role && read.shape.role !== 'quote' && read.shape.role !== 'code' && read.shape.role !== 'callout')) return refuse('mise en forme d’une cellule');
  if (read.runs.length > 1 || read.runs[0]?.kind === 'link') return refuse('mise en forme d’une cellule');
  const run = read.runs[0];
  const formats = run ? formatsOf(run) : [];
  return { text: run?.text ?? '', look: { ...read.look, rPr: ordered(read.look.rPr, formats, read.look.complex), complex: false } };
}

const border = (pPr: XmlElement | undefined): string[] => {
  const b = pPr && firstElement(pPr, 'w:pBdr');
  return b ? elements(b).filter((e) => !isOff(e) && attr(e, 'w:val') !== 'nil').map((e) => e.name.slice(2)) : [];
};
/** Polices à chasse fixe et fond du code : lus aussi par `page-odt.ts`, pour qu'un fichier Word et un texte OpenDocument se lisent pareil. */
export const MONOSPACE = /^(courier|consolas|menlo|cascadia|lucida console|liberation mono|dejavu sans mono)/i;
const QUOTE_STYLES = new Set(['quote', 'intense quote']);

/** Genre d'un paragraphe d'après ses propriétés et son style. */
function shapeOf(pPr: XmlElement | undefined, parts: NativeParts, rPr: readonly RunProp[], empty: boolean): StyledShape | Refusal {
  const direct = (name: string) => (pPr ? firstElement(pPr, name) : undefined);
  const styleId = direct('w:pStyle');
  const style = styleId ? parts.style(attr(styleId, 'w:val') ?? '') : null;
  if (style?.name === 'title') return { kind: 'title' };
  const outlineEl = direct('w:outlineLvl');
  const outline = outlineEl ? Number(attr(outlineEl, 'w:val')) : (style?.outline ?? null);
  if (outline !== null && outline >= 0 && outline < 9) return { kind: 'heading', level: Math.min(outline + 1, 3) as NativeLevel };
  const numPr = direct('w:numPr');
  const numEl = numPr && firstElement(numPr, 'w:numId');
  const levelEl = numPr && firstElement(numPr, 'w:ilvl');
  const numId = numEl ? (attr(numEl, 'w:val') ?? '0') : (style?.numId ?? '0');
  if (numId !== '0') {
    const depth = levelEl ? Number(attr(levelEl, 'w:val')) : (style?.ilvl ?? 0);
    const list = parts.list(numId, depth);
    if (!list) return refuse('liste particulière');
    return { kind: 'text', role: list.kind, ...(depth > 0 ? { depth } : {}), ...(list.kind === 'number' ? { list: numId } : {}) };
  }
  const sides = border(pPr);
  const shaded = direct('w:shd');
  const fill = shaded ? (attr(shaded, 'w:fill') ?? 'auto') : 'auto';
  if (empty && fill === 'auto' && sides.length === 1 && (sides[0] === 'bottom' || sides[0] === 'top')) return { kind: 'divider' };
  if (fill !== 'auto') return { kind: 'text', role: rPr.some((p) => p.name === 'w:rFonts' && MONOSPACE.test(/w:ascii="([^"]*)"/.exec(p.xml)?.[1] ?? '')) || fill === CODE_FILL ? 'code' : 'callout' };
  if ((sides.length === 1 && sides[0] === 'left') || (style && QUOTE_STYLES.has(style.name))) return { kind: 'text', role: 'quote' };
  return { kind: 'text' };
}

/* ------------------------------------------------------------------ Écriture */

export const CODE_FILL = 'F3F4F6';
const CODE_SHADE = `<w:shd w:val="clear" w:color="auto" w:fill="${CODE_FILL}"/>`;
const HEADING_FORM: Record<NativeLevel, { size: number; before: number; after: number }> = { 1: { size: 28, before: 320, after: 120 }, 2: { size: 24, before: 240, after: 80 }, 3: { size: 22, before: 200, after: 60 } };
const props = (...xml: [string, string][]): RunProp[] => xml.map(([name, x]) => ({ name: `w:${name}`, xml: x }));
const size = (n: number): [string, string] => ['sz', `<w:sz w:val="${n}"/>`];

/** Mise en forme écrite par Project OS pour un genre de paragraphe. `list` : numéro de la liste d'un élément à puce ou numéroté. */
export function ownLook(shape: StyledShape, list = ''): NativeLook {
  if (shape.kind === 'title') return { ...NO_LOOK, pPr: props(['spacing', '<w:spacing w:after="240"/>']), rPr: props(['b', '<w:b/>'], size(32)) };
  if (shape.kind === 'heading') {
    const f = HEADING_FORM[shape.level];
    return { ...NO_LOOK, pPr: props(['keepNext', '<w:keepNext/>'], ['spacing', `<w:spacing w:before="${f.before}" w:after="${f.after}"/>`], ['outlineLvl', `<w:outlineLvl w:val="${shape.level - 1}"/>`]), rPr: props(['b', '<w:b/>'], size(f.size)) };
  }
  if (shape.kind === 'divider') return { ...NO_LOOK, pPr: props(['pBdr', '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="BFBFBF"/></w:pBdr>']) };
  const linkRPr = props(['color', '<w:color w:val="0563C1"/>']);
  const depth = shape.depth ?? 0;
  const together: [string, string] = ['contextualSpacing', '<w:contextualSpacing/>'];
  switch (shape.role) {
    case undefined:
      return { ...NO_LOOK, linkRPr };
    case 'bullet':
    case 'number':
      return { ...NO_LOOK, linkRPr, pPr: props(['numPr', `<w:numPr><w:ilvl w:val="${depth}"/><w:numId w:val="${list}"/></w:numPr>`], together) };
    case 'todo':
    case 'done':
      return { ...NO_LOOK, linkRPr, pPr: props(['ind', `<w:ind w:left="${360 * (depth + 1)}" w:hanging="360"/>`], together), box: { xml: boxXml(shape.role === 'done'), gap: ' ' } };
    case 'quote':
      return { ...NO_LOOK, linkRPr, pPr: props(['pBdr', '<w:pBdr><w:left w:val="single" w:sz="18" w:space="10" w:color="A6A6A6"/></w:pBdr>'], ['ind', '<w:ind w:left="360"/>']), rPr: props(['color', '<w:color w:val="595959"/>']) };
    case 'callout': {
      const side = (s: string) => `<w:${s} w:val="single" w:sz="4" w:space="6" w:color="C7D2FE"/>`;
      return { ...NO_LOOK, linkRPr, pPr: props(['pBdr', `<w:pBdr>${['top', 'left', 'bottom', 'right'].map(side).join('')}</w:pBdr>`], ['shd', '<w:shd w:val="clear" w:color="auto" w:fill="EEF2FF"/>'], ['ind', '<w:ind w:left="140" w:right="140"/>']) };
    }
    case 'code':
      return { ...NO_LOOK, linkRPr, pPr: props(['shd', CODE_SHADE]), rPr: props(['rFonts', '<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New" w:cs="Courier New"/>'], size(19)) };
  }
}

function boxXml(done: boolean): string {
  const font = '<w:rPr><w:rFonts w:ascii="MS Gothic" w:eastAsia="MS Gothic" w:hAnsi="MS Gothic" w:hint="eastAsia"/></w:rPr>';
  const state = (name: string, code: string) => `<w14:${name} w14:val="${code}" w14:font="MS Gothic"/>`;
  return `<w:sdt><w:sdtPr>${font}<w14:checkbox ${NS_W14}><w14:checked w14:val="${done ? 1 : 0}"/>${state('checkedState', '2612')}${state('uncheckedState', '2610')}</w14:checkbox></w:sdtPr><w:sdtContent><w:r>${font}<w:t>${done ? '☒' : '☐'}</w:t></w:r></w:sdtContent></w:sdt>`;
}

/** Vrai si Project OS aurait écrit cette mise en forme (le numéro de liste, propre à chaque fichier, ne compte pas). */
export function isOwnLook(shape: StyledShape, look: NativeLook, parts: NativeParts): boolean {
  const numId = /<w:numId w:val="(\d+)"/.exec(keyOf(look.pPr))?.[1];
  if (numId !== undefined && !parts.list(numId, shape.kind === 'text' ? (shape.depth ?? 0) : 0)?.own) return false;
  const own = ownLook(shape, numId);
  // Ni la langue ni la marque de paragraphe ne se voient à l'impression.
  const sized = shape.kind === 'text' && !own.rPr.some((p) => p.name === 'w:sz');
  // La taille d'un texte se montre avec ses passages (D-754).
  const shown = (list: readonly RunProp[]) => keyOf(list.filter((p) => p.name !== 'w:lang' && p.name !== 'w:rPr' && !(sized && (p.name === 'w:sz' || p.name === 'w:szCs'))));
  const used = (list: readonly RunProp[], wanted: readonly RunProp[]) => shown(list) === '' || shown(list) === shown(wanted);
  const valueOf = (p: RunProp) => /w:val="([^"]*)"/.exec(p.xml)?.[1] ?? '';
  // Le style de titre que la charte écrit est de Project OS (D-691).
  const ownStyle = shape.kind === 'title' || shape.kind === 'heading' ? charterStyleOf(shape.kind === 'heading' ? shape.level : undefined) : null;
  return shown(look.pPr.filter((p) => (p.name !== 'w:jc' || !isPlainJc(valueOf(p))) && (p.name !== 'w:pStyle' || valueOf(p) !== ownStyle))) === shown(own.pPr) && used(look.rPr, own.rPr) && used(look.linkRPr, own.linkRPr);
}

/** Mise en forme d'un titre dans une page à la charte : celle de Project OS y prend le style de la charte. */
export function charteredLook(shape: StyledShape, look: NativeLook, parts: NativeParts): NativeLook {
  if (!parts.chartered || (shape.kind !== 'title' && shape.kind !== 'heading') || look.pPr.some((p) => p.name === 'w:pStyle') || !isOwnLook(shape, look, parts)) return look;
  return { ...look, pPr: [{ name: 'w:pStyle', xml: `<w:pStyle w:val="${charterStyleOf(shape.kind === 'heading' ? shape.level : undefined)}"/>` }, ...look.pPr] };
}

export const formatsOf = (run: Pick<NativeRun, 'kind' | 'plus'>): NativeFormat[] => NATIVE_FORMATS.filter((f) => run.kind === f || run.plus?.includes(f));

/** Propriétés d'un run : celles du paragraphe et ses mises en forme, dans l'ordre du schéma. */
export function ordered(base: readonly RunProp[], formats: readonly NativeFormat[], complex: boolean, paint: Paint = {}): RunProp[] {
  const added = [...paintProps(paint), ...formats.flatMap((f) => [{ name: FORMAT_PROP[f], xml: f === 'u' ? '<w:u w:val="single"/>' : `<${FORMAT_PROP[f]}/>` }, ...(complex && COMPLEX_PROP[f] ? [{ name: COMPLEX_PROP[f]!, xml: `<${COMPLEX_PROP[f]}/>` }] : [])])];
  const rank = (p: RunProp) => {
    const i = RUN_ORDER.indexOf(p.name);
    return i < 0 ? RUN_ORDER.length : i;
  };
  const kept = base.filter((p) => !added.some((a) => a.name === p.name) && !(paint.fill && (p.name === 'w:highlight' || p.name === 'w:shd')));
  return added.length === 0 ? [...base] : [...kept, ...added].map((p, i) => ({ p, i })).sort((a, b) => rank(a.p) - rank(b.p) || a.i - b.i).map((x) => x.p);
}

const literal = (text: string) => [{ text, tag: null, alias: null, marker: false }];

/** Lien nouveau dans un paragraphe : la police et la taille du paragraphe, la couleur d'un lien. */
function linkLook(rPr: readonly RunProp[]): RunProp[] {
  const [color] = ownLook({ kind: 'text' }).linkRPr;
  const at = rPr.findIndex((p) => RUN_ORDER.indexOf(p.name) > RUN_ORDER.indexOf('w:color'));
  const kept = rPr.filter((p) => p.name !== 'w:color');
  const place = at < 0 ? kept.length : kept.indexOf(rPr[at]!);
  return [...kept.slice(0, place), color!, ...kept.slice(place)];
}

const linkTo = (href: string, parts: NativeParts): string => {
  const cited = citedId(href);
  return cited ? `w:anchor="${citeAnchor(cited)}"` : `${NS_R} r:id="${parts.linkId(href)}"`;
};

/** Paragraphe écrit avec sa mise en forme. `parts` : reçoit l'adresse d'un lien nouveau. */
export function styledParagraphXml(runs: readonly NativeRun[], look: NativeLook, parts: NativeParts): string {
  const piece = (r: NativeRun, base: readonly RunProp[]) => nativeSegmentsXml(literal(r.text), keyOf(ordered(base, formatsOf(r), look.complex, r)));
  const gap = look.box?.gap ? piece({ kind: 'text', text: look.box.gap }, look.rPr) : '';
  const content = runs
    .filter((r) => r.text !== '')
    .map((r) => (r.kind === 'link' && r.href !== undefined ? `<w:hyperlink ${linkTo(r.href, parts)} w:history="1">${piece(r, look.linkRPr.length ? look.linkRPr : linkLook(look.rPr))}</w:hyperlink>` : piece(r, look.rPr)))
    .join('');
  return `<w:p>${look.pPr.length ? `<w:pPr>${keyOf(look.pPr)}</w:pPr>` : ''}${look.lead}${look.box?.xml ?? ''}${gap}${content}${look.trail}</w:p>`;
}

export const PAGE_BREAK_XML = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';

/** Propriétés qui viennent avant `w:numPr` dans le schéma. */
const BEFORE_LIST = new Set(['pStyle', 'keepNext', 'keepLines', 'pageBreakBefore', 'framePr', 'widowControl'].map((n) => `w:${n}`));

/** Même mise en forme, élément de liste à une autre profondeur ; `null` si la liste du fichier n'a pas ce niveau, sous la même forme. */
export function lookAtDepth(look: NativeLook, depth: number, parts: NativeParts): NativeLook | null {
  const own = look.pPr.find((p) => p.name === 'w:numPr');
  const styleId = /w:val="([^"]*)"/.exec(look.pPr.find((p) => p.name === 'w:pStyle')?.xml ?? '')?.[1];
  const style = styleId === undefined ? null : parts.style(styleId);
  const numId = /<w:numId w:val="([^"]*)"/.exec(own?.xml ?? '')?.[1] ?? style?.numId ?? null;
  if (numId === null) return null;
  const level = Number(/<w:ilvl w:val="(\d+)"/.exec(own?.xml ?? '')?.[1] ?? style?.ilvl ?? 0);
  const here = parts.list(numId, level);
  if (!here || parts.list(numId, depth)?.kind !== here.kind) return null;
  const numPr: RunProp = { name: 'w:numPr', xml: `<w:numPr><w:ilvl w:val="${depth}"/><w:numId w:val="${numId}"/></w:numPr>` };
  // Un retrait écrit sur le paragraphe cacherait celui du nouveau niveau.
  const pPr = look.pPr.filter((p) => p.name !== 'w:ind');
  if (own) return { ...look, pPr: pPr.map((p) => (p === own ? numPr : p)) };
  const at = pPr.findIndex((p) => !BEFORE_LIST.has(p.name));
  return { ...look, pPr: at < 0 ? [...pPr, numPr] : [...pPr.slice(0, at), numPr, ...pPr.slice(at)] };
}

/** Case du fichier, cochée ou décochée : le contrôle garde son nom, son repère et ses signes. `null` : forme que l'on ne sait pas changer. */
export function toggledBox(box: NonNullable<NativeLook['box']>, done: boolean): NativeLook['box'] | null {
  const checked = /<(\w+):checked\b[^>]*\/>/;
  const opening = /<(\w+):checkbox\b[^>]*[^/]>|<(\w+):checkbox>/;
  const found = opening.exec(box.xml);
  const prefix = checked.exec(box.xml)?.[1] ?? found?.[1] ?? found?.[2];
  const cut = box.xml.indexOf('<w:sdtContent>');
  if (!prefix || cut < 0) return null;
  const state = new RegExp(`<${prefix}:${done ? 'checkedState' : 'uncheckedState'}\\b[^>]*>`).exec(box.xml)?.[0] ?? '';
  const code = parseInt(/:val="([0-9A-Fa-f]{1,5})"/.exec(state)?.[1] ?? (done ? '2612' : '2610'), 16);
  const font = /:font="([^"]*)"/.exec(state)?.[1];
  const content = box.xml.slice(cut);
  const mark = `<${prefix}:checked ${prefix}:val="${done ? 1 : 0}"/>`;
  const head = box.xml.slice(0, cut);
  // Case sans état écrit (jamais cochée) : il s'ajoute en tête du contrôle.
  const withState = (body: string) => ({ ...box, xml: (checked.test(head) ? head.replace(checked, () => mark) : head.replace(opening, (all) => all + mark)) + body });
  const sign = /<w:t(?: [^>]*)?>[^<]*<\/w:t>|<w:sym [^>]*\/>/g;
  if ((content.match(sign) ?? []).length !== 1) return null;
  // Signe dessiné par une police de symboles : la même écriture est gardée, sinon Word montrerait une lettre.
  if (font && /<w:sym /.test(content)) {
    const char = (code < 0x100 ? 0xf000 + code : code).toString(16).toUpperCase().padStart(4, '0');
    return withState(content.replace(sign, () => `<w:sym w:font="${font}" w:char="${char}"/>`));
  }
  const drawn = content.replace(sign, () => `<w:t>${String.fromCodePoint(code)}</w:t>`);
  if (font && !drawn.includes('<w:rFonts ')) {
    const fonts = `<w:rFonts w:ascii="${font}" w:eastAsia="${font}" w:hAnsi="${font}" w:cs="${font}"/>`;
    return withState(drawn.replace(/(<w:r(?: [^>]*)?>)(?:<w:rPr\/>|<w:rPr>(<w:rStyle [^>]*\/>)?((?:(?!<\/w:rPr>).)*)<\/w:rPr>)?(?=<w:t>)/, (_all, run: string, style = '', rest = '') => `${run}<w:rPr>${style}${fonts}${rest}</w:rPr>`));
  }
  const dressed = font ? drawn.replace(/<w:rFonts [^>]*>/g, (f) => f.replace(/(w:(?:ascii|eastAsia|hAnsi|cs)=)"[^"]*"/g, (_all, name: string) => `${name}"${font}"`)) : drawn;
  return withState(dressed);
}

/**
 * Taille du paragraphe retirée quand un texte déjà là a perdu la sienne : sans cela il la retrouverait. Un texte ajouté, lui, la prend.
 * `was` : les passages avant la modification.
 */
export function withResetSizes(look: NativeLook, was: readonly NativeRun[], now: readonly NativeRun[]): NativeLook {
  const [before, after] = [was, now].map((list) => list.map((r) => r.text).join('')) as [string, string];
  let start = 0;
  while (start < Math.min(before.length, after.length) && before[start] === after[start]) start++;
  let end = 0;
  while (end < Math.min(before.length, after.length) - start && before.at(-1 - end) === after.at(-1 - end)) end++;
  const reset = (linked: boolean): boolean => {
    if (!was.some((r) => (r.kind === 'link') === linked && r.size !== undefined)) return false;
    let at = 0;
    return now.some((r) => {
      const from = at;
      at += r.text.length;
      return (r.kind === 'link') === linked && r.size === undefined && r.text !== '' && (from < start || at > after.length - end);
    });
  };
  const bare = (list: readonly RunProp[]) => list.filter((p) => p.name !== 'w:sz' && p.name !== 'w:szCs');
  return { ...look, ...(reset(false) ? { rPr: bare(look.rPr) } : {}), ...(reset(true) ? { linkRPr: bare(look.linkRPr) } : {}) };
}

/** Paragraphe vidé : sa marque prend la mise en forme du texte, celui qu'on y saisira plus tard la retrouve. */
export function markedLook(look: NativeLook): NativeLook {
  if (look.rPr.length === 0) return look;
  const mark: RunProp = { name: 'w:rPr', xml: `<w:rPr>${keyOf(look.rPr)}</w:rPr>` };
  return { ...look, pPr: [...look.pPr.filter((p) => p.name !== 'w:rPr'), mark] };
}

/** Langue notée sur le texte (`w:lang`), gardée quand le paragraphe change de genre. */
export function withLanguage(source: NativeLook, lang: string | null, mark: string | null = null): NativeLook {
  // La marque de paragraphe vient en dernier dans ses propriétés (ordre du schéma).
  const look = mark ? { ...source, pPr: [...source.pPr, { name: 'w:rPr', xml: `<w:rPr>${mark}</w:rPr>` }] } : source;
  if (!lang) return look;
  const add = (list: readonly RunProp[]) => [...list.filter((p) => p.name !== 'w:lang'), { name: 'w:lang', xml: lang }];
  return { ...look, rPr: add(look.rPr), linkRPr: add(look.linkRPr) };
}

export const languageOf = (look: NativeLook): string | null => look.rPr.find((p) => p.name === 'w:lang')?.xml ?? null;
