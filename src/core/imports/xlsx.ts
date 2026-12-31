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
import { isAmbiguousThousands } from '../domain/values';
import { depthError, sizeError } from '../documents/active-content';
import { attr, innerText, MAX_XML_ELEMENTS, parseXml, rawDepthExceeds, rawElementsExceed, rootElement, type XmlElement } from '../documents/xml';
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

/**
 * Analyse une partie compagnon du classeur (`workbook.xml`, ses relations, `sharedStrings.xml`, `styles.xml`)
 * avec les mêmes gardes que l'adaptateur des modèles (`backend/modules/documents/xlsx.ts`) : profondeur et nombre
 * d'éléments mesurés sur le texte brut, sans construire d'arbre — une partie hostile (gros fichier de textes
 * partagés, imbrication profonde) est refusée avant l'analyse complète (SEC-E-2). La feuille elle-même garde son
 * budget propre dans `readSheet` (IMP-6), aligné sur sa borne de cellules.
 */
function partXml(text: string, part: string): XmlElement {
  if (rawDepthExceeds(text)) throw depthError(part);
  if (rawElementsExceed(text)) throw sizeError(part);
  return rootElement(parseXml(text));
}

export interface XlsxSheetRef {
  name: string;
  /** Chemin de la partie dans l'archive (ex. `xl/worksheets/sheet1.xml`). */
  path: string;
}

/** Feuilles du classeur (dans l'ordre des onglets) et système de dates (1900 ou 1904). */
export function workbookSheets(workbookXml: string, relsXml: string): { sheets: XlsxSheetRef[]; date1904: boolean } {
  const rels = new Map<string, string>();
  for (const r of descendants(partXml(relsXml, 'xl/_rels/workbook.xml.rels'), 'Relationship')) {
    const id = attrLocal(r, 'Id');
    const target = attrLocal(r, 'Target');
    if (id && target) rels.set(id, target);
  }
  const wb = partXml(workbookXml, 'xl/workbook.xml');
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
  return children(partXml(xml, 'xl/sharedStrings.xml'), 'si').map((si) =>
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
    .replace(/\[[^\]]*\]?/g, (b) => (b.endsWith(']') ? '' : b))
    .replace(/\\./g, '')
    .toLowerCase();
  return /[dy]/.test(cleaned);
}

/** Index des styles de cellule (`cellXfs`) dont le format de nombre est une date. */
export function dateStyles(stylesXml: string): Set<number> {
  const root = partXml(stylesXml, 'xl/styles.xml');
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
/** Commentaire, section CDATA, instruction, déclaration `<!…>` : sautés ou refusés par `nextTag`, jamais pris pour une balise. */
const SECTION = '<!--|<!\\[CDATA\\[|<\\?|<!';
/**
 * Expressions fixes, compilées une fois (revue IMP-3 : aucune expression compilée à partir d'un nom lu dans le fichier).
 * `TAG` : toute balise ouvrante ou fermante, nom écrit comme le lit l'analyseur (`core/documents/xml.ts`) ; `ROW_TAG` et
 * `SHEET_DATA_TAG` : balises de nom local `row` ou `sheetData` (tout préfixe), pour sauter une ligne sans s'arrêter à
 * chacune de ses cellules ; `VALUE_TAG` : élément qui porte une valeur de cellule (valeur, texte en ligne, formule,
 * MC19-R-1).
 */
const TAG = new RegExp(`${SECTION}|<(\\/?)([A-Za-z_][\\w.:-]*)`, 'g');
const ROW_TAG = new RegExp(`${SECTION}|<(\\/?)((?:${NAME}:)?row)(?=[\\s/>])`, 'g');
const SHEET_DATA_TAG = new RegExp(`${SECTION}|<(\\/?)((?:${NAME}:)?sheetData)(?=[\\s/>])`, 'g');
/** Mêmes balises sans préfixe (cas courant) : la recherche ne tente pas un préfixe à chaque cellule, aussi rapide qu'avant. */
const ROW_PLAIN = new RegExp(`${SECTION}|<(\\/?)(row)(?=[\\s/>])`, 'g');
const SHEET_DATA_PLAIN = new RegExp(`${SECTION}|<(\\/?)(sheetData)(?=[\\s/>])`, 'g');
/** Expression fixe qui rend les balises de nom `name` (et d'autres, écartées par `closeOf`). */
const tagsOf = (name: string): RegExp =>
  name === 'row' ? ROW_PLAIN : name === 'sheetData' ? SHEET_DATA_PLAIN : localName(name) === 'row' ? ROW_TAG : localName(name) === 'sheetData' ? SHEET_DATA_TAG : TAG;
const VALUE_TAG = new RegExp(`${SECTION}|<(?:${NAME}:)?(?:v|is|f)[\\s/>]`, 'g');
/** Attribut d'une balise ouvrante, blancs, fin d'une balise fermante : mêmes règles que l'analyseur. */
const ATTR = /\s*[A-Za-z_][\w.:-]*\s*=\s*(?:"[^"<]*"|'[^'<]*')/y;
const SPACES = /\s*/y;
const END_REST = /\s*>/y;

/**
 * Prochaine balise de `re` (expression globale `SECTION|motif`) à partir de `from`, hors commentaires, sections CDATA et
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

/** Fin d'une balise ouvrante dont le nom finit à `from` (après ses attributs), élément vide ou non ; `null` si mal formée. */
function startTagEnd(xml: string, from: number): { end: number; empty: boolean } | null {
  let p = from;
  for (;;) {
    ATTR.lastIndex = p;
    if (!ATTR.test(xml)) break;
    p = ATTR.lastIndex;
  }
  SPACES.lastIndex = p;
  SPACES.test(xml);
  p = SPACES.lastIndex;
  if (xml.startsWith('/>', p)) return { end: p + 2, empty: true };
  return xml[p] === '>' ? { end: p + 1, empty: false } : null;
}

/**
 * Balise fermante de l'élément `name` ouvert juste avant `from`. `re` (`tagsOf`) rend les balises de même nom local
 * ou toutes (`TAG`) ; seules celles dont le nom est égal à `name` changent la profondeur (document bien formé).
 * `null` : non refermé ; `undefined` : texte non sûr ou balise mal formée.
 */
function closeOf(xml: string, re: RegExp, name: string, from: number): { start: number; end: number } | null | undefined {
  let depth = 1;
  let p = from;
  for (;;) {
    const m = nextTag(xml, re, p);
    if (!m) return m;
    p = m.index + m[0].length;
    if (m[2] !== name) continue;
    if (m[1]) {
      END_REST.lastIndex = p;
      if (!END_REST.test(xml)) return undefined;
      p = END_REST.lastIndex;
      if (--depth === 0) return { start: m.index, end: p };
      continue;
    }
    const t = startTagEnd(xml, p);
    if (!t) return undefined;
    if (!t.empty) depth++;
    p = t.end;
  }
}

/**
 * Ligne de la feuille : enfant direct de `sheetData` de nom local `row`, quel que soit son préfixe ou son espace de noms
 * (règle de la lecture complète, `children(data, 'row')`, inchangée depuis `0c4288b` ; revue IMP-4).
 */
const isRowName = (name: string): boolean => localName(name) === 'row';

/**
 * Premier `sheetData` ouvert du texte (le premier sous la racine, dans l'ordre du document, comme `descendants`) :
 * noms des éléments ouverts jusqu'à lui compris, et position après sa balise ouvrante. `'empty'` : `<sheetData/>`
 * écrit vide, aucun enfant à parcourir ; `null` : introuvable ou texte non sûr (déclaration `<!…>` telle qu'une DTD,
 * section non refermée, balise mal formée) — l'appelant choisit alors la conduite prudente.
 */
function openSheetData(xml: string): { open: string[]; data: string; p: number } | 'empty' | null {
  const open: string[] = [];
  let p = 0;
  for (;;) {
    const m = nextTag(xml, TAG, p);
    if (!m) return null;
    p = m.index + m[0].length;
    if (m[1]) {
      END_REST.lastIndex = p;
      if (!END_REST.test(xml) || open.pop() !== m[2]) return null;
      p = END_REST.lastIndex;
      continue;
    }
    const t = startTagEnd(xml, p);
    if (!t) return null;
    p = t.end;
    const isData = open.length > 0 && localName(m[2]!) === 'sheetData';
    if (t.empty) {
      if (isData) return 'empty';
      continue;
    }
    open.push(m[2]!);
    if (isData) return { open, data: m[2]!, p };
  }
}

/**
 * Texte de la feuille coupé avant sa ligne numéro `maxRows + 1` (EC-58, MC18-R-1) : une feuille plus longue n'est plus
 * analysée en entier (l'arbre XML d'un million de lignes coûtait plus d'un gigaoctet au processus principal). Une ligne
 * est un enfant direct de `sheetData` de nom local `row` (`isRowName`, même règle que la lecture complète) : ni les
 * `xdr:row` d'ancrage écrits après `sheetData` (MC18-XLSX-1), ni un élément nommé `row` imbriqué dans une ligne
 * (`extLst`, MC19-M-8). Le contenu de chaque enfant de `sheetData` est sauté jusqu'à sa balise fermante, sans analyse et
 * sans expression compilée par nom (IMP-3) ; aucune portée d'espaces de noms n'est tenue (IMP-1). Prudence : au-delà de
 * `maxRows` enfants de `sheetData` qui ne sont pas des lignes (non conformes), coupe aussi, pour qu'une feuille fabriquée
 * de millions d'éléments étrangers ne soit jamais analysée en entier. Les éléments ouverts autour des lignes
 * (`sheetData` et tous ses ancêtres, MC18-XLSX-2) sont refermés ; ce qui suit les lignes (fusions, mise en page) n'est
 * pas lu. Commentaires, sections CDATA et instructions sont sautés (« <row » n'y est que du texte) ; une déclaration
 * `<!…>` (DTD), une section non refermée ou une balise mal formée : `null` (lecture complète, bornée par `maxCells`, que
 * l'analyseur refuse alors). `blankTail` : aucune valeur de cellule ne suit la coupe dans `sheetData` (MC19-R-1).
 */
function cutSheetXml(xml: string, maxRows: number): { xml: string; truncated: boolean; blankTail: boolean } | null {
  const head = openSheetData(xml);
  if (head === null) return null;
  if (head === 'empty') return { xml, truncated: false, blankTail: false };
  const { open, data } = head;
  let p = head.p;
  // Enfants directs de `sheetData`, chacun sauté jusqu'à sa balise fermante.
  let rows = 0;
  let others = 0;
  for (;;) {
    const m = nextTag(xml, TAG, p);
    if (!m) return null;
    p = m.index + m[0].length;
    if (m[1]) {
      // Fin de `sheetData` : toutes les lignes tiennent dans la borne.
      END_REST.lastIndex = p;
      return END_REST.test(xml) && m[2] === data ? { xml, truncated: false, blankTail: false } : null;
    }
    const row = isRowName(m[2]!);
    if (row ? ++rows > maxRows : ++others > maxRows) {
      const end = closeOf(xml, tagsOf(data), data, m.index);
      if (!end) return null;
      const value = nextTag(xml, VALUE_TAG, m.index);
      if (value === undefined) return null;
      const closing = open.map((name) => `</${name}>`).reverse().join('');
      return { xml: `${xml.slice(0, m.index)}${closing}`, truncated: true, blankTail: value === null || value.index > end.start };
    }
    const t = startTagEnd(xml, p);
    if (!t) return null;
    if (t.empty) {
      p = t.end;
      continue;
    }
    const close = closeOf(xml, tagsOf(m[2]!), m[2]!, t.end);
    if (!close) return null;
    p = close.end;
  }
}

/**
 * Enfants directs de `sheetData` de nom local `row` (règle de la lecture complète, revue IMP-9), parcourus sur le texte
 * sans l'analyser — même navigation que `cutSheetXml` : commentaires, sections CDATA et instructions sautés ; éléments
 * `row` écrits hors de `sheetData` ou imbriqués dans un autre enfant (`extLst`) jamais vus. `visit` reçoit le numéro de
 * ligne du tableur de chaque enfant (attribut `r`, sinon précédent + 1, comme `readSheet`) et peut arrêter le parcours
 * en rendant `false`. Rend `false` si le texte n'est pas sûr ou si `sheetData` manque : l'appelant choisit alors la
 * conduite prudente.
 */
function eachSheetRow(xml: string, visit: (line: number) => boolean | void): boolean {
  const head = openSheetData(xml);
  if (head === null) return false;
  if (head === 'empty') return true;
  let p = head.p;
  let current = 0;
  for (;;) {
    const m = nextTag(xml, TAG, p);
    if (!m) return false;
    p = m.index + m[0].length;
    if (m[1]) {
      // Fin de `sheetData` : parcours complet.
      END_REST.lastIndex = p;
      return END_REST.test(xml) && m[2] === head.data;
    }
    const t = startTagEnd(xml, p);
    if (!t) return false;
    if (isRowName(m[2]!)) {
      const r = /(?:^|\s)r\s*=\s*(["'])(\d+)\1/.exec(xml.slice(p, t.end));
      current = r ? Number(r[2]) : current + 1;
      if (visit(current) === false) return true;
    }
    if (t.empty) {
      p = t.end;
      continue;
    }
    const close = closeOf(xml, tagsOf(m[2]!), m[2]!, t.end);
    if (!close) return false;
    p = close.end;
  }
}

/**
 * Lignes d'une feuille comptées sur le texte, sans analyse : enfants directs de `sheetData` de nom local `row`
 * (même règle que la lecture complète — revue IMP-9 : un `<row>` cité en commentaire ou un `x:row` imbriqué dans une
 * ligne ne compte plus). Comptage arrêté à `limit + 1` ; texte non sûr ou `sheetData` absent : `limit + 1`
 * (prudent : le texte n'est alors pas traité comme une feuille « petite »).
 */
export function countSheetRows(xml: string, limit: number): number {
  let n = 0;
  const safe = eachSheetRow(xml, () => ++n <= limit);
  return safe ? n : limit + 1;
}

/**
 * Lignes d'une feuille situées avant la ligne `line` du tableur, comptées sans analyse comme `countSheetRows`
 * (attribut `r` lu — guillemets doubles ou simples, blancs autour de `=` — sinon numéro implicite, comme `readSheet`,
 * MC24-M-1 ; attribut préfixé `x:r`, non conforme, non lu, MC25-M-2). `line - 1` si la ligne n'est pas trouvée ou si
 * le texte n'est pas sûr (prudent : une coupe alors plus courte, jamais plus longue que le comptage vrai).
 */
export function sheetRowsBefore(xml: string, line: number): number {
  let n = 0;
  let found = false;
  const safe = eachSheetRow(xml, (current) => {
    if (current >= line) {
      found = true;
      return false;
    }
    n++;
    return true;
  });
  return safe && found ? n : line - 1;
}

/** Écriture d'une case pour une personne (`core/spreadsheets/shown-cell.ts`) : nombre d'après son aspect, date enregistrée en ISO. */
export interface CellWriter {
  number(value: number, style: number): string;
  isoDate(day: string, time: string | null): string;
}

const hasValue = (row: XmlElement): boolean => children(row, 'c').some((c) => ['v', 'is', 'f'].some((n) => children(c, n).length > 0));

/**
 * Lignes d'une feuille, cellules rendues en texte ; numéro de ligne = numéro de ligne du tableur. Une ligne est un
 * enfant direct de `sheetData` de nom local `row`, quel que soit son préfixe (`isRowName`, MC19-M-8). `maxRows` (EC-58) :
 * lecture arrêtée après ce nombre de lignes (lignes vides écrites dans le fichier comprises) ; s'il en reste, le
 * résultat porte `truncated` (même sens que `parseCsv`) et l'appelant le refuse ou l'annonce, jamais en silence ;
 * `blankTail` en plus si aucune des lignes restantes ne porte de valeur (MC19-R-1).
 * `maxElements` (IMP-6) : éléments XML au plus dans le texte analysé, comptés avant de construire l'arbre — une feuille
 * peut déclarer des millions d'éléments imbriqués dans une seule ligne sans jamais atteindre la borne de cellules ;
 * `parseXml` les matérialiserait tous (~180 octets chacun). Par défaut le budget suit `maxCells` (au moins 3 éléments
 * par cellule rendue : `<c>`, sa valeur, un enfant de plus — formule, texte en ligne), jamais moins de 100 000 (marge
 * des éléments de la feuille hors lignes : vues, colonnes, mise en page, extensions) et jamais plus de
 * `MAX_XML_ELEMENTS` (borne des parties XML du noyau). Dépassement : refus `VALIDATION`, aucun élément construit.
 * `show` (D-1490) : nombres et dates écrits comme le tableur les affiche, pour un texte lu par une personne ; absent, la valeur
 * interne, seule bonne pour ranger une donnée.
 */
export function readSheet(
  sheetXml: string,
  strings: string[],
  dates: Set<number>,
  date1904: boolean,
  opts: { maxCells?: number; maxRows?: number; maxElements?: number; show?: CellWriter } = {},
): CsvParseResult {
  const maxCells = opts.maxCells ?? MAX_SHEET_CELLS;
  const maxElements = opts.maxElements ?? Math.min(Math.max(3 * maxCells, 100_000), MAX_XML_ELEMENTS);
  // Borne hors domaine (MC18-XLSX-2 (3), revue IMP-8) : `NaN` lisait toute la feuille sans borne ; erreur de l'appelant.
  if (opts.maxRows !== undefined && !(Number.isInteger(opts.maxRows) && opts.maxRows >= 0)) {
    throw new TypeError(`readSheet : maxRows doit être un entier positif ou nul (reçu ${String(opts.maxRows)}).`);
  }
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
  if (rawElementsExceed(xml, maxElements)) {
    throw new PosError(
      'VALIDATION',
      `Feuille trop grande : plus de ${formatCount(maxElements)} éléments XML à lire (fichier anormal ou fabriqué : une feuille courante en compte bien moins que sa borne de cellules). Réduisez la zone utilisée du classeur ou découpez-le.`,
      { maxElements },
    );
  }
  const root = rootElement(parseXml(xml));
  const data = descendants(root, 'sheetData')[0];
  const records: CsvRecord[] = [];
  const issues: CsvIssue[] = [];
  const done = (): CsvParseResult => (truncated ? { records, issues, truncated: true, ...(blankTail ? { blankTail: true as const } : {}) } : { records, issues });
  if (!data) return done();
  let expectedRow = 1;
  let total = 0;
  for (const row of children(data, 'row')) {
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
    const doubtful: number[] = [];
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
      } else if (opts.show && type === 'n' && raw !== '' && Number.isFinite(Number(raw))) {
        text = opts.show.number(Number(raw), Number(attrLocal(c, 's') ?? 0));
      } else if (type === 'n' && raw !== '' && dates.has(Number(attrLocal(c, 's') ?? 0)) && Number.isFinite(Number(raw))) {
        text = serialToIso(Number(raw), date1904);
      } else if (type === 'd') {
        // Date ISO 8601 enregistrée telle quelle (`t="d"`) : minuit rendu comme une date seule (revue NOUVEAU-D-11).
        const m = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}:\d{2})(?:\.\d+)?Z?)?$/.exec(raw);
        text = !m ? raw : opts.show ? opts.show.isoDate(m[1]!, m[2] ?? null) : m[2] && m[2] !== '00:00:00' ? `${m[1]} ${m[2]}` : m[1]!;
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
      if (type !== 'n' && isAmbiguousThousands(text)) doubtful.push(col);
    }
    records.push({ line, cells, ...(doubtful.length ? { doubtful } : {}) });
  }
  return done();
}
