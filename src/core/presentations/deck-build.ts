/**
 * Écrivain de présentation minimal (BAO-7, étape 4 ; Question 3 de la fiche, proposition appliquée en attendant) : un paquet
 * PowerPoint neutre **généré par le produit**, sans modèle importé. Diapositives de titre, de texte à puces et de tableau ;
 * polices du système (Arial) ; aucune image, aucun lien externe, aucune macro, aucune métadonnée (`docProps` absent), aucun
 * repère FMT-PPTX (la présentation n'est pas remplie depuis un modèle : rien à relire). Logique pure.
 *
 * Paquet : types de contenu, relations, `ppt/presentation.xml`, un masque, une mise en page vide, `ppt/theme/theme1.xml`
 * (référencé par le masque et la présentation : sans thème, PowerPoint refuse le fichier), une partie par diapositive. Les
 * textes passent par `escapeXml` (caractères interdits retirés, `&`, `<`, `>`, `"` échappés). Une liste trop longue pour
 * une diapositive continue sur la suivante (« (suite) »).
 */
import { escapeXml } from '../documents/xml';

export type DeckSlide =
  | { kind: 'title'; title: string; subtitle?: string | undefined }
  | { kind: 'bullets'; title: string; items: readonly string[]; empty?: string | undefined }
  | { kind: 'table'; title: string; columns: readonly string[]; rows: readonly (readonly string[])[]; empty?: string | undefined };

export interface DeckPart {
  name: string;
  text: string;
}

/** Puces par diapositive, lignes de tableau par diapositive : au-delà, la suite passe sur une diapositive suivante. */
export const DECK_BULLETS_PER_SLIDE = 10;
export const DECK_ROWS_PER_SLIDE = 10;
/** Nombre maximal de diapositives d'un paquet (borne de sûreté, très au-delà d'un dossier de comité). */
export const DECK_MAX_SLIDES = 200;
/** Longueur maximale d'un texte de diapositive (coupé au-delà, avec « … »). */
export const DECK_TEXT_MAX = 1000;

const NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NS_P = 'http://schemas.openxmlformats.org/presentationml/2006/main';
const NS_REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const CT = 'application/vnd.openxmlformats-officedocument';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const FONT = 'Arial';
/** Diapositive 16:9 (EMU). */
const W = 12192000;
const H = 6858000;
const MARGIN = 457200;

const clip = (t: string) => {
  const one = t.replace(/\s+/g, ' ').trim();
  return one.length > DECK_TEXT_MAX ? `${one.slice(0, DECK_TEXT_MAX - 1)}…` : one;
};
const rPr = (size: number, bold = false) => `<a:rPr lang="fr-FR" sz="${size}"${bold ? ' b="1"' : ''} dirty="0"><a:latin typeface="${FONT}"/><a:cs typeface="${FONT}"/></a:rPr>`;
const run = (text: string, size: number, bold = false) => `<a:r>${rPr(size, bold)}<a:t>${escapeXml(clip(text))}</a:t></a:r>`;
const para = (text: string, size: number, opts: { bold?: boolean; bullet?: boolean } = {}) =>
  `<a:p>${opts.bullet ? `<a:pPr marL="342900" indent="-342900"><a:buFont typeface="${FONT}"/><a:buChar char="•"/></a:pPr>` : ''}${run(text, size, opts.bold)}</a:p>`;

function textBox(id: number, name: string, x: number, y: number, cx: number, cy: number, paragraphs: string): string {
  return (
    `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>` +
    `<p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>` +
    `<p:txBody><a:bodyPr wrap="square" rtlCol="0"><a:normAutofit/></a:bodyPr><a:lstStyle/>${paragraphs}</p:txBody></p:sp>`
  );
}

const line = (side: string) => `<a:${side} w="6350"><a:solidFill><a:srgbClr val="808080"/></a:solidFill></a:${side}>`;
const BORDERS = ['lnL', 'lnR', 'lnT', 'lnB'].map(line).join('');

function table(id: number, columns: readonly string[], rows: readonly (readonly string[])[], y: number): string {
  const n = Math.max(1, columns.length);
  const width = W - 2 * MARGIN;
  const col = Math.floor(width / n);
  const rowH = 370840;
  const cell = (t: string, bold: boolean) => `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${para(t, 1400, { bold })}</a:txBody><a:tcPr>${BORDERS}</a:tcPr></a:tc>`;
  const tr = (cells: readonly string[], bold: boolean) => `<a:tr h="${rowH}">${Array.from({ length: n }, (_, i) => cell(cells[i] ?? '', bold)).join('')}</a:tr>`;
  return (
    `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="Tableau"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>` +
    `<p:xfrm><a:off x="${MARGIN}" y="${y}"/><a:ext cx="${col * n}" cy="${rowH * (rows.length + 1)}"/></p:xfrm>` +
    `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1"/>` +
    `<a:tblGrid>${Array.from({ length: n }, () => `<a:gridCol w="${col}"/>`).join('')}</a:tblGrid>` +
    tr(columns, true) +
    rows.map((r) => tr(r, false)).join('') +
    `</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`
  );
}

const GROUP = `<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>`;
const slideXml = (shapes: string) =>
  `${HEAD}<p:sld xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}"><p:cSld><p:spTree>${GROUP}${shapes}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;

const TITLE_Y = 365760;
const TITLE_H = 914400;
const BODY_Y = TITLE_Y + TITLE_H + 91440;
const BODY_H = H - BODY_Y - MARGIN;
const heading = (title: string) => textBox(2, 'Titre', MARGIN, TITLE_Y, W - 2 * MARGIN, TITLE_H, para(title, 2800, { bold: true }));

function slideShapes(s: DeckSlide): string {
  switch (s.kind) {
    case 'title':
      return (
        textBox(2, 'Titre', MARGIN, Math.floor(H / 3), W - 2 * MARGIN, 1371600, para(s.title, 4000, { bold: true })) +
        (s.subtitle ? textBox(3, 'Sous-titre', MARGIN, Math.floor(H / 3) + 1463040, W - 2 * MARGIN, 914400, para(s.subtitle, 2000)) : '')
      );
    case 'bullets':
      return heading(s.title) + textBox(3, 'Texte', MARGIN, BODY_Y, W - 2 * MARGIN, BODY_H, s.items.length ? s.items.map((i) => para(i, 1800, { bullet: true })).join('') : para(s.empty ?? '', 1800));
    case 'table':
      return heading(s.title) + (s.rows.length ? table(3, s.columns, s.rows, BODY_Y) : textBox(3, 'Texte', MARGIN, BODY_Y, W - 2 * MARGIN, BODY_H, para(s.empty ?? '', 1800)));
  }
}

/** Une liste longue est partagée en diapositives successives (« (suite) ») ; jamais une diapositive qui déborde. */
export function paginateDeck(slides: readonly DeckSlide[]): DeckSlide[] {
  const out: DeckSlide[] = [];
  for (const s of slides) {
    if (s.kind === 'bullets' && s.items.length > DECK_BULLETS_PER_SLIDE) {
      for (let i = 0; i < s.items.length; i += DECK_BULLETS_PER_SLIDE) out.push({ ...s, title: i === 0 ? s.title : `${s.title} (suite)`, items: s.items.slice(i, i + DECK_BULLETS_PER_SLIDE) });
    } else if (s.kind === 'table' && s.rows.length > DECK_ROWS_PER_SLIDE) {
      for (let i = 0; i < s.rows.length; i += DECK_ROWS_PER_SLIDE) out.push({ ...s, title: i === 0 ? s.title : `${s.title} (suite)`, rows: s.rows.slice(i, i + DECK_ROWS_PER_SLIDE) });
    } else out.push(s);
  }
  return out.slice(0, DECK_MAX_SLIDES);
}

const rels = (items: { id: string; type: string; target: string }[]) =>
  `${HEAD}<Relationships xmlns="${NS_REL}">${items.map((r) => `<Relationship Id="${r.id}" Type="${REL}/${r.type}" Target="${r.target}"/>`).join('')}</Relationships>`;

const scheme = (name: string, val: string) => `<a:${name}><a:srgbClr val="${val}"/></a:${name}>`;
const THEME =
  `${HEAD}<a:theme xmlns:a="${NS_A}" name="Neutre"><a:themeElements>` +
  `<a:clrScheme name="Neutre"><a:dk1><a:srgbClr val="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>${scheme('dk2', '1C2330')}${scheme('lt2', 'F0F2F5')}` +
  `${scheme('accent1', '2B5797')}${scheme('accent2', 'C2620A')}${scheme('accent3', '17703A')}${scheme('accent4', '7A4FC4')}${scheme('accent5', 'B42318')}${scheme('accent6', '4A5465')}` +
  `${scheme('hlink', '2B5797')}${scheme('folHlink', '7A4FC4')}</a:clrScheme>` +
  `<a:fontScheme name="Neutre"><a:majorFont><a:latin typeface="${FONT}"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="${FONT}"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme>` +
  `<a:fmtScheme name="Neutre"><a:fillStyleLst>${'<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3)}</a:fillStyleLst>` +
  `<a:lnStyleLst>${[6350, 12700, 19050].map((w) => `<a:ln w="${w}"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>`).join('')}</a:lnStyleLst>` +
  `<a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst>` +
  `<a:bgFillStyleLst>${'<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3)}</a:bgFillStyleLst></a:fmtScheme>` +
  `</a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`;

const CLR_MAP = '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>';
const EMPTY_TREE = `<p:cSld><p:spTree>${GROUP}</p:spTree></p:cSld>`;
const MASTER = `${HEAD}<p:sldMaster xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}">${EMPTY_TREE}${CLR_MAP}<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`;
const LAYOUT = `${HEAD}<p:sldLayout xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}" type="blank" preserve="1"><p:cSld name="Vide"><p:spTree>${GROUP}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;

/** Parties du paquet PowerPoint (`.pptx`) des diapositives données (paginées), types de contenu en tête. */
export function buildDeck(input: readonly DeckSlide[]): DeckPart[] {
  const slides = paginateDeck(input.length ? input : [{ kind: 'title', title: '' }]);
  const slideNames = slides.map((_, i) => `ppt/slides/slide${i + 1}.xml`);
  const contentTypes =
    `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/ppt/presentation.xml" ContentType="${CT}.presentationml.presentation.main+xml"/>` +
    `<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="${CT}.presentationml.slideMaster+xml"/>` +
    `<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="${CT}.presentationml.slideLayout+xml"/>` +
    `<Override PartName="/ppt/theme/theme1.xml" ContentType="${CT}.theme+xml"/>` +
    slideNames.map((s) => `<Override PartName="/${s}" ContentType="${CT}.presentationml.slide+xml"/>`).join('') +
    `</Types>`;
  const presentation =
    `${HEAD}<p:presentation xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}" saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>` +
    `<p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 3}"/>`).join('')}</p:sldIdLst>` +
    `<p:sldSz cx="${W}" cy="${H}"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle/></p:presentation>`;
  return [
    { name: '[Content_Types].xml', text: contentTypes },
    { name: '_rels/.rels', text: rels([{ id: 'rId1', type: 'officeDocument', target: 'ppt/presentation.xml' }]) },
    { name: 'ppt/presentation.xml', text: presentation },
    {
      name: 'ppt/_rels/presentation.xml.rels',
      text: rels([
        { id: 'rId1', type: 'slideMaster', target: 'slideMasters/slideMaster1.xml' },
        { id: 'rId2', type: 'theme', target: 'theme/theme1.xml' },
        ...slides.map((_, i) => ({ id: `rId${i + 3}`, type: 'slide', target: `slides/slide${i + 1}.xml` })),
      ]),
    },
    { name: 'ppt/slideMasters/slideMaster1.xml', text: MASTER },
    {
      name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels',
      text: rels([
        { id: 'rId1', type: 'slideLayout', target: '../slideLayouts/slideLayout1.xml' },
        { id: 'rId2', type: 'theme', target: '../theme/theme1.xml' },
      ]),
    },
    { name: 'ppt/slideLayouts/slideLayout1.xml', text: LAYOUT },
    { name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', text: rels([{ id: 'rId1', type: 'slideMaster', target: '../slideMasters/slideMaster1.xml' }]) },
    { name: 'ppt/theme/theme1.xml', text: THEME },
    ...slides.flatMap((s, i) => [
      { name: slideNames[i]!, text: slideXml(slideShapes(s)) },
      { name: `ppt/slides/_rels/slide${i + 1}.xml.rels`, text: rels([{ id: 'rId1', type: 'slideLayout', target: '../slideLayouts/slideLayout1.xml' }]) },
    ]),
  ];
}
