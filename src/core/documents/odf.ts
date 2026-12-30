/**
 * Traitement des parties de texte ODF (`content.xml`, `styles.xml` d'un `.odt` ou `.ott`) — logique pure, lot FMT-1.
 *
 * Même syntaxe et mêmes règles que le DOCX (`wordml.ts`, réutilisé : emplacements `{{nom}}` et `{{liste.colonne}}`,
 * analyse des noms, synthèse des problèmes, modèle et compte rendu de rendu, étiquettes `pos:…`, marqueur de valeur
 * absente) ; seul le parcours du dialecte XML diffère : paragraphes `text:p` et `text:h`, portées de style
 * `text:span` imbriquées (LibreOffice découpe souvent un texte en portées), espaces `text:s`, tabulations et sauts de
 * ligne, lignes de tableau `table:table-row`.
 *
 * À la génération, chaque valeur est encadrée par un signet ODF (`text:bookmark-start` / `text:bookmark-end`) nommé
 * par l'étiquette `pos:…` (suffixe `~n` pour une seconde occurrence : un nom de signet est unique) : le document
 * reste relisible après modification (divergences, UC-28). Une valeur absente est écrite comme le marqueur visible,
 * surligné par un style automatique ajouté à la partie ; jamais inventée. Les paragraphes sans emplacement ne sont
 * pas touchés.
 */
import {
  cellTag,
  checkParagraphChars,
  elementNodeCount,
  elementTextSize,
  emptyListTag,
  emptyListText,
  emptyText,
  parsePlaceholder,
  parseTag,
  planRender,
  PLACEHOLDER_RE,
  RenderBudget,
  reportSections,
  scalarTag,
  type RenderPlanEngine,
  TAG_PREFIX,
  type PartInspection,
  type PlaceholderName,
  type ReadControl,
  type RenderCell,
  type RenderModel,
  type RenderReport,
} from './wordml';
import { readValue } from './missing-marker';
import { inspectSections, parseSectionMarker, SectionPass, type SectionEngine } from './sections';
import { attr, cloneNode, decodeXml, el, elements, escapeXml, rootElement, xmlLineText, type XmlDocument, type XmlElement, type XmlNode } from './xml';

/* ------------------------------------------------------------------ Parties */

const CONTENT_ROOT = 'office:document-content';
const STYLES_ROOT = 'office:document-styles';
const PARAGRAPHS = new Set(['text:p', 'text:h']);
/** Sous-arbres jamais parcourus : texte supprimé des révisions suivies, commentaires. */
const SKIPPED = new Set(['text:tracked-changes', 'office:annotation']);
/** Éléments sans contenu visible (ils ne coupent pas un emplacement). */
const TRANSPARENT = new Set(['text:bookmark', 'text:bookmark-start', 'text:bookmark-end', 'text:soft-page-break']);
/** Conteneurs dont le texte n'est pas traité par le remplacement (libellés pour le message). */
const UNSUPPORTED_CONTAINERS: Record<string, string> = {
  'text:a': 'lien hypertexte',
  'text:meta': 'métadonnée en ligne',
  'text:ruby': 'texte ruby',
  'text:note': 'note de bas de page',
  'draw:frame': 'cadre ou zone de texte',
  'text:change-start': 'révision suivie non acceptée',
  'text:change-end': 'révision suivie non acceptée',
  'text:change': 'révision suivie non acceptée',
};

/** Style automatique du surlignage d'une valeur absente. */
export const MISSING_STYLE = 'pos-valeur-absente';
const STYLE_NS = 'urn:oasis:names:tc:opendocument:xmlns:style:1.0';
const FO_NS = 'urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0';
const TEXT_NS = 'urn:oasis:names:tc:opendocument:xmlns:text:1.0';

/** Racines des zones de texte d'une partie : corps (`content.xml`) ou pages maîtresses (en-têtes, pieds de page). */
/** Racine d'un document ODF à plat (`.fodt`, `.fods`, `.fodp`, mission 3 de L) : corps et pages maîtresses réunis. */
export const FLAT_ROOT = 'office:document';

function textRoots(doc: XmlDocument): XmlElement[] {
  const root = rootElement(doc);
  if (root.name === CONTENT_ROOT) return elements(root, 'office:body');
  if (root.name === STYLES_ROOT) return elements(root, 'office:master-styles');
  // Document à plat : le corps, puis les pages maîtresses (même ordre que `content.xml` puis `styles.xml`).
  if (root.name === FLAT_ROOT) return [...elements(root, 'office:body'), ...elements(root, 'office:master-styles')];
  return [];
}

/**
 * Vues en lecture seule d'un document à plat, découpé comme un paquet : « contenu » (tout sauf les pages maîtresses) et
 * « styles » (tout sauf le corps). Les éléments sont partagés, jamais copiés : à n'employer que pour lire (aperçu, aide
 * à la relecture), le rendu travaillant sur le document entier.
 */
export function flatViews(doc: XmlDocument): { content: XmlDocument; styles: XmlDocument } {
  const root = rootElement(doc);
  const view = (name: string, without: string): XmlDocument => ({
    nodes: [{ ...root, name, children: root.children.filter((c) => !(c.type === 'element' && c.name === without)) }],
  });
  return { content: view(CONTENT_ROOT, 'office:master-styles'), styles: view(STYLES_ROOT, 'office:body') };
}

/**
 * Images incorporées d'un document à plat (`draw:image` portant `office:binary-data`, base64) : nom lisible et taille
 * approximative en octets, pour l'aide à la relecture (un paquet les range sous `Pictures/`).
 */
export function odfEmbeddedImages(doc: XmlDocument): { name: string; bytes: number }[] {
  const out: { name: string; bytes: number }[] = [];
  const stack: XmlElement[] = [rootElement(doc)];
  while (stack.length) {
    const e = stack.pop()!;
    for (const c of elements(e)) {
      if (c.name === 'draw:image') {
        const data = elements(c, 'office:binary-data')[0];
        if (data) {
          const b64 = data.children.map((t) => (t.type === 'text' ? t.raw : '')).join('').replace(/\s+/g, '');
          const frame = attr(e, 'draw:name');
          out.push({ name: frame ? `${frame} (incorporée)` : `image ${out.length + 1} (incorporée)`, bytes: Math.floor((b64.length * 3) / 4) });
        }
      }
      stack.push(c);
    }
  }
  return out;
}

/* ------------------------------------------------------------------ Découpage d'un paragraphe */

type Atom = { t: 'c'; ch: string; chain: XmlElement[] } | { t: 'n'; node: XmlNode; chain: XmlElement[]; transparent: boolean };

function atomsOf(p: XmlElement): Atom[] {
  checkParagraphChars(p);
  const atoms: Atom[] = [];
  const visit = (e: XmlElement, chain: XmlElement[]) => {
    for (const c of e.children) {
      if (c.type === 'text') {
        for (const ch of decodeXml(c.raw)) atoms.push({ t: 'c', ch, chain });
      } else if (c.type === 'element' && c.name === 'text:span') {
        visit(c, [...chain, c]);
      } else {
        atoms.push({ t: 'n', node: c, chain, transparent: c.type === 'raw' || TRANSPARENT.has(c.name) });
      }
    }
  };
  visit(p, []);
  return atoms;
}

interface Match {
  inner: string;
  name: PlaceholderName | null;
  from: number;
  to: number;
}

function matchesOf(atoms: Atom[]): Match[] {
  let str = '';
  const posToAtom: number[] = [];
  atoms.forEach((a, i) => {
    if (a.t === 'c') {
      str += a.ch;
      posToAtom.push(i);
    } else if (!a.transparent) {
      str += '\u0000';
      posToAtom.push(i);
    }
  });
  if (!str.includes('{{')) return [];
  return [...str.matchAll(PLACEHOLDER_RE)].map((m) => ({ inner: m[1]!, name: parsePlaceholder(m[1]!), from: posToAtom[m.index]!, to: posToAtom[m.index + m[0].length - 1]! }));
}

/** Nœuds ODF d'un texte : espaces répétés en `text:s`, tabulations, sauts de ligne. */
export function odfTextNodes(value: string): XmlNode[] {
  const text = xmlLineText(value);
  const out: XmlNode[] = [];
  let buf = '';
  const flush = () => {
    if (buf) out.push({ type: 'text', raw: escapeXml(buf) });
    buf = '';
  };
  let spaces = 0;
  const flushSpaces = () => {
    if (spaces === 0) return;
    flush();
    out.push(spaces === 1 ? el('text:s') : el('text:s', { 'text:c': String(spaces) }));
    spaces = 0;
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    const prev = i === 0 ? '\n' : text[i - 1]!;
    if (ch === ' ' && (prev === ' ' || prev === '\n' || prev === '\t')) {
      spaces++;
      continue;
    }
    flushSpaces();
    if (ch === '\t') {
      flush();
      out.push(el('text:tab'));
    } else if (ch === '\n') {
      flush();
      out.push(el('text:line-break'));
    } else buf += ch;
  }
  flushSpaces();
  flush();
  return out;
}

/** Reconstruction d'un paragraphe à partir d'atomes, portées de style rouvertes à l'identique. */
class ParagraphBuilder {
  readonly out: XmlNode[] = [];
  private stack: { src: XmlElement; el: XmlElement }[] = [];

  private container(chain: XmlElement[]): XmlNode[] {
    let k = 0;
    while (k < this.stack.length && k < chain.length && this.stack[k]!.src === chain[k]) k++;
    this.stack.length = k;
    for (let j = k; j < chain.length; j++) {
      const src = chain[j]!;
      const clone: XmlElement = { type: 'element', name: src.name, attrs: src.attrs.map((a) => ({ ...a })), children: [] };
      (this.stack.length ? this.stack[this.stack.length - 1]!.el.children : this.out).push(clone);
      this.stack.push({ src, el: clone });
    }
    return this.stack.length ? this.stack[this.stack.length - 1]!.el.children : this.out;
  }

  char(ch: string, chain: XmlElement[]): void {
    const c = this.container(chain);
    const last = c[c.length - 1];
    if (last && last.type === 'text' && (last as { fresh?: boolean }).fresh) last.raw += escapeXml(ch);
    else c.push({ type: 'text', raw: escapeXml(ch), fresh: true } as XmlNode);
  }

  nodes(nodes: XmlNode[], chain: XmlElement[]): void {
    this.container(chain).push(...nodes);
  }
}

/** Retire la marque interne des nœuds de texte construits (sérialisation inchangée). */
function unmark(nodes: XmlNode[]): void {
  for (const n of nodes) {
    if (n.type === 'text') delete (n as { fresh?: boolean }).fresh;
    else if (n.type === 'element') unmark(n.children);
  }
}

function rewriteParagraph(p: XmlElement, replace: (m: Match) => XmlNode[] | null): void {
  const atoms = atomsOf(p);
  const matches = matchesOf(atoms);
  if (matches.length === 0) return;
  const b = new ParagraphBuilder();
  const emit = (a: Atom) => (a.t === 'c' ? b.char(a.ch, a.chain) : b.nodes([a.node], a.chain));
  let mi = 0;
  for (let i = 0; i < atoms.length; i++) {
    const m = matches[mi];
    if (m && i === m.from) {
      const replacement = replace(m);
      if (replacement === null) {
        for (let k = m.from; k <= m.to; k++) emit(atoms[k]!);
      } else {
        const chain = atoms[m.from]!.chain;
        const deferred = atoms.slice(m.from, m.to + 1).filter((x): x is Extract<Atom, { t: 'n' }> => x.t === 'n');
        b.nodes([...replacement, ...deferred.map((x) => x.node)], chain);
      }
      i = m.to;
      mi++;
      continue;
    }
    emit(atoms[i]!);
  }
  unmark(b.out);
  p.children = b.out;
}

/* ------------------------------------------------------------------ Texte des paragraphes */

/**
 * Espaces d'un `text:s` : `text:c` borné (relance 2 de la mission 2, M2R1-L-1 : un nombre fabriqué ne doit pas
 * épuiser la mémoire) ; texte d'un paragraphe borné pour la même raison.
 */
export const MAX_TEXT_SPACES = 1_000;
export const MAX_PARAGRAPH_CHARS = 1_000_000;
const spacesOf = (c: XmlElement) => ' '.repeat(Math.min(MAX_TEXT_SPACES, Math.max(1, Number(attr(c, 'text:c') ?? '1') || 1)));

/** Texte d'un paragraphe (portées, champs, liens compris ; paragraphes imbriqués et commentaires exclus). */
function paragraphText(p: XmlElement, skipPos = false): string {
  let s = '';
  const open = new Set<string>();
  const visit = (e: XmlElement) => {
    for (const c of e.children) {
      if (s.length > MAX_PARAGRAPH_CHARS) return;
      if (c.type === 'text') {
        if (!(skipPos && open.size)) s += decodeXml(c.raw).replace(/[ \t\r\n]+/g, ' ');
      } else if (c.type === 'element') {
        if (PARAGRAPHS.has(c.name) || SKIPPED.has(c.name)) continue;
        if (c.name === 'text:bookmark-start' && attr(c, 'text:name')?.startsWith(TAG_PREFIX)) open.add(attr(c, 'text:name')!);
        else if (c.name === 'text:bookmark-end') open.delete(attr(c, 'text:name') ?? '');
        else if (c.name === 'text:s') s += skipPos && open.size ? '' : spacesOf(c);
        else if (c.name === 'text:tab') s += '\t';
        else if (c.name === 'text:line-break') s += '\n';
        else visit(c);
      }
    }
  };
  visit(p);
  return s;
}

/**
 * Paragraphes d'un conteneur dans l'ordre du document ; `nested` : descend aussi dans les paragraphes (cadres,
 * notes). Les sous-arbres ignorés (révisions supprimées, commentaires) ne sont jamais parcourus.
 */
function paragraphsOf(container: XmlElement, nested: boolean, skip: ReadonlySet<string> = SKIPPED): XmlElement[] {
  const out: XmlElement[] = [];
  const visit = (e: XmlElement) => {
    for (const c of elements(e)) {
      if (skip.has(c.name)) continue;
      if (PARAGRAPHS.has(c.name)) {
        out.push(c);
        if (nested) visit(c);
      } else visit(c);
    }
  };
  visit(container);
  return out;
}

/** Paragraphes de premier niveau du corps ou des en-têtes et pieds de page (hors cadres et notes). */
function mainParagraphs(doc: XmlDocument): XmlElement[] {
  return textRoots(doc).flatMap((r) => paragraphsOf(r, false));
}

/** Texte de chaque paragraphe de la partie (aperçu, recherche). */
export function odfParagraphTexts(doc: XmlDocument): string[] {
  return mainParagraphs(doc).map((p) => paragraphText(p));
}

/** Texte brut d'une partie (un paragraphe par ligne), pour la recherche plein texte. */
export function odfExtractText(doc: XmlDocument): string {
  return odfParagraphTexts(doc)
    .filter((t) => t.trim() !== '')
    .join('\n');
}

/** Paragraphes des zones de texte (cadres `draw:text-box`) et des notes, absents du texte principal (EC-33). */
export function odfNestedTexts(doc: XmlDocument): { textBoxes: string[]; notes: string[] } {
  const textBoxes: string[] = [];
  const notes: string[] = [];
  const visit = (e: XmlElement) => {
    for (const c of elements(e)) {
      if (SKIPPED.has(c.name)) continue;
      if (c.name === 'draw:text-box') textBoxes.push(...paragraphsOf(c, false).map((p) => paragraphText(p)));
      else if (c.name === 'text:note-body') notes.push(...paragraphsOf(c, false).map((p) => paragraphText(p)));
      visit(c);
    }
  };
  for (const r of textRoots(doc)) visit(r);
  return { textBoxes, notes };
}

/** Texte des commentaires (`office:annotation`) d'une partie (EC-33). */
export function odfCommentTexts(doc: XmlDocument): string[] {
  const out: string[] = [];
  const visit = (e: XmlElement) => {
    for (const c of elements(e)) {
      if (c.name === 'office:annotation') out.push(...paragraphsOf(c, false, new Set(['text:tracked-changes'])).map((p) => paragraphText(p)));
      else visit(c);
    }
  };
  for (const r of textRoots(doc)) visit(r);
  return out;
}

/* ------------------------------------------------------------------ Inspection */

function placeholdersIn(text: string): string[] {
  return [...text.matchAll(PLACEHOLDER_RE)].map((m) => m[0]);
}

function unsupportedReason(p: XmlElement): string {
  const where = new Set<string>();
  const visit = (e: XmlElement) => {
    for (const c of elements(e)) {
      if (PARAGRAPHS.has(c.name)) continue;
      const label = UNSUPPORTED_CONTAINERS[c.name];
      if (label && (placeholdersIn(paragraphText(el('text:p', {}, [c]))).length || c.name.startsWith('text:change'))) where.add(label);
      visit(c);
    }
  };
  visit(p);
  return where.size ? [...where].join(', ') : 'coupé par une tabulation, un saut de ligne, un espace répété, un champ ou un cadre';
}

const ROW = 'table:table-row';

function rowListSlots(tr: XmlElement): string[] {
  const slots: string[] = [];
  for (const p of paragraphsOf(tr, true)) {
    for (const m of matchesOf(atomsOf(p))) if (m.name?.column && !slots.includes(m.name.slot)) slots.push(m.name.slot);
  }
  return slots;
}

const RANGE_STARTS: Record<string, string> = {
  'text:bookmark-start': 'text:bookmark-end',
  'text:reference-mark-start': 'text:reference-mark-end',
  'text:change-start': 'text:change-end',
  'text:toc-mark-start': 'text:toc-mark-end',
  'office:annotation': 'office:annotation-end',
};
const RANGE_IDS = ['text:name', 'text:change-id', 'text:id', 'office:name'];
const ROW_HOLDERS = new Set(['table:table', 'table:table-rows', 'table:table-header-rows', 'table:table-row-group']);
const ODF_LAST_PARAGRAPH = new Set(['table:table-cell', 'draw:text-box', 'text:note-body', 'office:text']);

/** Styles de paragraphe de la partie qui changent de page maîtresse, et ceux qui portent un saut de page. */
function pageStyles(doc: XmlDocument): { masters: ReadonlySet<string>; breaks: ReadonlySet<string> } {
  const masters = new Set<string>();
  const breaks = new Set<string>();
  const root = rootElement(doc);
  for (const group of [...elements(root, 'office:automatic-styles'), ...elements(root, 'office:styles')]) {
    for (const s of elements(group, 'style:style')) {
      const name = attr(s, 'style:name');
      if (!name || attr(s, 'style:family') !== 'paragraph') continue;
      if (attr(s, 'style:master-page-name')) masters.add(name);
      else if (elements(s, 'style:paragraph-properties').some((x) => ['fo:break-before', 'fo:break-after'].some((a) => !['', 'auto'].includes(attr(x, a) ?? '')))) breaks.add(name);
    }
  }
  return { masters, breaks };
}

/** Parties sous condition d'un texte ODF (D-599) ; classeurs et présentations n'en ont pas. */
function odfSections(doc: XmlDocument): SectionEngine {
  const { masters, breaks } = pageStyles(doc);
  const styled = (p: XmlElement, names: ReadonlySet<string>) => names.has(attr(p, 'text:style-name') ?? '');
  return {
    ...ODF_SECTIONS,
    hasObjects: (p) => ODF_SECTIONS.hasObjects(p) || styled(p, breaks),
    // La mise en page des pages suivantes tient au style d'un paragraphe retiré : un paragraphe vide la garde.
    remains: (removed) => removed.flatMap((n) => (n.type === 'element' && PARAGRAPHS.has(n.name) && styled(n, masters) ? [el('text:p', { 'text:style-name': decodeXml(n.attrs.find((a) => a.name === 'text:style-name')!.raw) })] : [])),
  };
}

const ODF_SECTIONS: SectionEngine = {
  isParagraph: (e) => PARAGRAPHS.has(e.name),
  isRow: (e) => e.name === ROW,
  holdsRows: (e) => ROW_HOLDERS.has(e.name),
  isTable: (e) => e.name === 'table:table',
  wraps: () => false,
  // Une note ODF est écrite dans son paragraphe : elle part avec lui.
  notes: () => [],
  skipped: (e) => SKIPPED.has(e.name),
  text: (p) => paragraphText(p),
  hasObjects: (p) => {
    const seen = (e: XmlElement): boolean => elements(e).some((c) => c.name.startsWith('draw:') || c.name === 'text:note' || seen(c));
    return seen(p);
  },
  needsParagraph: (e) => ODF_LAST_PARAGRAPH.has(e.name),
  tablesMerge: false,
  emptyParagraph: () => el('text:p'),
  remains: () => [],
  inseparable: (nodes) => {
    const open = new Map<string, number>();
    const visit = (n: XmlNode) => {
      if (n.type !== 'element') return;
      const start = RANGE_STARTS[n.name];
      const id = RANGE_IDS.map((a) => attr(n, a)).find((x) => x !== undefined) ?? '';
      // Une annotation sans nom ne porte pas sur un passage.
      if (start && !(n.name === 'office:annotation' && id === '')) open.set(`${start} ${id}`, (open.get(`${start} ${id}`) ?? 0) + 1);
      else if (Object.values(RANGE_STARTS).includes(n.name)) open.set(`${n.name} ${id}`, (open.get(`${n.name} ${id}`) ?? 0) - 1);
      n.children.forEach(visit);
    };
    nodes.forEach(visit);
    return [...open.values()].every((x) => x === 0) ? null : 'un signet, un commentaire ou une révision suivie';
  },
  names: (p) => matchesOf(atomsOf(p)).flatMap((m) => (m.name ? [m.name] : [])),
};

/** Recense les emplacements d'une partie ODF (lecture seule), dans la même synthèse que le DOCX ; `text` : document texte, avec conditions. */
export function inspectOdfPart(doc: XmlDocument, into?: PartInspection, text = false): PartInspection {
  const acc: PartInspection = into ?? { slots: new Map(), malformed: [] };
  const markers = new Set<XmlNode>();
  for (const r of text ? textRoots(doc) : []) {
    const found = inspectSections(r, odfSections(doc));
    acc.tests = [...(acc.tests ?? []), ...found.tests];
    acc.sections = [...(acc.sections ?? []), ...found.problems];
    for (const m of found.markers) markers.add(m);
  }
  const entry = (slot: string) => {
    let e = acc.slots.get(slot);
    if (!e) {
      e = { scalar: 0, list: 0, columns: new Set(), outsideRow: 0, rowsWithOtherList: 0 };
      acc.slots.set(slot, e);
    }
    return e;
  };
  const visit = (container: XmlElement, rowSlot: string | null) => {
    for (const c of elements(container)) {
      if (SKIPPED.has(c.name) || markers.has(c)) continue;
      if (c.name === ROW) {
        const slots = rowListSlots(c);
        visit(c, slots[0] ?? null);
        for (const other of slots.slice(1)) entry(other).rowsWithOtherList++;
      } else if (PARAGRAPHS.has(c.name)) {
        const direct = matchesOf(atomsOf(c));
        const all = placeholdersIn(paragraphText(c));
        if (all.length > direct.length) {
          const reachable = direct.map((m) => `{{${m.inner}}}`);
          const missed = all.filter((x) => {
            const i = reachable.indexOf(x);
            if (i >= 0) reachable.splice(i, 1);
            return i < 0;
          });
          (acc.unsupported ??= []).push(`${missed.join(', ')} (${unsupportedReason(c)})`);
        }
        for (const m of direct) {
          if (!m.name) {
            if (text && parseSectionMarker(m.inner)) continue;
            if (!acc.malformed.includes(m.inner)) acc.malformed.push(m.inner);
            continue;
          }
          const e = entry(m.name.slot);
          if (m.name.column) {
            e.list++;
            e.columns.add(m.name.column);
            if (rowSlot === null) e.outsideRow++;
          } else e.scalar++;
        }
        visit(c, rowSlot);
      } else if (c.name === 'table:table') {
        visit(c, null);
      } else {
        visit(c, rowSlot);
      }
    }
  };
  for (const r of textRoots(doc)) visit(r, null);
  return acc;
}

/* ------------------------------------------------------------------ Rendu */

/** Plan du rendu ODF : une valeur insérée compte au moins 5 nœuds (signets de début et de fin, texte). */
const ODF_PLAN: RenderPlanEngine = {
  rowListSlots: (e) => (e.name === ROW ? rowListSlots(e) : null),
  rowParagraphs: (tr) => paragraphsOf(tr, true),
  isParagraph: (e) => PARAGRAPHS.has(e.name),
  intoParagraphs: true,
  skipped: (e) => SKIPPED.has(e.name),
  names: (p) => matchesOf(atomsOf(p)).flatMap((m) => (m.name ? [m.name] : [])),
  valueNodes: 5,
};

export class OdfRenderer {
  readonly report: RenderReport = { filled: [], missing: [], unbound: [], leftover: [] };
  /** Noms de signets déjà posés (tout le paquet : un nom de signet est unique). */
  private readonly names = new Set<string>();
  private missingInPart = false;
  private readonly sections: SectionPass;
  private readonly plan: RenderBudget;

  constructor(
    private readonly model: RenderModel,
    private readonly budget = new RenderBudget(),
    /**
     * Signets `pos:…` autour des valeurs (relecture des divergences). Faux pour les présentations (mission 4 de L,
     * vérification avec LibreOffice) : LibreOffice Impress 24.2 refuse d'ouvrir une présentation dont un paragraphe porte
     * un signet (« source file could not be loaded »).
     */
    private readonly bookmarks = true,
    /** Document texte : ses parties sous condition sont appliquées (D-599). */
    private readonly text = false,
  ) {
    this.sections = new SectionPass(model, ODF_SECTIONS);
    this.plan = new RenderBudget(budget.maxChars, budget.maxNodes);
  }

  /** Valeur encadrée par un signet `pos:…`, ou seule (présentations). */
  private marked(tag: string, nodes: XmlNode[]): XmlNode[] {
    if (!this.bookmarks) return nodes;
    const name = this.bookmarkName(tag);
    return [el('text:bookmark-start', { 'text:name': name }), ...nodes, el('text:bookmark-end', { 'text:name': name })];
  }

  /** Dans un en-tête ou un pied de page, répété sur chaque page. */
  private running = false;

  private bookmarkName(tag: string): string {
    let name = tag;
    for (let n = 2; this.names.has(name); n++) name = `${tag}~${n}`;
    this.names.add(name);
    return name;
  }

  private value(tag: string, cell: RenderCell, where: { slot: string; rowKey: string | null; column: string | null }): XmlNode[] {
    const absent = cell.text === null;
    const how = cell.empty ?? 'mark';
    if (absent) {
      this.report.missing.push({ ...where, label: cell.label });
      if (how === 'mark') this.missingInPart = true;
    } else if (!this.report.filled.includes(where.slot)) this.report.filled.push(where.slot);
    const value = absent ? emptyText(cell.label, how) : cell.text!;
    const text = odfTextNodes(value);
    const out = this.marked(tag, absent && how === 'mark' ? [el('text:span', { 'text:style-name': MISSING_STYLE }, text)] : text);
    this.budget.spend(value.length, out.reduce((n, x) => n + (x.type === 'element' ? elementNodeCount(x) : 1), 0));
    return out;
  }

  private scalarReplacement(m: Match): XmlNode[] | null {
    if (!m.name) return null;
    if (m.name.column) {
      const list = this.model.lists[m.name.slot];
      const label = list ? `${list.label} — ${m.name.column}` : `${m.name.slot}.${m.name.column}`;
      return this.value(`${TAG_PREFIX}${m.name.slot}.${m.name.column}`, { text: null, label }, { slot: m.name.slot, rowKey: null, column: m.name.column });
    }
    const cell = this.model.scalars[m.name.slot];
    if (!cell) {
      if (!this.report.unbound.includes(m.name.slot)) this.report.unbound.push(m.name.slot);
      return this.value(scalarTag(m.name.slot), { text: null, label: m.name.slot }, { slot: m.name.slot, rowKey: null, column: null });
    }
    return this.value(scalarTag(m.name.slot), this.running ? { empty: 'blank', ...cell } : cell, { slot: m.name.slot, rowKey: null, column: null });
  }

  private renderRow(tr: XmlElement, slot: string): XmlElement[] {
    const list = this.model.lists[slot];
    const fill = (clone: XmlElement, cellOf: (column: string) => XmlNode[] | null) => {
      for (const p of paragraphsOf(clone, true)) rewriteParagraph(p, (m) => (m.name?.slot === slot && m.name.column ? cellOf(m.name.column) : this.scalarReplacement(m)));
      return clone;
    };
    if (!list) {
      if (!this.report.unbound.includes(slot)) this.report.unbound.push(slot);
      return [fill(cloneNode(tr), (column) => this.value(cellTag(slot, '?', column), { text: null, label: `${slot}.${column}` }, { slot, rowKey: null, column }))];
    }
    if (list.rows.length === 0) {
      let first = true;
      const clone = fill(cloneNode(tr), () => {
        if (!first) return [];
        first = false;
        return this.marked(emptyListTag(slot), odfTextNodes(emptyListText(list)));
      });
      if (!this.report.filled.includes(slot)) this.report.filled.push(slot);
      return [clone];
    }
    const rowSize = elementTextSize(tr);
    const rowNodes = elementNodeCount(tr);
    return list.rows.map((row) => {
      this.budget.spend(rowSize, rowNodes);
      return fill(cloneNode(tr), (column) => this.value(cellTag(slot, row.key, column), row.cells[column] ?? { text: null, label: `${list.label} — ${column}` }, { slot, rowKey: row.key, column }));
    });
  }

  private renderContainer(container: XmlElement): void {
    const around = this.running;
    this.running ||= /^style:(?:header|footer)/.test(container.name);
    const out: XmlNode[] = [];
    for (const c of container.children) {
      if (c.type === 'element' && SKIPPED.has(c.name)) {
        out.push(c);
        continue;
      }
      if (c.type === 'element' && c.name === ROW) {
        const slots = rowListSlots(c);
        if (slots.length > 0) {
          out.push(...this.renderRow(c, slots[0]!));
          continue;
        }
      }
      if (c.type === 'element' && PARAGRAPHS.has(c.name)) {
        rewriteParagraph(c, (m) => this.scalarReplacement(m));
        this.renderContainer(c);
      } else if (c.type === 'element') {
        this.renderContainer(c);
      }
      out.push(c);
    }
    container.children = out;
    this.running = around;
  }

  /** Remplit une partie de texte ODF (modifiée en place). */
  renderPart(doc: XmlDocument): void {
    this.missingInPart = false;
    if (this.text) {
      this.sections.engine = odfSections(doc);
      for (const r of textRoots(doc)) this.sections.apply(r);
    }
    const plan: RenderPlanEngine = { ...ODF_PLAN, names: (p) => this.sections.note(ODF_PLAN.names(p)) };
    for (const r of textRoots(doc)) planRender(r, this.model, plan, this.plan);
    if (this.text) reportSections(this.report, this.sections);
    for (const r of textRoots(doc)) this.renderContainer(r);
    if (this.missingInPart) addMissingStyle(doc);
    for (const r of textRoots(doc)) {
      for (const p of paragraphsOf(r, true)) for (const x of placeholdersIn(paragraphText(p, true))) if (!this.report.leftover.includes(x)) this.report.leftover.push(x);
    }
  }
}

/** Ajoute (une fois) le style automatique de surlignage d'une valeur absente, et les espaces de noms nécessaires. */
function addMissingStyle(doc: XmlDocument): void {
  const root = rootElement(doc);
  for (const [prefix, ns] of [['style', STYLE_NS], ['fo', FO_NS], ['text', TEXT_NS]] as const) {
    if (!root.attrs.some((a) => a.name === `xmlns:${prefix}`)) root.attrs.push({ name: `xmlns:${prefix}`, raw: ns });
  }
  let auto = elements(root, 'office:automatic-styles')[0];
  if (!auto) {
    auto = el('office:automatic-styles');
    // Ordre du schéma : après les déclarations de polices et les styles communs, avant le corps ou les pages maîtresses.
    const at = root.children.findIndex((c) => c.type === 'element' && (c.name === 'office:body' || c.name === 'office:master-styles'));
    if (at < 0) root.children.push(auto);
    else root.children.splice(at, 0, auto);
  }
  if (elements(auto, 'style:style').some((s) => attr(s, 'style:name') === MISSING_STYLE)) return;
  auto.children.push(el('style:style', { 'style:name': MISSING_STYLE, 'style:family': 'text' }, [el('style:text-properties', { 'fo:background-color': '#ffff00' })]));
}

/* ------------------------------------------------------------------ Relecture */

/** Nom de signet → étiquette `pos:…` (suffixe d'unicité `~n` retiré) ; `null` si ce n'est pas un signet généré. */
export function tagOfBookmark(name: string): string | null {
  if (!name.startsWith(TAG_PREFIX)) return null;
  return name.replace(/~\d+$/, '');
}

/** Valeurs encadrées par les signets `pos:…` d'une partie, dans l'ordre du document. */
export function readOdfControls(doc: XmlDocument): ReadControl[] {
  const out: { index: number; control: ReadControl }[] = [];
  const open = new Map<string, { tag: string; text: string; index: number }>();
  let starts = 0;
  // Texte relu borné par valeur et au total (signets sans fin compris : M2R1-L-1).
  let total = 0;
  const append = (s: string) => {
    for (const o of open.values()) {
      if (o.text.length > MAX_PARAGRAPH_CHARS || total > 10 * MAX_PARAGRAPH_CHARS) return;
      o.text += s;
      total += s.length;
    }
  };
  const close = (name: string) => {
    const o = open.get(name);
    if (!o) return;
    open.delete(name);
    const parsed = parseTag(o.tag);
    if (!parsed) return;
    // Fins de ligne finales retirées par une boucle (sans motif à retour arrière : M2R2-L-2).
    let end = o.text.length;
    while (end > 0 && o.text[end - 1] === '\n') end--;
    const raw = o.text.slice(0, end);
    out.push({ index: o.index, control: { tag: o.tag, parsed, raw, text: readValue(raw) } });
  };
  const visit = (e: XmlElement) => {
    for (const c of e.children) {
      if (c.type === 'text') {
        if (open.size) append(decodeXml(c.raw).replace(/[ \t\r\n]+/g, ' '));
        continue;
      }
      if (c.type !== 'element' || SKIPPED.has(c.name)) continue;
      if (c.name === 'text:bookmark-start') {
        const name = attr(c, 'text:name') ?? '';
        const tag = tagOfBookmark(name);
        if (tag) open.set(name, { tag, text: '', index: starts++ });
      } else if (c.name === 'text:bookmark-end') close(attr(c, 'text:name') ?? '');
      else if (c.name === 'text:bookmark') {
        // Une valeur vide : LibreOffice réunit ses deux signets en un seul.
        const parsed = parseTag(tagOfBookmark(attr(c, 'text:name') ?? '') ?? '');
        if (parsed) out.push({ index: starts++, control: { tag: tagOfBookmark(attr(c, 'text:name') ?? '')!, parsed, raw: '', text: readValue('') } });
      }
      else if (c.name === 'text:s') append(spacesOf(c));
      else if (c.name === 'text:tab') append('\t');
      else if (c.name === 'text:line-break') append('\n');
      else {
        visit(c);
        if (PARAGRAPHS.has(c.name)) append('\n');
      }
    }
  };
  for (const r of textRoots(doc)) visit(r);
  // Signet sans fin (supprimée dans un éditeur) : valeur lue jusqu'à la fin de la partie.
  for (const name of [...open.keys()]) close(name);
  return out.sort((a, b) => a.index - b.index).map((x) => x.control);
}

/* ------------------------------------------------------------------ Classeurs et présentations ODF (mission 2) */

/** Texte d'une cellule ou d'un cadre : ses paragraphes (de premier niveau), séparés par une fin de ligne. */
export function odfBlockText(container: XmlElement): string {
  const parts: string[] = [];
  let length = 0;
  for (const p of paragraphsOf(container, false)) {
    // Texte borné (M2R1-L-1) : au-delà, la suite n'est pas lue (le lecteur des classeurs refuse la cellule).
    if (length > MAX_PARAGRAPH_CHARS) break;
    const t = paragraphText(p);
    parts.push(t);
    length += t.length + 1;
  }
  return parts.join('\n');
}

/**
 * Texte de chaque diapositive d'une présentation ODF (`draw:page`), dans l'ordre : nom de la page et paragraphes
 * (cadres, formes, tableaux, notes de l'orateur comprises).
 */
export function odfSlides(doc: XmlDocument): { name: string; paragraphs: string[] }[] {
  const out: { name: string; paragraphs: string[] }[] = [];
  const visit = (e: XmlElement) => {
    for (const c of elements(e)) {
      if (c.name === 'draw:page') out.push({ name: attr(c, 'draw:name') ?? `Diapositive ${out.length + 1}`, paragraphs: paragraphsOf(c, false).map((p) => paragraphText(p)) });
      else visit(c);
    }
  };
  for (const r of textRoots(doc)) visit(r);
  return out;
}

/* ------------------------------------------------------------------ Budget de texte d'une partie (relance 3, M2R2-L-3) */

/**
 * Nombre maximal de caractères de texte d'une partie ODF (`content.xml`, `styles.xml`…), espaces `text:s` développés
 * compris : toutes les fonctions de texte (paragraphes, diapositives, textes imbriqués, commentaires, lignes de
 * classeur) lisent au plus ce texte, borné une fois pour la partie avant tout traitement.
 */
export const MAX_PART_TEXT_CHARS = 20_000_000;

/**
 * Estimation rapide sur le XML brut, avant analyse : somme des répétitions `…:c="n"` (bornées comme `text:s`). Un
 * nombre d'espaces fabriqué est refusé sans analyser la partie (parcours linéaire par `indexOf`).
 */
export function odfSpacesEstimate(raw: string): number {
  let total = 0;
  const ws = (k: number) => raw[k] === ' ' || raw[k] === '\t' || raw[k] === '\n' || raw[k] === '\r';
  for (let i = raw.indexOf(':c'); i >= 0; i = raw.indexOf(':c', i + 2)) {
    // `…:c`, espaces éventuels, `=`, espaces éventuels, guillemet facultatif, chiffres (M2R3-L-6 : `c = "1000"`).
    let j = i + 2;
    while (ws(j)) j++;
    if (raw[j] !== '=') continue;
    j++;
    while (ws(j)) j++;
    const quote = raw[j] === '"' || raw[j] === "'" ? raw[j] : '';
    if (quote) j++;
    let n = 0;
    let digits = 0;
    while (j < raw.length && raw.charCodeAt(j) >= 48 && raw.charCodeAt(j) <= 57 && n <= MAX_TEXT_SPACES) {
      n = n * 10 + (raw.charCodeAt(j++) - 48);
      digits++;
    }
    // Estimation prudente (M2R4-L-2 e) : une valeur qui n'est pas un nombre simple (référence de caractère `&#49;000`,
    // espaces, signe) compte pour le maximum.
    const plain = digits > 0 && (n > MAX_TEXT_SPACES || (quote ? raw[j] === quote : !/[&#]/.test(raw[j] ?? '')));
    total += plain ? Math.min(MAX_TEXT_SPACES, Math.max(1, n)) : MAX_TEXT_SPACES;
  }
  return total;
}

/** Caractères de texte d'une partie analysée (nœuds de texte, espaces `text:s` bornés, tabulations, sauts de ligne). */
export function odfTextSize(root: XmlElement): number {
  let total = 0;
  const stack: XmlElement[] = [root];
  while (stack.length) {
    const e = stack.pop()!;
    for (const c of e.children) {
      if (c.type === 'text') total += c.raw.length;
      else if (c.type === 'element') {
        if (c.name === 'text:s') total += Math.min(MAX_TEXT_SPACES, Math.max(1, Number(attr(c, 'text:c') ?? '1') || 1));
        else if (c.name === 'text:tab' || c.name === 'text:line-break') total += 1;
        else stack.push(c);
      }
    }
  }
  return total;
}
