/**
 * D-288, tranche Doc-G — fichiers « reçus d'un partenaire » fabriqués pour les essais de la modification ciblée dans
 * Project OS (données fictives) :
 * - présentation PowerPoint (`.pptx`) : masque, disposition, thème, graphique avec son classeur incorporé, image, notes de
 *   l'orateur reliées par relation (numéros de fichiers volontairement croisés), tableau, diapositive masquée, police
 *   déclarée, groupe de formes, champ (numéro de diapositive), paragraphe à mise en forme mixte, saut de ligne `a:br` ;
 * - classeur Excel (`.xlsx`) : textes partagés (dont un texte enrichi), format de date, nombre, SUM, formule partagée,
 *   formule matricielle, cellules fusionnées, liste de validation, objet « Tableau », booléen, erreur, deux feuilles
 *   modifiables, une feuille protégée, une feuille masquée.
 * Variantes : `.pptm` et `.xlsm` (type principal « avec macros »), et une présentation de plus de 16 Mio.
 * La présentation suit le format d'assez près pour que le vrai PowerPoint l'ouvre (recette du 26/12/2026).
 * Des fichiers écrits par PowerPoint et Excel eux-mêmes restent à jouer en recette Windows (Q12).
 */
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PNG_1X1, writeZip } from './odf-builder';
import { FORMAT_STYLES } from './pptx-builder';

const DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG_RELS = 'http://schemas.openxmlformats.org/package/2006/relationships';

export const PPTX_MAIN_TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml';
export const PPTM_MAIN_TYPE = 'application/vnd.ms-powerpoint.presentation.macroEnabled.main+xml';
export const XLSX_MAIN_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml';
export const XLSM_MAIN_TYPE = 'application/vnd.ms-excel.sheet.macroEnabled.main+xml';

type Part = { name: string; data: Buffer };
const text = (name: string, t: string | Buffer): Part => ({ name, data: Buffer.isBuffer(t) ? t : Buffer.from(t, 'utf8') });
const rels = (items: [string, string, string][]) =>
  `${DECL}<Relationships xmlns="${PKG_RELS}">${items.map(([id, type, target]) => `<Relationship Id="${id}" Type="${type.startsWith('http') ? type : `${R}/${type}`}" Target="${target}"/>`).join('')}</Relationships>`;

/* ------------------------------------------------------------------ Présentation */

/** Passage PowerPoint : propriétés (`lang`, `dirty`, autres attributs ou enfants). */
export const r = (t: string, attrs = '', children = '') => `<a:r><a:rPr lang="fr-FR" dirty="0"${attrs}${children ? `>${children}</a:rPr>` : '/>'}<a:t>${t}</a:t></a:r>`;
/** Paragraphe PowerPoint (propriétés de paragraphe gardées à la réécriture). */
export const pp = (body: string, pPr = '') => `<a:p>${pPr}${body}<a:endParaRPr lang="fr-FR" dirty="0"/></a:p>`;

const shape = (id: number, name: string, ph: string, body: string) =>
  `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr/><p:nvPr>${ph ? `<p:ph ${ph}/>` : ''}</p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${body}</p:txBody></p:sp>`;
const spTree = (shapes: string) =>
  `<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${shapes}</p:spTree>`;
const slideXml = (shapes: string) => `${DECL}<p:sld ${NS}><p:cSld>${spTree(shapes)}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
const tc = (body: string, attrs = '') => `<a:tc${attrs}><a:txBody><a:bodyPr/><a:lstStyle/>${body}</a:txBody><a:tcPr/></a:tc>`;

/** Police déclarée du titre de la diapositive 1 (gardée à la réécriture). */
export const DECLARED_FONT = 'Marianne';

/**
 * Diapositive 1 : titre (police déclarée, deux passages de même mise en forme), corps (paragraphe simple, paragraphe à
 * mise en forme mixte, paragraphe avec saut de ligne), groupe de formes, numéro de diapositive (champ), image.
 */
export function recuSlide1(): string {
  const title = shape(2, 'Titre 1', 'type="title"', pp(r('Lancement ', '', `<a:latin typeface="${DECLARED_FONT}"/>`) + r('du portail', ' err="1"', `<a:latin typeface="${DECLARED_FONT}"/>`)));
  const body = shape(
    3,
    'Espace réservé du contenu 2',
    'idx="1"',
    pp(r('Objectif : ouvrir le portail aux agents'), '<a:pPr lvl="0"/>') +
      pp(r('Budget ') + r('validé', ' b="1"')) +
      `<a:p>${r('Ligne une')}<a:br><a:rPr lang="fr-FR" dirty="0"/></a:br>${r('Ligne deux')}<a:endParaRPr lang="fr-FR" dirty="0"/></a:p>`,
  );
  const group =
    `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="6" name="Groupe 5"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>` +
    shape(7, 'Zone de texte 6', '', pp(r('Texte du groupe'))) +
    '</p:grpSp>';
  const number = shape(4, 'Numéro de diapositive 3', 'type="sldNum" sz="quarter" idx="12"', '<a:p><a:fld id="{B6F15528-21DE-4FAA-801E-634DDDAF4B2B}" type="slidenum"><a:rPr lang="fr-FR"/><a:t>1</a:t></a:fld><a:endParaRPr lang="fr-FR"/></a:p>');
  const picture =
    '<p:pic><p:nvPicPr><p:cNvPr id="8" name="Image 7"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rIdImg"/></p:blipFill><p:spPr/></p:pic>';
  return slideXml(title + body + group + number + picture);
}

/** Diapositive 2 : titre, tableau (en-tête et deux lignes, une cellule couverte par une fusion), graphique. */
export function recuSlide2(): string {
  const table =
    '<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="4" name="Tableau 3"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="0" y="0"/><a:ext cx="100" cy="100"/></p:xfrm>' +
    '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1"/><a:tblGrid><a:gridCol w="100"/><a:gridCol w="100"/></a:tblGrid>' +
    `<a:tr h="10">${tc(pp(r('Lot')))}${tc(pp(r('Avancement')))}</a:tr>` +
    `<a:tr h="10">${tc(pp(r('Recette')))}${tc(pp(r('40 %')))}</a:tr>` +
    `<a:tr h="10">${tc(pp(r('Formation des agents')), ' gridSpan="2"')}${tc(pp(r('')), ' hMerge="1"')}</a:tr>` +
    '</a:tbl></a:graphicData></a:graphic></p:graphicFrame>';
  const chart =
    '<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="5" name="Graphique 4"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="0" y="0"/><a:ext cx="100" cy="100"/></p:xfrm>' +
    '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rIdChart"/></a:graphicData></a:graphic></p:graphicFrame>';
  return slideXml(shape(2, 'Titre 1', 'type="title"', pp(r('Avancement des lots'))) + table + chart);
}

/** Diapositive 3, masquée : un titre seulement. */
export function recuSlide3(): string {
  return slideXml(shape(2, 'Titre 1', 'type="title"', pp(r('Diapositive de réserve')))).replace('<p:sld ', '<p:sld show="0" ');
}

/** Notes de l'orateur : image de la diapositive, cadre « corps », numéro de page (champ). */
export function recuNotes(lines: string[]): string {
  const image = '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Image de la diapositive 1"/><p:cNvSpPr/><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp>';
  const body = shape(3, 'Espace réservé des notes 2', 'type="body" idx="1"', lines.map((l) => pp(r(l))).join(''));
  const num = shape(4, 'Espace réservé du numéro 3', 'type="sldNum" idx="5"', '<a:p><a:fld id="{B6F15528-21DE-4FAA-801E-634DDDAF4B2B}" type="slidenum"><a:rPr lang="fr-FR"/><a:t>1</a:t></a:fld></a:p>');
  return `${DECL}<p:notes ${NS}><p:cSld>${spTree(image + body + num)}</p:cSld></p:notes>`;
}

const LAYOUT = `${DECL}<p:sldLayout ${NS} type="obj" preserve="1"><p:cSld name="Titre et contenu">${spTree(shape(2, 'Titre 1', 'type="title"', pp(r('Modifiez le style du titre'))))}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;
const MASTER = `${DECL}<p:sldMaster ${NS}><p:cSld>${spTree(shape(2, 'Pied de page', 'type="ftr" idx="11"', pp(r('Pied fixe du masque'))))}</p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`;
const THEME = `${DECL}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Thème du partenaire"><a:themeElements><a:clrScheme name="P"><a:dk1><a:srgbClr val="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="44546A"/></a:dk2><a:lt2><a:srgbClr val="E7E6E6"/></a:lt2><a:accent1><a:srgbClr val="4472C4"/></a:accent1><a:accent2><a:srgbClr val="ED7D31"/></a:accent2><a:accent3><a:srgbClr val="A5A5A5"/></a:accent3><a:accent4><a:srgbClr val="FFC000"/></a:accent4><a:accent5><a:srgbClr val="5B9BD5"/></a:accent5><a:accent6><a:srgbClr val="70AD47"/></a:accent6><a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme><a:fontScheme name="P"><a:majorFont><a:latin typeface="${DECLARED_FONT}"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="P">${FORMAT_STYLES}</a:fmtScheme></a:themeElements></a:theme>`;
const CHART = `${DECL}<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${R}"><c:chart><c:title><c:tx><c:rich><a:bodyPr/><a:p><a:r><a:t>Charge par lot</a:t></a:r></a:p></c:rich></c:tx></c:title><c:plotArea><c:barChart><c:barDir val="col"/><c:ser><c:idx val="0"/><c:order val="0"/><c:val><c:numRef><c:f>Feuil1!$B$2:$B$3</c:f></c:numRef></c:val></c:ser><c:axId val="111111111"/><c:axId val="222222222"/></c:barChart><c:catAx><c:axId val="111111111"/><c:scaling/><c:delete val="0"/><c:axPos val="b"/><c:crossAx val="222222222"/></c:catAx><c:valAx><c:axId val="222222222"/><c:scaling/><c:delete val="0"/><c:axPos val="l"/><c:crossAx val="111111111"/></c:valAx></c:plotArea></c:chart><c:externalData r:id="rId1"/></c:chartSpace>`;

export interface RecuPptxOptions {
  main?: string;
  /** Média de cette taille (octets aléatoires, incompressibles) : fichier au-delà de la borne d'édition. */
  bigMedia?: number;
}

/** Entrées de la présentation reçue (ordre des parties : types de contenu en tête). */
export function recuPptxEntries(o: RecuPptxOptions = {}): Part[] {
  const ct = (p: string, t: string) => `<Override PartName="/${p}" ContentType="application/vnd.openxmlformats-officedocument.${t}"/>`;
  const types =
    `${DECL}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="bin" ContentType="application/octet-stream"/><Default Extension="xlsx" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"/>` +
    `<Override PartName="/ppt/presentation.xml" ContentType="${o.main ?? PPTX_MAIN_TYPE}"/>` +
    [1, 2, 3].map((i) => ct(`ppt/slides/slide${i}.xml`, 'presentationml.slide+xml')).join('') +
    [1, 2].map((i) => ct(`ppt/notesSlides/notesSlide${i}.xml`, 'presentationml.notesSlide+xml')).join('') +
    ct('ppt/slideLayouts/slideLayout1.xml', 'presentationml.slideLayout+xml') +
    ct('ppt/slideMasters/slideMaster1.xml', 'presentationml.slideMaster+xml') +
    ct('ppt/theme/theme1.xml', 'theme+xml') +
    ct('ppt/charts/chart1.xml', 'drawingml.chart+xml') +
    '</Types>';
  const presentation = `${DECL}<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst><p:sldId id="256" r:id="rId2"/><p:sldId id="257" r:id="rId3"/><p:sldId id="258" r:id="rId4"/></p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`;
  const layoutRel: [string, string, string] = ['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'];
  return [
    text('[Content_Types].xml', types),
    text('_rels/.rels', rels([['rId1', 'officeDocument', 'ppt/presentation.xml']])),
    text('ppt/presentation.xml', presentation),
    text('ppt/_rels/presentation.xml.rels', rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', 'slide', 'slides/slide1.xml'], ['rId3', 'slide', 'slides/slide2.xml'], ['rId4', 'slide', 'slides/slide3.xml'], ['rIdT', 'theme', 'theme/theme1.xml']])),
    text('ppt/slides/slide1.xml', recuSlide1()),
    // Notes croisées : la diapositive 1 porte `notesSlide2.xml`, la diapositive 3 (masquée) `notesSlide1.xml`.
    text('ppt/slides/_rels/slide1.xml.rels', rels([layoutRel, ['rId2', 'notesSlide', '../notesSlides/notesSlide2.xml'], ['rIdImg', 'image', '../media/image1.png'], ...(o.bigMedia ? [['rIdBig', 'image', '../media/gros.bin'] as [string, string, string]] : [])])),
    text('ppt/slides/slide2.xml', recuSlide2()),
    text('ppt/slides/_rels/slide2.xml.rels', rels([layoutRel, ['rIdChart', 'chart', '../charts/chart1.xml']])),
    text('ppt/slides/slide3.xml', recuSlide3()),
    text('ppt/slides/_rels/slide3.xml.rels', rels([layoutRel, ['rId2', 'notesSlide', '../notesSlides/notesSlide1.xml']])),
    text('ppt/notesSlides/notesSlide1.xml', recuNotes(['Note de la diapositive masquée'])),
    text('ppt/notesSlides/_rels/notesSlide1.xml.rels', rels([['rId1', 'slide', '../slides/slide3.xml']])),
    text('ppt/notesSlides/notesSlide2.xml', recuNotes(['Rappeler la date de mise en service', 'Remercier Claire'])),
    text('ppt/notesSlides/_rels/notesSlide2.xml.rels', rels([['rId1', 'slide', '../slides/slide1.xml']])),
    text('ppt/charts/chart1.xml', CHART),
    text('ppt/charts/_rels/chart1.xml.rels', rels([['rId1', 'package', '../embeddings/Classeur_Microsoft_Excel.xlsx']])),
    // Classeur du graphique : un vrai classeur (PowerPoint l'exige), octets fixes, jamais réécrits ni analysés.
    text('ppt/embeddings/Classeur_Microsoft_Excel.xlsx', readFileSync(join(__dirname, 'tableur', 'note.xlsx'))),
    text('ppt/media/image1.png', PNG_1X1),
    ...(o.bigMedia ? [text('ppt/media/gros.bin', randomBytes(o.bigMedia))] : []),
    text('ppt/slideLayouts/slideLayout1.xml', LAYOUT),
    text('ppt/slideLayouts/_rels/slideLayout1.xml.rels', rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']])),
    text('ppt/slideMasters/slideMaster1.xml', MASTER),
    text('ppt/slideMasters/_rels/slideMaster1.xml.rels', rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml']])),
    text('ppt/theme/theme1.xml', THEME),
  ];
}

export function writeRecuPptx(path: string, o: RecuPptxOptions = {}): string {
  return writeZip(path, recuPptxEntries(o));
}

/* ------------------------------------------------------------------ Classeur */

const S = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const sheet = (body: string, after = '', before = '') => `${DECL}<worksheet xmlns="${S}" xmlns:r="${R}"><dimension ref="A1:F9"/>${before}<sheetData>${body}</sheetData>${after}</worksheet>`;

/**
 * Styles : 0 = standard ; 1 = date (format 14, jj/mm/aaaa) ; 2 = nombre à deux décimales (format 4). Le format de date
 * est celui que l'import reconnaît (`dateStyles`).
 */
const STYLES = `${DECL}<styleSheet xmlns="${S}"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

/** Textes partagés : 0 Tâche, 1 Charge, 2 Échéance, 3 Total, 4 Recette, 5 Formation, 6 Déploiement, 7 texte enrichi, 8 Fusion. */
const SHARED = `${DECL}<sst xmlns="${S}" count="9" uniqueCount="9"><si><t>Tâche</t></si><si><t>Charge</t></si><si><t>Échéance</t></si><si><t>Total</t></si><si><t>Recette</t></si><si><t>Formation</t></si><si><t>Déploiement</t></si><si><r><rPr><b/></rPr><t>Important</t></r><r><t> : relire</t></r></si><si><t>Fusion</t></si></sst>`;

const s = (ref: string, i: number, st = '') => `<c r="${ref}"${st} t="s"><v>${i}</v></c>`;
const n = (ref: string, v: number, st = '') => `<c r="${ref}"${st}><v>${v}</v></c>`;

/**
 * Feuille « Suivi » : en-tête d'un objet « Tableau » (A1:D4), charges (nombres), échéances (dates), total SUM (D2),
 * formule partagée (D3:D4), formule matricielle (F2:F3, F3 sans élément `f`), fusion A6:B6, texte enrichi (A7), booléen
 * (A8), erreur (A9), texte en ligne (C6), liste de validation sur B2:B4.
 */
export const SUIVI = sheet(
  `<row r="1">${s('A1', 0)}${s('B1', 1)}${s('C1', 2)}${s('D1', 3)}</row>` +
    `<row r="2">${s('A2', 4)}${n('B2', 12.5, ' s="2"')}${n('C2', 46096, ' s="1"')}<c r="D2" s="2"><f>SUM(B2:B4)</f><v>33.5</v></c><c r="F2"><f t="array" ref="F2:F3">B2:B3*2</f><v>25</v></c></row>` +
    `<row r="3">${s('A3', 5)}${n('B3', 8, ' s="2"')}${n('C3', 46113, ' s="1"')}<c r="D3"><f t="shared" ref="D3:D4" si="0">B3*2</f><v>16</v></c><c r="F3"><v>16</v></c></row>` +
    `<row r="4">${s('A4', 6)}${n('B4', 13, ' s="2"')}${n('C4', 46143, ' s="1"')}<c r="D4"><f t="shared" si="0"/><v>26</v></c></row>` +
    `<row r="6">${s('A6', 8)}<c r="B6"/><c r="C6" t="inlineStr"><is><t>Note libre</t></is></c></row>` +
    `<row r="7">${s('A7', 7)}</row>` +
    `<row r="8"><c r="A8" t="b"><v>1</v></c></row>` +
    `<row r="9"><c r="A9" t="e"><v>#DIV/0!</v></c></row>`,
  '<mergeCells count="1"><mergeCell ref="A6:B6"/></mergeCells><dataValidations count="1"><dataValidation type="list" allowBlank="1" sqref="B2:B4"><formula1>"8,12.5,13"</formula1></dataValidation></dataValidations><tableParts count="1"><tablePart r:id="rIdTab"/></tableParts>',
);

/** Feuille « Budget » : montant et une formule qui renvoie à la feuille « Suivi ». */
export const BUDGET = sheet(`<row r="1"><c r="A1" t="inlineStr"><is><t>Montant</t></is></c>${n('B1', 1200)}</row><row r="2"><c r="A2" t="inlineStr"><is><t>Avec charges</t></is></c><c r="B2"><f>B1*Suivi!B2</f><v>15000</v></c></row>`);
/** Feuille protégée. */
export const PROTEGEE = sheet(`<row r="1"><c r="A1" t="inlineStr"><is><t>Verrou</t></is></c></row>`, '<sheetProtection sheet="1" objects="1" scenarios="1"/>');
/** Feuille masquée. */
export const MASQUEE = sheet(`<row r="1"><c r="A1" t="inlineStr"><is><t>Paramètre</t></is></c></row>`);

const TABLE = `${DECL}<table xmlns="${S}" id="1" name="Taches" displayName="Taches" ref="A1:D4" totalsRowShown="0"><autoFilter ref="A1:D4"/><tableColumns count="4"><tableColumn id="1" name="Tâche"/><tableColumn id="2" name="Charge"/><tableColumn id="3" name="Échéance"/><tableColumn id="4" name="Total"/></tableColumns><tableStyleInfo name="TableStyleMedium2" showRowStripes="1"/></table>`;

export interface RecuXlsxOptions {
  main?: string;
  /** Feuille « Suivi » remplacée (borne de lignes, de colonnes). */
  suivi?: string;
}

export function recuXlsxEntries(o: RecuXlsxOptions = {}): Part[] {
  const ct = (p: string, t: string) => `<Override PartName="/${p}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${t}"/>`;
  const types =
    `${DECL}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="${o.main ?? XLSX_MAIN_TYPE}"/>` +
    [1, 2, 3, 4].map((i) => ct(`xl/worksheets/sheet${i}.xml`, 'worksheet+xml')).join('') +
    ct('xl/sharedStrings.xml', 'sharedStrings+xml') +
    ct('xl/styles.xml', 'styles+xml') +
    ct('xl/tables/table1.xml', 'table+xml') +
    '</Types>';
  const workbook = `${DECL}<workbook xmlns="${S}" xmlns:r="${R}"><workbookPr/><bookViews><workbookView activeTab="0"/></bookViews><sheets><sheet name="Suivi" sheetId="1" r:id="rId1"/><sheet name="Budget" sheetId="2" r:id="rId2"/><sheet name="Protégée" sheetId="3" r:id="rId3"/><sheet name="Paramètres" sheetId="4" state="hidden" r:id="rId4"/></sheets></workbook>`;
  return [
    text('[Content_Types].xml', types),
    text('_rels/.rels', rels([['rId1', 'officeDocument', 'xl/workbook.xml']])),
    text('xl/workbook.xml', workbook),
    text('xl/_rels/workbook.xml.rels', rels([['rId1', 'worksheet', 'worksheets/sheet1.xml'], ['rId2', 'worksheet', 'worksheets/sheet2.xml'], ['rId3', 'worksheet', 'worksheets/sheet3.xml'], ['rId4', 'worksheet', 'worksheets/sheet4.xml'], ['rId5', 'sharedStrings', 'sharedStrings.xml'], ['rId6', 'styles', 'styles.xml']])),
    text('xl/worksheets/sheet1.xml', o.suivi ?? SUIVI),
    text('xl/worksheets/_rels/sheet1.xml.rels', rels([['rIdTab', 'table', '../tables/table1.xml']])),
    text('xl/worksheets/sheet2.xml', BUDGET),
    text('xl/worksheets/sheet3.xml', PROTEGEE),
    text('xl/worksheets/sheet4.xml', MASQUEE),
    text('xl/tables/table1.xml', TABLE),
    text('xl/sharedStrings.xml', SHARED),
    text('xl/styles.xml', STYLES),
  ];
}

export function writeRecuXlsx(path: string, o: RecuXlsxOptions = {}): string {
  return writeZip(path, recuXlsxEntries(o));
}

/** Feuille de `rows` lignes et `cols` colonnes de nombres (bornes de l'édition). */
export function bigSheet(rows: number, cols: number): string {
  const letters = (i: number) => {
    let x = i + 1;
    let out = '';
    while (x > 0) {
      const m = (x - 1) % 26;
      out = String.fromCharCode(65 + m) + out;
      x = Math.floor((x - 1) / 26);
    }
    return out;
  };
  let body = '';
  for (let l = 1; l <= rows; l++) {
    body += `<row r="${l}">`;
    for (let c = 0; c < cols; c++) body += `<c r="${letters(c)}${l}"><v>${l}</v></c>`;
    body += '</row>';
  }
  return sheet(body);
}
