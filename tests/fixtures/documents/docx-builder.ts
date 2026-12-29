/**
 * Construction de fichiers DOCX de test, fidèles à ce que produit Word : texte découpé en plusieurs « runs »,
 * marques du correcteur au milieu d'un emplacement, en-tête, tableau avec ligne répétée.
 * Utilise l'utilitaire ZIP de l'application (aucune dépendance).
 */
import { existsSync, renameSync, unlinkSync } from 'node:fs';
import { ZipReader, ZipWriter } from '../../../src/backend/util/zip';

const NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

export const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/></Types>`;

const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;

const DOC_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdH1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/></Relationships>`;

/** Paragraphe simple (un seul run). */
export const p = (text: string, rPr = '') => `<w:p><w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;

/** Cellule de tableau contenant un paragraphe. */
const tc = (inner: string) => `<w:tc><w:tcPr><w:tcW w:w="2000" w:type="dxa"/></w:tcPr>${inner}</w:tc>`;

/** Corps de la « note » de test : emplacements simples, découpés, liste en tableau. */
export function noteBody(): string {
  return [
    // Emplacement découpé par Word en deux runs, avec une marque du correcteur au milieu.
    '<w:p><w:pPr><w:pStyle w:val="Titre"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Note — {{pro</w:t></w:r><w:proofErr w:type="spellStart"/><w:r><w:rPr><w:b/><w:sz w:val="32"/></w:rPr><w:t>jet}}</w:t></w:r><w:proofErr w:type="spellEnd"/></w:p>',
    '<w:p><w:r><w:t xml:space="preserve">Objectif : </w:t></w:r><w:r><w:t>{{</w:t></w:r><w:r><w:t>objectif</w:t></w:r><w:r><w:t>}}</w:t></w:r></w:p>',
    p('Responsable : {{responsable}}'),
    p('Rédacteur : {{redacteur}} — statut {{statut}}'),
    `<w:tbl><w:tblPr><w:tblW w:w="6000" w:type="dxa"/></w:tblPr><w:tblGrid><w:gridCol w:w="2000"/><w:gridCol w:w="2000"/><w:gridCol w:w="2000"/></w:tblGrid>`,
    `<w:tr>${tc(p('Réf.'))}${tc(p('Action'))}${tc(p('Échéance'))}</w:tr>`,
    `<w:tr>${tc(p('{{actions.ref}}'))}${tc(p('{{actions.titre}}'))}${tc(p('{{actions.echeance}}'))}</w:tr>`,
    '</w:tbl>',
    p('Généré le {{date}}.'),
    '<w:sectPr><w:headerReference w:type="default" r:id="rIdH1"/><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>',
  ].join('');
}

export function documentXml(body: string): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document ${NS}><w:body>${body}</w:body></w:document>`;
}

export function headerXml(text: string): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:hdr ${NS}>${p(text)}</w:hdr>`;
}

/** Écrit un DOCX minimal valide (document, en-tête, relations). */
export function writeDocx(path: string, body = noteBody(), header = 'Référence {{reference}}', extra: { name: string; text: string }[] = []): string {
  if (existsSync(path)) unlinkSync(path);
  const w = new ZipWriter(path);
  w.add('[Content_Types].xml', Buffer.from(CONTENT_TYPES));
  w.add('_rels/.rels', Buffer.from(ROOT_RELS));
  w.add('word/_rels/document.xml.rels', Buffer.from(DOC_RELS));
  w.add('word/document.xml', Buffer.from(documentXml(body)));
  w.add('word/header1.xml', Buffer.from(headerXml(header)));
  for (const e of extra) w.add(e.name, Buffer.from(e.text));
  w.finish();
  return path;
}

/** Lit une partie d'un DOCX. */
export function readPart(path: string, name = 'word/document.xml'): string {
  const z = ZipReader.open(path);
  try {
    const e = z.find(name);
    if (!e) throw new Error(`Partie absente : ${name}`);
    return z.read(e).toString('utf8');
  } finally {
    z.close();
  }
}

/** Réécrit un DOCX en transformant ses parties XML (simule une modification dans un éditeur). */
export function editDocx(path: string, transform: (xml: string, name: string) => string): void {
  const z = ZipReader.open(path);
  const entries = z.entries.map((e) => ({ name: e.name, data: z.read(e) }));
  z.close();
  const temp = `${path}.edit`;
  if (existsSync(temp)) unlinkSync(temp);
  const w = new ZipWriter(temp);
  for (const e of entries) w.add(e.name, e.name.endsWith('.xml') ? Buffer.from(transform(e.data.toString('utf8'), e.name)) : e.data);
  w.finish();
  unlinkSync(path);
  // Renommage : même chemin, contenu nouveau (comme un enregistrement par l'éditeur).
  renameSync(temp, path);
}

/** Remplace le texte d'un contrôle de contenu balisé `pos:<tag>` (première occurrence). */
export function setControlText(xml: string, tag: string, text: string): string {
  const re = new RegExp(`(<w:tag w:val="${tag.replace(/[\\[\].]/g, '\\$&')}"/>[\\s\\S]*?<w:sdtContent>)([\\s\\S]*?)(</w:sdtContent>)`);
  if (!re.test(xml)) throw new Error(`Contrôle introuvable : ${tag}`);
  return xml.replace(re, (_, a: string, _b: string, c: string) => `${a}<w:r><w:t xml:space="preserve">${text}</w:t></w:r>${c}`);
}

/** Propriétés de document identifiantes (auteur, société) pour les tests d'anonymisation. */
export const IDENTIFYING_PROPS = [
  {
    name: 'docProps/core.xml',
    text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Note</dc:title><dc:creator>Camille Martin</dc:creator><cp:lastModifiedBy>Dominique Durand</cp:lastModifiedBy></cp:coreProperties>',
  },
  {
    name: 'docProps/app.xml',
    text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Company>Exemple SA</Company><Manager>Alex Petit</Manager></Properties>',
  },
];

/* ------------------------------------------------------------------ D-288, tranche Doc-I (ajout) */

const COMMENTS_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml';
const HEADER_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml';
const FOOTER_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

/** Commentaire de relecture fabriqué « façon Word » (auteur, date, initiales, un ou plusieurs paragraphes). */
export interface FixtureComment {
  id: string;
  author: string;
  date: string;
  paragraphs: string[];
}

/** Partie `word/comments.xml` des commentaires donnés. */
export function commentsXml(comments: readonly FixtureComment[]): string {
  const one = (c: FixtureComment) =>
    `<w:comment w:id="${c.id}" w:author="${c.author}" w:date="${c.date}" w:initials="${c.author
      .split(' ')
      .map((w) => w[0])
      .join('')}">${c.paragraphs.map((t) => `<w:p><w:pPr><w:pStyle w:val="Commentaire"/></w:pPr><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`).join('')}</w:comment>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:comments ${NS}>${comments.map(one).join('')}</w:comments>`;
}

/** Commentaires du DOCX annoté par un partenaire (Marie Martin, Paul Durand ; données fictives). */
export const ANNOTATED_COMMENTS: FixtureComment[] = [
  { id: '0', author: 'Marie Martin', date: '2026-11-03T09:15:00Z', paragraphs: ['Préciser la date de fin.'] },
  { id: '1', author: 'Paul Durand', date: '2026-11-04T16:40:00Z', paragraphs: ['Qui valide ce point ?', 'Voir avec Claire.'] },
];

/**
 * Corps d'un compte rendu annoté « façon Word » : un paragraphe sans annotation, un passage commenté (plage sur deux runs, renvoi),
 * une insertion et une suppression suivies d'auteurs différents, une ligne de tableau insérée en révision (`w:trPr/w:ins`), un
 * commentaire posé sur un point (sans plage), un paragraphe final sans annotation.
 */
export function annotatedBody(): string {
  const cell = (t: string) => `<w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/></w:tcPr>${p(t)}</w:tc>`;
  return [
    p('Compte rendu du comité de pilotage'),
    '<w:p><w:r><w:t xml:space="preserve">Le lot 2 est livré avec un </w:t></w:r><w:commentRangeStart w:id="0"/><w:r><w:t>délai de </w:t></w:r><w:r><w:t>six semaines</w:t></w:r><w:commentRangeEnd w:id="0"/><w:r><w:commentReference w:id="0"/></w:r><w:r><w:t>.</w:t></w:r></w:p>',
    '<w:p><w:r><w:t xml:space="preserve">La mise en service est prévue</w:t></w:r><w:ins w:id="11" w:author="Marie Martin" w:date="2026-11-03T09:20:00Z"><w:r><w:t xml:space="preserve"> après la recette</w:t></w:r></w:ins><w:del w:id="12" w:author="Paul Durand" w:date="2026-11-04T16:45:00Z"><w:r><w:delText xml:space="preserve"> en janvier</w:delText></w:r></w:del><w:r><w:t>.</w:t></w:r></w:p>',
    `<w:tbl><w:tblPr><w:tblW w:w="6000" w:type="dxa"/></w:tblPr><w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="3000"/></w:tblGrid><w:tr>${cell('Action')}${cell('Échéance')}</w:tr><w:tr><w:trPr><w:ins w:id="13" w:author="Marie Martin" w:date="2026-11-03T09:30:00Z"/></w:trPr>${cell('Recette')}${cell('Mars')}</w:tr></w:tbl>`,
    '<w:p><w:r><w:t xml:space="preserve">Prochain comité en avril.</w:t></w:r><w:r><w:commentReference w:id="1"/></w:r></w:p>',
    p('Paragraphe final sans annotation.'),
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>',
  ].join('');
}

/** Écrit un DOCX annoté (corps `annotatedBody`, commentaires `ANNOTATED_COMMENTS`), sans en-tête. */
export function writeAnnotatedDocx(path: string, body = annotatedBody(), comments: readonly FixtureComment[] | null = ANNOTATED_COMMENTS): string {
  if (existsSync(path)) unlinkSync(path);
  const types = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>${comments ? `<Override PartName="/word/comments.xml" ContentType="${COMMENTS_TYPE}"/>` : ''}</Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${comments ? `<Relationship Id="rIdC1" Type="${REL}/comments" Target="comments.xml"/>` : ''}</Relationships>`;
  const w = new ZipWriter(path);
  w.add('[Content_Types].xml', Buffer.from(types));
  w.add('_rels/.rels', Buffer.from(ROOT_RELS));
  w.add('word/_rels/document.xml.rels', Buffer.from(rels));
  w.add('word/document.xml', Buffer.from(documentXml(body)));
  if (comments) w.add('word/comments.xml', Buffer.from(commentsXml(comments)));
  w.finish();
  return path;
}

/** Champ simple (`PAGE`, `NUMPAGES`…) avec son résultat en cache, comme Word l'écrit. */
export const simpleField = (instr: string, cached: string) => `<w:fldSimple w:instr=" ${instr} "><w:r><w:t>${cached}</w:t></w:r></w:fldSimple>`;
/** Champ complexe (`fldChar` begin / instrText / separate / résultat / end), comme Word l'écrit. */
export const complexField = (instr: string, cached: string) =>
  `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${instr} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>${cached}</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;

/** Corps d'un modèle de livrable dans le sous-ensemble natif (paragraphes simples), en-tête et pied par défaut reliés. */
export function runningTemplateBody(paragraphs = 60): string {
  return [
    p('Note de suivi {{nom}}'),
    p('Référence : {{reference}}'),
    ...Array.from({ length: paragraphs }, (_, i) => p(`Paragraphe ${i + 1} du suivi : avancement des lots, points ouverts et décisions à préparer pour le comité.`)),
    `<w:sectPr><w:headerReference w:type="default" r:id="rIdH1"/><w:footerReference w:type="default" r:id="rIdF1"/><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>`,
  ].join('');
}

/** En-tête du modèle : nom du projet et référence (emplacements) ; pied : version (emplacement), numéro de page et nombre de pages (champs). */
export const RUNNING_HEADER = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:hdr ${NS}>${p('{{nom}} — Réf. {{reference}}')}</w:hdr>`;
export const RUNNING_FOOTER = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:ftr ${NS}><w:p><w:r><w:t xml:space="preserve">Version {{version}} — Page </w:t></w:r>${simpleField('PAGE', '1')}<w:r><w:t xml:space="preserve"> sur </w:t></w:r>${complexField('NUMPAGES', '1')}</w:p></w:ftr>`;

/** Écrit un modèle DOCX avec en-tête et pied de page par défaut (corps `runningTemplateBody`). */
export function writeRunningTemplate(path: string, opts: { body?: string; header?: string; footer?: string } = {}): string {
  if (existsSync(path)) unlinkSync(path);
  const types = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/header1.xml" ContentType="${HEADER_TYPE}"/><Override PartName="/word/footer1.xml" ContentType="${FOOTER_TYPE}"/></Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdH1" Type="${REL}/header" Target="header1.xml"/><Relationship Id="rIdF1" Type="${REL}/footer" Target="footer1.xml"/></Relationships>`;
  const w = new ZipWriter(path);
  w.add('[Content_Types].xml', Buffer.from(types));
  w.add('_rels/.rels', Buffer.from(ROOT_RELS));
  w.add('word/_rels/document.xml.rels', Buffer.from(rels));
  w.add('word/document.xml', Buffer.from(documentXml(opts.body ?? runningTemplateBody())));
  w.add('word/header1.xml', Buffer.from(opts.header ?? RUNNING_HEADER));
  w.add('word/footer1.xml', Buffer.from(opts.footer ?? RUNNING_FOOTER));
  w.finish();
  return path;
}

/* ------------------------------------------------------------------ D-288, tranche Doc-F (ajout) */

/** Espaces de noms qu'écrit Word (2016 et suivants) sur la partie principale, avec `mc:Ignorable`. */
const WORD_NS = [
  'xmlns:wpc="http://schemas.microsoft.com/office/word/2010/wordprocessingCanvas"',
  'xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"',
  'xmlns:o="urn:schemas-microsoft-com:office:office"',
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"',
  'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"',
  'xmlns:v="urn:schemas-microsoft-com:vml"',
  'xmlns:wp14="http://schemas.microsoft.com/office/word/2010/wordprocessingDrawing"',
  'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"',
  'xmlns:w10="urn:schemas-microsoft-com:office:word"',
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"',
  'xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"',
  'xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml"',
  'xmlns:w16se="http://schemas.microsoft.com/office/word/2015/wordml/symex"',
  'xmlns:wpg="http://schemas.microsoft.com/office/word/2010/wordprocessingGroup"',
  'xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"',
  'mc:Ignorable="w14 w15 w16se wp14"',
].join(' ');

const WT = 'application/vnd.openxmlformats-officedocument.wordprocessingml';

/**
 * Paragraphe « façon Word » : identifiants `w14:paraId`, `w:rsidR`, style, run avec `w:rsidRPr`. La langue n'est pas répétée sur le
 * run quand elle est celle des réglages par défaut (`w:docDefaults`), comme Word l'écrit ; `lang` la force (texte en autre langue).
 */
export const wordP = (text: string, id: number, style?: string, lang?: string) =>
  `<w:p w14:paraId="${(0x1a2b0000 + id).toString(16).toUpperCase()}" w14:textId="77777777" w:rsidR="00A1B2C3" w:rsidRDefault="00A1B2C3">${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}<w:r w:rsidRPr="00D4E5F6">${lang ? `<w:rPr><w:lang w:val="${lang}"/></w:rPr>` : ''}<w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;

/** PNG 1×1 (image fictive). */
export const TINY_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');

/** Options du DOCX « façon Word » : chaque partie peut être remplacée pour fabriquer une version suivante. */
export interface WordLikeOptions {
  paragraphs?: string[];
  header?: string;
  footer?: string;
  comment?: string;
  title?: string;
  image?: Buffer;
  styleColor?: string;
  /** Parties ajoutées telles quelles (nom → texte). */
  extra?: Record<string, string>;
  /** Parties à ne pas écrire. */
  omit?: string[];
}

/**
 * DOCX fabriqué « façon Word » (D-288, Doc-F, T-DOCX partie fictive) : parties et espaces de noms qu'écrit Word — document principal
 * avec `mc:Ignorable`, `w14:paraId` et `rsid`, styles, numérotation, réglages, réglages web, table des polices, thème, notes de bas
 * de page et de fin, en-tête et pied, commentaires, image (`word/media/image1.png` liée par `w:drawing`), tableau avec style,
 * propriétés `docProps/core.xml` et `app.xml`, données `customXml`. Données fictives (Claire, Marie Martin).
 */
export function writeWordLikeDocx(path: string, o: WordLikeOptions = {}): string {
  if (existsSync(path)) unlinkSync(path);
  const paragraphs = o.paragraphs ?? ['Note de cadrage du portail agents', 'Objectif : simplifier les démarches des agents.', 'Responsable : Claire.', 'Le comité valide le périmètre en mars.'];
  const omit = new Set(o.omit ?? []);
  const cell = (t: string, i: number) => `<w:tc><w:tcPr><w:tcW w:w="4500" w:type="dxa"/></w:tcPr>${wordP(t, 900 + i)}</w:tc>`;
  const body = [
    wordP(paragraphs[0]!, 1, 'Titre'),
    ...paragraphs.slice(1).map((t, i) => wordP(t, i + 2)),
    `<w:tbl><w:tblPr><w:tblStyle w:val="Grilledutableau"/><w:tblW w:w="0" w:type="auto"/><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="1" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid><w:gridCol w:w="4500"/><w:gridCol w:w="4500"/></w:tblGrid><w:tr w:rsidR="00A1B2C3">${cell('Lot', 1)}${cell('Échéance', 2)}</w:tr><w:tr w:rsidR="00A1B2C3">${cell('Lot 1', 3)}${cell('Mars', 4)}</w:tr></w:tbl>`,
    `<w:p w14:paraId="1A2B0F01" w14:textId="77777777" w:rsidR="00A1B2C3" w:rsidRDefault="00A1B2C3"><w:r><w:t xml:space="preserve">Voir la note</w:t></w:r><w:r><w:rPr><w:rStyle w:val="Appelnotedebasdep"/></w:rPr><w:footnoteReference w:id="1"/></w:r><w:r><w:t>.</w:t></w:r></w:p>`,
    `<w:p w14:paraId="1A2B0F02" w14:textId="77777777" w:rsidR="00A1B2C3" w:rsidRDefault="00A1B2C3"><w:commentRangeStart w:id="0"/><w:r><w:t>Point à confirmer avec Marie Martin.</w:t></w:r><w:commentRangeEnd w:id="0"/><w:r><w:commentReference w:id="0"/></w:r></w:p>`,
    `<w:p w14:paraId="1A2B0F03" w14:textId="77777777" w:rsidR="00A1B2C3" w:rsidRDefault="00A1B2C3"><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="914400" cy="914400"/><wp:docPr id="1" name="Image 1"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="1" name="image1.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdImg1"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="914400" cy="914400"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`,
    `<w:sectPr w:rsidR="00A1B2C3"><w:headerReference w:type="default" r:id="rIdH1"/><w:footerReference w:type="default" r:id="rIdF1"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/><w:cols w:space="708"/><w:docGrid w:linePitch="360"/></w:sectPr>`,
  ].join('');
  const xml = (s: string) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n${s}`;
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const parts: Record<string, string | Buffer> = {
    '[Content_Types].xml': xml(
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="png" ContentType="image/png"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>` +
        `<Override PartName="/word/document.xml" ContentType="${WT}.document.main+xml"/><Override PartName="/customXml/itemProps1.xml" ContentType="application/vnd.openxmlformats-officedocument.customXmlProperties+xml"/><Override PartName="/word/numbering.xml" ContentType="${WT}.numbering+xml"/><Override PartName="/word/styles.xml" ContentType="${WT}.styles+xml"/><Override PartName="/word/settings.xml" ContentType="${WT}.settings+xml"/><Override PartName="/word/webSettings.xml" ContentType="${WT}.webSettings+xml"/><Override PartName="/word/footnotes.xml" ContentType="${WT}.footnotes+xml"/><Override PartName="/word/endnotes.xml" ContentType="${WT}.endnotes+xml"/><Override PartName="/word/header1.xml" ContentType="${WT}.header+xml"/><Override PartName="/word/footer1.xml" ContentType="${WT}.footer+xml"/><Override PartName="/word/comments.xml" ContentType="${WT}.comments+xml"/><Override PartName="/word/fontTable.xml" ContentType="${WT}.fontTable+xml"/><Override PartName="/word/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`,
    ),
    '_rels/.rels': xml(
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    ),
    'word/document.xml': xml(`<w:document ${WORD_NS}><w:body>${body}</w:body></w:document>`),
    'word/_rels/document.xml.rels': xml(
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/customXml" Target="../customXml/item1.xml"/><Relationship Id="rId2" Type="${REL}/numbering" Target="numbering.xml"/><Relationship Id="rId3" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rId4" Type="${REL}/settings" Target="settings.xml"/><Relationship Id="rId5" Type="${REL}/webSettings" Target="webSettings.xml"/><Relationship Id="rId6" Type="${REL}/footnotes" Target="footnotes.xml"/><Relationship Id="rId7" Type="${REL}/endnotes" Target="endnotes.xml"/><Relationship Id="rIdH1" Type="${REL}/header" Target="header1.xml"/><Relationship Id="rIdF1" Type="${REL}/footer" Target="footer1.xml"/><Relationship Id="rId8" Type="${REL}/comments" Target="comments.xml"/><Relationship Id="rIdImg1" Type="${REL}/image" Target="media/image1.png"/><Relationship Id="rId9" Type="${REL}/fontTable" Target="fontTable.xml"/><Relationship Id="rId10" Type="${REL}/theme" Target="theme/theme1.xml"/></Relationships>`,
    ),
    'word/styles.xml': xml(
      `<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:asciiTheme="minorHAnsi" w:hAnsiTheme="minorHAnsi"/><w:sz w:val="22"/><w:lang w:val="fr-FR"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style><w:style w:type="paragraph" w:styleId="Titre"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:rPr><w:color w:val="${o.styleColor ?? '1F3864'}"/><w:sz w:val="56"/></w:rPr></w:style><w:style w:type="table" w:styleId="Grilledutableau"><w:name w:val="Table Grid"/><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="auto"/></w:tblBorders></w:tblPr></w:style><w:style w:type="character" w:styleId="Appelnotedebasdep"><w:name w:val="footnote reference"/><w:rPr><w:vertAlign w:val="superscript"/></w:rPr></w:style></w:styles>`,
    ),
    'word/numbering.xml': xml(`<w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`),
    'word/settings.xml': xml(`<w:settings ${W}><w:zoom w:percent="100"/><w:defaultTabStop w:val="708"/><w:characterSpacingControl w:val="doNotCompress"/><w:footnotePr><w:footnote w:id="-1"/><w:footnote w:id="0"/></w:footnotePr><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat><w:rsids><w:rsidRoot w:val="00A1B2C3"/></w:rsids><w:themeFontLang w:val="fr-FR"/></w:settings>`),
    'word/webSettings.xml': xml(`<w:webSettings ${W}><w:optimizeForBrowser/><w:allowPNG/></w:webSettings>`),
    'word/fontTable.xml': xml(`<w:fonts ${W}><w:font w:name="Calibri"><w:panose1 w:val="020F0502020204030204"/><w:charset w:val="00"/><w:family w:val="swiss"/></w:font></w:fonts>`),
    'word/theme/theme1.xml': xml(`<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Thème Office"><a:themeElements><a:clrScheme name="Office"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1></a:clrScheme><a:fontScheme name="Office"><a:majorFont><a:latin typeface="Calibri Light"/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/></a:minorFont></a:fontScheme><a:fmtScheme name="Office"/></a:themeElements></a:theme>`),
    'word/footnotes.xml': xml(`<w:footnotes ${W}><w:footnote w:type="separator" w:id="-1"><w:p><w:r><w:separator/></w:r></w:p></w:footnote><w:footnote w:type="continuationSeparator" w:id="0"><w:p><w:r><w:continuationSeparator/></w:r></w:p></w:footnote><w:footnote w:id="1"><w:p><w:r><w:footnoteRef/></w:r><w:r><w:t xml:space="preserve"> Note fictive de bas de page.</w:t></w:r></w:p></w:footnote></w:footnotes>`),
    'word/endnotes.xml': xml(`<w:endnotes ${W}><w:endnote w:type="separator" w:id="-1"><w:p><w:r><w:separator/></w:r></w:p></w:endnote><w:endnote w:type="continuationSeparator" w:id="0"><w:p><w:r><w:continuationSeparator/></w:r></w:p></w:endnote></w:endnotes>`),
    'word/header1.xml': xml(`<w:hdr ${W}><w:p><w:pPr><w:pStyle w:val="En-tte"/></w:pPr><w:r><w:t>${o.header ?? 'Portail agents — note de cadrage'}</w:t></w:r></w:p></w:hdr>`),
    'word/footer1.xml': xml(`<w:ftr ${W}><w:p><w:r><w:t xml:space="preserve">${o.footer ?? 'Diffusion interne — page '}</w:t></w:r>${simpleField('PAGE', '1')}</w:p></w:ftr>`),
    'word/comments.xml': xml(commentsXml([{ id: '0', author: 'Marie Martin', date: '2026-11-03T09:15:00Z', paragraphs: [o.comment ?? 'À valider au comité.'] }]).replace(/^<\?xml[^>]*>\n/, '')),
    'word/media/image1.png': o.image ?? TINY_PNG,
    'customXml/item1.xml': xml(`<b:Sources xmlns:b="http://schemas.openxmlformats.org/officeDocument/2006/bibliography" SelectedStyle="\\APASixthEditionOfficeOnline.xsl" StyleName="APA" Version="6"/>`),
    'customXml/itemProps1.xml': xml(`<ds:datastoreItem ds:itemID="{2E3F4A5B-0000-4000-8000-000000000001}" xmlns:ds="http://schemas.openxmlformats.org/officeDocument/2006/customXml"><ds:schemaRefs><ds:schemaRef ds:uri="http://schemas.openxmlformats.org/officeDocument/2006/bibliography"/></ds:schemaRefs></ds:datastoreItem>`),
    'customXml/_rels/item1.xml.rels': xml(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXmlProps" Target="itemProps1.xml"/></Relationships>`),
    'docProps/core.xml': xml(`<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${o.title ?? 'Note de cadrage'}</dc:title><dc:creator>Claire</dc:creator><cp:lastModifiedBy>Claire</cp:lastModifiedBy><cp:revision>2</cp:revision><dcterms:created xsi:type="dcterms:W3CDTF">2026-11-02T08:00:00Z</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">2026-11-02T09:00:00Z</dcterms:modified></cp:coreProperties>`),
    'docProps/app.xml': xml(`<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Template>Normal.dotm</Template><TotalTime>3</TotalTime><Pages>1</Pages><Words>42</Words><Application>Microsoft Office Word</Application><DocSecurity>0</DocSecurity><Lines>3</Lines><Paragraphs>1</Paragraphs><AppVersion>16.0000</AppVersion></Properties>`),
    ...(o.extra ?? {}),
  };
  const w = new ZipWriter(path);
  for (const [name, data] of Object.entries(parts)) if (!omit.has(name)) w.add(name, typeof data === 'string' ? Buffer.from(data) : data);
  w.finish();
  return path;
}

/** DOCX lisible d'une taille exacte, gonflé par une image non compressée propre à `seed` : un gros document modifié dans l'éditeur. */
export function bigDocx(size: number, seed: number): Buffer {
  const build = (filler: number): Buffer => {
    const w = ZipWriter.inMemory();
    w.add('[Content_Types].xml', Buffer.from(CONTENT_TYPES));
    w.add('_rels/.rels', Buffer.from(ROOT_RELS));
    w.add('word/_rels/document.xml.rels', Buffer.from(DOC_RELS));
    w.add('word/document.xml', Buffer.from(documentXml(noteBody())));
    w.add('word/header1.xml', Buffer.from(headerXml('Gros document')));
    w.add('word/media/image1.bin', Buffer.alloc(filler, seed), undefined, { store: true });
    w.finish();
    return w.bytes();
  };
  return build(size - build(0).length);
}
