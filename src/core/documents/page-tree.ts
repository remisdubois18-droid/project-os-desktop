/**
 * Page tirée d'un arbre d'éléments nommés comme en HTML (D-609). Une page web (`page-html.ts`) et un texte OpenDocument
 * (`page-odt.ts`) donnent le même arbre, donc les mêmes blocs et les mêmes phrases sur ce qui n'est pas repris. Logique pure.
 */
import { NATIVE_ALIGNS, NATIVE_DEPTH_MAX, NATIVE_FORMATS, NATIVE_LIMITS, type NativeAlign, type NativeEditBlock, type NativeFormat, type NativeRole, type NativeSpan } from '../contracts/api/documents-native';
import { safeRichLink } from '../domain/rich-text-links';
import { joinSpans, oneLineText, spanOf } from './native-spans';
import { numberCheck, settled, type FoundHeading, type ImportedPage, type Lost } from './page-import';

/** Aspect d'un élément. `false` retire une mise en forme reçue de l'élément qui l'entoure ; absent : rien n'est dit. */
export interface Look extends Partial<Record<NativeFormat, boolean>> {
  align?: NativeAlign | 'left';
  /** Couleurs du texte et de son fond, six chiffres hexadécimaux ; `''` : revient à la couleur ordinaire. */
  color?: string;
  fill?: string;
  hidden?: true;
  breakBefore?: true;
  breakAfter?: true;
  /** Une couleur que la page ne sait pas reprendre. */
  colored?: true;
}
export type PageNode = string | PageElement;
export interface PageElement {
  /** Nom HTML en minuscules ; `title` : titre du document ; `verbatim` : texte dont les espaces comptent. */
  name: string;
  attrs: Record<string, string>;
  look: Look;
  children: PageNode[];
}

/** Aspect sans les valeurs absentes ; un alignement inconnu est ignoré. `plain` : ni souligné ni barré. */
export function looksOf(raw: { [K in keyof Look]?: Look[K] | undefined } | { align?: string | undefined; plain?: boolean | undefined; [k: string]: unknown }): Look {
  const { plain, align, ...rest } = raw as Record<string, unknown>;
  const out = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)) as Look;
  if (plain) Object.assign(out, { u: false, s: false });
  if (align === 'left' || (NATIVE_ALIGNS as readonly unknown[]).includes(align)) out.align = align as NonNullable<Look['align']>;
  return out;
}

const FORMATS: Record<string, NativeFormat> = { b: 'strong', strong: 'strong', i: 'em', em: 'em', cite: 'em', dfn: 'em', var: 'em', u: 'u', ins: 'u', s: 's', strike: 's', del: 's' };
const BLOCKS = new Set(['address', 'article', 'aside', 'blockquote', 'body', 'caption', 'center', 'dd', 'details', 'div', 'dl', 'dt', 'fieldset', 'figcaption', 'figure', 'footer', 'form', 'header', 'html', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'legend', 'li', 'main', 'nav', 'p', 'section', 'summary', 'td', 'th', 'title', 'tr']);
const SKIPPED: Record<string, Parameters<Lost['add']>[0] | null> = { head: null, template: null, datalist: null, colgroup: null, col: null, map: null, svg: 'image', math: 'media', canvas: 'media', video: 'media', audio: 'media', iframe: 'media', object: 'media', embed: 'media', applet: 'media', select: 'field', button: 'field' };
/** Encadrés des outils courants : macro de Confluence, bloc d'avertissement d'un site. */
const CALLOUT = /(?:^|\s)(?:confluence-information-macro|admonition|callout|alert|note-box)(?:\s|$)/;
/** Case écrite en signe, en tête de son texte. Plusieurs sur une ligne (« ☐ Oui ☐ Non ») sont une question : elles restent du texte. */
const BOX = /^([☐☑☒])[\t \u00a0]+(?=\S)(?![\s\S]*[☐☑☒])/;
export const startsWithBox = (text: string): boolean => BOX.test(text);
/** Bornes d'un tableau lu : au-delà, la page le refuse de toute façon. */
const SPAN_MAX = 100;

interface Place {
  role?: NativeRole;
  depth: number;
  formats: readonly NativeFormat[];
  href?: string;
  align?: NonNullable<Look['align']>;
  color?: string;
  fill?: string;
  pre?: true;
}

const numeral = (raw: string | undefined, other: number): number => (/^\s*-?\d{1,9}\s*$/.test(raw ?? '') ? Number(raw) : other);
const isElement = (n: PageNode): n is PageElement => typeof n !== 'string';

/** Éléments de ce nom, sans entrer dans ceux qu'il trouve ni dans `stop`. */
function find(root: PageElement, test: (e: PageElement) => boolean, stop?: (e: PageElement) => boolean): PageElement[] {
  const out: PageElement[] = [];
  const visit = (e: PageElement) => {
    for (const c of e.children) {
      if (!isElement(c)) continue;
      if (test(c)) out.push(c);
      else if (!stop?.(c)) visit(c);
    }
  };
  visit(root);
  return out;
}

export function pageFromTree(root: PageElement, ownTitle: string | null, lost: Lost = new Set()): ImportedPage {
  const blocks: NativeEditBlock[] = [];
  const headings: FoundHeading[] = [];

  /** Lit un contenu et pose ses blocs dans `into`. `cell` : dans une cellule, seul le texte compte. */
  const read = (start: PageElement, into: NativeEditBlock[], cell: boolean) => {
    let spans: NativeSpan[] = [];
    let place: Place = { depth: 0, formats: [] };
    /** Élément de liste en cours : ses paragraphes suivants le rejoignent. `number` : son numéro dans le fichier. */
    let item: { block: Extract<NativeEditBlock, { kind: 'text' }> | null; role: NativeRole; depth: number; number?: number } | null = null;
    const check = numberCheck(into, lost);

    const put = (text: string, at: Place) => {
      if (at.pre) spans.push(spanOf(text, []));
      else {
        const last = spans[spans.length - 1]?.text.at(-1);
        const flat = text.replace(/[ \t\n\r\f]+/g, ' ');
        const kept = flat.startsWith(' ') && (last === undefined || last === ' ' || last === '\n') ? flat.slice(1) : flat;
        if (kept) spans.push(spanOf(kept, at.formats, at.href, at));
      }
    };
    const flush = () => {
      const found = joinSpans(spans);
      spans = [];
      if (found.length && !place.pre) {
        found[0]!.text = found[0]!.text.replace(/^[ \n]+/, '');
        const last = found[found.length - 1]!;
        last.text = last.text.trimEnd();
      }
      // Une espace devant un saut de ligne ne se voit pas.
      const clean = joinSpans(place.pre ? found : found.map((s) => ({ ...s, text: s.text.replaceAll(' \n', '\n') })));
      const text = clean.map((s) => s.text).join('');
      if (!text.trim()) return;
      if (item?.block && place.role === item.role) {
        item.block.text += `\n${text}`;
        // Sur place : recopier tout l'élément à chaque paragraphe prendrait un temps qui croît comme le carré de leur nombre.
        const all = (item.block.spans ??= []);
        const last = all.pop();
        for (const s of joinSpans([...(last ? [last] : []), { kind: 'text', text: '\n' }, ...clean])) all.push(s);
        return;
      }
      // Une cellule n'a pas de case : son signe reste écrit.
      const box = cell || place.role === 'code' ? null : item ? /^([☐☑☒])[\t \u00a0]*/.exec(text) : place.role === undefined ? BOX.exec(text) : null;
      const role = box ? (box[1] === '☐' ? 'todo' : 'done') : place.role;
      const shown = box ? joinSpans(cut(clean, box[0].length)) : clean;
      const block: Extract<NativeEditBlock, { kind: 'text' }> = { kind: 'text', text: shown.map((s) => s.text).join(''), spans: shown, ...(role ? { role } : {}), ...(place.depth ? { depth: Math.min(place.depth, NATIVE_DEPTH_MAX) } : {}), ...(place.align && place.align !== 'left' ? { align: place.align } : {}) };
      into.push(block);
      if (item && !item.block) {
        item.block = block;
        if (role === 'number' && item.number !== undefined && !cell) check(item.number);
      }
    };
    /** Lit un bloc à part : ce qui précède est posé, puis la place d'avant revient. */
    const inside = (next: Place, fn: () => void) => {
      flush();
      const before = place;
      place = next;
      fn();
      flush();
      place = before;
    };

    const visit = (nodes: readonly PageNode[], at: Place) => {
      for (const node of nodes) {
        if (!isElement(node)) {
          put(node, at);
          continue;
        }
        const { name, attrs, look } = node;
        if (look.hidden) {
          lost.add('hidden');
          continue;
        }
        if (Object.hasOwn(SKIPPED, name)) {
          const why = SKIPPED[name];
          if (why) lost.add(why);
          continue;
        }
        if (look.colored) lost.add('color');
        const own = Object.hasOwn(FORMATS, name) ? FORMATS[name] : undefined;
        const formats = NATIVE_FORMATS.filter((f) => look[f] ?? (f === own || at.formats.includes(f)));
        const align = look.align ?? (name === 'center' ? 'center' : at.align);
        const next: Place = { ...at, formats, ...(align ? { align } : {}), ...(look.color === undefined ? {} : { color: look.color }), ...(look.fill === undefined ? {} : { fill: look.fill }) };
        if (look.breakBefore && !cell) {
          flush();
          if (into.length) into.push({ kind: 'divider', page: true });
        }
        if (name === 'br') spans.push(spanOf('\n', []));
        else if (name === 'verbatim') spans.push(spanOf(node.children.join(''), at.formats, at.href, at));
        else if (name === 'img') {
          lost.add('image');
          put(attrs.alt?.trim() ? ` ${attrs.alt} ` : ' ', at);
        } else if (name === 'input' || name === 'textarea') {
          if (attrs.type?.toLowerCase() === 'checkbox') put('checked' in attrs ? '☒ ' : '☐ ', at);
          else if (attrs.type?.toLowerCase() !== 'hidden') lost.add('field');
        } else if (name === 'a' && attrs.href !== undefined && at.href === undefined) {
          const safe = safeRichLink(attrs.href.trim());
          if (!safe) lost.add('link');
          // Le souligné d'un lien est celui de tout lien, pas une mise en forme.
          visit(node.children, safe ? { ...next, formats: formats.filter((f) => f !== 'u' || at.formats.includes('u')), href: safe.href } : next);
        } else if (cell && name === 'table') {
          lost.add('cells');
          visit(node.children, next);
        } else if (/^(?:h[1-6]|title)$/.test(name) && !cell && !at.role) {
          flush();
          const inner: NativeEditBlock[] = [];
          read({ ...node, name: 'div', look: {} }, inner, true);
          const parts = inner.flatMap((b) => ('text' in b ? [b] : []));
          if (parts.some((b) => b.kind === 'text' && b.spans?.some((s) => s.href !== undefined))) lost.add('plain');
          const text = oneLineText(parts.map((b) => b.text).join('\n'));
          if (text) {
            const block = { kind: 'heading' as const, text, ...(align && align !== 'left' ? { align } : {}) };
            headings.push({ level: name === 'title' ? 0 : Number(name[1]), block });
            into.push(block);
          }
        } else if (name === 'hr') {
          flush();
          // Un trait qui porte un saut de page est ce saut.
          if (!cell && !look.breakAfter && !look.breakBefore) into.push({ kind: 'divider' });
        } else if (name === 'ul' || name === 'ol' || name === 'menu') {
          flush();
          const outer = item;
          const depth = outer ? outer.depth + 1 : 0;
          let number = numeral(attrs.start, 1) - 1;
          const tasks = /(?:^|\s)(?:inline-)?task-list(?:\s|$)/.test(attrs.class ?? '');
          for (const child of node.children) {
            if (!isElement(child)) {
              if (child.trim()) visit([child], next);
              continue;
            }
            // Une liste posée entre deux éléments, comme l'écrivent d'anciens outils, est celle de l'élément d'avant.
            if (child.name !== 'li') {
              item = { block: null, role: name === 'ol' ? 'number' : 'bullet', depth };
              inside({ ...next, depth }, () => visit([child], { ...next, depth }));
              continue;
            }
            const role: NativeRole = tasks ? (/(?:^|\s)checked(?:\s|$)/.test(child.attrs.class ?? '') ? 'done' : 'todo') : name === 'ol' ? 'number' : 'bullet';
            number = numeral(child.attrs.value, number + 1);
            item = { block: null, role, depth, number };
            const childAlign = child.look.align;
            const here: Place = { ...next, role, depth, ...(childAlign ? { align: childAlign } : {}) };
            if (child.look.hidden) lost.add('hidden');
            else inside(here, () => visit(child.children, { ...here, formats: NATIVE_FORMATS.filter((f) => child.look[f] ?? here.formats.includes(f)) }));
          }
          item = outer;
        } else if (name === 'table') {
          flush();
          readTable(node, into, next, visit);
        } else if (name === 'pre') {
          inside({ depth: 0, formats: [], role: 'code', pre: true }, () => {
            const outer = item;
            item = null;
            visit(node.children, { depth: 0, formats: [], pre: true });
            flush();
            item = outer;
          });
        } else if (BLOCKS.has(name)) {
          const role: NativeRole | undefined = name === 'blockquote' ? 'quote' : name === 'aside' || CALLOUT.test(attrs.class ?? '') ? 'callout' : undefined;
          const here: Place = { ...next, role: role && !item && !cell ? role : place.role ?? at.role, depth: place.depth } as Place;
          if (here.role === undefined) delete here.role;
          inside(here, () => visit(node.children, here));
        } else visit(node.children, next);
        if (look.breakAfter && !cell) {
          flush();
          into.push({ kind: 'divider', page: true });
        }
      }
    };
    visit(start.children, place);
    flush();
  };

  const readTable = (table: PageElement, into: NativeEditBlock[], at: Place, visit: (nodes: readonly PageNode[], at: Place) => void) => {
    const inner = (e: PageElement) => e.name === 'table';
    for (const c of find(table, (e) => e.name === 'caption', inner)) visit([c], at);
    const rows = find(table, (e) => e.name === 'tr', inner).filter((r) => !r.look.hidden);
    const cellsIn = (r: PageElement) => r.children.filter((c): c is PageElement => isElement(c) && (c.name === 'td' || c.name === 'th'));
    // Un tableau d'une seule cellule sert de cadre : son contenu est celui de la page.
    if (rows.length === 1 && cellsIn(rows[0]!).length === 1) return visit([{ name: 'div', attrs: {}, look: {}, children: cellsIn(rows[0]!)[0]!.children }], at);
    const grid: string[][] = [];
    const taken: (number | undefined)[] = [];
    let count = 0;
    for (const row of rows) {
      const line: string[] = [];
      const skip = () => {
        while ((taken[line.length] ?? 0) > 0) {
          taken[line.length]!--;
          line.push('');
        }
      };
      for (const c of cellsIn(row)) {
        skip();
        const found: NativeEditBlock[] = [];
        read(c, found, true);
        if (found.some((b) => b.kind === 'text' && (b.role !== undefined || b.spans?.some((s) => s.kind !== 'text')))) lost.add('plain');
        const across = Math.min(SPAN_MAX, Math.max(1, Number(c.attrs.colspan) || 1));
        const down = Math.min(SPAN_MAX, Math.max(1, Number(c.attrs.rowspan) || 1));
        if (across > 1 || down > 1) lost.add('merged');
        for (let k = 0; k < across; k++) {
          if (down > 1) taken[line.length] = down - 1;
          line.push(k === 0 ? found.map((b) => ('text' in b ? b.text : '')).filter(Boolean).join('\n') : '');
        }
      }
      skip();
      if (line.length) grid.push(line);
      // Au-delà de ce qu'une page accepte : la lecture s'arrête, le refus vient de `pageTooLong`.
      if ((count += line.length) > 2 * NATIVE_LIMITS.cells) break;
    }
    if (!grid.some((l) => l.some(Boolean))) return;
    const width = grid.reduce((n, l) => Math.max(n, l.length), 0);
    const [columns, ...rest] = grid.map((l) => [...l, ...Array<string>(width - l.length).fill('')]);
    into.push({ kind: 'table', columns: columns!, rows: rest.map((cells) => ({ cells })) });
  };

  // Page d'un site : son contenu principal seul, s'il est dit.
  const mains = find(root, (e) => e.name === 'main' || e.attrs.role === 'main');
  const body = mains.length === 1 ? mains[0]! : root;
  const around = (e: PageElement) => e.name === 'nav' || e.attrs.role === 'navigation' || e.attrs.role === 'banner' || e.attrs.role === 'contentinfo';
  if (mains.length === 1 && find(root, around).length > 0) lost.add('around');
  read(without(body, around, () => lost.add('around')), blocks, false);
  const page = settled(null, blocks, headings, lost);
  return { ...page, title: page.title ?? ownTitle };
}

/** Le même arbre sans les éléments visés. */
function without(e: PageElement, test: (e: PageElement) => boolean, found: () => void): PageElement {
  return {
    ...e,
    children: e.children.flatMap((c): PageNode[] => {
      if (!isElement(c)) return [c];
      if (!test(c)) return [without(c, test, found)];
      found();
      return [];
    }),
  };
}

/** Passages sans leurs premiers caractères. */
function cut(spans: readonly NativeSpan[], count: number): NativeSpan[] {
  let rest = count;
  return spans.map((s) => {
    const text = s.text.slice(Math.min(rest, s.text.length));
    rest -= s.text.length - text.length;
    return { ...s, text };
  });
}
