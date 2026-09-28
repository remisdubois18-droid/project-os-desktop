/**
 * Construction de fichiers ODF texte (`.odt`, `.ott`) de test, proches de ce qu'écrit LibreOffice : texte découpé en
 * portées `text:span` (LibreOffice en ajoute à chaque changement de style ou d'identifiant de révision), espaces
 * `text:s`, saut de page souple, signet, tableau avec ligne d'en-tête et ligne répétée, en-tête dans `styles.xml`,
 * métadonnées dans `meta.xml`, manifeste. Utilise l'utilitaire ZIP de l'application (aucune dépendance).
 * Chantier L (lot FMT-1). Des fichiers produits par LibreOffice et Word eux-mêmes restent à ajouter en recette.
 */
import { existsSync, renameSync, unlinkSync } from 'node:fs';
import { ZipReader, ZipWriter } from '../../../src/backend/util/zip';

export const ODT_TYPE = 'application/vnd.oasis.opendocument.text';
export const OTT_TYPE = 'application/vnd.oasis.opendocument.text-template';

/** Date fixe des entrées : paquets reproductibles. */
export const FIXED_MTIME = new Date(2026, 0, 1, 12, 0, 0);

const NS = [
  'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"',
  'xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"',
  'xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"',
  'xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0"',
  'xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0"',
  'xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"',
  'xmlns:xlink="http://www.w3.org/1999/xlink"',
  'xmlns:dc="http://purl.org/dc/elements/1.1/"',
  'xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0"',
  'xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0"',
  'xmlns:script="urn:oasis:names:tc:opendocument:xmlns:script:1.0"',
  'xmlns:officeooo="http://openoffice.org/2009/office"',
].join(' ');

const DECL = '<?xml version="1.0" encoding="UTF-8"?>\n';

/** Paragraphe simple. */
export const tp = (text: string, style = 'Standard') => `<text:p text:style-name="${style}">${text}</text:p>`;

const cell = (inner: string) => `<table:table-cell table:style-name="Tableau1.A1" office:value-type="string">${inner}</table:table-cell>`;

/** Corps de la « note » de test : mêmes emplacements que le DOCX de test, découpés comme le fait LibreOffice. */
export function noteBody(): string {
  return [
    '<text:sequence-decls><text:sequence-decl text:display-outline-level="0" text:name="Illustration"/></text:sequence-decls>',
    // Emplacement découpé par une portée (identifiant de révision) et un signet au milieu.
    '<text:h text:style-name="P1" text:outline-level="1">Note — {{pro<text:bookmark text:name="repere"/><text:span text:style-name="T1">jet}}</text:span></text:h>',
    // Emplacement réparti sur trois portées.
    '<text:p text:style-name="Standard">Objectif<text:s/>: <text:span text:style-name="T2">{{</text:span><text:span text:style-name="T2"><text:span text:style-name="T3">objectif</text:span></text:span>}}</text:p>',
    tp('Responsable : {{responsable}}'),
    tp('Rédacteur : {{redacteur}} — statut {{statut}}'),
    tp('Texte fixe<text:s text:c="3"/>avec espaces<text:tab/>et tabulation&apos;s &amp; entités.'),
    '<text:soft-page-break/>',
    '<table:table table:name="Actions" table:style-name="Tableau1"><table:table-column table:style-name="Tableau1.A" table:number-columns-repeated="3"/>',
    `<table:table-header-rows><table:table-row>${cell(tp('Réf.', 'Table_20_Heading'))}${cell(tp('Action', 'Table_20_Heading'))}${cell(tp('Échéance', 'Table_20_Heading'))}</table:table-row></table:table-header-rows>`,
    `<table:table-row>${cell(tp('{{actions.ref}}', 'Table_20_Contents'))}${cell(tp('{{actions.titre}}', 'Table_20_Contents'))}${cell(tp('<text:span text:style-name="T1">{{actions.echeance}}</text:span>', 'Table_20_Contents'))}</table:table-row>`,
    '</table:table>',
    tp('Généré le {{date}}.'),
  ].join('');
}

export function contentXml(body = noteBody(), autoStyles = ''): string {
  return (
    `${DECL}<office:document-content ${NS} office:version="1.3">` +
    '<office:scripts/><office:font-face-decls><style:font-face style:name="Liberation Serif" svg:font-family="&apos;Liberation Serif&apos;" style:font-family-generic="roman"/></office:font-face-decls>' +
    `<office:automatic-styles><style:style style:name="P1" style:family="paragraph" style:parent-style-name="Heading_20_1"/><style:style style:name="T1" style:family="text"><style:text-properties officeooo:rsid="0012ab34"/></style:style><style:style style:name="T2" style:family="text"><style:text-properties fo:font-weight="bold"/></style:style><style:style style:name="T3" style:family="text"><style:text-properties fo:font-style="italic"/></style:style>${autoStyles}</office:automatic-styles>` +
    `<office:body><office:text>${body}</office:text></office:body></office:document-content>`
  );
}

export function stylesXml(header = 'Référence {{reference}}', footer = 'Page de pied fixe'): string {
  return (
    `${DECL}<office:document-styles ${NS} office:version="1.3">` +
    '<office:styles><style:default-style style:family="paragraph"><style:paragraph-properties fo:hyphenation-ladder-count="no-limit"/></style:default-style><style:style style:name="Standard" style:family="paragraph" style:class="text"/></office:styles>' +
    '<office:automatic-styles><style:page-layout style:name="pm1"><style:page-layout-properties fo:page-width="21.001cm" fo:page-height="29.7cm"/></style:page-layout></office:automatic-styles>' +
    `<office:master-styles><style:master-page style:name="Standard" style:page-layout-name="pm1"><style:header>${tp(header, 'Header')}</style:header><style:footer>${tp(footer, 'Footer')}</style:footer></style:master-page></office:master-styles>` +
    '</office:document-styles>'
  );
}

/** Métadonnées identifiantes (auteur, dernier auteur, imprimé par, propriété personnalisée) ; `template` : modèle attaché. */
export function identifyingMeta(template = false): string {
  return (
    `${DECL}<office:document-meta ${NS} office:version="1.3"><office:meta><meta:generator>LibreOffice/7.6</meta:generator>` +
    '<meta:initial-creator>Camille Martin</meta:initial-creator><dc:creator>Dominique Durand</dc:creator><meta:printed-by>Alex Petit</meta:printed-by>' +
    (template ? '<meta:template xlink:type="simple" xlink:actuate="onRequest" xlink:title="Modèle Exemple SA" xlink:href="../modeles/exemple.ott"/>' : '') +
    '<meta:user-defined meta:name="Service">Direction exemple</meta:user-defined><meta:editing-cycles>3</meta:editing-cycles></office:meta></office:document-meta>'
  );
}
export const IDENTIFYING_META = identifyingMeta();

export const NEUTRAL_META = `${DECL}<office:document-meta ${NS} office:version="1.3"><office:meta><meta:generator>LibreOffice/7.6</meta:generator></office:meta></office:document-meta>`;

const SETTINGS = `${DECL}<office:document-settings ${NS} xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0" office:version="1.3"><office:settings><config:config-item-set config:name="ooo:view-settings"><config:config-item config:name="ViewAreaTop" config:type="long">0</config:config-item></config:config-item-set></office:settings></office:document-settings>`;

export function manifestXml(type: string, extra: { path: string; type: string }[] = []): string {
  return (
    `${DECL}<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3">` +
    `<manifest:file-entry manifest:full-path="/" manifest:version="1.3" manifest:media-type="${type}"/>` +
    ['content.xml', 'styles.xml', 'meta.xml', 'settings.xml'].map((p) => `<manifest:file-entry manifest:full-path="${p}" manifest:media-type="text/xml"/>`).join('') +
    extra.map((e) => `<manifest:file-entry manifest:full-path="${e.path}" manifest:media-type="${e.type}"/>`).join('') +
    '</manifest:manifest>'
  );
}

/** Image PNG minimale (1 × 1), pour vérifier que les images sont signalées et reprises à l'identique. */
export const PNG_1X1 = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex');

export interface OdtOptions {
  template?: boolean;
  /** Type du paquet (`mimetype`) ; par défaut texte ou modèle de texte selon `template`. */
  type?: string;
  content?: string;
  styles?: string;
  meta?: string;
  /** Entrées supplémentaires (images, macros…). */
  extra?: { name: string; data: Buffer | string; type?: string }[];
}

/** Entrées d'un paquet ODF texte, dans l'ordre d'écriture de LibreOffice (`mimetype` en tête). */
export function odtEntries(o: OdtOptions = {}): { name: string; data: Buffer }[] {
  const type = o.type ?? (o.template ? OTT_TYPE : ODT_TYPE);
  const extra = (o.extra ?? []).map((e) => ({ name: e.name, data: Buffer.isBuffer(e.data) ? e.data : Buffer.from(e.data, 'utf8'), type: e.type }));
  return [
    { name: 'mimetype', data: Buffer.from(type) },
    { name: 'content.xml', data: Buffer.from(o.content ?? contentXml()) },
    { name: 'styles.xml', data: Buffer.from(o.styles ?? stylesXml()) },
    { name: 'meta.xml', data: Buffer.from(o.meta ?? NEUTRAL_META) },
    { name: 'settings.xml', data: Buffer.from(SETTINGS) },
    ...extra.map((e) => ({ name: e.name, data: e.data })),
    { name: 'META-INF/manifest.xml', data: Buffer.from(manifestXml(type, extra.filter((e) => e.type).map((e) => ({ path: e.name, type: e.type! })))) },
  ];
}

export function writeZip(path: string, entries: { name: string; data: Buffer }[]): string {
  if (existsSync(path)) unlinkSync(path);
  const w = new ZipWriter(path);
  for (const e of entries) w.add(e.name, e.data, FIXED_MTIME);
  w.finish();
  return path;
}

/** Écrit un `.odt` (ou `.ott` avec `template`). */
export function writeOdt(path: string, o: OdtOptions = {}): string {
  return writeZip(path, odtEntries(o));
}

/** Entrées décompressées d'une archive (nom, contenu, méthode de compression). */
export function zipEntries(path: string): { name: string; data: Buffer; method: number }[] {
  const z = ZipReader.open(path);
  try {
    return z.entries.map((e) => ({ name: e.name, data: z.read(e), method: e.method }));
  } finally {
    z.close();
  }
}

export function readZipPart(path: string, name: string): string {
  const e = zipEntries(path).find((x) => x.name === name);
  if (!e) throw new Error(`Partie absente : ${name}`);
  return e.data.toString('utf8');
}

/** Réécrit un paquet en transformant ses parties XML (simule un enregistrement par un éditeur). */
export function editZip(path: string, transform: (xml: string, name: string) => string): void {
  const entries = zipEntries(path).map((e) => ({ name: e.name, data: e.name.endsWith('.xml') ? Buffer.from(transform(e.data.toString('utf8'), e.name)) : e.data }));
  const temp = `${path}.edit`;
  writeZip(temp, entries);
  unlinkSync(path);
  renameSync(temp, path);
}

/** Remplace le texte encadré par le signet `name` (première occurrence), comme une saisie dans LibreOffice. */
export function setBookmarkText(xml: string, name: string, text: string): string {
  const esc = name.replace(/[[\].~]/g, '\\$&');
  const re = new RegExp(`(<text:bookmark-start text:name="${esc}"/>)([\\s\\S]*?)(<text:bookmark-end text:name="${esc}"/>)`);
  if (!re.test(xml)) throw new Error(`Signet introuvable : ${name}`);
  return xml.replace(re, (_, a: string, _b: string, c: string) => `${a}${text}${c}`);
}

/* ------------------------------------------------------------------ Classeurs et présentations ODF (mission 2) */

export const ODS_TYPE = 'application/vnd.oasis.opendocument.spreadsheet';
export const OTS_TYPE = 'application/vnd.oasis.opendocument.spreadsheet-template';
export const ODP_TYPE = 'application/vnd.oasis.opendocument.presentation';
export const OTP_TYPE = 'application/vnd.oasis.opendocument.presentation-template';

const sc = (inner: string, attrs = 'office:value-type="string" calcext:value-type="string"') => `<table:table-cell ${attrs}>${inner}</table:table-cell>`;
const sp = (text: string) => `<text:p>${text}</text:p>`;
const CALC_NS = 'xmlns:calcext="urn:org:documentfoundation:names:experimental:calc:xmlns:calcext:1.0" xmlns:of="urn:oasis:names:tc:opendocument:xmlns:of:1.2" xmlns:presentation="urn:oasis:names:tc:opendocument:xmlns:presentation:1.0"';

/**
 * Feuilles de la « note » de test, comme les écrit LibreOffice Calc : emplacements découpés en portées, nombre, date,
 * formule, ligne de liste en dernière ligne remplie, répétitions de lignes et de colonnes vides en fin de feuille,
 * seconde feuille sans emplacement.
 */
export function odsBody(): string {
  return (
    '<office:spreadsheet><table:calculation-settings table:automatic-find-labels="false"/>' +
    '<table:table table:name="Note" table:style-name="ta1"><table:table-column table:style-name="co1" table:number-columns-repeated="3" table:default-cell-style-name="Default"/>' +
    `<table:table-row table:style-name="ro1">${sc(sp('Note — {{pro<text:span text:style-name="T1">jet}}</text:span>'))}<table:table-cell table:number-columns-repeated="2"/></table:table-row>` +
    `<table:table-row table:style-name="ro1">${sc(sp('Objectif'))}${sc(sp('<text:span text:style-name="T2">{{</text:span>objectif}}'))}<table:table-cell/></table:table-row>` +
    `<table:table-row table:style-name="ro1">${sc(sp('Responsable'))}${sc(sp('{{responsable}}'))}<table:table-cell/></table:table-row>` +
    `<table:table-row table:style-name="ro1">${sc(sp('Rédacteur'))}${sc(sp('{{redacteur}}'))}${sc(sp('statut {{statut}}'))}</table:table-row>` +
    `<table:table-row table:style-name="ro1">${sc(sp('42'), 'office:value-type="float" office:value="42" calcext:value-type="float"')}${sc(sp('84'), 'table:formula="of:=[.A5]*2" office:value-type="float" office:value="84" calcext:value-type="float"')}${sc(sp('15/10/2026'), 'office:value-type="date" office:date-value="2026-10-15" calcext:value-type="date"')}</table:table-row>` +
    `<table:table-row table:style-name="ro1">${sc(sp('Généré le {{date}}.'))}<table:table-cell table:number-columns-repeated="2"/></table:table-row>` +
    `<table:table-row table:style-name="ro1">${sc(sp('Réf.'))}${sc(sp('Action'))}${sc(sp('Échéance'))}</table:table-row>` +
    `<table:table-row table:style-name="ro1">${sc(sp('{{actions.ref}}'))}${sc(sp('{{actions.titre}}'))}${sc(sp('{{actions.echeance}}'))}</table:table-row>` +
    '<table:table-row table:style-name="ro1" table:number-rows-repeated="1048568"><table:table-cell table:number-columns-repeated="3"/></table:table-row>' +
    '</table:table>' +
    `<table:table table:name="Annexe" table:style-name="ta1"><table:table-column table:style-name="co1" table:default-cell-style-name="Default"/><table:table-row table:style-name="ro1">${sc(sp('Texte fixe de l’annexe'))}</table:table-row></table:table>` +
    '</office:spreadsheet>'
  );
}

/** `content.xml` d'un classeur ODF (styles automatiques de colonnes et de lignes compris). */
export function odsContentXml(body = odsBody()): string {
  return contentXml('', '<style:style style:name="co1" style:family="table-column"><style:table-column-properties style:column-width="2.258cm"/></style:style><style:style style:name="ro1" style:family="table-row"><style:table-row-properties style:row-height="0.452cm"/></style:style><style:style style:name="ta1" style:family="table" style:master-page-name="Default"><style:table-properties table:display="true"/></style:style>')
    .replace(' office:version="1.3">', ` ${CALC_NS} office:version="1.3">`)
    .replace('<office:body><office:text></office:text></office:body>', `<office:body>${body}</office:body>`);
}

const frame = (inner: string, cls = '') => `<draw:frame${cls ? ` presentation:class="${cls}"` : ''} svg:width="20cm" svg:height="3cm" svg:x="2cm" svg:y="2cm"><draw:text-box>${inner}</draw:text-box></draw:frame>`;

/**
 * Diapositives de la « note » de test, comme les écrit LibreOffice Impress : cadres de titre et de plan, emplacement
 * découpé en portées, tableau avec ligne de liste, notes de l'orateur, seconde diapositive.
 */
export function odpBody(): string {
  const cell = (t: string) => `<table:table-cell office:value-type="string">${sp(t)}</table:table-cell>`;
  return (
    '<office:presentation>' +
    '<draw:page draw:name="Titre" draw:master-page-name="Default">' +
    frame(sp('Note — {{pro<text:span text:style-name="T1">jet}}</text:span>'), 'title') +
    frame(`${sp('Objectif : {{objectif}}')}${sp('Responsable : {{responsable}}')}${sp('Rédacteur : {{redacteur}} — statut {{statut}}')}`, 'outline') +
    `<presentation:notes><draw:page-thumbnail draw:page-number="1"/>${frame(sp('Référence {{reference}}'), 'notes')}</presentation:notes>` +
    '</draw:page>' +
    '<draw:page draw:name="Actions" draw:master-page-name="Default">' +
    `<draw:frame svg:width="20cm" svg:height="4cm" svg:x="2cm" svg:y="2cm"><table:table><table:table-column table:number-columns-repeated="3"/><table:table-row>${cell('Réf.')}${cell('Action')}${cell('Échéance')}</table:table-row><table:table-row>${cell('{{actions.ref}}')}${cell('{{actions.titre}}')}${cell('{{actions.echeance}}')}</table:table-row></table:table></draw:frame>` +
    frame(sp('Généré le {{date}}.')) +
    '</draw:page>' +
    '</office:presentation>'
  );
}

export function odpContentXml(body = odpBody()): string {
  return contentXml('')
    .replace(' office:version="1.3">', ` ${CALC_NS} office:version="1.3">`)
    .replace('<office:body><office:text></office:text></office:body>', `<office:body>${body}</office:body>`);
}

/** `styles.xml` d'une présentation : page maîtresse avec un cadre de texte fixe. */
export function odpStylesXml(): string {
  return stylesXml()
    .replace(' office:version="1.3">', ` ${CALC_NS} office:version="1.3">`)
    .replace(/<office:master-styles>[\s\S]*<\/office:master-styles>/, `<office:master-styles><style:master-page style:name="Default" style:page-layout-name="pm1">${frame(sp('Pied de diapositive fixe'), 'footer')}</style:master-page></office:master-styles>`);
}
