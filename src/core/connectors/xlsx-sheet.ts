/**
 * Écriture fidèle dans une feuille d'un classeur XLSX (écart EC-30, réponse J-2) : seules les cellules synchronisées
 * changent ; le reste de la feuille (styles, autres cellules, formules, lignes et attributs) est réémis tel quel par
 * l'analyseur maîtrisé du noyau (`core/documents/xml.ts`). Règles :
 * - une cellule modifiée garde son style ; texte écrit « en ligne » (`inlineStr`, sans toucher aux textes partagés) ;
 *   nombre écrit comme nombre ; date écrite comme numéro de série si la cellule a déjà un format de date ;
 * - une cellule qui contient une formule n'est jamais remplacée : elle est signalée (`blocked`), l'appelant refuse
 *   l'écriture avant toute confirmation ;
 * - une ligne retirée du tableur d'échange est vidée (valeurs retirées, styles conservés) sans décaler les lignes
 *   suivantes, pour ne pas altérer formules, fusions et mises en forme qui y renvoient ;
 * - les lignes ajoutées suivent la dernière ligne qui contient une valeur (une ligne vide déjà mise en forme est
 *   remplie, sa mise en forme conservée) ; leurs cellules reprennent le style de la même colonne d'une ligne modèle
 *   (`styleFrom`, la dernière ligne de données) ; la zone utilisée (`dimension`) est mise à jour.
 * Fonctions pures : pas d'accès au disque.
 */
import { parseXml, rootElement, serializeXml, type XmlElement } from '../documents/xml';

export interface XlsxCellEdit {
  /** Numéro de ligne du tableur (1 = première ligne). */
  line: number;
  /** Colonne, à partir de 0 (A = 0). */
  col: number;
  /** Nouvelle valeur ; `''` vide la cellule (son style est conservé). */
  value: string | number;
}

export interface XlsxSheetEdits {
  cells: XlsxCellEdit[];
  /** Lignes ajoutées après la dernière ligne de la feuille : valeurs par colonne (`''` : cellule absente). */
  appended: (string | number)[][];
  /** Lignes retirées du tableur d'échange : vidées, sans décalage des suivantes. */
  cleared: number[];
  /** Ligne dont les styles de cellule sont repris par les cellules des lignes ajoutées (dernière ligne de données). */
  styleFrom?: number;
}

export interface XlsxSheetContext {
  /** Index des styles de cellule dont le format de nombre est une date (`dateStyles`). */
  dates: ReadonlySet<number>;
  date1904: boolean;
}

export interface XlsxSheetResult {
  xml: string;
  /** Cellules non modifiées parce qu'elles contiennent une formule (références « C5 »). */
  blocked: string[];
  /** Tableaux mis en forme (objets « Tableau ») de la feuille : ils ne s'étendent pas d'eux-mêmes aux lignes ajoutées. */
  tables: number;
}

const localName = (name: string): string => (name.includes(':') ? name.slice(name.indexOf(':') + 1) : name);
const prefixOf = (name: string): string => (name.includes(':') ? name.slice(0, name.indexOf(':') + 1) : '');
const escapeXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Caractères de contrôle interdits en XML : écrits sous la forme `_xHHHH_` des classeurs (sinon le tableur répare le fichier). */
const escapeControls = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, (c) => `_x${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}_`);

function childElements(e: XmlElement, name: string): XmlElement[] {
  return e.children.filter((c): c is XmlElement => c.type === 'element' && localName(c.name) === name);
}

function attrValue(e: XmlElement, name: string): string | undefined {
  return e.attrs.find((a) => localName(a.name) === name && !a.name.startsWith('xmlns'))?.raw;
}

function setAttr(e: XmlElement, name: string, value: string): void {
  const a = e.attrs.find((x) => x.name === name);
  if (a) a.raw = escapeXml(value);
  else e.attrs.push({ name, raw: escapeXml(value) });
}

function removeAttr(e: XmlElement, name: string): void {
  e.attrs = e.attrs.filter((a) => a.name !== name);
}

/** Lettres d'une colonne (0 → A, 26 → AA). */
export function columnLetters(index: number): string {
  let n = index + 1;
  let s = '';
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function columnOfRef(ref: string): number | null {
  const m = /^([A-Z]{1,3})\d*$/.exec(ref.toUpperCase());
  if (!m) return null;
  let n = 0;
  for (const ch of m[1]!) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** Date (`AAAA-MM-JJ` ou `JJ/MM/AAAA`) → numéro de série du classeur ; `null` si ce n'est pas une date. */
export function dateToSerial(text: string, date1904: boolean): number | null {
  let y: number, mo: number, d: number;
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  const fr = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (iso) [y, mo, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (fr) [d, mo, y] = [Number(fr[1]), Number(fr[2]), Number(fr[3])];
  else return null;
  const t = Date.UTC(y, mo - 1, d);
  const check = new Date(t);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  const base = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  const serial = Math.round((t - base) / 86_400_000);
  // Système 1900 : avant le 1er mars 1900, le tableur compte un 29 février inexistant ; ces dates ne sont pas écrites.
  if (!date1904 && serial < 61) return null;
  return serial;
}

interface RowRef {
  line: number;
  el: XmlElement;
}

/**
 * Applique `edits` à la feuille `sheetXml`. Les cellules à formule visées ne sont pas modifiées et sont rendues dans
 * `blocked` ; les autres modifications sont appliquées (l'appelant refuse d'écrire le fichier si `blocked` n'est pas vide).
 */
export function editSheetXml(sheetXml: string, edits: XlsxSheetEdits, ctx: XlsxSheetContext): XlsxSheetResult {
  const doc = parseXml(sheetXml);
  const root = rootElement(doc);
  const p = prefixOf(root.name);
  const sheetData = childElements(root, 'sheetData')[0];
  if (!sheetData) throw new Error('feuille sans données (sheetData absent)');
  const blocked: string[] = [];

  // Lignes existantes, numérotées comme à la lecture (attribut `r`, sinon à la suite de la précédente).
  const rows: RowRef[] = [];
  let expected = 1;
  for (const row of childElements(sheetData, 'row')) {
    const line = Number(attrValue(row, 'r') ?? expected);
    expected = line + 1;
    rows.push({ line, el: row });
  }
  const rowAt = (line: number): XmlElement => {
    const found = rows.find((r) => r.line === line);
    if (found) return found.el;
    const el: XmlElement = { type: 'element', name: `${p}row`, attrs: [{ name: 'r', raw: String(line) }], children: [] };
    const after = rows.find((r) => r.line > line);
    const index = after ? sheetData.children.indexOf(after.el) : sheetData.children.length;
    sheetData.children.splice(index, 0, el);
    rows.push({ line, el });
    rows.sort((a, b) => a.line - b.line);
    return el;
  };

  const cellsOf = (row: XmlElement): { col: number; el: XmlElement }[] => {
    const out: { col: number; el: XmlElement }[] = [];
    let next = 0;
    for (const c of childElements(row, 'c')) {
      const ref = attrValue(c, 'r');
      const col = ref ? columnOfRef(ref) : next;
      if (col === null) continue;
      next = col + 1;
      out.push({ col, el: c });
    }
    return out;
  };

  const hasFormula = (c: XmlElement) => childElements(c, 'f').length > 0;
  const hasValue = (c: XmlElement) => c.children.some((n) => n.type === 'element' && ['v', 'is', 'f'].includes(localName(n.name)));
  // Dernière ligne qui contient une valeur, relevée avant toute modification : les lignes ajoutées la suivent.
  const lastFilled = rows.reduce((m, r) => (cellsOf(r.el).some((x) => hasValue(x.el)) ? Math.max(m, r.line) : m), 0);
  const modelStyles = new Map<number, string>();
  const model = edits.styleFrom === undefined ? undefined : rows.find((r) => r.line === edits.styleFrom);
  if (model) {
    for (const x of cellsOf(model.el)) {
      const s = attrValue(x.el, 's');
      if (s !== undefined) modelStyles.set(x.col, s);
    }
  }

  /**
   * Retire valeur et type d'une cellule, et ses métadonnées de valeur (`vm`, `cm` : valeur enrichie, tableau dynamique),
   * qui ne vaudraient plus pour la nouvelle valeur ; style et autres attributs conservés.
   */
  const clearValue = (c: XmlElement) => {
    c.children = c.children.filter((n) => !(n.type === 'element' && ['v', 'is', 'f'].includes(localName(n.name))));
    removeAttr(c, 't');
    removeAttr(c, 'vm');
    removeAttr(c, 'cm');
  };

  const writeValue = (c: XmlElement, value: string | number) => {
    clearValue(c);
    if (value === '') return;
    const style = Number(attrValue(c, 's') ?? 0);
    let numeric: number | null = typeof value === 'number' ? value : null;
    if (numeric === null && ctx.dates.has(style)) numeric = dateToSerial(value as string, ctx.date1904);
    if (numeric !== null && Number.isFinite(numeric)) {
      c.children.push({ type: 'element', name: `${p}v`, attrs: [], children: [{ type: 'text', raw: String(numeric) }] });
      return;
    }
    setAttr(c, 't', 'inlineStr');
    const t: XmlElement = { type: 'element', name: `${p}t`, attrs: [{ name: 'xml:space', raw: 'preserve' }], children: [{ type: 'text', raw: escapeXml(escapeControls(String(value))) }] };
    c.children.push({ type: 'element', name: `${p}is`, attrs: [], children: [t] });
  };

  const setCell = (line: number, col: number, value: string | number, style?: string) => {
    const row = rowAt(line);
    const cells = cellsOf(row);
    const existing = cells.find((x) => x.col === col);
    const ref = `${columnLetters(col)}${line}`;
    if (existing) {
      if (hasFormula(existing.el)) {
        blocked.push(ref);
        return;
      }
      writeValue(existing.el, value);
      return;
    }
    if (value === '') return;
    const c: XmlElement = { type: 'element', name: `${p}c`, attrs: [{ name: 'r', raw: ref }, ...(style !== undefined ? [{ name: 's', raw: style }] : [])], children: [] };
    writeValue(c, value);
    const after = cells.find((x) => x.col > col);
    const index = after ? row.children.indexOf(after.el) : row.children.length;
    row.children.splice(index, 0, c);
    // Plage indicative de la ligne (`spans`) : retirée, le tableur la recalcule.
    removeAttr(row, 'spans');
  };

  for (const e of edits.cells) setCell(e.line, e.col, e.value);

  for (const line of edits.cleared) {
    const row = rows.find((r) => r.line === line)?.el;
    if (!row) continue;
    const cells = cellsOf(row);
    const withFormula = cells.filter((x) => hasFormula(x.el));
    if (withFormula.length) {
      blocked.push(...withFormula.map((x) => `${columnLetters(x.col)}${line}`));
      continue;
    }
    for (const x of cells) clearValue(x.el);
  }

  let last = lastFilled;
  for (const values of edits.appended) {
    last += 1;
    values.forEach((v, col) => {
      if (v !== '') setCell(last, col, v, modelStyles.get(col));
    });
  }

  // Zone utilisée : de A1 à la dernière cellule présente.
  const dimension = childElements(root, 'dimension')[0];
  if (dimension) {
    let maxRow = 0;
    let maxCol = 0;
    for (const r of rows) {
      const cells = cellsOf(r.el);
      if (!cells.length) continue;
      maxRow = Math.max(maxRow, r.line);
      maxCol = Math.max(maxCol, ...cells.map((x) => x.col));
    }
    if (maxRow > 0) setAttr(dimension, 'ref', maxRow === 1 && maxCol === 0 ? 'A1' : `A1:${columnLetters(maxCol)}${maxRow}`);
  }

  const tableParts = childElements(root, 'tableParts')[0];
  return { xml: serializeXml(doc), blocked: [...new Set(blocked)], tables: tableParts ? childElements(tableParts, 'tablePart').length : 0 };
}

/** Parties d'un classeur minimal d'une feuille (nouveau tableur d'échange), en texte. */
export function minimalWorkbook(sheetName: string): Record<string, string> {
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  return {
    '[Content_Types].xml': `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    '_rels/.rels': `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${head}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="${escapeXml(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `${head}<styleSheet xmlns="${main}"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    'xl/worksheets/sheet1.xml': `${head}<worksheet xmlns="${main}" xmlns:r="${rel}"><dimension ref="A1"/><sheetData/></worksheet>`,
  };
}

