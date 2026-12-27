/**
 * Analyseur et sérialiseur XML minimal, maîtrisé, pour les parties WordprocessingML (DOCX).
 * Non validant, mais strict sur la structure : balises équilibrées, attributs entre guillemets.
 * Les attributs et les nœuds non modifiés sont réémis tels quels (texte brut conservé) afin de ne
 * rien altérer du fichier d'origine en dehors des emplacements traités.
 * Ne gère ni DTD ni entités externes (refusées) : aucune résolution externe possible.
 */

export interface XmlElement {
  type: 'element';
  name: string;
  /** Attributs dans l'ordre d'origine ; valeurs brutes (entités non décodées). */
  attrs: { name: string; raw: string }[];
  children: XmlNode[];
}
export interface XmlText {
  type: 'text';
  /** Texte brut (entités non décodées). */
  raw: string;
}
/** Déclaration, commentaire, instruction de traitement, CDATA : réémis tels quels. */
export interface XmlRaw {
  type: 'raw';
  raw: string;
}
export type XmlNode = XmlElement | XmlText | XmlRaw;

export interface XmlDocument {
  /** Nœuds de premier niveau (déclaration, élément racine…). */
  nodes: XmlNode[];
}

export class XmlError extends Error {}

const NAME_RE = /[A-Za-z_][\w.:-]*/y;
const ATTR_RE = /\s*([A-Za-z_][\w.:-]*)\s*=\s*("[^"<]*"|'[^'<]*')/y;

/** Options de l'analyse (ajout de la relance 2 de L ; comportement par défaut inchangé pour tous les appelants). */
export interface ParseXmlOptions {
  /**
   * Accepter une déclaration de type SANS sous-ensemble interne (`<!DOCTYPE x PUBLIC "…" "…">`, écrite par LibreOffice
   * dans ses bibliothèques Basic) : réémise telle quelle, jamais résolue (aucune entité ni DTD chargée). Une déclaration
   * avec sous-ensemble interne (`[…]`, où se déclarent des entités) reste refusée.
   */
  externalDoctype?: boolean;
}

/** Déclaration de type sans sous-ensemble interne : `<!DOCTYPE nom (PUBLIC "…" "…" | SYSTEM "…")?>`. */
const EXTERNAL_DOCTYPE_RE = /<!DOCTYPE\s+[A-Za-z_][\w.:-]*(\s+(PUBLIC\s+("[^"]*"|'[^']*')\s+("[^"]*"|'[^']*')|PUBLIC\s+("[^"]*"|'[^']*')|SYSTEM\s+("[^"]*"|'[^']*')))?\s*>/y;

export function parseXml(text: string, options: ParseXmlOptions = {}): XmlDocument {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const root: XmlElement = { type: 'element', name: '#root', attrs: [], children: [] };
  const stack: XmlElement[] = [root];
  let i = 0;
  const fail = (msg: string): never => {
    throw new XmlError(`${msg} (position ${i})`);
  };
  while (i < src.length) {
    const lt = src.indexOf('<', i);
    const top = stack[stack.length - 1]!;
    if (lt < 0) {
      top.children.push({ type: 'text', raw: src.slice(i) });
      break;
    }
    if (lt > i) top.children.push({ type: 'text', raw: src.slice(i, lt) });
    i = lt;
    if (src.startsWith('<!--', i)) {
      const end = src.indexOf('-->', i + 4);
      if (end < 0) fail('Commentaire non terminé');
      top.children.push({ type: 'raw', raw: src.slice(i, end + 3) });
      i = end + 3;
    } else if (src.startsWith('<![CDATA[', i)) {
      const end = src.indexOf(']]>', i);
      if (end < 0) fail('Section CDATA non terminée');
      top.children.push({ type: 'raw', raw: src.slice(i, end + 3) });
      i = end + 3;
    } else if (src.startsWith('<?', i)) {
      const end = src.indexOf('?>', i);
      if (end < 0) fail('Instruction de traitement non terminée');
      top.children.push({ type: 'raw', raw: src.slice(i, end + 2) });
      i = end + 2;
    } else if (src.startsWith('<!', i)) {
      EXTERNAL_DOCTYPE_RE.lastIndex = i;
      // Une seule déclaration, avant l'élément racine (XML 1.0) : R2-L-7.
      const beforeRoot = top === root && !root.children.some((n) => n.type === 'element' || (n.type === 'raw' && n.raw.startsWith('<!DOCTYPE')));
      const m = options.externalDoctype && beforeRoot ? EXTERNAL_DOCTYPE_RE.exec(src) : null;
      if (!m) fail('Déclaration de type de document non prise en charge');
      top.children.push({ type: 'raw', raw: m![0] });
      i = EXTERNAL_DOCTYPE_RE.lastIndex;
    } else if (src.startsWith('</', i)) {
      NAME_RE.lastIndex = i + 2;
      const m = NAME_RE.exec(src);
      if (!m) fail('Balise fermante invalide');
      const name = m![0];
      const close = src.indexOf('>', i);
      if (close < 0 || src.slice(i + 2 + name.length, close).trim() !== '') fail('Balise fermante invalide');
      if (top === root || top.name !== name) fail(`Balise fermante inattendue </${name}>`);
      stack.pop();
      i = close + 1;
    } else {
      NAME_RE.lastIndex = i + 1;
      const m = NAME_RE.exec(src);
      if (!m) fail('Balise invalide');
      const el: XmlElement = { type: 'element', name: m![0], attrs: [], children: [] };
      let p = i + 1 + el.name.length;
      for (;;) {
        ATTR_RE.lastIndex = p;
        const a = ATTR_RE.exec(src);
        if (!a) break;
        el.attrs.push({ name: a[1]!, raw: a[2]!.slice(1, -1) });
        p = ATTR_RE.lastIndex;
      }
      while (p < src.length && /\s/.test(src[p]!)) p++;
      top.children.push(el);
      if (src.startsWith('/>', p)) {
        i = p + 2;
      } else if (src[p] === '>') {
        stack.push(el);
        i = p + 1;
      } else {
        fail(`Balise <${el.name}> mal formée`);
      }
    }
  }
  if (stack.length !== 1) throw new XmlError(`Balise <${stack[stack.length - 1]!.name}> non fermée`);
  if (!root.children.some((n) => n.type === 'element')) throw new XmlError('Aucun élément racine');
  return { nodes: root.children };
}

export function serializeNode(n: XmlNode): string {
  if (n.type === 'text' || n.type === 'raw') return n.raw;
  const attrs = n.attrs.map((a) => ` ${a.name}="${a.raw.replace(/"/g, '&quot;')}"`).join('');
  if (n.children.length === 0) return `<${n.name}${attrs}/>`;
  return `<${n.name}${attrs}>${n.children.map(serializeNode).join('')}</${n.name}>`;
}

export function serializeXml(doc: XmlDocument): string {
  return doc.nodes.map(serializeNode).join('');
}

/* ------------------------------------------------------------------ Aides */

/**
 * Caractères interdits par XML 1.0 (relance 1 de la mission 3, M3-L-2, M3-L-3) : contrôles U+0000 à U+001F sauf
 * tabulation, fin de ligne et retour chariot ; non-caractères U+FFFE et U+FFFF ; moitié isolée d'une paire de
 * substitution. Un fichier écrit par le produit n'en contient jamais (sinon, XML mal formé : fichier refusé à
 * l'ouverture).
 */
const XML10_FORBIDDEN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

/**
 * Texte d'une valeur écrite par un moteur de document, avant ses sauts de ligne : U+000B (saut de ligne manuel collé
 * depuis Word) et U+000C (saut de page) deviennent une fin de ligne, que le moteur écrit comme le saut de ligne de son
 * format (`w:br`, `text:line-break`, `a:br`) ; les autres caractères interdits sont retirés. Règle unique des moteurs
 * DOCX, ODF (à plat compris, export ODS) et DrawingML.
 */
export function xmlLineText(text: string): string {
  return text.replace(XML10_FORBIDDEN, (c) => (c === '\u000B' || c === '\u000C' ? '\n' : ''));
}

/**
 * Texte sans caractère interdit par XML 1.0, avant tout échappement : U+000B et U+000C deviennent une espace, les autres
 * caractères interdits sont retirés (relance 2 de la mission 3, R1-L-1 : pour un texte passé à un écrivain qui ne
 * filtre pas lui-même, ex. le nom d'une feuille de classeur).
 */
export function xmlSafeText(text: string): string {
  return text.replace(XML10_FORBIDDEN, (c) => (c === '\u000B' || c === '\u000C' ? ' ' : ''));
}

/**
 * Échappement d'un texte ou d'une valeur d'attribut XML 1.0 : `&`, `<`, `>`, `"` ; tout caractère interdit est retiré
 * (U+000B et U+000C deviennent une espace, là où aucun saut de ligne n'a de sens : attributs, textes sans mise en
 * forme). Jamais un XML mal formé.
 */
export function escapeXml(text: string): string {
  return xmlSafeText(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Vrai si un texte XML contient un caractère interdit par XML 1.0, littéral ou par référence numérique (contrôle). */
export function hasXml10ForbiddenChar(xml: string): boolean {
  XML10_FORBIDDEN.lastIndex = 0;
  if (XML10_FORBIDDEN.test(xml)) return true;
  for (const m of xml.matchAll(/&#(x[0-9a-fA-F]+|\d+);/g)) {
    const cp = m[1]!.startsWith('x') ? parseInt(m[1]!.slice(1), 16) : parseInt(m[1]!, 10);
    if ((cp < 0x20 && cp !== 0x9 && cp !== 0xa && cp !== 0xd) || cp === 0xfffe || cp === 0xffff || (cp >= 0xd800 && cp <= 0xdfff) || cp > 0x10ffff) return true;
  }
  return false;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** Numéro de signe qui n'existe pas (fichier abîmé ou fabriqué) : le signe de remplacement, plutôt qu'un arrêt. */
const signOf = (code: number): string => (code <= 0x10ffff ? String.fromCodePoint(code) : '\ufffd');

export function decodeXml(raw: string): string {
  return raw.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, e: string) => {
    if (e.startsWith('#x')) return signOf(parseInt(e.slice(2), 16));
    if (e.startsWith('#')) return signOf(parseInt(e.slice(1), 10));
    return ENTITIES[e]!;
  });
}

export function el(name: string, attrs: Record<string, string> = {}, children: XmlNode[] = []): XmlElement {
  return { type: 'element', name, attrs: Object.entries(attrs).map(([k, v]) => ({ name: k, raw: escapeXml(v) })), children };
}

export function textNode(text: string): XmlText {
  return { type: 'text', raw: escapeXml(text) };
}

export function attr(e: XmlElement, name: string): string | undefined {
  const a = e.attrs.find((x) => x.name === name);
  return a ? decodeXml(a.raw) : undefined;
}

export function elements(e: XmlElement, name?: string): XmlElement[] {
  return e.children.filter((c): c is XmlElement => c.type === 'element' && (name === undefined || c.name === name));
}

export function firstElement(e: XmlElement, name: string): XmlElement | undefined {
  return elements(e, name)[0];
}

/** Élément racine d'un document. */
export function rootElement(doc: XmlDocument): XmlElement {
  const r = doc.nodes.find((n): n is XmlElement => n.type === 'element');
  if (!r) throw new XmlError('Aucun élément racine');
  return r;
}

/** Copie profonde (pour dupliquer une ligne de tableau ou des propriétés de mise en forme). */
export function cloneNode<T extends XmlNode>(n: T): T {
  if (n.type !== 'element') return { ...n };
  return { ...n, attrs: n.attrs.map((a) => ({ ...a })), children: n.children.map(cloneNode) } as T;
}

/** Parcours en profondeur (préfixe) ; `visit` renvoie `false` pour ne pas descendre. */
export function walk(e: XmlElement, visit: (el: XmlElement, parent: XmlElement) => boolean | void): void {
  for (const c of e.children) {
    if (c.type !== 'element') continue;
    if (visit(c, e) === false) continue;
    walk(c, visit);
  }
}

/** Texte décodé d'un élément `w:t` (ou de tout élément ne contenant que du texte). */
export function innerText(e: XmlElement): string {
  return e.children.map((c) => (c.type === 'text' ? decodeXml(c.raw) : c.type === 'raw' && c.raw.startsWith('<![CDATA[') ? c.raw.slice(9, -3) : '')).join('');
}

/** Profondeur maximale d'imbrication acceptée dans une partie analysée (relance 2 de la mission 2 de L, M2R1-L-5). */
export const MAX_XML_DEPTH = 256;

/**
 * Vrai si l'élément contient des éléments imbriqués sur plus de `max` niveaux (fichier anormal ou fabriqué), mesuré
 * sans récursion : les parcours récursifs qui suivent restent bornés.
 */
export function depthExceeds(e: XmlElement, max = MAX_XML_DEPTH): boolean {
  const stack: [XmlElement, number][] = [[e, 1]];
  while (stack.length) {
    const [x, depth] = stack.pop()!;
    if (depth > max) return true;
    for (const c of x.children) if (c.type === 'element') stack.push([c, depth + 1]);
  }
  return false;
}

/** Motif lisible d'une partie trop profondément imbriquée. */
export const depthMessage = (max = MAX_XML_DEPTH) => `éléments imbriqués sur plus de ${max} niveaux (fichier anormal ou fabriqué)`;

/**
 * Même contrôle que `depthExceeds`, sur le texte XML brut, sans l'analyser (balises comptées en un seul passage,
 * valeurs d'attributs, commentaires, CDATA et instructions sautés) : pour contrôler une partie avant de la confier à un
 * lecteur qui l'analyse lui-même (relance 3 de la mission 2 de L, M2R2-L-6).
 */
export function rawDepthExceeds(text: string, max = MAX_XML_DEPTH): boolean {
  let depth = 0;
  let i = text.indexOf('<');
  while (i >= 0 && i < text.length) {
    const next = text[i + 1];
    if (text.startsWith('<!--', i)) {
      const end = text.indexOf('-->', i + 4);
      i = end < 0 ? -1 : text.indexOf('<', end + 3);
      continue;
    }
    // Instruction de traitement : jusqu'à `?>`, comme l'analyseur (M2R3-L-5).
    if (text.startsWith('<?', i)) {
      const end = text.indexOf('?>', i + 2);
      i = end < 0 ? -1 : text.indexOf('<', end + 2);
      continue;
    }
    if (text.startsWith('<![CDATA[', i)) {
      const end = text.indexOf(']]>', i + 9);
      i = end < 0 ? -1 : text.indexOf('<', end + 3);
      continue;
    }
    // Fin de la balise : premier `>` hors valeur d'attribut.
    let j = i + 1;
    let quote = '';
    for (; j < text.length; j++) {
      const c = text[j];
      if (quote) {
        if (c === quote) quote = '';
      } else if (c === '"' || c === "'") quote = c;
      else if (c === '>') break;
    }
    if (j >= text.length) return false;
    if (next === '/') depth--;
    else if (next !== '?' && next !== '!' && text[j - 1] !== '/') {
      depth++;
      if (depth > max) return true;
    }
    i = text.indexOf('<', j + 1);
  }
  return false;
}

/**
 * Nombre maximal d'éléments d'une partie analysée (écart EC-49, relance 4 de la mission 2 de L) : au-delà, la partie
 * n'est pas analysée (des millions de nœuds épuiseraient la mémoire). Une feuille de modèle au plus grand (1 000 000
 * de cellules) en compte moins de 3 000 000.
 */
export const MAX_XML_ELEMENTS = 3_000_000;

/** Vrai si le texte XML brut ouvre plus de `max` éléments (comptage linéaire des `<` suivis d'un nom), sans l'analyser. */
export function rawElementsExceed(text: string, max = MAX_XML_ELEMENTS): boolean {
  let n = 0;
  for (let i = text.indexOf('<'); i >= 0; i = text.indexOf('<', i + 1)) {
    const c = text.charCodeAt(i + 1);
    // Lettre ASCII, `_`, `:` ou caractère non ASCII : début d'un nom d'élément.
    if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95 || c === 58 || c > 127) {
      if (++n > max) return true;
    }
  }
  return false;
}

/** Motif lisible d'une partie qui compte trop d'éléments. */
export const elementsMessage = (max = MAX_XML_ELEMENTS) => `plus de ${max.toLocaleString('fr-FR')} éléments XML (fichier anormal ou fabriqué)`;

/**
 * Nombre de nœuds d'un texte XML brut (octets UTF-8 ou UTF-16, ou chaîne), sans l'analyser, en un seul passage
 * (écart EC-49, relance 5 de la mission 2 de L) : chaque élément, commentaire, instruction de traitement, section CDATA
 * ou déclaration, chaque attribut (`=` dans une balise, hors valeurs) et chaque suite de texte entre deux balises compte
 * pour un nœud. Décompte arrêté dès que `stopAbove` est dépassé.
 */
export function rawNodeCount(data: Uint8Array, stopAbove = Number.POSITIVE_INFINITY): number {
  const b = data;
  const n = b.length;
  const find = (seq: number[], from: number) => {
    for (let k = from; k <= n - seq.length; k++) {
      let ok = true;
      for (let m = 0; m < seq.length; m++) if (b[k + m] !== seq[m]) {
        ok = false;
        break;
      }
      if (ok) return k;
    }
    return -1;
  };
  const COMMENT_END = [45, 45, 62]; // -->
  const PI_END = [63, 62]; // ?>
  const CDATA_END = [93, 93, 62]; // ]]>
  let count = 0;
  let i = 0;
  while (i < n) {
    if (b[i] !== 60) {
      // Suite de texte (y compris espaces) jusqu'à la prochaine balise.
      let j = i;
      while (j < n && b[j] !== 60) j++;
      count++;
      if (count > stopAbove) return count;
      i = j;
      continue;
    }
    const next = b[i + 1];
    if (next === 33 && b[i + 2] === 45 && b[i + 3] === 45) {
      count++;
      const end = find(COMMENT_END, i + 4);
      i = end < 0 ? n : end + 3;
    } else if (next === 33 && b[i + 2] === 91) {
      count++;
      const end = find(CDATA_END, i + 3);
      i = end < 0 ? n : end + 3;
    } else if (next === 63) {
      count++;
      const end = find(PI_END, i + 2);
      i = end < 0 ? n : end + 2;
    } else {
      if (next !== 47) count++; // balise ouvrante ou déclaration ; une balise fermante ne crée pas de nœud
      let j = i + 1;
      let quote = 0;
      for (; j < n; j++) {
        const c = b[j]!;
        if (quote) {
          if (c === quote) quote = 0;
        } else if (c === 34 || c === 39) quote = c;
        else if (c === 61) count++;
        else if (c === 62) break;
      }
      i = j + 1;
    }
    if (count > stopAbove) return count;
  }
  return count;
}
