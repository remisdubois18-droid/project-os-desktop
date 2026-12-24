/**
 * Lecture d'un texte OpenDocument (D-609) : `content.xml` et `styles.xml` changés en l'arbre commun de `page-tree.ts`. Les parties
 * arrivent déjà contrôlées et analysées (taille, nœuds, profondeur) par la couche des paquets. Logique pure.
 */
import { PosError } from '../contracts/errors';
import type { Loss, Lost } from './page-import';
import { looksOf, type Look, type PageElement, type PageNode } from './page-tree';
import { attr, decodeXml, elements, firstElement, type XmlElement } from './xml';

const REPEAT_MAX = 100;
/** Espaces d'un seul `text:s` : au-delà, le paragraphe est refusé de toute façon. */
const SPACES_MAX = 1000;
/**
 * Taille de l'arbre rendu, répétitions comprises : un signe compte pour un, un élément pour dix. Une page pleine en est très loin ;
 * un petit fichier fabriqué, dont des cellules répétées en contiennent d'autres, la dépasse et est refusé.
 */
const WEIGHT_MAX = 5_000_000;
const ELEMENT_WEIGHT = 10;
const at = attr;
const times = (e: XmlElement, name: string, max: number) => Math.min(max, Math.max(1, Number(at(e, name)) || 1));

/** Tout le texte d'un élément. */
const textOf = (e: XmlElement): string => e.children.map((n) => (n.type === 'element' ? textOf(n) : n.type === 'text' ? decodeXml(n.raw) : '')).join('');

/** Styles nommés de LibreOffice et de Word qui ont leur équivalent dans une page. */
const ROLES: Record<string, string> = { Title: 'title', Quotations: 'blockquote', Quote: 'blockquote', Encadre: 'aside', Preformatted_20_Text: 'pre', Horizontal_20_Line: 'hr' };
const HEX = /^#([\da-f]{6})$/i;
const DARK = /^#(?:[0-4][\da-f][0-5][\da-f][0-7][\da-f])$/i;

interface Style {
  look: Look;
  parent: string | undefined;
}

/** Listes à numéros, par nom de style et par niveau. */
type Lists = Map<string, Set<number>>;

function stylesOf(root: XmlElement, automatic: boolean, styles: Map<string, Style>, lists: Lists): void {
  for (const group of elements(root)) {
    if (group.name !== 'office:styles' && group.name !== 'office:automatic-styles') continue;
    for (const s of elements(group)) {
      const name = at(s, 'style:name');
      if (!name) continue;
      if (s.name === 'text:list-style') {
        lists.set(name, new Set(elements(s, 'text:list-level-style-number').filter((l) => (at(l, 'style:num-format') ?? '') !== '').map((l) => Number(at(l, 'text:level')))));
        continue;
      }
      if (s.name !== 'style:style') continue;
      const t = firstElement(s, 'style:text-properties');
      const p = firstElement(s, 'style:paragraph-properties');
      const weight = t && at(t, 'fo:font-weight');
      const italic = t && at(t, 'fo:font-style');
      const under = t && at(t, 'style:text-underline-style');
      const strike = t && (at(t, 'style:text-line-through-style') ?? at(t, 'style:text-line-through-type'));
      const color = t && at(t, 'fo:color');
      const fill = t && at(t, 'fo:background-color');
      const align = p && at(p, 'fo:text-align');
      styles.set(`${at(s, 'style:family') ?? ''}/${name}`, {
        parent: at(s, 'style:parent-style-name'),
        look: looksOf({
          strong: weight === undefined ? undefined : weight === 'bold' || Number(weight) >= 600,
          em: italic === undefined ? undefined : italic !== 'normal',
          u: under === undefined ? undefined : under !== 'none',
          s: strike === undefined ? undefined : strike !== 'none',
          hidden: (t && at(t, 'text:display') === 'none') || undefined,
          // La couleur d'un style nommé est celle de son rôle (citation, lien) : la page a la sienne.
          color: automatic && color !== undefined ? (DARK.test(color) ? '' : HEX.exec(color)?.[1]?.toUpperCase()) : undefined,
          fill: automatic && fill !== undefined ? (HEX.exec(fill)?.[1]?.toUpperCase() ?? '') : undefined,
          align: align === 'end' ? 'right' : align === 'start' ? 'left' : align,
          breakBefore: (p && at(p, 'fo:break-before') === 'page') || undefined,
          breakAfter: (p && at(p, 'fo:break-after') === 'page') || undefined,
        }),
      });
    }
  }
}

/** Arbre d'un texte OpenDocument. `styles` : racine de `styles.xml`, si elle est lisible. */
export function odtTree(content: XmlElement, stylesRoot: XmlElement | null, lost: Lost): PageElement {
  const weights = new WeakMap<PageElement, number>();
  let made = 0;
  const heavy = () => new PosError('VALIDATION', 'Ce fichier contient trop de texte pour une page. Partagez-le, puis recommencez.');
  const make = (name: string, children: PageNode[] = [], look: Look = {}, attrs: Record<string, string> = {}): PageElement => {
    const e: PageElement = { name, attrs, look, children };
    let weight = ELEMENT_WEIGHT;
    for (const c of children) weight += typeof c === 'string' ? c.length : (weights.get(c) ?? ELEMENT_WEIGHT);
    made += ELEMENT_WEIGHT;
    if (weight > WEIGHT_MAX || made > WEIGHT_MAX) throw heavy();
    weights.set(e, weight);
    return e;
  };
  const styles = new Map<string, Style>();
  const lists: Lists = new Map();
  if (stylesRoot) stylesOf(stylesRoot, false, styles, lists);
  stylesOf(content, true, styles, lists);
  /** Aspect d'un style, avec celui de ses parents, et le premier nom qui a un rôle. */
  const resolve = (family: string, name: string | undefined): { look: Look; role?: string } => {
    let look: Look = {};
    let role: string | undefined;
    for (let k = 0; name !== undefined && k < 20; k++) {
      role ??= family === 'paragraph' ? ROLES[name] : undefined;
      const style = styles.get(`${family}/${name}`);
      if (!style) break;
      look = { ...style.look, ...look };
      name = style.parent;
    }
    return { look, ...(role ? { role } : {}) };
  };

  const inline = (e: XmlElement): PageNode[] => e.children.flatMap((n) => (n.type === 'element' ? one(n) : n.type === 'text' ? [decodeXml(n.raw)] : []));
  const skip = (why: Loss | null): PageNode[] => {
    if (why) lost.add(why);
    return [];
  };

  const one = (e: XmlElement): PageNode[] => {
    switch (e.name) {
      case 'text:s':
        return [make('verbatim', [' '.repeat(times(e, 'text:c', SPACES_MAX))])];
      case 'text:tab':
        return [make('verbatim', ['\t'])];
      case 'text:line-break':
        return [make('br')];
      case 'text:span':
        return [make('span', inline(e), resolve('text', at(e, 'text:style-name')).look)];
      case 'text:a':
        return [make('a', inline(e), {}, { href: at(e, 'xlink:href') ?? '' })];
      case 'text:note': {
        lost.add('note');
        const body = firstElement(e, 'text:note-body');
        const text = body ? textOf(body).replace(/\s+/g, ' ').trim() : '';
        return text ? [` (${text})`] : [];
      }
      case 'office:annotation':
        return skip('comment');
      case 'text:tracked-changes':
        return skip(elements(e).length ? 'changes' : null);
      case 'office:forms':
        return skip(elements(e).length ? 'field' : null);
      case 'text:table-of-content':
      case 'text:alphabetical-index':
      case 'text:illustration-index':
      case 'text:table-index':
      case 'text:bibliography':
      case 'text:user-index':
      case 'text:object-index':
        return skip('toc');
      case 'draw:frame': {
        const box = firstElement(e, 'draw:text-box');
        if (box) return [make('div', inline(box))];
        if (firstElement(e, 'draw:plugin')) return skip('media');
        const alt = [firstElement(e, 'svg:title'), firstElement(e, 'svg:desc')].map((x) => (x ? textOf(x).trim() : '')).find(Boolean);
        return [make('img', [], {}, alt ? { alt } : {})];
      }
      case 'office:event-listeners':
      case 'svg:title':
      case 'svg:desc':
        return [];
      case 'text:h': {
        const { look } = resolve('paragraph', at(e, 'text:style-name'));
        return [make(`h${times(e, 'text:outline-level', 6)}`, inline(e), looksOf({ align: look.align, breakBefore: look.breakBefore, breakAfter: look.breakAfter }))];
      }
      case 'text:p':
        return paragraph(e);
      case 'text:list':
        return list(e, at(e, 'text:style-name'), 1);
      case 'table:table':
        return [make('table', rows(e))];
      default:
        // Formes dessinées, sections, champs calculés : leur texte est gardé.
        return e.name.startsWith('draw:') || e.name === 'text:section'
          ? [make('div', inline(e), at(e, 'text:display') === 'none' ? { hidden: true } : {})]
          : inline(e);
    }
  };

  const paragraph = (e: XmlElement): PageNode[] => {
    const name = at(e, 'text:style-name');
    const { look, role } = resolve('paragraph', name);
    const inner = inline(e);
    // Case à cocher écrite par Project OS (D-593) : son retrait est dans le nom du style.
    const depth = /^Case([0-8])(?:_|$)/.exec(name ?? '')?.[1];
    if (depth !== undefined) {
      let item = make('ul', [make('li', inner)]);
      for (let k = Number(depth); k > 0; k--) item = make('ul', [make('li', [item])]);
      return [item];
    }
    if (role === 'hr') return textOf(e).trim() ? [make('p', inner)] : [make('hr')];
    if (role === 'title') return [make('title', inner, looksOf({ align: look.align }))];
    // Le style d'une citation ou d'un encadré dit déjà son aspect.
    return [make(role ?? 'p', inner, role ? looksOf({ align: look.align, breakBefore: look.breakBefore, breakAfter: look.breakAfter }) : look)];
  };

  const list = (e: XmlElement, style: string | undefined, level: number): PageNode[] => {
    const items = elements(e).filter((i) => i.name === 'text:list-item' || i.name === 'text:list-header');
    // Intertitres numérotés : LibreOffice les range dans une liste ; ce sont des intertitres.
    if (items.some((i) => elements(i, 'text:h').length > 0)) return items.flatMap((i) => elements(i).flatMap((c) => (c.name === 'text:list' ? list(c, at(c, 'text:style-name') ?? style, level + 1) : one(c))));
    return [make(style !== undefined && lists.get(style)?.has(level) ? 'ol' : 'ul', items.map((i) => {
      const start = at(i, 'text:start-value');
      return make('li', elements(i).flatMap((c) => (c.name === 'text:list' ? list(c, at(c, 'text:style-name') ?? style, level + 1) : one(c))), {}, start ? { value: start } : {});
    }))];
  };

  const rows = (e: XmlElement): PageNode[] =>
    elements(e).flatMap((r): PageNode[] => {
      if (r.name === 'table:table-header-rows' || r.name === 'table:table-rows' || r.name === 'table:table-row-group') return rows(r);
      if (r.name !== 'table:table-row') return [];
      const cells = elements(r, 'table:table-cell').flatMap((c): PageNode[] => {
        const inner = elements(c).flatMap(one).map((n) => (typeof n === 'string' ? n : n.name === 'p' ? make('p', n.children, {}, n.attrs) : n));
        const span = (name: string) => String(times(c, name, REPEAT_MAX));
        return Array.from({ length: times(c, 'table:number-columns-repeated', REPEAT_MAX) }, () => make('td', inner, {}, { colspan: span('table:number-columns-spanned'), rowspan: span('table:number-rows-spanned') }));
      });
      const row = make('tr', cells);
      return textOf(r).trim() ? Array.from({ length: times(r, 'table:number-rows-repeated', REPEAT_MAX) }, () => row) : [row];
    });

  const master = stylesRoot && firstElement(stylesRoot, 'office:master-styles');
  if (master && elements(master, 'style:master-page').some((m) => elements(m).some((h) => /^style:(?:header|footer)/.test(h.name) && textOf(h).trim() !== ''))) lost.add('running');
  const body = firstElement(content, 'office:body');
  const text = body && firstElement(body, 'office:text');
  const nodes = text ? elements(text).flatMap(one) : [];
  // Texte préformaté : LibreOffice écrit un paragraphe par ligne ; c'est un seul passage de code.
  const joined: PageNode[] = [];
  for (const n of nodes) {
    const last = joined[joined.length - 1];
    if (typeof n !== 'string' && typeof last === 'object' && n.name === 'pre' && last.name === 'pre') last.children.push('\n', ...n.children);
    else joined.push(n);
  }
  return make('html', joined);
}
