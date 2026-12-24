/**
 * Lecture d'un texte OpenDocument (D-609) : `content.xml` et `styles.xml` changés en l'arbre commun de `page-tree.ts`. Les parties
 * arrivent déjà contrôlées et analysées (taille, nœuds, profondeur) par la couche des paquets. Logique pure.
 */
import { PosError } from '../contracts/errors';
import type { Loss, Lost } from './page-import';
import { looksOf, startsWithBox, type Look, type PageElement, type PageNode } from './page-tree';
import { CODE_FILL, MONOSPACE } from './wordml-look';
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
const shownText = (n: PageNode): string => (typeof n === 'string' ? n : n.children.map(shownText).join(''));
const times = (e: XmlElement, name: string, max: number) => Math.min(max, Math.max(1, Number(at(e, name)) || 1));

/** Tout le texte d'un élément. */
const textOf = (e: XmlElement): string => e.children.map((n) => (n.type === 'element' ? textOf(n) : n.type === 'text' ? decodeXml(n.raw) : '')).join('');

/** Styles nommés de LibreOffice et de Word qui ont leur équivalent dans une page. */
const ROLES: Record<string, string> = { Title: 'title', Quotations: 'blockquote', Quote: 'blockquote', Encadre: 'aside', Preformatted_20_Text: 'pre', Horizontal_20_Line: 'hr' };
const HEX = /^#([\da-f]{6})$/i;
const DARK = /^#(?:[0-4][\da-f][0-5][\da-f][0-7][\da-f])$/i;

/** Côtés d'un cadre de paragraphe. */
const SIDES = ['top', 'right', 'bottom', 'left'] as const;
/** Aspect qu'une page ne garde pas, mais qui dit le genre d'un paragraphe mis en forme à la main. */
interface Form extends Partial<Record<(typeof SIDES)[number], boolean>> {
  /** Taille des caractères, en points. */
  size?: number;
  /** Police à chasse fixe. */
  fixed?: boolean;
  /** Fond du paragraphe, six chiffres hexadécimaux ; `''` : aucun, ou blanc. */
  ground?: string;
  /** Retrait à gauche, en pouces. */
  indent?: number;
}
interface Style {
  look: Look;
  form: Form;
  parent: string | undefined;
}
const INCH: Record<string, number> = { in: 1, cm: 2.54, mm: 25.4, pt: 72 };
/** Caractères nettement plus grands que ceux du texte : ceux d'un titre. */
const BIG = 1.25;
const measure = (raw: string | undefined): [number, string] | undefined => {
  const m = /^(-?\d{1,6}(?:\.\d{1,6})?)(in|cm|mm|pt)$/.exec(raw ?? '');
  return m ? [Number(m[1]), m[2]!] : undefined;
};
const isFixed = (family: string) => MONOSPACE.test(family.replace(/^['"]/, ''));

function formOf(t: XmlElement | undefined, p: XmlElement | undefined, fonts: ReadonlyMap<string, boolean>): Form {
  const name = t && (at(t, 'style:font-name') ?? at(t, 'fo:font-family'));
  const size = measure(t && at(t, 'fo:font-size'));
  const indent = measure(p && at(p, 'fo:margin-left'));
  const ground = p && at(p, 'fo:background-color');
  const sides = SIDES.map((side): [string, boolean | undefined] => {
    const line = p && (at(p, `fo:border-${side}`) ?? at(p, 'fo:border'));
    return [side, line === undefined ? undefined : line !== 'none'];
  });
  const found = {
    ...Object.fromEntries(sides),
    size: size?.[1] === 'pt' ? size[0] : undefined,
    fixed: name === undefined ? undefined : (fonts.get(name) ?? isFixed(name)),
    ground: ground === undefined ? undefined : (HEX.exec(ground)?.[1]?.toUpperCase() ?? '').replace(/^FFFFFF$/, ''),
    indent: indent && indent[0] / INCH[indent[1]]!,
  };
  return Object.fromEntries(Object.entries(found).filter(([, v]) => v !== undefined)) as Form;
}

/** Listes à numéros, par nom de style : premier numéro de chaque niveau numéroté. */
type Lists = Map<string, Map<number, number>>;

function stylesOf(root: XmlElement, automatic: boolean, styles: Map<string, Style>, lists: Lists, fonts: Map<string, boolean>): void {
  for (const f of elements(root, 'office:font-face-decls').flatMap((d) => elements(d, 'style:font-face'))) fonts.set(at(f, 'style:name') ?? '', at(f, 'style:font-pitch') === 'fixed' || isFixed(at(f, 'svg:font-family') ?? ''));
  for (const group of elements(root)) {
    if (group.name !== 'office:styles' && group.name !== 'office:automatic-styles') continue;
    for (const s of elements(group)) {
      // Réglages de tout le document : le style sans nom.
      const name = s.name === 'style:default-style' ? '' : at(s, 'style:name');
      if (name === undefined) continue;
      if (s.name === 'text:list-style') {
        lists.set(name, new Map(elements(s, 'text:list-level-style-number').filter((l) => (at(l, 'style:num-format') ?? '') !== '').map((l) => [Number(at(l, 'text:level')), Number(at(l, 'text:start-value') ?? 1)])));
        continue;
      }
      if (s.name !== 'style:style' && s.name !== 'style:default-style') continue;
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
        form: formOf(t, p, fonts),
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
  const fonts = new Map<string, boolean>();
  if (stylesRoot) stylesOf(stylesRoot, false, styles, lists, fonts);
  stylesOf(content, true, styles, lists, fonts);
  const big = BIG * (styles.get('paragraph/')?.form.size ?? 12);
  /** Aspect d'un style, avec celui de ses parents, et le premier nom qui a un rôle. */
  const resolve = (family: string, name: string | undefined): { look: Look; form: Form; role?: string } => {
    let look: Look = {};
    let form: Form = {};
    let role: string | undefined;
    for (let k = 0; name !== undefined && k < 20; k++) {
      role ??= family === 'paragraph' ? ROLES[name] : undefined;
      const style = styles.get(`${family}/${name}`);
      if (!style) break;
      look = { ...style.look, ...look };
      form = { ...style.form, ...form };
      name = style.parent;
    }
    return { look, form, ...(role ? { role } : {}) };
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
        return list(e, at(e, 'text:style-name'), 1, reached(e));
      case 'table:table':
        return [make('table', rows(e))];
      default:
        // Formes dessinées, sections, champs calculés : leur texte est gardé.
        return e.name.startsWith('draw:') || e.name === 'text:section'
          ? [make('div', inline(e), at(e, 'text:display') === 'none' ? { hidden: true } : {})]
          : inline(e);
    }
  };

  /** Case à cocher à ce niveau de retrait. */
  const boxed = (inner: PageNode[], depth: number): PageElement => {
    let item = make('ul', [make('li', inner)]);
    for (let k = depth; k > 0; k--) item = make('ul', [make('li', [item])]);
    return item;
  };

  /** Comment le texte d'un paragraphe est écrit. `heavy`, `code` : tout ; `big`, `fixed` : une partie au moins. */
  const writing = (e: XmlElement, look: Look, form: Form) => {
    const seen = { heavy: true, code: true, big: false, fixed: false };
    let text = false;
    const visit = (x: XmlElement, strong: boolean, size: number, fixed: boolean) => {
      for (const n of x.children) {
        // Le signe d'une case a sa propre police : elle ne dit rien du texte.
        if (n.type === 'text' && !/^[\s☐☑☒]*$/.test(decodeXml(n.raw))) {
          text = true;
          seen.heavy &&= strong && size >= big;
          seen.code &&= fixed;
          seen.big ||= size >= big;
          seen.fixed ||= fixed;
        } else if (n.type === 'element' && !/^(?:draw:|office:|text:note$)/.test(n.name)) {
          const own = n.name === 'text:span' ? resolve('text', at(n, 'text:style-name')) : null;
          visit(n, own?.look.strong ?? strong, own?.form.size ?? size, own?.form.fixed ?? fixed);
        }
      }
    };
    visit(e, look.strong ?? false, form.size ?? 0, form.fixed ?? false);
    return { ...seen, heavy: text && seen.heavy, code: text && seen.code };
  };

  /** `top` : le paragraphe est posé dans la page même ; `first` : il en est le premier. */
  const paragraph = (e: XmlElement, top = false, first = false): PageNode[] => {
    const name = at(e, 'text:style-name');
    const { look, form, role: named } = resolve('paragraph', name);
    const inner = inline(e);
    // Case à cocher écrite par Project OS (D-593) : son retrait est dans le nom du style.
    const depth = /^Case([0-8])(?:_|$)/.exec(name ?? '')?.[1];
    if (depth !== undefined) return [boxed(inner, Number(depth))];
    if (named === 'hr') return textOf(e).trim() ? [make('p', inner)] : [make('hr')];
    // Mise en forme directe, sans style nommé (LibreOffice écrit ainsi un fichier Word) : mêmes signes que dans `wordml-look.ts`.
    const hand = writing(e, look, form);
    const sides = SIDES.filter((s) => form[s]);
    const ruled = !form.ground && sides.length > 0;
    const empty = inner.every((n) => typeof n === 'string' && !n.trim());
    if (!named && empty && ruled && (sides.join() === 'bottom' || sides.join() === 'top')) return [make('hr')];
    const role = named ?? (first && hand.heavy ? 'title' : form.ground ? (hand.code || form.ground === CODE_FILL ? 'pre' : 'aside') : sides.join() === 'left' ? 'blockquote' : sides.length === 4 ? 'aside' : undefined);
    if (role === undefined && ruled && !empty) lost.add('rule');
    if (role === 'title') return [make('title', inner, looksOf({ align: look.align }))];
    if (role !== 'pre' && (hand.big || hand.fixed)) lost.add('font');
    // Case en retrait : même règle que pour un fichier Word, un niveau par quart de pouce.
    const level = top && !role && startsWithBox(inner.map(shownText).join('').trimStart()) ? Math.min(8, Math.round((form.indent ?? 0) * 4) - 1) : 0;
    if (level > 0) return [boxed(inner, level)];
    // Gris que Project OS donne à une citation : la page a le sien.
    if (role === 'blockquote' && !named) for (const n of inner) if (typeof n !== 'string' && n.look.color === '595959') n.look = { ...n.look, color: '' };
    // Le style nommé d'une citation ou d'un encadré dit déjà son aspect.
    return [make(role ?? 'p', inner, named ? looksOf({ align: look.align, breakBefore: look.breakBefore, breakAfter: look.breakAfter }) : look)];
  };

  /** Derniers numéros des listes lues, par niveau : une liste peut en continuer une autre, dite par son repère ou par son style. */
  const numbers = new Map<string, number[]>();
  const reached = (e: XmlElement): number[] => {
    const [style, id, after] = [at(e, 'text:style-name') ?? '', at(e, 'xml:id'), at(e, 'text:continue-list')];
    const counts = (after !== undefined ? numbers.get(`#${after}`) : at(e, 'text:continue-numbering') === 'true' ? numbers.get(style) : undefined) ?? [];
    numbers.set(style, counts);
    if (id !== undefined) numbers.set(`#${id}`, counts);
    return counts;
  };
  const list = (e: XmlElement, style: string | undefined, level: number, counts: number[]): PageNode[] => {
    const items = elements(e).filter((i) => i.name === 'text:list-item' || i.name === 'text:list-header');
    const inside = (i: XmlElement) => elements(i).flatMap((c) => (c.name === 'text:list' ? list(c, at(c, 'text:style-name') ?? style, level + 1, counts) : one(c)));
    // Intertitres numérotés : LibreOffice les range dans une liste ; ce sont des intertitres.
    if (items.some((i) => elements(i, 'text:h').length > 0)) return items.flatMap(inside);
    const first = style === undefined ? undefined : lists.get(style)?.get(level);
    return [make(first === undefined ? 'ul' : 'ol', items.map((i) => {
      // Un élément sans texte à lui ne sert qu'à porter une liste plus profonde : il n'a pas de numéro.
      const own = elements(i).some((c) => c.name !== 'text:list');
      if (own) {
        counts.length = Math.min(counts.length, level);
        counts[level - 1] = Number(at(i, 'text:start-value') ?? (counts[level - 1] ?? (first ?? 1) - 1) + 1);
      }
      const value = own ? { value: String(counts[level - 1]) } : undefined;
      return make('li', inside(i), {}, value);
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
  const parts = text ? elements(text) : [];
  const head = parts.find((e) => e.name !== 'text:tracked-changes' && textOf(e).trim() !== '');
  const nodes = parts.flatMap((e) => (e.name === 'text:p' ? paragraph(e, true, e === head) : one(e)));
  // Texte préformaté : LibreOffice écrit un paragraphe par ligne ; c'est un seul passage de code.
  const joined: PageNode[] = [];
  for (const n of nodes) {
    const last = joined[joined.length - 1];
    if (typeof n !== 'string' && typeof last === 'object' && n.name === 'pre' && last.name === 'pre') last.children.push('\n', ...n.children);
    else joined.push(n);
  }
  return make('html', joined);
}
