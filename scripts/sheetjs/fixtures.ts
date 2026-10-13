/** Synthetic, distributable test inputs. Uses the existing ZIP writer; no XLSB implementation. Not packaged. */
import { ZipReader, ZipWriter } from '../../src/backend/util/zip';
import { escapeXml } from '../../src/core/documents/xml';

const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
export function xlsbFixture(options: { date1904?: boolean; template?: boolean; sheet?: string; workbook?: string; styles?: string; sheets?: number } = {}): Buffer {
  const count = options.sheets ?? 2;
  const main = `application/vnd.openxmlformats-officedocument.spreadsheetml.${options.template ? 'template' : 'sheet'}.main+xml`;
  const parts: Record<string, string> = {
    '[Content_Types].xml': `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${main}"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${Array.from({ length: count }, (_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': `<workbook xmlns="${ns}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><workbookPr date1904="${options.date1904 ? '1' : '0'}"/><sheets>${Array.from({ length: count }, (_, i) => `<sheet name="${i === 0 ? 'Données fictives' : `Feuille ${i + 1} α`}" sheetId="${i + 1}" r:id="rId${i + 1}" state="${i === 0 ? 'visible' : 'hidden'}"/>`).join('')}</sheets>${options.workbook ?? ''}</workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${Array.from({ length: count }, (_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="style" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': options.styles ?? `<styleSheet xmlns="${ns}"><numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd hh:mm:ss"/></numFmts><fonts count="1"><font><sz val="12"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
  };
  for (let i = 0; i < count; i++) parts[`xl/worksheets/sheet${i + 1}.xml`] = i === 0 ? (options.sheet ?? `<worksheet xmlns="${ns}"><dimension ref="A1:D5"/><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>é 漢字 🙂\nDeuxième ligne</t></is></c><c r="B1" t="inlineStr"><is><t>=2+2</t></is></c><c r="C1" t="inlineStr"><is><t>Fusion</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t></t></is></c></row><row r="3"><c r="A3"><v>42</v></c><c r="B3"><v>-1234.125</v></c><c r="C3" t="b"><v>1</v></c><c r="D3" t="b"><v>0</v></c></row><row r="5"><c r="B5" s="1"><v>${options.date1904 ? '44846.5' : '46308.5'}</v></c><c r="D5" t="inlineStr"><is><t>000012345678901234567890</t></is></c></row></sheetData><mergeCells count="1"><mergeCell ref="C1:D1"/></mergeCells></worksheet>`) : `<worksheet xmlns="${ns}"><dimension ref="A1:A3"/><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Feuille masquée fictive</t></is></c></row><row r="3"><c r="A3" t="inlineStr"><is><t xml:space="preserve">  espaces  </t></is></c></row></sheetData></worksheet>`;
  const zip = ZipWriter.inMemory();
  for (const [name, text] of Object.entries(parts)) zip.add(name, Buffer.from(text), new Date('2000-01-01T00:00:00Z'));
  zip.finish();
  return zip.bytes();
}
export function simpleSheet(cell: string, ref = 'A1', extra = ''): string {
  return `<worksheet xmlns="${ns}"><dimension ref="${ref}"/><sheetData><row r="1">${cell}</row></sheetData>${extra}</worksheet>`;
}
export function textCell(text: string, ref = 'A1'): string { return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(text)}</t></is></c>`; }
export function mutateXlsx(bytes: Buffer, change: (name: string, data: Buffer) => Buffer, extra: Record<string, Buffer> = {}): Buffer {
  const input = ZipReader.fromBytes(bytes), output = ZipWriter.inMemory();
  try { for (const entry of input.entries) output.add(entry.name, change(entry.name, input.read(entry))); }
  finally { input.close(); }
  for (const [name, data] of Object.entries(extra)) output.add(name, data);
  output.finish(); return output.bytes();
}
