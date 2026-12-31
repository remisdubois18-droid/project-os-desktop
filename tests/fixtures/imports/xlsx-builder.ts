/**
 * Construction d'un classeur XLSX de test, conforme à la structure produite par Excel (espaces de noms, textes
 * partagés, styles avec format de date intégré et personnalisé, texte en ligne, booléen, formule, erreur), écrit avec
 * l'utilitaire ZIP du dépôt. Sert aux tests d'intégration et e2e de l'import (UC-06).
 */
import { ZipWriter } from '../../../src/backend/util/zip';

export type XlsxCell =
  | string
  | number
  | null
  | { date: number; style?: 'builtin' | 'custom' }
  | { bool: boolean }
  | { inline: string }
  | { formulaText: string }
  | { error: string }
  | { number: number; style: 'quotedDays' }
  /** Nombre avec un format quelconque : son code, ou le numéro d'un format intégré. */
  | { value: number; code: string | number };

export interface XlsxSheet {
  name: string;
  rows: XlsxCell[][];
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const colName = (i: number) => {
  let n = i + 1;
  let s = '';
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
};

/** Styles : 0 = général, 1 = date intégrée (14), 2 = date personnalisée `dd/mm/yyyy`, 3 = nombre avec texte « days ». */
const stylesXml = (codes: (string | number)[]) => {
  const custom = codes.filter((c): c is string => typeof c === 'string');
  return STYLES.replace('<numFmts count="2">', `<numFmts count="${2 + custom.length}">`)
    .replace('</numFmts>', `${custom.map((c, i) => `<numFmt numFmtId="${166 + i}" formatCode="${esc(c)}"/>`).join('')}</numFmts>`)
    .replace('<cellXfs count="4">', `<cellXfs count="${4 + codes.length}">`)
    .replace('</cellXfs>', `${codes.map((c) => `<xf numFmtId="${typeof c === 'number' ? c : 166 + custom.indexOf(c)}" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>`).join('')}</cellXfs>`);
};
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="#,##0.00&quot; days&quot;"/></numFmts>
<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="1"><fill><patternFill patternType="none"/></fill></fills>
<borders count="1"><border/></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>
</styleSheet>`;

export function writeXlsx(path: string, sheets: XlsxSheet[]): void {
  const strings: string[] = [];
  const stringIndex = (s: string) => {
    let i = strings.indexOf(s);
    if (i < 0) i = strings.push(s) - 1;
    return i;
  };
  const codes: (string | number)[] = [];
  const styleIndex = (code: string | number) => {
    if (!codes.includes(code)) codes.push(code);
    return 4 + codes.indexOf(code);
  };
  const sheetXml = (sheet: XlsxSheet) => {
    const rows = sheet.rows
      .map((cells, r) => {
        const cs = cells
          .map((c, ci) => {
            const ref = `${colName(ci)}${r + 1}`;
            if (c === null || c === '') return '';
            if (typeof c === 'string') return `<c r="${ref}" t="s"><v>${stringIndex(c)}</v></c>`;
            if (typeof c === 'number') return `<c r="${ref}"><v>${c}</v></c>`;
            if ('value' in c) return `<c r="${ref}" s="${styleIndex(c.code)}"><v>${c.value}</v></c>`;
            if ('date' in c) return `<c r="${ref}" s="${c.style === 'custom' ? 2 : 1}"><v>${c.date}</v></c>`;
            if ('bool' in c) return `<c r="${ref}" t="b"><v>${c.bool ? 1 : 0}</v></c>`;
            if ('inline' in c) return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${esc(c.inline)}</t></is></c>`;
            if ('formulaText' in c) return `<c r="${ref}" t="str"><f>CONCATENATE("a","b")</f><v>${esc(c.formulaText)}</v></c>`;
            if ('error' in c) return `<c r="${ref}" t="e"><f>1/0</f><v>${esc(c.error)}</v></c>`;
            return `<c r="${ref}" s="3"><v>${c.number}</v></c>`;
          })
          .join('');
        return `<row r="${r + 1}">${cs}</row>`;
      })
      .join('');
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetData>${rows}</sheetData></worksheet>`;
  };
  const sheetParts = sheets.map(sheetXml);
  const shared = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${strings.length}" uniqueCount="${strings.length}">${strings
    .map((s, i) => (i === 0 ? `<si><r><t>${esc(s.slice(0, 1))}</t></r><r><rPr><b/></rPr><t xml:space="preserve">${esc(s.slice(1))}</t></r></si>` : `<si><t xml:space="preserve">${esc(s)}</t></si>`))
    .join('')}</sst>`;
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><workbookPr/><sheets>${sheets
    .map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
    .join('')}</sheets></workbook>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets
    .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
    .join('')}<Relationship Id="rIdS" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/><Relationship Id="rIdT" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
  const types = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets
    .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
    .join('')}<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  const zip = new ZipWriter(path);
  const add = (name: string, text: string) => zip.add(name, Buffer.from(text, 'utf8'));
  add('[Content_Types].xml', types);
  add('_rels/.rels', rootRels);
  add('xl/workbook.xml', workbook);
  add('xl/_rels/workbook.xml.rels', rels);
  add('xl/styles.xml', stylesXml(codes));
  add('xl/sharedStrings.xml', shared);
  sheetParts.forEach((p, i) => add(`xl/worksheets/sheet${i + 1}.xml`, p));
  zip.finish();
}

/** Numéro de série (système 1900) d'une date AAAA-MM-JJ. */
export function excelSerial(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86_400_000);
}
