/**
 * Construction de présentations PowerPoint de test (`.pptx`, `.potx`, `.ppsx`), proches de ce qu'écrit PowerPoint :
 * texte découpé en plusieurs runs (`lang`, `dirty`, gras au milieu d'un emplacement), cadres de titre et de corps,
 * tableau avec ligne répétée, notes de l'orateur, disposition, masque, thème, propriétés identifiantes. Mission 2 du
 * chantier L (FMT-3). Les parties suivent le schéma du format (ISO/IEC 29500) : type de disposition connu, notes
 * accompagnées de leur masque et de son thème (recette du 26/12/2026 : PowerPoint refusait ces fichiers sans eux).
 * Des fichiers produits par PowerPoint et Impress eux-mêmes restent à ajouter en recette.
 */
import { writeZip } from './odf-builder';

const DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
export const PPTX_MAIN = 'application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml';
export const POTX_MAIN = 'application/vnd.openxmlformats-officedocument.presentationml.template.main+xml';
export const PPSX_MAIN = 'application/vnd.openxmlformats-officedocument.presentationml.slideshow.main+xml';

/** Run PowerPoint. */
export const run = (text: string, extra = '') => `<a:r><a:rPr lang="fr-FR" dirty="0"${extra}/><a:t>${text}</a:t></a:r>`;
/** Paragraphe PowerPoint. */
export const para = (...runs: string[]) => `<a:p>${runs.join('')}<a:endParaRPr lang="fr-FR" dirty="0"/></a:p>`;

const shape = (id: number, name: string, ph: string, body: string) =>
  `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph ${ph}/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${body}</p:txBody></p:sp>`;

const slide = (shapes: string) =>
  `${DECL}<p:sld ${NS}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${shapes}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;

const cell = (body: string) => `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${body}</a:txBody><a:tcPr/></a:tc>`;

/** Diapositive 1 : titre (emplacement découpé en runs), corps ; diapositive 2 : tableau à ligne répétée, pied. */
export function slide1(): string {
  return slide(
    shape(2, 'Titre 1', 'type="title"', para(run('Note — {{pro'), run('jet}}', ' b="1"'))) +
      shape(3, 'Espace réservé du contenu 2', 'idx="1"', para(run('Objectif : '), run('{{'), run('objectif'), run('}}')) + para(run('Responsable : {{responsable}}')) + para(run('Rédacteur : {{redacteur}} — statut {{statut}}'))),
  );
}

export function slide2(): string {
  const table =
    `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="4" name="Tableau 3"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="838200" y="1825625"/><a:ext cx="10515600" cy="741680"/></p:xfrm>` +
    `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1" bandRow="1"/><a:tblGrid><a:gridCol w="3505200"/><a:gridCol w="3505200"/><a:gridCol w="3505200"/></a:tblGrid>` +
    `<a:tr h="370840">${cell(para(run('Réf.')))}${cell(para(run('Action')))}${cell(para(run('Échéance')))}</a:tr>` +
    `<a:tr h="370840">${cell(para(run('{{actions.ref}}')))}${cell(para(run('{{actions.titre}}')))}${cell(para(run('{{actions.echeance}}')))}</a:tr>` +
    '</a:tbl></a:graphicData></a:graphic></p:graphicFrame>';
  return slide(shape(2, 'Titre 1', 'type="title"', para(run('Actions'))) + table + shape(5, 'Espace réservé du texte 4', 'type="body" idx="2"', para(run('Généré le {{date}}.'))));
}

const notes = () =>
  `${DECL}<p:notes ${NS}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${shape(3, 'Espace réservé des notes 2', 'type="body" idx="1"', para(run('Référence {{reference}}')))}</p:spTree></p:cSld></p:notes>`;

const layout = () =>
  `${DECL}<p:sldLayout ${NS} type="obj" preserve="1"><p:cSld name="Titre et contenu"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${shape(2, 'Titre 1', 'type="title"', para(run('Modifiez le style du titre')))}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;

const master = () =>
  `${DECL}<p:sldMaster ${NS}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${shape(2, 'Pied de page', 'type="ftr" sz="quarter" idx="11"', para(run('Pied de diapositive fixe')))}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`;

/** Remplissages, traits et effets d'un thème : PowerPoint refuse un thème dont ces listes sont vides. */
export const FORMAT_STYLES =
  '<a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst>';

const THEME = `${DECL}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Thème Office"><a:themeElements><a:clrScheme name="Office"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="44546A"/></a:dk2><a:lt2><a:srgbClr val="E7E6E6"/></a:lt2><a:accent1><a:srgbClr val="4472C4"/></a:accent1><a:accent2><a:srgbClr val="ED7D31"/></a:accent2><a:accent3><a:srgbClr val="A5A5A5"/></a:accent3><a:accent4><a:srgbClr val="FFC000"/></a:accent4><a:accent5><a:srgbClr val="5B9BD5"/></a:accent5><a:accent6><a:srgbClr val="70AD47"/></a:accent6><a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme><a:fontScheme name="Office"><a:majorFont><a:latin typeface="Calibri Light"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Office">${FORMAT_STYLES}</a:fmtScheme></a:themeElements></a:theme>`;

/** Masque des notes et son thème : PowerPoint refuse des notes de l'orateur sans eux. */
export const NOTES_MASTER =
  `${DECL}<p:notesMaster ${NS}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${shape(3, 'Espace réservé des notes 2', 'type="body" idx="1"', '<a:p><a:endParaRPr lang="fr-FR" dirty="0"/></a:p>')}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/></p:notesMaster>`;

const rels = (items: [string, string, string][]) =>
  `${DECL}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items.map(([id, type, target]) => `<Relationship Id="${id}" Type="${R}/${type}" Target="${target}"/>`).join('')}</Relationships>`;

/** Propriétés identifiantes du paquet (auteur, dernier auteur, société). */
export const PPTX_IDENTIFYING = [
  { name: 'docProps/core.xml', text: `${DECL}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Note</dc:title><dc:creator>Camille Martin</dc:creator><cp:lastModifiedBy>Dominique Durand</cp:lastModifiedBy></cp:coreProperties>` },
  { name: 'docProps/app.xml', text: `${DECL}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Microsoft Office PowerPoint</Application><Company>Exemple SA</Company></Properties>` },
];

export interface PptxOptions {
  main?: string;
  slides?: string[];
  extra?: { name: string; text: string | Buffer; type?: string }[];
  extraRels?: [string, string, string, string?][];
  /** Notes de l'orateur : diapositive qui les porte et numéro du fichier de notes (défaut 1 et 1 ; E5c : numéro décalé). */
  notesSlide?: { slide: number; file: number };
  /** Numéros (à partir de 1) des diapositives masquées (`show="0"`) : LibreOffice ne les exporte pas dans le PDF. */
  hidden?: number[];
}

/** Entrées d'une présentation (ordre de PowerPoint : types de contenu en tête). */
export function pptxEntries(o: PptxOptions = {}): { name: string; data: Buffer }[] {
  const hidden = new Set(o.hidden ?? []);
  const slides = (o.slides ?? [slide1(), slide2()]).map((s, i) => (hidden.has(i + 1) ? s.replace('<p:sld ', '<p:sld show="0" ') : s));
  const extra = o.extra ?? PPTX_IDENTIFYING;
  const notesOn = o.notesSlide ?? { slide: 1, file: 1 };
  const notesPart = `notesSlide${notesOn.file}.xml`;
  const overrides = [
    ['/ppt/presentation.xml', o.main ?? PPTX_MAIN],
    ...slides.map((_, i) => [`/ppt/slides/slide${i + 1}.xml`, 'application/vnd.openxmlformats-officedocument.presentationml.slide+xml']),
    [`/ppt/notesSlides/${notesPart}`, 'application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml'],
    ['/ppt/notesMasters/notesMaster1.xml', 'application/vnd.openxmlformats-officedocument.presentationml.notesMaster+xml'],
    ['/ppt/theme/theme2.xml', 'application/vnd.openxmlformats-officedocument.theme+xml'],
    ['/ppt/slideLayouts/slideLayout1.xml', 'application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml'],
    ['/ppt/slideMasters/slideMaster1.xml', 'application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml'],
    ['/ppt/theme/theme1.xml', 'application/vnd.openxmlformats-officedocument.theme+xml'],
    ['/docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml'],
    ['/docProps/app.xml', 'application/vnd.openxmlformats-officedocument.extended-properties+xml'],
    ...(o.extra ?? []).filter((e) => e.type).map((e) => [`/${e.name}`, e.type!]),
  ];
  const types = `${DECL}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>${overrides.map(([p, t]) => `<Override PartName="${p}" ContentType="${t}"/>`).join('')}</Types>`;
  const presentation = `${DECL}<p:presentation ${NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:notesMasterIdLst><p:notesMasterId r:id="rIdN"/></p:notesMasterIdLst><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`).join('')}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`;
  const text = (name: string, t: string | Buffer) => ({ name, data: Buffer.isBuffer(t) ? t : Buffer.from(t, 'utf8') });
  return [
    text('[Content_Types].xml', types),
    text('_rels/.rels', rels([['rId1', 'officeDocument', 'ppt/presentation.xml'], ['rId2', 'metadata/core-properties', 'docProps/core.xml'], ['rId3', 'extended-properties', 'docProps/app.xml']]).replace(`${R}/metadata/core-properties`, 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties')),
    text('ppt/presentation.xml', presentation),
    text('ppt/_rels/presentation.xml.rels', rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ...slides.map((_, i) => [`rId${i + 2}`, 'slide', `slides/slide${i + 1}.xml`] as [string, string, string]), ['rIdN', 'notesMaster', 'notesMasters/notesMaster1.xml'], ['rIdT', 'theme', 'theme/theme1.xml']])),
    ...slides.map((s, i) => text(`ppt/slides/slide${i + 1}.xml`, s)),
    ...slides.map((_, i) => text(`ppt/slides/_rels/slide${i + 1}.xml.rels`, rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ...(i + 1 === notesOn.slide ? [['rId2', 'notesSlide', `../notesSlides/${notesPart}`] as [string, string, string]] : []), ...(i === 0 ? (o.extraRels ?? []).map(([id, type, target]) => [id, type, target] as [string, string, string]) : [])]).replace(/(<Relationship Id="(rIdX[^"]*)"[^>]*)\/>/g, '$1 TargetMode="External"/>'))),
    text(`ppt/notesSlides/${notesPart}`, notes()),
    text(`ppt/notesSlides/_rels/${notesPart}.rels`, rels([['rId1', 'slide', `../slides/slide${notesOn.slide}.xml`], ['rId2', 'notesMaster', '../notesMasters/notesMaster1.xml']])),
    text('ppt/notesMasters/notesMaster1.xml', NOTES_MASTER),
    text('ppt/notesMasters/_rels/notesMaster1.xml.rels', rels([['rId1', 'theme', '../theme/theme2.xml']])),
    text('ppt/slideLayouts/slideLayout1.xml', layout()),
    text('ppt/slideLayouts/_rels/slideLayout1.xml.rels', rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']])),
    text('ppt/slideMasters/slideMaster1.xml', master()),
    text('ppt/slideMasters/_rels/slideMaster1.xml.rels', rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml']])),
    text('ppt/theme/theme1.xml', THEME),
    text('ppt/theme/theme2.xml', THEME),
    ...extra.map((e) => text(e.name, e.text)),
  ];
}

export function writePptx(path: string, o: PptxOptions = {}): string {
  return writeZip(path, pptxEntries(o));
}
