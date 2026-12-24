/**
 * Lecture d'une page web enregistrée (D-609) : balises lues sans navigateur, en un arbre simple que `page-tree.ts` change en blocs.
 * Rien n'est exécuté ni chargé. Lecture tolérante et linéaire : un fichier mal écrit, ou fabriqué, ne ralentit pas l'application.
 */
import { looksOf, type Look, type PageElement, type PageNode } from './page-tree';

/** Noms des signes de U+00A0 à U+00FF, dans l'ordre. */
const LATIN = 'nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml'.split(' ');
const ENTITIES = new Map<string, string>([
  ...LATIN.map((name, i): [string, string] => [name, String.fromCharCode(160 + i)]),
  ...Object.entries({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", OElig: 'Œ', oelig: 'œ', Yuml: 'Ÿ', ensp: ' ', emsp: ' ', thinsp: ' ', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', sbquo: '‚', ldquo: '“', rdquo: '”', bdquo: '„', bull: '•', hellip: '…', permil: '‰', lsaquo: '‹', rsaquo: '›', euro: '€', trade: '™', larr: '←', uarr: '↑', rarr: '→', darr: '↓', harr: '↔', rArr: '⇒', infin: '∞', ne: '≠', le: '≤', ge: '≥', asymp: '≈', minus: '−', zwnj: '', zwj: '\u200d', check: '✓' }),
]);
const windows1252 = new TextDecoder('windows-1252');

/** Signes écrits par leur nom ou leur numéro. Un nom inconnu reste tel quel. */
export const decodeEntities = (text: string): string =>
  text.replace(/&(?:#(\d{1,7})|#[xX]([\da-fA-F]{1,6})|([A-Za-z][A-Za-z\d]{1,7}));?/g, (raw, dec?: string, hex?: string, name?: string) => {
    if (name) return raw.endsWith(';') ? ENTITIES.get(name) ?? raw : raw;
    const code = dec ? Number(dec) : parseInt(hex!, 16);
    // Anciens outils : un numéro de 128 à 159 est celui de Windows.
    if (code >= 128 && code < 160) return windows1252.decode(new Uint8Array([code]));
    return (code >= 32 || code === 9 || code === 10) && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : '';
  });

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
/** Éléments dont le contenu n'est pas fait de balises. */
const RAW = new Set(['script', 'style', 'textarea', 'title', 'noscript', 'iframe', 'xmp']);
/** Balises qui ferment un paragraphe resté ouvert. */
const CLOSES_P = new Set(['address', 'article', 'aside', 'blockquote', 'details', 'div', 'dl', 'dt', 'dd', 'fieldset', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'table', 'ul']);
/** Ce qui peut se trouver dans l'en-tête ; toute autre balise, ou du texte, le ferme : beaucoup de pages n'écrivent pas `</head>`. */
const IN_HEAD = new Set(['base', 'basefont', 'bgsound', 'link', 'meta', 'noscript', 'script', 'style', 'template', 'title']);
/** Ce qu'une balise ouverte ferme d'elle-même, et ce que cette fermeture ne traverse pas. */
const CLOSES: Record<string, { ends: readonly string[]; within: readonly string[] }> = {
  li: { ends: ['li'], within: ['ul', 'ol', 'menu', 'table'] },
  dt: { ends: ['dt', 'dd'], within: ['dl', 'table'] },
  dd: { ends: ['dt', 'dd'], within: ['dl', 'table'] },
  td: { ends: ['td', 'th'], within: ['tr', 'table'] },
  th: { ends: ['td', 'th'], within: ['tr', 'table'] },
  tr: { ends: ['tr'], within: ['table'] },
  tbody: { ends: ['thead', 'tbody', 'tfoot'], within: ['table'] },
  thead: { ends: ['thead', 'tbody', 'tfoot'], within: ['table'] },
  tfoot: { ends: ['thead', 'tbody', 'tfoot'], within: ['table'] },
};
const P_WITHIN = ['td', 'th', 'li', 'table', 'button', 'object'];
/** Profondeur gardée : au-delà, les éléments sont posés côte à côte, leur texte n'est pas perdu. */
const DEPTH_MAX = 200;

/** Lettres sans accent en minuscules, sans changer la longueur : `toLowerCase` allonge « İ » et décalerait toutes les positions. */
const lowerAscii = (text: string): string => text.replace(/[A-Z]+/g, (m) => m.toLowerCase());
const isSpace = (c: string | undefined): boolean => c === ' ' || c === '\n' || c === '\t' || c === '\r' || c === '\f';

/** Déclarations d'un style (`font-weight:700; text-align:center`). */
const declarations = (css: string): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const d of css.split(';')) {
    const at = d.indexOf(':');
    if (at > 0) out[d.slice(0, at).trim().toLowerCase()] = d.slice(at + 1).replace('!important', '').trim().toLowerCase();
  }
  return out;
};

/** Couleurs de texte ordinaires : ne pas les reprendre ne change rien pour la personne. */
const DARK = /^(?:black|inherit|initial|windowtext|currentcolor|#000|#000000|#[0-4][\da-f][0-5][\da-f][0-7][\da-f]|#[0-4]{3}|rgb\((?:[0-7]?\d), ?(?:[0-8]?\d), ?(?:1?[0-1]?\d)\))$/;

/** Couleur écrite en chiffres, sans transparence, en six chiffres hexadécimaux ; `null` : autre écriture. */
function hexColor(css: string): string | null {
  const short = /^#([\da-f])([\da-f])([\da-f])$/.exec(css);
  if (short) return short.slice(1).map((c) => c + c).join('').toUpperCase();
  const long = /^#([\da-f]{6})$/.exec(css);
  if (long) return long[1]!.toUpperCase();
  const rgb = /^rgb\((\d{1,3}), ?(\d{1,3}), ?(\d{1,3})\)$/.exec(css);
  return rgb && rgb.slice(1).every((n) => Number(n) < 256) ? rgb.slice(1).map((n) => Number(n).toString(16).padStart(2, '0')).join('').toUpperCase() : null;
}
/** Fonds qui ne se voient pas. */
const NO_FILL = /^(?:transparent|none|inherit|initial|unset|white|#fff|#ffffff|rgb\(255, ?255, ?255\)|rgba\(\d+, ?\d+, ?\d+, ?0\))$/;

/** Saut de page demandé ; `avoid-page` le refuse. */
const PAGE_BREAK = /(?:^|\s)(?:always|page|left|right)(?:\s|$)/;

/** Aspect d'après des déclarations de style : seulement ce qu'une page sait garder. */
function lookOf(css: Record<string, string>): Look {
  const weight = css['font-weight'];
  const line = `${css['text-decoration'] ?? ''} ${css['text-decoration-line'] ?? ''}`;
  const breaks = `${css['page-break-before'] ?? ''} ${css['break-before'] ?? ''}`;
  const after = `${css['page-break-after'] ?? ''} ${css['break-after'] ?? ''}`;
  const color = css.color === undefined ? undefined : DARK.test(css.color) ? '' : (hexColor(css.color) ?? undefined);
  const background = css['background-color'];
  const fill = background === undefined ? undefined : NO_FILL.test(background) ? '' : (hexColor(background) ?? undefined);
  return looksOf({
    strong: weight === undefined ? undefined : weight === 'bold' || weight === 'bolder' || Number(weight) >= 600,
    em: css['font-style'] === undefined ? undefined : css['font-style'] === 'italic' || css['font-style'] === 'oblique',
    u: line.includes('underline') || undefined,
    s: line.includes('line-through') || undefined,
    hidden: css.display === 'none' || css['mso-hide'] === 'all' || undefined,
    breakBefore: PAGE_BREAK.test(breaks) || undefined,
    breakAfter: PAGE_BREAK.test(after) || undefined,
    plain: line.includes('none') || undefined,
    align: css['text-align'],
    color,
    fill,
    colored: (css.color !== undefined && color === undefined) || undefined,
  });
}

/**
 * Règles simples d'une feuille de style interne (`.c1 { … }`, `p.c1 { … }`) : Google Docs et Word y mettent le gras. Un groupe `@…`
 * est passé en entier : ses règles ne valent que pour l'impression, un petit écran…
 */
function classRules(raw: string, into: Map<string, Look>): void {
  const css = raw.replaceAll('<!--', ' ').replaceAll('-->', ' ').split('/*').map((part, i) => {
    const end = i === 0 ? 0 : part.indexOf('*/') + 2;
    return i > 0 && end === 1 ? '' : part.slice(end);
  }).join(' ');
  /** Début du texte en attente, accolade de la règle en cours, et profondeur de ce qui est passé. */
  let from = 0;
  let open = -1;
  let passed = 0;
  for (const m of css.matchAll(/[{};]/g)) {
    const at = m.index;
    if (m[0] === '{') {
      if (passed > 0 || open >= 0 || css.slice(from, at).trimStart().startsWith('@')) passed++;
      else open = at;
    } else if (m[0] === '}') {
      if (passed > 0) passed--;
      else if (open >= 0) {
        applyRule(css.slice(from, open), css.slice(open + 1, at), into);
        open = -1;
      }
      if (passed === 0 && open < 0) from = at + 1;
    } else if (passed === 0 && open < 0) from = at + 1;
  }
}

function applyRule(selectors: string, body: string, into: Map<string, Look>): void {
  let look: Look | undefined;
  for (const selector of selectors.split(',').slice(0, 50)) {
    const m = /^(?:[a-z\d]{0,20})\.([\w-]{1,100})$/i.exec(selector.trim());
    if (!m) continue;
    look ??= lookOf(declarations(body));
    into.set(m[1]!, { ...into.get(m[1]!), ...look });
  }
}

/** Page web lue : son arbre et le titre écrit dans son en-tête. */
export function parseHtml(source: string): { root: PageElement; title: string | null } {
  const lower = lowerAscii(source);
  const root: PageElement = { name: 'html', attrs: {}, look: {}, children: [] };
  const stack: PageElement[] = [root];
  const rules = new Map<string, Look>();
  let title: string | null = null;
  const top = () => stack[stack.length - 1]!;
  const add = (n: PageNode) => top().children.push(n);
  const closeTo = (ends: readonly string[], within: readonly string[]) => {
    for (let k = stack.length - 1; k > 0; k--) {
      if (ends.includes(stack[k]!.name)) {
        stack.length = k;
        return;
      }
      if (within.includes(stack[k]!.name)) return;
    }
  };
  let i = 0;
  const n = source.length;
  while (i < n) {
    const at = source.indexOf('<', i);
    if (at !== i) {
      const text = decodeEntities(source.slice(i, at < 0 ? n : at));
      if (top().name === 'head' && text.trim()) stack.pop();
      add(text);
    }
    if (at < 0) break;
    i = at + 1;
    if (source.startsWith('!--', i)) {
      const end = source.indexOf('-->', i + 3);
      i = end < 0 ? n : end + 3;
      continue;
    }
    const c = source[i];
    if (c === '!' || c === '?') {
      const end = source.indexOf('>', i);
      i = end < 0 ? n : end + 1;
      continue;
    }
    if (c === '/') {
      const end = source.indexOf('>', i);
      const name = lower.slice(i + 1, end < 0 ? n : Math.min(end, i + 40)).trim();
      i = end < 0 ? n : end + 1;
      if (name === 'br') add({ name: 'br', attrs: {}, look: {}, children: [] });
      else closeTo([name], name === 'table' ? [] : ['table']);
      continue;
    }
    if (c === undefined || !/[a-zA-Z]/.test(c)) {
      add('<');
      continue;
    }
    let k = i;
    while (k < n && !isSpace(source[k]) && source[k] !== '>' && source[k] !== '/') k++;
    const name = lower.slice(i, k);
    const attrs: Record<string, string> = {};
    for (;;) {
      while (k < n && (isSpace(source[k]) || source[k] === '/')) k++;
      if (k >= n || source[k] === '>') break;
      const from = k;
      while (k < n && !isSpace(source[k]) && source[k] !== '=' && source[k] !== '>' && (source[k] !== '/' || k === from)) k++;
      const key = lower.slice(from, k);
      let value = '';
      let next = k;
      while (next < n && isSpace(source[next])) next++;
      if (source[next] === '=') {
        k = next + 1;
        while (k < n && isSpace(source[k])) k++;
        const quote = source[k];
        if (quote === '"' || quote === "'") {
          const end = source.indexOf(quote, k + 1);
          value = source.slice(k + 1, end < 0 ? n : end);
          k = end < 0 ? n : end + 1;
        } else {
          const start = k;
          while (k < n && !isSpace(source[k]) && source[k] !== '>') k++;
          value = source.slice(start, k);
        }
      } else k = Math.max(next, from + 1);
      if (key && !(key in attrs)) attrs[key] = decodeEntities(value);
    }
    i = k + 1;
    if (top().name === 'head' && !IN_HEAD.has(name)) stack.pop();
    if (RAW.has(name)) {
      const end = lower.indexOf(`</${name}`, i);
      const inner = source.slice(i, end < 0 ? n : end);
      const close = end < 0 ? -1 : source.indexOf('>', end);
      i = close < 0 ? n : close + 1;
      if (name === 'style') classRules(inner, rules);
      else if (name === 'title') title ??= decodeEntities(inner).replace(/\s+/g, ' ').trim() || null;
      else if (name === 'iframe' || name === 'textarea') add({ name, attrs, look: {}, children: [] });
      else if (name === 'xmp') add({ name: 'pre', attrs, look: {}, children: [inner] });
      // Ce que la page montre quand ses scripts sont coupés : un texte à dire, pas une image de mesure d'audience.
      else if (name === 'noscript' && top().name !== 'head' && inner.replace(/<[^<>]*>/g, '').trim()) add({ name, attrs, look: { hidden: true }, children: [] });
      continue;
    }
    if (CLOSES_P.has(name)) closeTo(['p'], P_WITHIN);
    const auto = Object.hasOwn(CLOSES, name) ? CLOSES[name] : undefined;
    if (auto) closeTo(auto.ends, auto.within);
    let look: Look = {};
    for (const cls of (attrs.class ?? '').split(/\s/).slice(0, 50)) look = { ...look, ...rules.get(cls) };
    if (attrs.align && CLOSES_P.has(name)) look = { ...look, ...looksOf({ align: attrs.align.toLowerCase() }) };
    if (attrs.style) look = { ...look, ...lookOf(declarations(attrs.style)) };
    if ('hidden' in attrs) look = { ...look, hidden: true };
    const element: PageElement = { name, attrs, look, children: [] };
    add(element);
    if (!VOID.has(name) && !source.startsWith('/>', k - 1) && stack.length < DEPTH_MAX) stack.push(element);
  }
  return { root, title };
}
