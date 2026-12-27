/**
 * Classeurs et présentations composés dans Project OS (D-623) : la composition choisie à l'écran devient un vrai fichier Excel ou
 * PowerPoint. Elle est aussi gardée dans le fichier du modèle (partie `customXml`), avec l'empreinte des autres parties : un fichier
 * retouché dans Excel ou PowerPoint ne correspond plus, il se modifie alors cellule par cellule ou texte par texte. Les documents
 * produits ne portent jamais cette partie. Logique pure.
 */
import { type CalcFormat, SHEET_ALIGNS, SHEET_LOOKS, templateDesignSchema, type DeckDesign, type PictureDesign, type SheetCellDesign, type SheetDesign, type TemplateDesign, type WorkbookDesign } from '../contracts/api/documents-template-editor';
import { PosError } from '../contracts/errors';
import { columnLetters, minimalWorkbook } from '../connectors/xlsx-sheet';
import { buildDeckParts, type DeckMediaPart, type DeckPart, type DeckSlide } from '../presentations/deck-build';
import { calcFormula } from '../spreadsheets/calc';
import { DRAWING_REL, sheetDrawing, type SheetDrawing } from '../spreadsheets/sheet-charts';
import { rulesDxfs, rulesXml } from '../spreadsheets/sheet-rules';
import { cellNumber, CellStyles, typedText } from '../spreadsheets/typed-cells';
import { listLineOf } from './template-compose';
import { inkOn } from './ink';
import { decodeXml, escapeXml } from './xml';

export const DEFAULT_ACCENT = '2B5797';
/** Couleurs principales proposées : toutes lisibles en blanc sur fond de couleur. */
export const ACCENTS: readonly { value: string; label: string }[] = [
  { value: '2B5797', label: 'Bleu' },
  { value: '17703A', label: 'Vert' },
  { value: '6B3FA0', label: 'Violet' },
  { value: 'A33B12', label: 'Brique' },
  { value: '0F6A73', label: 'Turquoise' },
  { value: '404B5A', label: 'Gris' },
];

/* ------------------------------------------------------------------ Classeur */

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const LOOKS = [null, ...SHEET_LOOKS] as const;
const ALIGNS = [null, ...SHEET_ALIGNS] as const;
/** Rang du style : aspect, puis alignement, puis nombre écrit tel quel ou non. */
const styleOf = (c: SheetCellDesign): number => LOOKS.indexOf(c.look ?? null) * ALIGNS.length + ALIGNS.indexOf(c.align ?? null);

/** Écritures proposées pour le résultat d'un calcul (D-711). */
export const CALC_FORMAT_CODES: Readonly<Record<CalcFormat, string>> = { integer: '#,##0', decimal: '#,##0.00', euro: '#,##0.00\\ "€"', percent: '0.0\\ %', date: 'dd/mm/yyyy' };

function stylesXml({ accent, fonts: named, sheets }: WorkbookDesign): string {
  const face = (kind: 'title' | 'text') => escapeXml(named?.[kind] ?? 'Calibri');
  const ink = inkOn(accent);
  const font = (size: number, color: string, form = '', kind: 'title' | 'text' = 'text') => `<font>${form}<sz val="${size}"/><color rgb="FF${color}"/><name val="${face(kind)}"/><family val="2"/></font>`;
  const fonts = [font(11, '1C2330'), font(16, accent, '<b/>', 'title'), font(11, ink, '<b/>'), font(11, '1C2330', '<b/>'), font(10, '5B6675', '<i/>')];
  const side = (s: string) => `<${s} style="thin"><color rgb="FFC9D0D9"/></${s}>`;
  const look: Record<(typeof LOOKS)[number] & string, [font: number, fill: number, border: number]> = { title: [1, 0, 0], header: [2, 2, 1], cell: [0, 0, 1], strong: [3, 0, 0], note: [4, 0, 0] };
  const xfs = LOOKS.flatMap((l) =>
    ALIGNS.map((a) => {
      const [f, fill, border] = l ? look[l] : [0, 0, 0];
      const wrap = l !== 'title';
      return `<xf numFmtId="0" fontId="${f}" fillId="${fill}" borderId="${border}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment${a ? ` horizontal="${a}"` : ''} vertical="${l === 'header' ? 'center' : 'top'}"${wrap ? ' wrapText="1"' : ''}/></xf>`;
    }),
  );
  return `${HEAD}<styleSheet xmlns="${MAIN}"><fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${accent}"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${['left', 'right', 'top', 'bottom'].map(side).join('')}<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>${sheets.some((s) => s.rules?.length) ? rulesDxfs() : ''}</styleSheet>`;
}

/** Texte d'un classeur : `_x0041_` écrit par la personne reste du texte (échappement des classeurs). */
const sheetText = (t: string) => escapeXml(t.replace(/_(?=x[0-9A-Fa-f]{4}_)/g, '_x005F_'));

function cellXml(c: SheetCellDesign, line: number, col: number, listLine: number | null, styles: CellStyles): string {
  const look = styleOf(c);
  const head = `<c r="${columnLetters(col)}${line}" s="${look}"`;
  if (c.text === '') return c.look ? `${head}/>` : '';
  // Un nombre écrit à la française est un nombre ; « 007 » et un code restent du texte.
  const typed = typedText(c.text);
  if (typed) return `<c r="${columnLetters(col)}${line}" s="${typed.code ? (styles.withFormat(look, typed.code) ?? look) : look}"><v>${cellNumber(typed)}</v></c>`;
  const formula = calcFormula(c.text, line, col, listLine);
  if (formula && c.format) return `<c r="${columnLetters(col)}${line}" s="${styles.withFormat(look, CALC_FORMAT_CODES[c.format]) ?? look}"><f>${escapeXml(formula)}</f></c>`;
  if (formula) return `${head}><f>${escapeXml(formula)}</f></c>`;
  return `${head} t="inlineStr"><is><t xml:space="preserve">${sheetText(c.text)}</t></is></c>`;
}

function sheetXml(s: SheetDesign, styles: CellStyles, accent: string, drawn: boolean): string {
  const listLine = listLineOf(s);
  const rows = s.rows
    .map((cells, i) => {
      const xml = cells.map((c, col) => cellXml(c, i + 1, col, listLine, styles)).join('');
      return xml ? `<row r="${i + 1}">${xml}</row>` : '';
    })
    .join('');
  const cols = s.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
  return `${HEAD}<worksheet xmlns="${MAIN}" xmlns:r="${REL}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${columnLetters(Math.max(0, s.widths.length - 1))}${Math.max(1, s.rows.length)}"/><sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${cols}</cols><sheetData>${rows}</sheetData>${rulesXml(s.rules ?? [], listLine, s.widths.length, accent)}<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/>${drawn ? `<drawing r:id="${DRAWING_REL}"/>` : ''}</worksheet>`;
}

function workbookParts(d: WorkbookDesign): DeckPart[] {
  const base = minimalWorkbook(d.sheets[0]!.name);
  const n = d.sheets.length;
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml';
  const more = d.sheets.slice(1).map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 2}.xml" ContentType="${type}"/>`).join('');
  const styles = new CellStyles(stylesXml(d));
  let charts = 0;
  const drawings = d.sheets.map((s, i): SheetDrawing | null => {
    const made = sheetDrawing(s, listLineOf(s), d.accent, i + 1, charts + 1);
    charts += s.charts?.length ?? 0;
    return made;
  });
  const sheets = d.sheets.map((s, i) => sheetXml(s, styles, d.accent, !!drawings[i]));
  const declared = drawings.flatMap((x) => x?.overrides ?? []).map((o) => `<Override PartName="${o.name}" ContentType="${o.type}"/>`).join('');
  const calculated = sheets.some((x) => x.includes('<f>'));
  const rels = [...d.sheets.map((_, i) => [`rId${i + 1}`, 'worksheet', `worksheets/sheet${i + 1}.xml`]), [`rId${n + 1}`, 'styles', 'styles.xml']];
  return [
    { name: '[Content_Types].xml', text: base['[Content_Types].xml']!.replace('</Types>', `${more}${declared}</Types>`) },
    { name: '_rels/.rels', text: base['_rels/.rels']! },
    { name: 'xl/workbook.xml', text: `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><bookViews><workbookView/></bookViews><sheets>${d.sheets.map((s, i) => `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${calculated ? '<calcPr fullCalcOnLoad="1"/>' : ''}</workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', text: `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.map(([id, t, target]) => `<Relationship Id="${id}" Type="${REL}/${t}" Target="${target}"/>`).join('')}</Relationships>` },
    { name: 'xl/styles.xml', text: styles.xml() },
    ...sheets.map((text, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, text })),
    ...drawings.flatMap((x, i) => (x ? [{ name: `xl/worksheets/_rels/sheet${i + 1}.xml.rels`, text: x.sheetRels }, ...x.parts] : [])),
  ];
}

/* ------------------------------------------------------------------ Présentation */

/** Octets des images d'une composition, par empreinte. */
export type DesignPictures = ReadonlyMap<string, Uint8Array>;

function deckParts(d: DeckDesign, pictures: DesignPictures): (DeckPart | DeckMediaPart)[] {
  const read = (p: PictureDesign | undefined) => {
    if (!p) return undefined;
    const image = pictures.get(p.id);
    if (!image) throw new PosError('VALIDATION', 'Une image de la présentation est introuvable : choisissez-la de nouveau. Rien n’a été enregistré.');
    return { image, alt: p.alt };
  };
  const slides = d.slides.map((s): DeckSlide => {
    if (s.kind === 'image') return { kind: 'image', title: s.title, caption: s.caption, notes: s.notes, alt: '', ...read(s.picture) };
    if (s.kind === 'bullets') return { ...s, items: s.items.filter((x) => x.trim() !== ''), picture: read(s.picture) };
    if (s.kind === 'free') return { ...s, blocks: s.blocks.map((b) => (b.kind === 'image' ? { kind: b.kind, x: b.x, y: b.y, w: b.w, h: b.h, ...read(b.picture) } : b)) };
    return s;
  });
  return buildDeckParts(slides, { accent: d.accent, second: d.second, fonts: d.fonts, footer: d.footer, logo: read(d.logo) });
}

/** Parties du fichier d'une composition, sans la composition elle-même. */
export function designParts(d: WorkbookDesign): DeckPart[];
export function designParts(d: TemplateDesign, pictures?: DesignPictures): (DeckPart | DeckMediaPart)[];
export function designParts(d: TemplateDesign, pictures: DesignPictures = new Map()): (DeckPart | DeckMediaPart)[] {
  return d.kind === 'xlsx' ? workbookParts(d) : deckParts(d, pictures);
}

/* ------------------------------------------------------------------ Composition gardée dans le fichier */

export const DESIGN_PART = 'customXml/projectos-design.xml';
export const DESIGN_NS = 'urn:project-os:template-design';
const DESIGN_REL_ID = 'rIdProjectOsDesign';
/** Partie principale et ses relations : la composition y est rattachée, sinon Office la jugerait perdue. */
export const designRelsPart = (kind: TemplateDesign['kind']): string => (kind === 'xlsx' ? 'xl/_rels/workbook.xml.rels' : 'ppt/_rels/presentation.xml.rels');

export const designXml = (d: TemplateDesign, seal: string): string => `${HEAD}<design xmlns="${DESIGN_NS}" v="1" seal="${seal}">${escapeXml(JSON.stringify(d))}</design>`;
export const withDesignRelation = (rels: string): string => rels.replace('</Relationships>', `<Relationship Id="${DESIGN_REL_ID}" Type="${REL}/customXml" Target="../${DESIGN_PART}"/></Relationships>`);
export const withoutDesignRelation = (rels: string): string => rels.replace(/<Relationship\b[^<>]*\/>/g, (r) => (r.includes('projectos-design.xml"') ? '' : r));

/** Composition lue dans un fichier, avec l'empreinte qu'elle attend ; `null` : illisible ou d'une autre version. */
export function readDesignXml(text: string): { design: TemplateDesign; seal: string } | null {
  const m = /<design xmlns="urn:project-os:template-design" v="1" seal="([0-9a-f]{64})">([^<]*)<\/design>/.exec(text);
  if (!m) return null;
  try {
    const design = templateDesignSchema.safeParse(JSON.parse(decodeXml(m[2]!)));
    return design.success ? { design: design.data, seal: m[1]! } : null;
  } catch {
    return null;
  }
}
