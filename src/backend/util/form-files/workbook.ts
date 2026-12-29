/**
 * Formulaire en classeur Excel (D-703) : la feuille est protégée, sans mot de passe, pour que seules les cases de réponse se remplissent. Les choix
 * se déroulent (liste gardée dans une feuille masquée), une date et un nombre sont contrôlés par Excel. Aucune formule, aucune macro, aucun lien.
 */
import { sheetRows, WORKBOOK_MARK, type SheetRow } from '../../../core/forms';
import { columnLetters, encodeXstring } from '../../../core/connectors/xlsx-sheet';
import { escapeXml as esc } from '../../../core/documents/xml';
import { ZipWriter } from '../zip';
import type { FormSheet } from './page';

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';
const SHEET_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

/** Styles des cellules, dans l'ordre de `cellXfs`. */
const S = { plain: 0, title: 1, intro: 2, head: 3, label: 4, help: 5, sub: 6, text: 7, free: 8, number: 9, date: 10, note: 11 } as const;
const answerStyle: Record<SheetRow['kind'], number> = { text: S.text, longtext: S.free, number: S.number, date: S.date, list: S.text, none: S.plain };

const font = (extra: string, size = 11) => `<font>${extra}<sz val="${size}"/>COLOR<name val="Calibri"/><family val="2"/></font>`;
const FONTS = [font('').replace('COLOR', '<color rgb="FF1B1A18"/>'), font('<b/>', 18).replace('COLOR', '<color rgb="FF1B1A18"/>'), font('<b/>').replace('COLOR', '<color rgb="FF1B1A18"/>'), font('', 10).replace('COLOR', '<color rgb="FF625F5A"/>'), font('<b/>').replace('COLOR', '<color rgb="FFFFFFFF"/>')];
const FILLS = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>', ...['FF3A4BD8', 'FFEEF0FE'].map((c) => `<fill><patternFill patternType="solid"><fgColor rgb="${c}"/><bgColor indexed="64"/></patternFill></fill>`)];
const side = (name: string) => `<${name} style="thin"><color rgb="FF7F7B74"/></${name}>`;
const BORDERS = ['<border><left/><right/><top/><bottom/><diagonal/></border>', `<border>${side('left')}${side('right')}${side('top')}${side('bottom')}<diagonal/></border>`];
const TOP = '<alignment vertical="top" wrapText="1"/>';
const xf = (fontId: number, o: { fill?: number; border?: number; format?: number; align?: string; open?: boolean } = {}) =>
  `<xf numFmtId="${o.format ?? 0}" fontId="${fontId}" fillId="${o.fill ?? 0}" borderId="${o.border ?? 0}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1" applyProtection="1">${o.align ?? TOP}<protection locked="${o.open ? 0 : 1}"/></xf>`;
const answer = (format: number) => xf(0, { fill: 3, border: 1, format, open: true, align: '<alignment horizontal="left" vertical="top" wrapText="1"/>' });
const XFS = [
  xf(0),
  xf(1, { align: '<alignment vertical="center" wrapText="1"/>' }),
  xf(0),
  xf(4, { fill: 2, align: '<alignment vertical="center"/>' }),
  xf(2),
  xf(3),
  xf(0, { align: '<alignment horizontal="left" vertical="top" wrapText="1" indent="2"/>' }),
  answer(49),
  answer(0),
  answer(0),
  answer(164),
  xf(3),
];
const STYLES = `${HEAD}<styleSheet xmlns="${MAIN}"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><fonts count="${FONTS.length}">${FONTS.join('')}</fonts><fills count="${FILLS.length}">${FILLS.join('')}</fills><borders count="${BORDERS.length}">${BORDERS.join('')}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${XFS.length}">${XFS.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

const textCell = (ref: string, text: string, style: number): string => `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${esc(encodeXstring(text))}</t></is></c>`;

/** Hauteur d'une ligne d'après la longueur du texte : Excel ne l'ajuste pas à l'ouverture quand la feuille est protégée. */
const LINE = 15;
const linesOf = (text: string, width: number): number => text.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / width)), 0);
const WIDTHS = { label: 44, answer: 56, help: 44 } as const;
const height = (lines: number): string => ` ht="${Math.min(409, Math.max(20, lines * LINE + 5))}" customHeight="1"`;

/** Ce qu'Excel vérifie à la saisie, et ce qu'il dit. Textes bornés à 255 signes par Excel. */
function validation(row: SheetRow, ref: string, listOf: (choices: readonly string[]) => string): string {
  const rule = (attrs: string, message: string, formulas: string) =>
    `<dataValidation ${attrs} allowBlank="1" showInputMessage="1" showErrorMessage="1" errorTitle="Réponse à corriger" error="${esc(message)}" sqref="${ref}">${formulas}</dataValidation>`;
  const { min, max } = row;
  const fr = (n: number) => String(n).replace('.', ',');
  if (row.kind === 'list') return rule('type="list"', 'Choisissez une réponse dans la liste.', `<formula1>${listOf(row.choices)}</formula1>`);
  if (row.kind === 'date') return rule('type="date" operator="between"', 'Écrivez une date, par exemple 15/03/2027.', '<formula1>1</formula1><formula2>401768</formula2>');
  if ((row.kind === 'text' || row.kind === 'longtext') && max !== undefined) return rule('type="textLength" operator="lessThanOrEqual"', `Votre réponse dépasse ${max} signes.`, `<formula1>${max}</formula1>`);
  if (row.kind !== 'number') return '';
  const low = min ?? -1e15;
  const high = max ?? 1e15;
  const text = min !== undefined && max !== undefined ? `Écrivez un nombre entre ${fr(min)} et ${fr(max)}.` : min !== undefined ? `Écrivez un nombre de ${fr(min)} au moins.` : max !== undefined ? `Écrivez un nombre de ${fr(max)} au plus.` : 'Écrivez un nombre.';
  return rule(`type="${row.whole ? 'whole' : 'decimal'}" operator="between"`, text, `<formula1>${low}</formula1><formula2>${high}</formula2>`);
}

const hintOf = (r: SheetRow): string => {
  const fr = (n: number) => String(n).replace('.', ',');
  const own =
    r.kind === 'date' ? 'Date, par exemple 15/03/2027.' : r.kind === 'none' ? 'Répondez « Oui » en face de chaque choix retenu.' : r.kind === 'list' && !r.sub ? 'Choisissez dans la liste.' : r.kind === 'number' && r.min !== undefined && r.max !== undefined ? `Nombre entre ${fr(r.min)} et ${fr(r.max)}.` : '';
  const need = r.when ? `À remplir seulement ${r.when}.${r.required ? ' Obligatoire dans ce cas.' : ''}` : r.required ? 'Obligatoire.' : '';
  return [need, own, r.help].filter(Boolean).join(' ');
};

export function formWorkbook({ formKey, questionnaire: q }: FormSheet): Buffer {
  const rows: string[] = [];
  const checks: string[] = [];
  const lists: (readonly string[])[] = [];
  const listOf = (choices: readonly string[]): string => {
    const key = JSON.stringify(choices);
    let at = lists.findIndex((l) => JSON.stringify(l) === key);
    if (at < 0) at = lists.push(choices) - 1;
    const col = columnLetters(at);
    return `Listes!$${col}$1:$${col}$${choices.length}`;
  };
  const merged: string[] = [];
  let n = 0;
  const add = (cells: (r: number) => string, lines: number, hidden = false) => {
    n += 1;
    rows.push(`<row r="${n}"${height(lines)}${hidden ? ' hidden="1"' : ''}>${cells(n)}</row>`);
  };
  const wide = WIDTHS.label + WIDTHS.answer + WIDTHS.help;
  const across = (text: string, style: number, perLine: number) =>
    add((r) => {
      merged.push(`<mergeCell ref="B${r}:D${r}"/>`);
      return `${r === 1 ? textCell('A1', `${WORKBOOK_MARK}${formKey}`, S.plain) : ''}${textCell(`B${r}`, text, style)}`;
    }, linesOf(text, perLine));
  across(q.title, S.title, 70);
  for (const text of [q.intro, q.info]) if (text.trim() !== '') across(text.trim(), S.intro, wide);
  across('Remplissez les cases bleues, enregistrez ce classeur, puis renvoyez-le à la personne qui vous l’a envoyé.', S.note, wide);
  add((r) => [textCell(`B${r}`, 'Question', S.head), textCell(`C${r}`, 'Votre réponse', S.head), textCell(`D${r}`, 'Aide', S.head)].join(''), 1);
  const headRow = n;
  for (const row of sheetRows(q.questions)) {
    const help = hintOf(row);
    const room = row.kind === 'longtext' ? 5 : 1;
    add((r) => {
      if (row.kind !== 'none') checks.push(validation(row, `C${r}`, listOf));
      return [textCell(`A${r}`, row.id, S.plain), textCell(`B${r}`, row.label, row.sub ? S.sub : S.label), `<c r="C${r}" s="${answerStyle[row.kind]}"/>`, textCell(`D${r}`, help, S.help)].join('');
    }, Math.max(room, linesOf(row.label, WIDTHS.label - 4), linesOf(help, WIDTHS.help)));
  }
  const rules = checks.filter(Boolean);
  const first = `C${headRow + 1}`;
  const sheet =
    `${HEAD}<worksheet xmlns="${MAIN}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:D${n}"/>` +
    `<sheetViews><sheetView showGridLines="0" tabSelected="1" workbookViewId="0"><pane ySplit="${headRow}" topLeftCell="A${headRow + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="${first}" sqref="${first}"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>` +
    `<cols><col min="1" max="1" width="4" hidden="1" customWidth="1"/><col min="2" max="2" width="${WIDTHS.label}" customWidth="1"/><col min="3" max="3" width="${WIDTHS.answer}" customWidth="1"/><col min="4" max="4" width="${WIDTHS.help}" customWidth="1"/></cols>` +
    `<sheetData>${rows.join('')}</sheetData><sheetProtection sheet="1" objects="1" scenarios="1" formatRows="0"/><mergeCells count="${merged.length}">${merged.join('')}</mergeCells>` +
    `<dataValidations count="${rules.length}">${rules.join('')}</dataValidations><pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/></worksheet>`;
  const tallest = Math.max(1, ...lists.map((l) => l.length));
  const listRows = Array.from({ length: tallest }, (_, i) => `<row r="${i + 1}">${lists.map((l, c) => (l[i] === undefined ? '' : textCell(`${columnLetters(c)}${i + 1}`, l[i], S.plain))).join('')}</row>`);
  const parts: [string, string][] = [
    [
      '[Content_Types].xml',
      `<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${SHEET_TYPE}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${SHEET_TYPE}.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="${SHEET_TYPE}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${SHEET_TYPE}.styles+xml"/></Types>`,
    ],
    ['_rels/.rels', `<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `<workbook xmlns="${MAIN}" xmlns:r="${REL}"><workbookProtection lockStructure="1"/><bookViews><workbookView activeTab="0"/></bookViews><sheets><sheet name="Formulaire" sheetId="1" r:id="rId1"/><sheet name="Listes" sheetId="2" state="hidden" r:id="rId2"/></sheets></workbook>`],
    [
      'xl/_rels/workbook.xml.rels',
      `<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${REL}/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    ],
    ['xl/styles.xml', STYLES],
    ['xl/worksheets/sheet1.xml', sheet],
    ['xl/worksheets/sheet2.xml', `<worksheet xmlns="${MAIN}"><sheetData>${listRows.join('')}</sheetData></worksheet>`],
  ];
  const zip = ZipWriter.inMemory();
  for (const [name, xml] of parts) zip.add(name, Buffer.from(xml.startsWith('<?xml') ? xml : HEAD + xml, 'utf8'));
  zip.finish();
  return zip.bytes();
}
