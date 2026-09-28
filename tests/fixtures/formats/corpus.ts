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
import { contentXml, editZip, IDENTIFYING_META, identifyingMeta, noteBody, odtEntries, PNG_1X1, writeOdt, writeZip, zipEntries } from './odf-builder';

export const CORPUS_DIR = join(__dirname);

/** Emplacements attendus de la « note » de test (même jeu pour tous les formats de texte). */
export const NOTE_SLOTS = ['actions', 'date', 'objectif', 'projet', 'redacteur', 'reference', 'responsable', 'statut'];
/** Textes fixes attendus dans l'aperçu (hors emplacements). */
export const NOTE_FIXED_TEXTS = ['Responsable : ', 'Généré le '];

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
  build(path: string): void;
}

const TEMPLATE_MAIN = 'application/vnd.openxmlformats-officedocument.wordprocessingml.template.main+xml';
const DOCUMENT_MAIN = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';

/** Paquet DOCX de test réécrit avec une date fixe (contenu identique à `writeDocx`). */
function docx(path: string, template: boolean): void {
  writeDocx(path, undefined, undefined, IDENTIFYING_PROPS);
  if (template) editZip(path, (xml, name) => (name === '[Content_Types].xml' ? xml.split(DOCUMENT_MAIN).join(TEMPLATE_MAIN) : xml));
  else editZip(path, (xml) => xml);
}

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
    file: 'texte/tableur.odt',
    format: 'odt',
    kind: 'invalid',
    description: 'Paquet ODF d’un classeur renommé en .odt : refus expliqué (type de paquet)',
    build: (p) => writeZip(p, odtEntries().map((e) => (e.name === 'mimetype' ? { name: e.name, data: Buffer.from('application/vnd.oasis.opendocument.spreadsheet') } : e))),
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

