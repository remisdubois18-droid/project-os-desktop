/**
 * Classeurs et présentations composés dans Project OS (D-623) : la composition choisie à l'écran devient un vrai fichier Excel ou
 * PowerPoint. Elle est aussi gardée dans le fichier du modèle (partie `customXml`), avec l'empreinte des autres parties : un fichier
 * retouché dans Excel ou PowerPoint ne correspond plus, il se modifie alors cellule par cellule ou texte par texte. Les documents
 * produits ne portent jamais cette partie. Logique pure.
 */
import { type CalcFormat, SHEET_ALIGNS, SHEET_LOOKS, templateDesignSchema, type DeckDesign, type PictureDesign, type SheetCellDesign, type SheetDesign, type TemplateDesign, type WorkbookDesign } from '../contracts/api/documents-template-editor';
import { sheetName } from './template-compose';
import { PosError } from '../contracts/errors';
import { columnLetters, minimalWorkbook } from '../connectors/xlsx-sheet';
import { buildDeckParts, type DeckMediaPart, type DeckPart, type DeckSlide } from '../presentations/deck-build';
import { calcFormula } from '../spreadsheets/calc';
import { DRAWING_REL, sheetDrawing, type SheetDrawing, type SheetPicture } from '../spreadsheets/sheet-charts';
import { rulesDxfs, rulesXml } from '../spreadsheets/sheet-rules';
import { cellNumber, CellStyles, typedText } from '../spreadsheets/typed-cells';
import { listLineOf } from './template-compose';
import { INK_DARK, inkOn } from './ink';
import { inspectWhiteboardImage } from '../diagrams/whiteboard-image';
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

/** Octets des images d'une composition, par empreinte. */
export type DesignPictures = ReadonlyMap<string, Uint8Array>;

/* ------------------------------------------------------------------ Classeur */

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const LOOKS = [null, ...SHEET_LOOKS] as const;
const ALIGNS = [null, ...SHEET_ALIGNS] as const;
/** Rang de l'aspect et de l'alignement, puis, pour une case qui a son fond (D-756), celui de ce fond. */
const plainStyle = (c: SheetCellDesign): number => LOOKS.indexOf(c.look ?? null) * ALIGNS.length + ALIGNS.indexOf(c.align ?? null);
const USUAL = LOOKS.length * ALIGNS.length;
const fillsOf = (sheets: readonly SheetDesign[]): string[] => [...new Set(sheets.flatMap((s) => s.rows.flat().flatMap((c) => c.fill ?? [])))].sort();
const styleOf = (c: SheetCellDesign, fills: readonly string[]): number => (c.fill ? USUAL * (1 + fills.indexOf(c.fill)) : 0) + plainStyle(c);

/** Écritures proposées pour le résultat d'un calcul (D-711). */
export const CALC_FORMAT_CODES: Readonly<Record<CalcFormat, string>> = { integer: '#,##0', decimal: '#,##0.00', euro: '#,##0.00\\ "€"', percent: '0.0\\ %', date: 'dd/mm/yyyy' };

function stylesXml({ accent, fonts: named, sheets }: WorkbookDesign): string {
  const face = (kind: 'title' | 'text') => escapeXml(named?.[kind] ?? 'Calibri');
  const ink = inkOn(accent);
  const font = (size: number, color: string, form = '', kind: 'title' | 'text' = 'text') => `<font>${form}<sz val="${size}"/><color rgb="FF${color}"/><name val="${face(kind)}"/><family val="2"/></font>`;
  const fonts = [font(11, '1C2330'), font(16, accent, '<b/>', 'title'), font(11, ink, '<b/>'), font(11, '1C2330', '<b/>'), font(10, '5B6675', '<i/>')];
  const side = (s: string) => `<${s} style="thin"><color rgb="FFC9D0D9"/></${s}>`;
  const look: Record<(typeof LOOKS)[number] & string, [font: number, fill: number, border: number]> = { title: [1, 0, 0], header: [2, 2, 1], cell: [0, 0, 1], strong: [3, 0, 0], note: [4, 0, 0] };
  const own = fillsOf(sheets);
  // Sur un fond sombre, les mêmes écritures en blanc.
  const light = fonts.length;
  if (own.some((c) => inkOn(c) !== INK_DARK)) fonts.push(font(11, 'FFFFFF'), font(16, 'FFFFFF', '<b/>', 'title'), font(11, 'FFFFFF', '<b/>'), font(11, 'FFFFFF', '<b/>'), font(10, 'FFFFFF', '<i/>'));
  // L'en-tête a l'encre de la couleur principale : sur un fond clair, le gras ordinaire.
  const inked = (f: number, c: string) => (inkOn(c) !== INK_DARK ? light + f : f === 2 ? 3 : f);
  const grounds: readonly (string | null)[] = [null, ...own];
  const xfs = grounds.flatMap((own, rank) => LOOKS.flatMap((l) =>
    ALIGNS.map((a) => {
      const [usual, usualFill, border] = l ? look[l] : [0, 0, 0];
      const [f, fill] = own ? [inked(usual, own), 2 + rank] : [usual, usualFill];
      const wrap = l !== 'title';
      return `<xf numFmtId="0" fontId="${f}" fillId="${fill}" borderId="${border}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment${a ? ` horizontal="${a}"` : ''} vertical="${l === 'header' ? 'center' : 'top'}"${wrap ? ' wrapText="1"' : ''}/></xf>`;
    }),
  ));
  return `${HEAD}<styleSheet xmlns="${MAIN}"><fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${3 + own.length}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${accent}"/><bgColor indexed="64"/></patternFill></fill>${own.map((c) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/><bgColor indexed="64"/></patternFill></fill>`).join('')}</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${['left', 'right', 'top', 'bottom'].map(side).join('')}<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>${sheets.some((s) => s.rules?.length) ? rulesDxfs() : ''}</styleSheet>`;
}

/** Texte d'un classeur : `_x0041_` écrit par la personne reste du texte (échappement des classeurs). */
const sheetText = (t: string) => escapeXml(t.replace(/_(?=x[0-9A-Fa-f]{4}_)/g, '_x005F_'));

function cellXml(c: SheetCellDesign, line: number, col: number, listLine: number | null, styles: CellStyles, fills: readonly string[]): string {
  const look = styleOf(c, fills);
  /** L'écriture choisie passe avant celle du nombre tapé ; une donnée du projet la prend en se remplissant. */
  const styled = (code: string | null | undefined) => { const wanted = c.format ? CALC_FORMAT_CODES[c.format] : code; return wanted ? (styles.withFormat(look, wanted) ?? look) : look; };
  const head = (code?: string | null) => `<c r="${columnLetters(col)}${line}" s="${styled(code)}"`;
  if (c.text === '') return c.look || c.fill ? `${head()}/>` : '';
  // Un nombre écrit à la française est un nombre ; « 007 » et un code restent du texte.
  const typed = typedText(c.text);
  if (typed) return `${head(typed.code)}><v>${cellNumber(typed)}</v></c>`;
  const formula = calcFormula(c.text, line, col, listLine);
  if (formula) return `${head()}><f>${escapeXml(formula)}</f></c>`;
  return `${head()} t="inlineStr"><is><t xml:space="preserve">${sheetText(c.text)}</t></is></c>`;
}

function sheetXml(s: SheetDesign, styles: CellStyles, accent: string, drawn: boolean, fills: readonly string[]): string {
  const listLine = listLineOf(s);
  const rows = s.rows
    .map((cells, i) => {
      const xml = cells.map((c, col) => cellXml(c, i + 1, col, listLine, styles, fills)).join('');
      return xml ? `<row r="${i + 1}">${xml}</row>` : '';
    })
    .join('');
  const cols = s.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
  return `${HEAD}<worksheet xmlns="${MAIN}" xmlns:r="${REL}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${columnLetters(Math.max(0, s.widths.length - 1))}${Math.max(1, s.rows.length)}"/><sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${cols}</cols><sheetData>${rows}</sheetData>${rulesXml(s.rules ?? [], listLine, s.widths.length, accent)}<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${s.portrait ? 'portrait' : 'landscape'}" fitToHeight="0"/>${drawn ? `<drawing r:id="${DRAWING_REL}"/>` : ''}</worksheet>`;
}

function workbookParts(composed: WorkbookDesign, pictures: DesignPictures): (DeckPart | DeckMediaPart)[] {
  // Un modèle d'avant D-758 peut porter une apostrophe courbe : son nom s'écrit droit, et reste seul de son espèce.
  const names: string[] = [];
  for (const s of composed.sheets) names.push(sheetName(s.name, names, 'Feuille'));
  const d = { ...composed, sheets: composed.sheets.map((s, i) => ({ ...s, name: names[i]! })) };
  const base = minimalWorkbook(d.sheets[0]!.name);
  const n = d.sheets.length;
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml';
  const more = d.sheets.slice(1).map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 2}.xml" ContentType="${type}"/>`).join('');
  const styles = new CellStyles(stylesXml(d));
  const fills = fillsOf(d.sheets);
  let charts = 0;
  const media = new Map<string, DeckMediaPart>();
  const logoOf = (s: SheetDesign): SheetPicture | undefined => {
    if (!s.logo) return undefined;
    const image = pictures.get(s.logo.id);
    const read = image && inspectWhiteboardImage(image, 'stored');
    if (!image || !read?.ok) throw new PosError('VALIDATION', `L’image de la feuille « ${s.name} » est introuvable ou refusée : choisissez-la de nouveau. Rien n’a été enregistré.`);
    const name = `image-${s.logo.id.slice(0, 16)}.${read.mime === 'image/png' ? 'png' : 'jpeg'}`;
    media.set(s.logo.id, { name: `xl/media/${name}`, bytes: image });
    return { at: s.logo.at, alt: s.logo.alt, height: s.logo.height, width: Math.max(1, Math.round((s.logo.height * read.width) / read.height)), target: `../media/${name}` };
  };
  const drawings = d.sheets.map((s, i): SheetDrawing | null => {
    const made = sheetDrawing(s, listLineOf(s), d.accent, i + 1, charts + 1, logoOf(s));
    charts += s.charts?.length ?? 0;
    return made;
  });
  const sheets = d.sheets.map((s, i) => sheetXml(s, styles, d.accent, !!drawings[i], fills));
  const declared = drawings.flatMap((x) => x?.overrides ?? []).map((o) => `<Override PartName="${o.name}" ContentType="${o.type}"/>`).join('');
  const kinds = [...new Set([...media.values()].map((m) => m.name.slice(m.name.lastIndexOf('.') + 1)))].map((x) => `<Default Extension="${x}" ContentType="image/${x}"/>`).join('');
  const calculated = sheets.some((x) => x.includes('<f>'));
  const rels = [...d.sheets.map((_, i) => [`rId${i + 1}`, 'worksheet', `worksheets/sheet${i + 1}.xml`]), [`rId${n + 1}`, 'styles', 'styles.xml']];
  return [
    { name: '[Content_Types].xml', text: base['[Content_Types].xml']!.replace(/<Types\b[^>]*>/, (t) => t + kinds).replace('</Types>', `${more}${declared}</Types>`) },
    { name: '_rels/.rels', text: base['_rels/.rels']! },
    { name: 'xl/workbook.xml', text: `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><bookViews><workbookView/></bookViews><sheets>${d.sheets.map((s, i) => `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${calculated ? '<calcPr fullCalcOnLoad="1"/>' : ''}</workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', text: `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.map(([id, t, target]) => `<Relationship Id="${id}" Type="${REL}/${t}" Target="${target}"/>`).join('')}</Relationships>` },
    { name: 'xl/styles.xml', text: styles.xml() },
    ...sheets.map((text, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, text })),
    ...drawings.flatMap((x, i) => (x ? [{ name: `xl/worksheets/_rels/sheet${i + 1}.xml.rels`, text: x.sheetRels }, ...x.parts] : [])),
    ...media.values(),
  ];
}

/* ------------------------------------------------------------------ Présentation */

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
/** Un classeur sans image n'a que des parties de texte. */
export function designParts(d: WorkbookDesign): DeckPart[];
export function designParts(d: TemplateDesign, pictures?: DesignPictures): (DeckPart | DeckMediaPart)[];
export function designParts(d: TemplateDesign, pictures: DesignPictures = new Map()): (DeckPart | DeckMediaPart)[] {
  return d.kind === 'xlsx' ? workbookParts(d, pictures) : deckParts(d, pictures);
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
