/**
 * Lecture d'une feuille simple d'un classeur XLSX (UC-06), sans dépendance : les parties XML du classeur (extraites
 * du ZIP par le backend) sont analysées avec l'analyseur maîtrisé du noyau (`core/documents/xml.ts`, sans DTD).
 * Chaque cellule est rendue sous forme de texte, puis convertie par les mêmes règles que le CSV :
 * - texte partagé ou en ligne → texte (échappement `_xHHHH_` des classeurs décodé) ; booléen → « VRAI »/« FAUX » ; erreur de formule (`#N/A`…) → texte (signalé
 *   à la conversion) ; formule → dernière valeur calculée enregistrée par le tableur ;
 * - nombre → écriture décimale du fichier (point décimal) ;
 * - nombre au format date (formats intégrés de date, ou format personnalisé contenant jour/mois/année) →
 *   `AAAA-MM-JJ`, suivi de l'heure si elle n'est pas minuit (l'import la refuse alors explicitement).
 * Non pris en charge (limites documentées) : cellules fusionnées (valeur dans la première cellule seulement), mise en
 * forme conditionnelle, plusieurs tableaux dans une même feuille, calcul des formules (valeur enregistrée seulement).
 */
import { PosError } from '../contracts/errors';
import { attr, decodeXml, innerText, parseXml, rootElement, type XmlElement } from '../documents/xml';
import { formatCount, type CsvIssue, type CsvParseResult, type CsvRecord } from './csv';

const localName = (name: string): string => (name.includes(':') ? name.slice(name.indexOf(':') + 1) : name);

function children(e: XmlElement, name: string): XmlElement[] {
  return e.children.filter((c): c is XmlElement => c.type === 'element' && localName(c.name) === name);
}

/**
 * Éléments `name` sous `e`, dans l'ordre du document, sans descendre dans un élément trouvé ni dans ceux de `skip`.
 * Parcours itératif (revue de la mission 2 de L, M2R2-L-6) : un classeur imbriqué sur 20 000 niveaux dépassait la pile.
 */
function descendants(e: XmlElement, name: string, skip: string[] = []): XmlElement[] {
  const out: XmlElement[] = [];
  const stack: { el: XmlElement; next: number }[] = [{ el: e, next: 0 }];
  while (stack.length > 0) {
    const top = stack[stack.length - 1]!;
    const c = top.el.children[top.next++];
    if (c === undefined) {
      stack.pop();
      continue;
    }
    if (c.type !== 'element') continue;
    const n = localName(c.name);
    if (skip.includes(n)) continue;
    if (n === name) out.push(c);
    else stack.push({ el: c, next: 0 });
  }
  return out;
}

function attrLocal(e: XmlElement, name: string): string | undefined {
  const a = e.attrs.find((x) => localName(x.name) === name);
  return a ? attr(e, a.name) : undefined;
}

export interface XlsxSheetRef {
  name: string;
  /** Chemin de la partie dans l'archive (ex. `xl/worksheets/sheet1.xml`). */
  path: string;
}

/** Feuilles du classeur (dans l'ordre des onglets) et système de dates (1900 ou 1904). */
export function workbookSheets(workbookXml: string, relsXml: string): { sheets: XlsxSheetRef[]; date1904: boolean } {
  const rels = new Map<string, string>();
  for (const r of descendants(rootElement(parseXml(relsXml)), 'Relationship')) {
    const id = attrLocal(r, 'Id');
    const target = attrLocal(r, 'Target');
    if (id && target) rels.set(id, target);
  }
  const wb = rootElement(parseXml(workbookXml));
  const pr = descendants(wb, 'workbookPr')[0];
  const date1904 = pr ? ['1', 'true'].includes(attrLocal(pr, 'date1904') ?? '') : false;
  const sheets: XlsxSheetRef[] = [];
  for (const sh of descendants(wb, 'sheet')) {
    const name = attrLocal(sh, 'name') ?? `Feuille ${sheets.length + 1}`;
    const target = rels.get(attrLocal(sh, 'id') ?? '');
    if (!target) continue;
    sheets.push({ name, path: resolvePartPath(target) });
  }
  return { sheets, date1904 };
}

/** Chemin d'une partie cible d'une relation de `xl/workbook.xml`. */
function resolvePartPath(target: string): string {
  const parts = (target.startsWith('/') ? target.slice(1) : `xl/${target}`).split('/');
  const out: string[] = [];
  for (const p of parts) {
    if (p === '..') out.pop();
    else if (p !== '.' && p !== '') out.push(p);
  }
  return out.join('/');
}

/**
 * Texte d'une cellule de classeur (type `ST_Xstring`) : `_xHHHH_` désigne le caractère U+HHHH (`_x005F_` : le trait
 * bas), comme dans les tableurs. Inverse : `encodeXstring` (`core/connectors/xlsx-sheet.ts`, revue NOUVEAU-D-5).
 */
export function decodeXstring(s: string): string {
  return s.includes('_x') ? s.replace(/_x([0-9A-Fa-f]{4})_/g, (_, h: string) => String.fromCharCode(parseInt(h, 16))) : s;
}

/** Table des textes partagés (texte enrichi concaténé, indications phonétiques ignorées). */
export function sharedStrings(xml: string): string[] {
  return children(rootElement(parseXml(xml)), 'si').map((si) =>
    decodeXstring(
      descendants(si, 't', ['rPh', 'phoneticPr'])
        .map((t) => innerText(t))
        .join(''),
    ),
  );
}

/** Formats de nombre intégrés d'Excel qui représentent une date (avec ou sans heure). */
const BUILTIN_DATE_FORMATS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58]);

/**
 * Un format personnalisé est une date s'il contient un jeton jour (`d`) ou année (`y`), hors texte entre guillemets,
 * crochets et caractères échappés (les codes de format XLSX sont enregistrés avec ces jetons quelle que soit la langue).
 */
export function isDateFormat(code: string): boolean {
  const cleaned = code
    .replace(/"[^"]*"/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\\./g, '')
    .toLowerCase();
  return /[dy]/.test(cleaned);
}

/** Index des styles de cellule (`cellXfs`) dont le format de nombre est une date. */
export function dateStyles(stylesXml: string): Set<number> {
  const root = rootElement(parseXml(stylesXml));
  const custom = new Map<number, string>();
  for (const f of descendants(root, 'numFmt')) custom.set(Number(attrLocal(f, 'numFmtId')), attrLocal(f, 'formatCode') ?? '');
  const xfs = descendants(root, 'cellXfs')[0];
  const result = new Set<number>();
  if (!xfs) return result;
  children(xfs, 'xf').forEach((xf, index) => {
    const id = Number(attrLocal(xf, 'numFmtId') ?? 0);
    if (BUILTIN_DATE_FORMATS.has(id) || (custom.has(id) && isDateFormat(custom.get(id)!))) result.add(index);
  });
  return result;
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Numéro de série de date → `AAAA-MM-JJ` (suivi de ` HH:MM:SS` si l'heure n'est pas minuit). Système 1900 : le
 * tableur compte un 29 février 1900 inexistant (numéro 60), rendu tel quel pour être refusé à la conversion.
 */
export function serialToIso(serial: number, date1904: boolean): string {
  const days = Math.floor(serial);
  const seconds = Math.round((serial - days) * 86400);
  let iso: string;
  if (!date1904 && days === 60) iso = '1900-02-29';
  else {
    const base = date1904 ? Date.UTC(1904, 0, 1) : days < 60 ? Date.UTC(1899, 11, 31) : Date.UTC(1899, 11, 30);
    const d = new Date(base + days * 86_400_000);
    iso = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  }
  if (seconds === 0 || seconds === 86400) return iso;
  return `${iso} ${pad(Math.floor(seconds / 3600))}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;
}

function columnIndex(ref: string): number | null {
  const m = /^([A-Z]{1,3})\d*$/.exec(ref.toUpperCase());
  if (!m) return null;
  let n = 0;
  for (const ch of m[1]!) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/**
 * Nombre maximal de cellules rendues pour une feuille, cellules vides intercalées comprises (revue de la mission 2 de L,
 * M2-L-2) : une cellule placée en colonne XFD coûte 16 384 cases par ligne ; sans borne, un classeur de 100 Ko épuisait
 * la mémoire du processus principal (import, connecteurs, modèles de classeurs).
 */
export const MAX_SHEET_CELLS = 2_000_000;

const NAME = '[A-Za-z_][\\w.-]*';
/** Élément qui porte une valeur de cellule : valeur, texte en ligne, formule (MC19-R-1). */
const VALUE = `<(?:${NAME}:)?(?:v|is|f)[\\s/>]`;
/** Commentaire, section CDATA, instruction, déclaration `<!…>` : sautés ou refusés par `nextTag`, jamais pris pour une balise. */
const SECTION = '<!--|<!\\[CDATA\\[|<\\?|<!';
/** Début de balise ouvrante ou fermante ; nom écrit comme le lit l'analyseur (`core/documents/xml.ts`). */
const TAG = new RegExp(`${SECTION}|<(\\/?)([A-Za-z_][\\w.:-]*)`, 'g');
/** Attribut d'une balise ouvrante et fin d'une balise fermante, mêmes règles que l'analyseur. */
const ATTR = /\s*([A-Za-z_][\w.:-]*)\s*=\s*("[^"<]*"|'[^'<]*')/y;
const END_REST = /\s*>/y;

/**
 * Prochaine balise `re` (expression globale `SECTION|motif`) à partir de `from`, hors commentaires, sections CDATA et
 * instructions, qui sont sautés (MC19-M-1 : un commentaire faisait renoncer à la coupe et analyser toute la feuille).
 * `null` : aucune ; `undefined` : texte non sûr (section non refermée, déclaration `<!…>` telle qu'une DTD), l'appelant
 * renonce alors à la coupe.
 */
function nextTag(xml: string, re: RegExp, from: number): RegExpExecArray | null | undefined {
  re.lastIndex = from;
  for (let m = re.exec(xml); m; m = re.exec(xml)) {
    const close = m[0] === '<!--' ? '-->' : m[0] === '<![CDATA[' ? ']]>' : m[0] === '<?' ? '?>' : m[0] === '<!' ? null : '';
    if (close === '') return m;
    const e = close === null ? -1 : xml.indexOf(close, m.index + (m[0] === '<?' ? 1 : m[0].length));
    if (e < 0) return undefined;
    re.lastIndex = e + close!.length;
  }
  return null;
}

function firstTag(xml: string, target: string, from: number): RegExpExecArray | null | undefined {
  return nextTag(xml, new RegExp(`${SECTION}|${target}`, 'g'), from);
}

/** Suite d'une balise ouvrante à partir de `from` (après son nom) : attributs, fin, élément vide ; `null` si mal formée. */
function startTagRest(xml: string, from: number): { attrs: { name: string; raw: string }[]; end: number; empty: boolean } | null {
  const attrs: { name: string; raw: string }[] = [];
  let p = from;
  for (;;) {
    ATTR.lastIndex = p;
    const a = ATTR.exec(xml);
    if (!a) break;
    attrs.push({ name: a[1]!, raw: a[2]!.slice(1, -1) });
    p = ATTR.lastIndex;
  }
  while (p < xml.length && /\s/.test(xml[p]!)) p++;
  if (xml.startsWith('/>', p)) return { attrs, end: p + 2, empty: true };
  return xml[p] === '>' ? { attrs, end: p + 1, empty: false } : null;
}

/** Préfixe → espace de noms en vigueur (`''` : espace par défaut). */
type NsScope = ReadonlyMap<string, string>;
const NO_NS: NsScope = new Map();

/** Espaces de noms en vigueur sur un élément : ceux de son parent, plus ses déclarations `xmlns` et `xmlns:p`. */
function withDecls(scope: NsScope, attrs: readonly { name: string; raw: string }[]): NsScope {
  let out: Map<string, string> | null = null;
  for (const a of attrs) {
    if (a.name !== 'xmlns' && !a.name.startsWith('xmlns:')) continue;
    let uri = a.raw;
    try {
      uri = decodeXml(a.raw);
    } catch {
      // Entité numérique hors plage : valeur brute, comparée telle quelle.
    }
    out ??= new Map(scope);
    out.set(a.name === 'xmlns' ? '' : a.name.slice(6), uri);
  }
  return out ?? scope;
}

/** Espace de noms d'un nom qualifié ; un préfixe non déclaré vaut pour lui-même (jamais égal à un espace déclaré). */
function nsOf(qname: string, scope: NsScope): string {
  const i = qname.indexOf(':');
  const prefix = i < 0 ? '' : qname.slice(0, i);
  return scope.get(prefix) ?? (prefix === '' ? '' : `\u0000${prefix}`);
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const closeRes = new Map<string, RegExp>();

/**
 * Balise fermante de l'élément `qname` ouvert, à `depth` niveaux d'éléments de même nom, à partir de `from` : seules
 * les balises de ce nom comptent (document bien formé), le reste est sauté par l'expression régulière. `null` : non
 * refermé ; `undefined` : texte non sûr ou balise mal formée.
 */
function closeOf(xml: string, qname: string, from: number, depth = 1): { start: number; end: number } | null | undefined {
  let re = closeRes.get(qname);
  if (!re) {
    const q = escapeRe(qname);
    re = new RegExp(`${SECTION}|<(?:(\\/)${q}\\s*>|${q}(?=[\\s/>]))`, 'g');
    if (closeRes.size < 64) closeRes.set(qname, re);
  }
  let p = from;
  for (;;) {
    const m = nextTag(xml, re, p);
    if (!m) return m;
    if (m[1]) {
      if (--depth === 0) return { start: m.index, end: m.index + m[0].length };
      p = m.index + m[0].length;
      continue;
    }
    const t = startTagRest(xml, m.index + m[0].length);
    if (!t) return undefined;
    if (!t.empty) depth++;
    p = t.end;
  }
}

/**
 * Texte de la feuille coupé avant sa ligne numéro `maxRows + 1` (EC-58, MC18-R-1) : une feuille plus longue n'est plus
 * analysée en entier (l'arbre XML d'un million de lignes coûtait plus d'un gigaoctet au processus principal). Une ligne
 * est un élément `row` enfant direct de `sheetData`, dans l'espace de noms de `sheetData` (`isSheetRow`, comme la
 * lecture complète) : ni les `xdr:row` d'ancrage écrits après `sheetData` (MC18-XLSX-1), ni un élément nommé `row`
 * imbriqué dans une ligne (`extLst`) ou d'un autre espace de noms (MC19-M-8). Le contenu de chaque enfant de `sheetData`
 * est sauté sans être analysé. Prudence : au-delà de `maxRows` enfants de `sheetData` qui ne sont pas des lignes (non
 * conformes), coupe aussi, pour qu'une feuille fabriquée de millions d'éléments étrangers ne soit jamais analysée en
 * entier. Les éléments ouverts autour des lignes (`sheetData` et tous ses ancêtres, MC18-XLSX-2) sont refermés ; ce qui
 * suit les lignes (fusions, mise en page) n'est pas lu. Commentaires, sections CDATA et instructions sont sautés
 * (« <row » n'y est que du texte) ; une déclaration `<!…>` (DTD), une section non refermée ou une balise mal formée :
 * `null` (lecture complète, bornée par `maxCells`, que l'analyseur refuse alors). `blankTail` : aucune valeur de cellule
 * ne suit la coupe dans `sheetData` (MC19-R-1).
 */
function cutSheetXml(xml: string, maxRows: number): { xml: string; truncated: boolean; blankTail: boolean } | null {
  // Éléments ouverts jusqu'à `sheetData` (le premier, dans l'ordre du document, comme `sheetDataOf`).
  const open: { name: string; scope: NsScope }[] = [];
  let p = 0;
  let data: { name: string; scope: NsScope; ns: string } | null = null;
  while (!data) {
    const m = nextTag(xml, TAG, p);
    if (!m) return null;
    if (m[1]) {
      END_REST.lastIndex = m.index + m[0].length;
      if (!END_REST.test(xml) || open.pop()?.name !== m[2]) return null;
      p = END_REST.lastIndex;
      continue;
    }
    const t = startTagRest(xml, m.index + m[0].length);
    if (!t) return null;
    const scope = withDecls(open.at(-1)?.scope ?? NO_NS, t.attrs);
    if (open.length > 0 && localName(m[2]!) === 'sheetData') {
      if (t.empty) return { xml, truncated: false, blankTail: false };
      data = { name: m[2]!, scope, ns: nsOf(m[2]!, scope) };
    }
    if (!t.empty) open.push({ name: m[2]!, scope });
    p = t.end;
  }
  // Enfants directs de `sheetData`, chacun sauté jusqu'à sa balise fermante.
  let rows = 0;
  let others = 0;
  for (;;) {
    const m = nextTag(xml, TAG, p);
    if (!m) return null;
    if (m[1]) {
      // Fin de `sheetData` : toutes les lignes tiennent dans la borne.
      END_REST.lastIndex = m.index + m[0].length;
      return END_REST.test(xml) && m[2] === data.name ? { xml, truncated: false, blankTail: false } : null;
    }
    const t = startTagRest(xml, m.index + m[0].length);
    if (!t) return null;
    const row = isSheetRow(m[2]!, withDecls(data.scope, t.attrs), data.ns);
    if (row ? ++rows > maxRows : ++others > maxRows) {
      const end = closeOf(xml, data.name, m.index);
      if (!end) return null;
      const value = firstTag(xml, VALUE, m.index);
      if (value === undefined) return null;
      const closing = open.map((o) => `</${o.name}>`).reverse().join('');
      return { xml: `${xml.slice(0, m.index)}${closing}`, truncated: true, blankTail: value === null || value.index > end.start };
    }
    if (t.empty) {
      p = t.end;
      continue;
    }
    const close = closeOf(xml, m[2]!, t.end);
    if (!close) return null;
    p = close.end;
  }
}

/** Ligne de la feuille : élément `row` dans l'espace de noms de `sheetData` (`scope` : espaces en vigueur sur l'élément). */
const isSheetRow = (qname: string, scope: NsScope, dataNs: string): boolean => localName(qname) === 'row' && nsOf(qname, scope) === dataNs;

/**
 * Premier élément `sheetData` sous la racine (ordre du document, comme la coupe) et espaces de noms en vigueur sur lui.
 * Parcours itératif, comme `descendants`.
 */
function sheetDataOf(root: XmlElement): { data: XmlElement; scope: NsScope } | null {
  const stack: { el: XmlElement; next: number; scope: NsScope }[] = [{ el: root, next: 0, scope: withDecls(NO_NS, root.attrs) }];
  while (stack.length > 0) {
    const top = stack[stack.length - 1]!;
    const c = top.el.children[top.next++];
    if (c === undefined) {
      stack.pop();
      continue;
    }
    if (c.type !== 'element') continue;
    const scope = withDecls(top.scope, c.attrs);
    if (localName(c.name) === 'sheetData') return { data: c, scope };
    stack.push({ el: c, next: 0, scope });
  }
  return null;
}

/** Lignes de `sheetData` : enfants directs `row` de son espace de noms (MC19-M-8), dans l'ordre du document. */
function sheetRows(data: XmlElement, scope: NsScope): XmlElement[] {
  const ns = nsOf(data.name, scope);
  return data.children.filter((c): c is XmlElement => c.type === 'element' && isSheetRow(c.name, withDecls(scope, c.attrs), ns));
}

const hasValue = (row: XmlElement): boolean => children(row, 'c').some((c) => ['v', 'is', 'f'].some((n) => children(c, n).length > 0));

/**
 * Lignes d'une feuille, cellules rendues en texte ; numéro de ligne = numéro de ligne du tableur. Une ligne est un
 * élément `row` enfant direct de `sheetData`, dans l'espace de noms de `sheetData` (MC19-M-8). `maxRows` (EC-58) :
 * lecture arrêtée après ce nombre de lignes (lignes vides écrites dans le fichier comprises) ; s'il en reste, le
 * résultat porte `truncated` (même sens que `parseCsv`) et l'appelant le refuse ou l'annonce, jamais en silence ;
 * `blankTail` en plus si aucune des lignes restantes ne porte de valeur (MC19-R-1).
 */
export function readSheet(
  sheetXml: string,
  strings: string[],
  dates: Set<number>,
  date1904: boolean,
  opts: { maxCells?: number; maxRows?: number } = {},
): CsvParseResult {
  const maxCells = opts.maxCells ?? MAX_SHEET_CELLS;
  let xml = sheetXml;
  let truncated = false;
  let blankTail = false;
  if (opts.maxRows !== undefined) {
    const cut = cutSheetXml(sheetXml, opts.maxRows);
    if (cut !== null && cut.truncated) {
      xml = cut.xml;
      truncated = true;
      blankTail = cut.blankTail;
    }
  }
  const found = sheetDataOf(rootElement(parseXml(xml)));
  const records: CsvRecord[] = [];
  const issues: CsvIssue[] = [];
  const done = (): CsvParseResult => (truncated ? { records, issues, truncated: true, ...(blankTail ? { blankTail: true as const } : {}) } : { records, issues });
  if (!found) return done();
  let expectedRow = 1;
  let total = 0;
  for (const row of sheetRows(found.data, found.scope)) {
    // Lecture complète (coupe non sûre) : la borne s'applique quand même, sans gain de mémoire ; les lignes restantes
    // sont seulement examinées pour `blankTail`.
    if (opts.maxRows !== undefined && records.length >= opts.maxRows) {
      truncated = true;
      blankTail = !hasValue(row);
      if (!blankTail) break;
      continue;
    }
    const line = Number(attrLocal(row, 'r') ?? expectedRow);
    expectedRow = line + 1;
    const cells: string[] = [];
    let next = 0;
    for (const c of children(row, 'c')) {
      const ref = attrLocal(c, 'r');
      const col = ref ? columnIndex(ref) : next;
      if (col === null) {
        issues.push({ line, message: `Ligne ${line} : référence de cellule illisible (${ref}).` });
        continue;
      }
      next = col + 1;
      const type = attrLocal(c, 't') ?? 'n';
      const v = children(c, 'v')[0];
      const raw = v ? innerText(v) : '';
      let text = '';
      if (type === 's') {
        const s = strings[Number(raw)];
        if (s === undefined) issues.push({ line, message: `Ligne ${line} : texte partagé introuvable (${ref ?? ''}).` });
        text = s ?? '';
      } else if (type === 'inlineStr') {
        const is = children(c, 'is')[0];
        text = is ? decodeXstring(descendants(is, 't', ['rPh']).map((t) => innerText(t)).join('')) : '';
      } else if (type === 'b') {
        text = raw === '1' ? 'VRAI' : raw === '0' ? 'FAUX' : raw;
      } else if (type === 'n' && raw !== '' && dates.has(Number(attrLocal(c, 's') ?? 0)) && Number.isFinite(Number(raw))) {
        text = serialToIso(Number(raw), date1904);
      } else if (type === 'd') {
        // Date ISO 8601 enregistrée telle quelle (`t="d"`) : minuit rendu comme une date seule (revue NOUVEAU-D-11).
        const m = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}:\d{2})(?:\.\d+)?Z?)?$/.exec(raw);
        text = m ? (m[2] && m[2] !== '00:00:00' ? `${m[1]} ${m[2]}` : m[1]!) : raw;
      } else if (type === 'str') {
        text = decodeXstring(raw);
      } else {
        text = raw; // nombre (écriture du fichier), texte de formule (`str`), erreur (`e`)
      }
      if (col >= cells.length) {
        total += col + 1 - cells.length;
        if (total > maxCells) {
          throw new PosError(
            'VALIDATION',
            `Feuille trop grande : plus de ${formatCount(maxCells)} cellules à lire (atteint à la ligne ${line}, cellule ${ref ?? col + 1}). Réduisez la zone utilisée du classeur (lignes ou colonnes vides mises en forme) ou découpez-le.`,
            { line, cell: ref ?? null, maxCells },
          );
        }
      }
      while (cells.length < col) cells.push('');
      cells[col] = text;
    }
    records.push({ line, cells });
  }
  return done();
}
