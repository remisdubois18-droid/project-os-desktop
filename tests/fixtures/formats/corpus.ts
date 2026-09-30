/**
 * Corpus d'essai des formats (lot FMT-0) : chaque fichier de `tests/fixtures/formats/` est produit par le code du dépôt
 * à partir de ce script (reproductible). Le test `tests/unit/formats-matrix.test.ts` vérifie que les fichiers commités
 * ont le même contenu (entrées décompressées) que ceux que produit ce script ; régénération :
 * `UPDATE_FORMATS_CORPUS=1 npx vitest run tests/unit/formats-matrix.test.ts`.
 *
 * Limite : aucun fichier n'est produit par Word ou LibreOffice eux-mêmes (non disponibles dans l'environnement de
 * développement) ; ils sont à ajouter lors de la recette, dans ce dossier (`suites/`), avec leurs attentes ici.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { IDENTIFYING_PROPS, writeDocx } from '../documents/docx-builder';
import { excelSerial, writeXlsx } from '../imports/xlsx-builder';
import { contentXml, editZip, IDENTIFYING_META, identifyingMeta, noteBody, ODP_TYPE, odpContentXml, odpStylesXml, ODS_TYPE, odsContentXml, odtEntries, OTP_TYPE, OTS_TYPE, PNG_1X1, writeOdt, writeZip, zipEntries } from './odf-builder';
import { flatImage, writeFlat } from './flat-builder';
import { POTX_MAIN, PPSX_MAIN, pptxEntries } from './pptx-builder';
import { writeEml, writeFodg, writeFormula, writeMpx, writeMsg, writeMspdi, writeOdg, writeVsdx, writeWord2003 } from './pieces-builder';
import { rtfDocument, rtfNoteBody, writeRtf } from './rtf-builder';

export const CORPUS_DIR = join(__dirname);

/** Emplacements attendus de la « note » de test (même jeu pour tous les formats de texte). */
export const NOTE_SLOTS = ['actions', 'date', 'objectif', 'projet', 'redacteur', 'reference', 'responsable', 'statut'];
/** Textes fixes attendus dans l'aperçu (hors emplacements). */
export const NOTE_FIXED_TEXTS = ['Généré le '];

export interface CorpusFile {
  /** Chemin relatif au dossier du corpus. */
  file: string;
  /** Clé de l'inventaire des formats. */
  format: string;
  /**
   * `valid` : modèle exploitable (passé au banc) ; `edge` : exploitable, cas limite ; `active` : contenu actif ;
   * `invalid` : refus attendu.
   */
  kind: 'valid' | 'edge' | 'active' | 'invalid';
  description: string;
  /** Métadonnées identifiantes attendues (libellés). */
  identifying?: string[];
  /** Relecture des valeurs générées (divergences) : vrai par défaut. */
  readsBack?: boolean;
  /** Contenu actif attendu à l'inspection (variantes avec macros, mission 3) ; aucun par défaut. */
  activeContent?: string[];
  build(path: string): void;
}

const TEMPLATE_MAIN = 'application/vnd.openxmlformats-officedocument.wordprocessingml.template.main+xml';
const XLSX_MAIN = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml';
const XLTX_MAIN = 'application/vnd.openxmlformats-officedocument.spreadsheetml.template.main+xml';

/**
 * Classeur Excel de la « note » : construit par le constructeur de l'import (`tests/fixtures/imports/xlsx-builder.ts`,
 * texte enrichi, nombre, formule, date), ligne de liste en dernière ligne, seconde feuille, propriétés identifiantes.
 */
function xlsx(path: string, template: boolean): void {
  writeXlsx(path, [
    {
      name: 'Note',
      rows: [
        ['Note — {{projet}}'],
        ['Objectif', '{{objectif}}'],
        ['Responsable', '{{responsable}}'],
        ['Rédacteur', '{{redacteur}}', 'statut {{statut}}'],
        [42, { formulaText: 'ab' }, { date: excelSerial('2026-10-15') }],
        ['Généré le {{date}}.'],
        ['Réf.', 'Action', 'Échéance'],
        ['{{actions.ref}}', '{{actions.titre}}', '{{actions.echeance}}'],
      ],
    },
    { name: 'Annexe', rows: [['Texte fixe de l’annexe'], ['Référence {{reference}}']] },
  ]);
  const entries = zipEntries(path).map(({ name, data }) => ({ name, data: name === '[Content_Types].xml' && template ? Buffer.from(data.toString('utf8').replace(XLSX_MAIN, XLTX_MAIN)) : data }));
  writeZip(path, [...entries, ...IDENTIFYING_PROPS.map((e) => ({ name: e.name, data: Buffer.from(e.text) }))]);
}

const XLSX_IDENTIFYING = ['Auteur', 'Dernière modification par', 'Société', 'Responsable'];
const PPTX_IDENTIFYING_LABELS = ['Auteur', 'Dernière modification par', 'Société'];
const DOCUMENT_MAIN = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';

/** Paquet DOCX de test réécrit avec une date fixe (contenu identique à `writeDocx`). */
function docx(path: string, template: boolean): void {
  writeDocx(path, undefined, undefined, IDENTIFYING_PROPS);
  if (template) editZip(path, (xml, name) => (name === '[Content_Types].xml' ? xml.split(DOCUMENT_MAIN).join(TEMPLATE_MAIN) : xml));
  else editZip(path, (xml) => xml);
}

/**
 * Variante avec macros d'un paquet OOXML de test (mission 3 de L) : type principal « macroEnabled », projet VBA
 * (`vbaProject.bin`, en-tête d'un fichier composé OLE, contenu factice : jamais exécuté) déclaré dans les types et
 * relié à la partie principale, comme l'écrivent Word, Excel et PowerPoint.
 */
const VBA_PROJECT = Buffer.concat([Buffer.from('d0cf11e0a1b11ae1', 'hex'), Buffer.alloc(504)]);
function withMacros(path: string, folder: 'word' | 'xl' | 'ppt', mainPart: string, types: [string, string][]): void {
  const relsName = `${folder}/_rels/${mainPart}.rels`;
  const rel = `<Relationship Id="rIdVba" Type="http://schemas.microsoft.com/office/2006/relationships/vbaProject" Target="vbaProject.bin"/>`;
  const entries = zipEntries(path).map(({ name, data }) => {
    let t = data.toString('utf8');
    if (name === '[Content_Types].xml') {
      for (const [from, to] of types) t = t.split(from).join(to);
      t = t.replace('</Types>', `<Default Extension="bin" ContentType="application/vnd.ms-office.vbaProject"/></Types>`);
      return { name, data: Buffer.from(t) };
    }
    if (name === relsName) return { name, data: Buffer.from(t.replace('</Relationships>', `${rel}</Relationships>`)) };
    return { name, data };
  });
  writeZip(path, [...entries, { name: `${folder}/vbaProject.bin`, data: VBA_PROJECT }]);
}
const W_MACRO = 'application/vnd.ms-word.document.macroEnabled.main+xml';
const W_MACRO_TEMPLATE = 'application/vnd.ms-word.template.macroEnabledTemplate.main+xml';
const X_MACRO = 'application/vnd.ms-excel.sheet.macroEnabled.main+xml';
const X_MACRO_TEMPLATE = 'application/vnd.ms-excel.template.macroEnabled.main+xml';
const P_MAIN = 'application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml';
const P_MACRO = 'application/vnd.ms-powerpoint.presentation.macroEnabled.main+xml';
const P_MACRO_TEMPLATE = 'application/vnd.ms-powerpoint.template.macroEnabled.main+xml';

const ODF_IMAGE = { name: 'Pictures/logo.png', data: PNG_1X1, type: 'image/png' };
/**
 * Bibliothèques Basic telles que LibreOffice les écrit : chaque partie commence par une déclaration de type PUBLIC sans
 * sous-ensemble interne (en-têtes relevés sur LibreOffice 24.2 par la revue du moment C, R1-L-1).
 */
const LO_DECL = '<?xml version="1.0" encoding="UTF-8"?>\n';
const LO_DTD = (root: string, dtd: string) => `<!DOCTYPE ${root} PUBLIC "-//OpenOffice.org//DTD OfficeDocument 1.0//EN" "${dtd}">\n`;
const BASIC_INDEX = [
  {
    name: 'Basic/script-lc.xml',
    data: `${LO_DECL}${LO_DTD('library:libraries', 'libraries.dtd')}<library:libraries xmlns:library="http://openoffice.org/2000/library" xmlns:xlink="http://www.w3.org/1999/xlink">\n <library:library library:name="Standard" library:link="false"/>\n</library:libraries>\n`,
    type: 'text/xml',
  },
  {
    name: 'Basic/Standard/script-lb.xml',
    data: `${LO_DECL}${LO_DTD('library:library', 'library.dtd')}<library:library xmlns:library="http://openoffice.org/2000/library" library:name="Standard" library:readonly="false" library:passwordprotected="false"/>\n`,
    type: 'text/xml',
  },
];
const ODF_MACROS = [
  ...BASIC_INDEX.slice(0, 1),
  {
    name: 'Basic/Standard/script-lb.xml',
    data: `${LO_DECL}${LO_DTD('library:library', 'library.dtd')}<library:library xmlns:library="http://openoffice.org/2000/library" library:name="Standard" library:readonly="false" library:passwordprotected="false">\n <library:element library:name="Module1"/>\n</library:library>\n`,
    type: 'text/xml',
  },
  {
    name: 'Basic/Standard/Module1.xml',
    data: `${LO_DECL}${LO_DTD('script:module', 'module.dtd')}<script:module xmlns:script="http://openoffice.org/2000/script" script:name="Module1" script:language="StarBasic" script:moduleType="normal">Sub Main\nEnd Sub\n</script:module>`,
    type: 'text/xml',
  },
];

export const CORPUS: readonly CorpusFile[] = [
  {
    file: 'texte/note.docx',
    format: 'docx',
    kind: 'valid',
    description: 'Document Word : emplacements découpés en plusieurs runs, marque du correcteur, en-tête, tableau à ligne répétée, propriétés identifiantes',
    identifying: ['Auteur', 'Dernière modification par', 'Société', 'Responsable'],
    build: (p) => docx(p, false),
  },
  {
    file: 'texte/note.dotx',
    format: 'dotx',
    kind: 'valid',
    description: 'Modèle Word (type de paquet « template ») : même contenu que note.docx',
    identifying: ['Auteur', 'Dernière modification par', 'Société', 'Responsable'],
    build: (p) => docx(p, true),
  },
  {
    file: 'texte/note.odt',
    format: 'odt',
    kind: 'valid',
    description: 'Texte ODF : emplacements découpés en portées (comme LibreOffice), signet, espaces text:s, tableau à ligne d’en-tête et ligne répétée, en-tête et pied dans styles.xml, image, métadonnées identifiantes',
    identifying: ['Auteur initial', 'Auteur', 'Imprimé par', 'Propriété personnalisée'],
    build: (p) => writeOdt(p, { meta: IDENTIFYING_META, extra: [ODF_IMAGE] }),
  },
  {
    file: 'texte/note.ott',
    format: 'ott',
    kind: 'valid',
    description: 'Modèle de texte ODF (type de paquet « text-template ») : même contenu que note.odt',
    identifying: ['Auteur initial', 'Auteur', 'Imprimé par', 'Propriété personnalisée'],
    build: (p) => writeOdt(p, { template: true, meta: IDENTIFYING_META, extra: [ODF_IMAGE] }),
  },
  {
    file: 'texte/macros.odt',
    format: 'odt',
    kind: 'active',
    description: 'Texte ODF avec une bibliothèque de macros Basic et une macro liée à l’ouverture (jamais exécutées)',
    build: (p) =>
      writeOdt(p, {
        content: contentXml(noteBody()).replace('<office:scripts/>', '<office:scripts/><office:event-listeners><script:event-listener script:language="ooo:script" script:event-name="dom:load" xlink:href="vnd.sun.star.script:Standard.Module1.Main?language=Basic&amp;location=document"/></office:event-listeners>'),
        extra: ODF_MACROS,
      }),
  },
  {
    file: 'texte/bibliotheque-vide.odt',
    format: 'odt',
    kind: 'edge',
    description: 'Texte ODF avec l’index d’une bibliothèque Basic vide (en-têtes réels de LibreOffice) et une partie XML vide : ni contenu actif, ni partie illisible',
    build: (p) => writeOdt(p, { meta: IDENTIFYING_META, extra: [...BASIC_INDEX, { name: 'Configurations2/accelerator/current.xml', data: '', type: '' }] }),
  },
  {
    file: 'texte/lien-externe.odt',
    format: 'odt',
    kind: 'active',
    description: 'Texte ODF avec une image liée hors du paquet (chargée à l’ouverture) et un objet OLE incorporé',
    build: (p) =>
      writeOdt(p, {
        content: contentXml(
          noteBody() +
            '<text:p text:style-name="Standard"><draw:frame draw:name="Image1" svg:width="1cm" svg:height="1cm"><draw:image xlink:href="https://exemple.invalid/logo.png" xlink:type="simple"/></draw:frame></text:p>' +
            '<text:p text:style-name="Standard"><draw:frame draw:name="Objet1" svg:width="1cm" svg:height="1cm"><draw:object-ole xlink:href="./Object 1" xlink:type="simple"/></draw:frame></text:p>',
        ),
        extra: [{ name: 'Object 1', data: Buffer.from('objet binaire'), type: 'application/vnd.sun.star.oleobject' }],
      }),
  },
  {
    file: 'texte/modele-attache.odt',
    format: 'odt',
    kind: 'active',
    description: 'Texte ODF rattaché à un modèle externe (`meta:template`, équivalent du modèle attaché DOCX) : contenu actif et métadonnée identifiante',
    build: (p) => writeOdt(p, { meta: identifyingMeta(true) }),
  },
  {
    file: 'tableur/note.ods',
    format: 'ods',
    kind: 'valid',
    description: 'Classeur ODF (comme LibreOffice Calc) : emplacements dans les cellules, découpés en portées, nombre, formule, date, ligne de liste en dernière ligne, répétitions de fin de feuille, seconde feuille, métadonnées identifiantes',
    identifying: ['Auteur initial', 'Auteur', 'Imprimé par', 'Propriété personnalisée'],
    build: (p) => writeOdt(p, { type: ODS_TYPE, content: odsContentXml(), meta: IDENTIFYING_META }),
  },
  {
    file: 'tableur/note.ots',
    format: 'ods',
    kind: 'valid',
    description: 'Modèle de classeur ODF : même contenu que note.ods',
    identifying: ['Auteur initial', 'Auteur', 'Imprimé par', 'Propriété personnalisée'],
    build: (p) => writeOdt(p, { type: OTS_TYPE, content: odsContentXml(), meta: IDENTIFYING_META }),
  },
  {
    file: 'tableur/note.xlsx',
    format: 'xlsx',
    kind: 'valid',
    description: 'Classeur Excel (constructeur de l’import) : texte partagé enrichi, emplacements dans les cellules, formule, date, ligne de liste en dernière ligne, seconde feuille, propriétés identifiantes',
    identifying: XLSX_IDENTIFYING,
    build: (p) => xlsx(p, false),
  },
  {
    file: 'tableur/note.xltx',
    format: 'xltx',
    kind: 'valid',
    description: 'Modèle Excel (type de paquet « template ») : même contenu que note.xlsx',
    identifying: XLSX_IDENTIFYING,
    build: (p) => xlsx(p, true),
  },
  {
    file: 'tableur/connexions.xlsx',
    format: 'xlsx',
    kind: 'active',
    description: 'Classeur Excel avec une liaison DDE et une connexion de données (jamais exécutées)',
    build: (p) => {
      xlsx(p, false);
      const S = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
      writeZip(p, [
        ...zipEntries(p).map(({ name, data }) => ({ name, data })),
        { name: 'xl/externalLinks/externalLink1.xml', data: Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<externalLink xmlns="${S}"><ddeLink ddeService="cmd" ddeTopic="/C calc"/></externalLink>`) },
        { name: 'xl/connections.xml', data: Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<connections xmlns="${S}"><connection id="1" name="Base clients" type="1"><dbPr connection="DSN=Clients" command="SELECT *"/></connection></connections>`) },
      ]);
    },
  },
  {
    file: 'presentation/note.odp',
    format: 'odp',
    kind: 'valid',
    // Mission 4 : aucun signet dans une présentation ODF (LibreOffice Impress refuse de l'ouvrir), pas de relecture.
    readsBack: false,
    description: 'Présentation ODF (comme LibreOffice Impress) : cadres de titre et de plan, emplacement découpé en portées, tableau à ligne répétée, notes de l’orateur, page maîtresse, métadonnées identifiantes',
    identifying: ['Auteur initial', 'Auteur', 'Imprimé par', 'Propriété personnalisée'],
    build: (p) => writeOdt(p, { type: ODP_TYPE, content: odpContentXml(), styles: odpStylesXml(), meta: IDENTIFYING_META }),
  },
  {
    file: 'presentation/note.otp',
    format: 'odp',
    kind: 'valid',
    // Mission 4 : aucun signet dans une présentation ODF (LibreOffice Impress refuse de l'ouvrir), pas de relecture.
    readsBack: false,
    description: 'Modèle de présentation ODF : même contenu que note.odp',
    identifying: ['Auteur initial', 'Auteur', 'Imprimé par', 'Propriété personnalisée'],
    build: (p) => writeOdt(p, { type: OTP_TYPE, content: odpContentXml(), styles: odpStylesXml(), meta: IDENTIFYING_META }),
  },
  {
    file: 'presentation/note.pptx',
    format: 'pptx',
    kind: 'valid',
    readsBack: false,
    description: 'Présentation PowerPoint : emplacements découpés en plusieurs runs, tableau à ligne répétée, notes, disposition, masque, thème, propriétés identifiantes',
    identifying: PPTX_IDENTIFYING_LABELS,
    build: (p) => writeZip(p, pptxEntries()),
  },
  {
    file: 'presentation/note.potx',
    format: 'pptx',
    kind: 'valid',
    readsBack: false,
    description: 'Modèle PowerPoint (type de paquet « template ») : même contenu que note.pptx',
    identifying: PPTX_IDENTIFYING_LABELS,
    build: (p) => writeZip(p, pptxEntries({ main: POTX_MAIN })),
  },
  {
    file: 'presentation/note.ppsx',
    format: 'pptx',
    kind: 'valid',
    readsBack: false,
    description: 'Diaporama PowerPoint (type de paquet « slideshow ») : même contenu que note.pptx',
    identifying: PPTX_IDENTIFYING_LABELS,
    build: (p) => writeZip(p, pptxEntries({ main: PPSX_MAIN })),
  },
  {
    file: 'presentation/objet-lie.pptx',
    format: 'pptx',
    kind: 'active',
    description: 'Présentation PowerPoint avec un objet lié hors du paquet et un objet incorporé (jamais exécutés)',
    build: (p) =>
      writeZip(p, pptxEntries({ extraRels: [['rIdX1', 'oleObject', 'https://exemple.invalid/o.bin']], extra: [{ name: 'ppt/embeddings/oleObject1.bin', text: Buffer.from('objet') }] })),
  },
  {
    file: 'texte/tableur.odt',
    format: 'odt',
    kind: 'invalid',
    description: 'Paquet ODF d’un classeur renommé en .odt : refus expliqué (type de paquet)',
    build: (p) => writeZip(p, odtEntries().map((e) => (e.name === 'mimetype' ? { name: e.name, data: Buffer.from('application/vnd.oasis.opendocument.spreadsheet') } : e))),
  },
  // Mission 3 de L : documents ODF à plat (un seul fichier XML), mêmes parties que les paquets ci-dessus.
  {
    file: 'texte/note.fodt',
    format: 'fodt',
    kind: 'valid',
    description: 'Texte ODF à plat : même contenu que note.odt dans un seul fichier XML (métadonnées, styles, pages maîtresses, corps), image incorporée en base64',
    identifying: ['Auteur initial', 'Auteur', 'Imprimé par', 'Propriété personnalisée'],
    build: (p) => writeFlat(p, { meta: IDENTIFYING_META, content: contentXml(`${noteBody()}<text:p>${flatImage('Logo', PNG_1X1.toString('base64'))}</text:p>`) }),
  },
  // Mission 4 de L (FMT-5) : texte enrichi, moteur natif.
  {
    file: 'texte/note.rtf',
    format: 'rtf',
    kind: 'valid',
    description: 'Texte enrichi dans la forme de Word : en-tête, emplacement coupé par un identifiant de révision, mise en forme dans un emplacement, tableau à ligne répétée, image, accents (\\\'hh, \\uN), bloc \\info identifiant',
    identifying: ['Auteur', 'Dernière modification par', 'Responsable', 'Société'],
    build: (p) => writeRtf(p),
  },
  {
    file: 'texte/objet.rtf',
    format: 'rtf',
    kind: 'active',
    description: 'Texte enrichi avec un objet incorporé (\\object\\objemb, données \\objdata), un objet lié mis à jour à l’ouverture et un champ INCLUDEPICTURE vers une adresse externe',
    activeContent: [
      'Objet incorporé (RTF, \\objemb) : il peut contenir un programme ou un autre fichier.',
      'Objet lié (RTF, \\objautlink) : ressource externe chargée ou mise à jour à l’ouverture.',
      'Ressource externe chargée à l’ouverture (champ INCLUDEPICTURE : http://exemple.invalid/suivi.png).',
    ],
    build: (p) =>
      writeRtf(
        p,
        rtfDocument(
          `${rtfNoteBody()}\n\\pard\\plain {\\object\\objemb\\objw100\\objh100{\\*\\objclass Package}{\\*\\objdata 0105000002000000}{\\result {Objet}}}\\par\n\\pard\\plain {\\object\\objautlink\\objw100\\objh100{\\*\\objclass Excel.Sheet.12}{\\*\\objdata 0105}{\\result {Lien}}}\\par\n\\pard\\plain {\\field{\\*\\fldinst {\\rtlch INCLUDEPICTURE  "http://exemple.invalid/suivi.png" \\\\* MERGEFORMATINET \\\\d }}{\\fldrslt {Image}}}\\par`,
        ),
      ),
  },
  // Mission 4 de L (FMT-6) : formats importés comme pièce (lecteurs en lecture seule).
  { file: 'pieces/compte-rendu.xml', format: 'wordxml', kind: 'valid', description: 'Document XML Word 2003 : paragraphes, tabulation, saut de ligne, tableau', build: (p) => writeWord2003(p) },
  { file: 'pieces/message.eml', format: 'msg', kind: 'valid', description: 'Message MIME : en-têtes encodés (RFC 2047), texte et HTML alternatifs, pièce jointe PDF', build: (p) => writeEml(p) },
  { file: 'pieces/message.msg', format: 'msg', kind: 'valid', description: 'Message Outlook (fichier composé OLE) : propriétés en flux, date d’envoi, pièce jointe PDF', build: (p) => writeMsg(p) },
  { file: 'pieces/planning.mpx', format: 'mpp', kind: 'valid', description: 'Planning MPX : titre, ordre des dates, ressource, deux tâches', build: (p) => writeMpx(p) },
  { file: 'pieces/planning-projet.xml', format: 'mpp', kind: 'valid', description: 'XML de projet (MSPDI) enregistré en .xml : tâches, prédécesseur, ressource, affectation', build: (p) => writeMspdi(p) },
  { file: 'pieces/organisation.odg', format: 'odg', kind: 'valid', description: 'Dessin ODF : une page, un cadre de texte et une forme', build: (p) => writeOdg(p) },
  { file: 'pieces/plan.fodg', format: 'odg', kind: 'valid', description: 'Dessin ODF à plat : une page, un cadre de texte', build: (p) => writeFodg(p) },
  { file: 'pieces/formule.odf', format: 'odf', kind: 'valid', description: 'Formule ODF : MathML avec annotation StarMath', build: (p) => writeFormula(p) },
  { file: 'pieces/processus.vsdx', format: 'vsdx', kind: 'valid', description: 'Diagramme Visio : deux pages, formes avec texte', build: (p) => writeVsdx(p) },
  {
    file: 'tableur/note.fods',
    format: 'fods',
    kind: 'valid',
    description: 'Classeur ODF à plat : même contenu que note.ods dans un seul fichier XML',
    identifying: ['Auteur initial', 'Auteur', 'Imprimé par', 'Propriété personnalisée'],
    build: (p) => writeFlat(p, { type: ODS_TYPE, content: odsContentXml(), meta: IDENTIFYING_META }),
  },
  {
    file: 'presentation/note.fodp',
    format: 'fodp',
    kind: 'valid',
    description: 'Présentation ODF à plat : même contenu que note.odp dans un seul fichier XML',
    identifying: ['Auteur initial', 'Auteur', 'Imprimé par', 'Propriété personnalisée'],
    build: (p) => writeFlat(p, { type: ODP_TYPE, content: odpContentXml(), styles: odpStylesXml(), meta: IDENTIFYING_META }),
  },
  // Mission 3 de L : variantes avec macros, traitées nativement (macros jamais exécutées, signalées).
  {
    file: 'texte/note.docm',
    format: 'docm',
    kind: 'valid',
    description: 'Document Word avec macros : même contenu que note.docx, type « macroEnabled », projet VBA factice relié au document',
    identifying: ['Auteur', 'Dernière modification par', 'Société', 'Responsable'],
    activeContent: ['Macros (word/vbaProject.bin) : du code que l’application qui ouvre le fichier peut exécuter.'],
    build: (p) => {
      docx(p, false);
      withMacros(p, 'word', 'document.xml', [[DOCUMENT_MAIN, W_MACRO]]);
    },
  },
  {
    file: 'texte/note.dotm',
    format: 'docm',
    kind: 'valid',
    description: 'Modèle Word avec macros : produit un document .docm',
    identifying: ['Auteur', 'Dernière modification par', 'Société', 'Responsable'],
    activeContent: ['Macros (word/vbaProject.bin) : du code que l’application qui ouvre le fichier peut exécuter.'],
    build: (p) => {
      docx(p, false);
      withMacros(p, 'word', 'document.xml', [[DOCUMENT_MAIN, W_MACRO_TEMPLATE]]);
    },
  },
  {
    file: 'tableur/note.xlsm',
    format: 'xlsm',
    kind: 'valid',
    description: 'Classeur Excel avec macros : même contenu que note.xlsx, projet VBA factice relié au classeur',
    identifying: XLSX_IDENTIFYING,
    activeContent: ['Macros (xl/vbaProject.bin) : du code que l’application qui ouvre le fichier peut exécuter.'],
    build: (p) => {
      xlsx(p, false);
      withMacros(p, 'xl', 'workbook.xml', [[XLSX_MAIN, X_MACRO]]);
    },
  },
  {
    file: 'tableur/note.xltm',
    format: 'xlsm',
    kind: 'valid',
    description: 'Modèle Excel avec macros : produit un classeur .xlsm',
    identifying: XLSX_IDENTIFYING,
    activeContent: ['Macros (xl/vbaProject.bin) : du code que l’application qui ouvre le fichier peut exécuter.'],
    build: (p) => {
      xlsx(p, false);
      withMacros(p, 'xl', 'workbook.xml', [[XLSX_MAIN, X_MACRO_TEMPLATE]]);
    },
  },
  {
    file: 'presentation/note.pptm',
    format: 'pptm',
    kind: 'valid',
    description: 'Présentation PowerPoint avec macros : même contenu que note.pptx, projet VBA factice relié à la présentation',
    identifying: PPTX_IDENTIFYING_LABELS,
    readsBack: false,
    activeContent: ['Macros (ppt/vbaProject.bin) : du code que l’application qui ouvre le fichier peut exécuter.'],
    build: (p) => {
      writeZip(p, pptxEntries());
      withMacros(p, 'ppt', 'presentation.xml', [[P_MAIN, P_MACRO]]);
    },
  },
  {
    file: 'presentation/note.potm',
    format: 'pptm',
    kind: 'valid',
    description: 'Modèle PowerPoint avec macros : produit une présentation .pptm',
    identifying: PPTX_IDENTIFYING_LABELS,
    readsBack: false,
    activeContent: ['Macros (ppt/vbaProject.bin) : du code que l’application qui ouvre le fichier peut exécuter.'],
    build: (p) => {
      writeZip(p, pptxEntries());
      withMacros(p, 'ppt', 'presentation.xml', [[P_MAIN, P_MACRO_TEMPLATE]]);
    },
  },
  {
    file: 'texte/corrompu.odt',
    format: 'odt',
    kind: 'invalid',
    description: 'Fichier qui n’est pas une archive : refus expliqué',
    build: (p) => writeFileSync(p, 'pas une archive ODF'),
  },
];

/** Produit un fichier du corpus à l'emplacement donné. */
export function buildCorpusFile(f: CorpusFile, path: string): string {
  mkdirSync(dirname(path), { recursive: true });
  f.build(path);
  return path;
}

/** Contenu comparable d'un fichier du corpus : entrées décompressées (nom, octets) ou octets bruts. */
export function corpusContent(path: string): string {
  try {
    return zipEntries(path)
      .map((e) => `${e.name}\n${e.data.toString('base64')}`)
      .join('\n');
  } catch {
    return readFileSync(path).toString('base64');
  }
}

