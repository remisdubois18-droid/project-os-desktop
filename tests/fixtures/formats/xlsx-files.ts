/**
 * Classeurs Excel fabriqués pour les tests de robustesse des modèles (relance 1 de la mission 2 du chantier L, repris
 * des essais de la revue du moment C) : feuille, classeur, relations et parties supplémentaires au choix, pour placer
 * une partie ailleurs que sous son nom usuel ou fabriquer un cas limite.
 */
import type { RenderModel } from '../../../src/core/documents/wordml';
import { writeZip } from './odf-builder';

export const S = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
export const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
export const DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Cellule texte en ligne. */
export const ic = (ref: string, text: string, s?: number) => `<c r="${ref}"${s !== undefined ? ` s="${s}"` : ''} t="inlineStr"><is><t>${esc(text)}</t></is></c>`;
export const row = (r: number, cells: string) => `<row r="${r}">${cells}</row>`;
export const sheetXml = (rows: string, extra = '') => `${DECL}<worksheet xmlns="${S}" xmlns:r="${R}"><dimension ref="A1"/><sheetData>${rows}</sheetData>${extra}</worksheet>`;
const STYLES = `${DECL}<styleSheet xmlns="${S}"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="1"><fill><patternFill patternType="none"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`;

export interface XlsxSpec {
  sheet: string;
  /** Chemin de la feuille (par défaut `xl/worksheets/sheet1.xml`). */
  sheetPath?: string;
  /** `xl/workbook.xml` complet (par défaut : une feuille « Note »). */
  workbook?: string;
  /** Noms définis ajoutés au classeur par défaut. */
  definedNames?: string;
  extra?: { name: string; data: string | Buffer }[];
  /** Relations supplémentaires de `xl/_rels/workbook.xml.rels`. */
  rels?: string;
  /** Feuilles supplémentaires : nom, chemin, XML. */
  moreSheets?: [string, string, string][];
  /** Déclarations supplémentaires de `[Content_Types].xml`. */
  types?: string;
}

export function writeXlsxFile(path: string, o: XlsxSpec): string {
  const sheetPath = o.sheetPath ?? 'xl/worksheets/sheet1.xml';
  const more = o.moreSheets ?? [];
  const sheets = `<sheet name="Note" sheetId="1" r:id="rId1"/>${more.map(([n], i) => `<sheet name="${esc(n)}" sheetId="${i + 2}" r:id="rIdS${i + 2}"/>`).join('')}`;
  const workbook =
    o.workbook ?? `${DECL}<workbook xmlns="${S}" xmlns:r="${R}"><workbookPr/><sheets>${sheets}</sheets>${o.definedNames ? `<definedNames>${o.definedNames}</definedNames>` : ''}</workbook>`;
  const moreRels = more.map(([, p], i) => `<Relationship Id="rIdS${i + 2}" Type="${R}/worksheet" Target="${p.replace(/^xl\//, '')}"/>`).join('');
  const rels = `${DECL}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="${sheetPath.replace(/^xl\//, '')}"/>${moreRels}<Relationship Id="rIdT" Type="${R}/styles" Target="styles.xml"/>${o.rels ?? ''}</Relationships>`;
  const types = `${DECL}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${o.types ?? ''}</Types>`;
  const rootRels = `${DECL}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  const b = (s: string | Buffer) => (Buffer.isBuffer(s) ? s : Buffer.from(s, 'utf8'));
  return writeZip(path, [
    { name: '[Content_Types].xml', data: b(types) },
    { name: '_rels/.rels', data: b(rootRels) },
    { name: 'xl/workbook.xml', data: b(workbook) },
    { name: 'xl/_rels/workbook.xml.rels', data: b(rels) },
    { name: 'xl/styles.xml', data: b(STYLES) },
    { name: sheetPath, data: b(o.sheet) },
    ...more.map(([, p, x]) => ({ name: p, data: b(x) })),
    ...(o.extra ?? []).map((e) => ({ name: e.name, data: b(e.data) })),
  ]);
}

/** Texte d'une cellule d'une feuille produite (XML brut). */
export const cellOf = (xml: string, ref: string) => new RegExp(`<c r="${ref}"[^>]*?(?:/>|>[\\s\\S]*?</c>)`).exec(xml)?.[0] ?? '';
/** Numéros des lignes d'une feuille produite. */
export const rowsOf = (xml: string) => [...xml.matchAll(/<row r="(\d+)"/g)].map((m) => Number(m[1]));
/** Étiquette en hexadécimal (noms définis `_pos.`). */
export const hex = (s: string) => Buffer.from(s, 'utf8').toString('hex');

/** Modèle de rendu : valeurs simples et listes (une clé `L-n` par ligne). */
export const model = (scalars: Record<string, string | null>, lists: Record<string, Record<string, string>[]> = {}): RenderModel => ({
  scalars: Object.fromEntries(Object.entries(scalars).map(([k, v]) => [k, { text: v, label: k }])),
  lists: Object.fromEntries(
    Object.entries(lists).map(([k, rows]) => [k, { label: k, rows: rows.map((cells, i) => ({ key: `L-${i + 1}`, cells: Object.fromEntries(Object.entries(cells).map(([c, t]) => [c, { text: t, label: c }])) })) }]),
  ),
});
