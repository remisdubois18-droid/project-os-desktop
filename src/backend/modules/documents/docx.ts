/**
 * Adaptateur de format DOCX (et modèle `.dotx`, qui produit un `.docx`). Lecture et écriture par la couche commune des
 * paquets (`package.ts`, utilitaire ZIP partagé) et le traitement XML maîtrisé du noyau (`core/documents`). Aucune
 * dépendance externe, aucun réseau. Déclarations de formats : `core/formats/documents.ts`.
 */
import type { ContentReview } from '../../../core/contracts/api/documents';
import { extractText, inspectPart, paragraphTexts, readControls, Renderer, summarizeInspection, type PartInspection, type ReadControl, type RenderModel, type RenderReport } from '../../../core/documents/wordml';
import { wordReadingText } from '../../../core/documents/wordml-reading';
import { styleSizes, USUAL_SIZE, type StyleSizes } from '../../../core/documents/column-widths';
import { serializeXml, type XmlDocument } from '../../../core/documents/xml';
import { libraryDocumentXml, type LibraryTemplate } from '../../../core/documents/library';
import { findActiveContent } from '../../../core/documents/active-content';
import { reviewContent } from '../../../core/documents/content-review';
import { minimalPackageParts } from '../../../core/documents/wordml-build';
import { DOCUMENTS_FORMATS } from '../../../core/formats/documents';
import type { DocumentFormatAdapter } from './adapters';
import { anonymizedCopy, checkMainType, ooxmlMetadataParts, encodeLike, identifyingOf, invalidPackage, packageParts, packageRemarks, replaceInPart, unreadableParts, workbooksInside, parsePart as parseEntry, readEntries as readPackage, writeEntries as writePackage, type Entry } from './package';

const CONTENT_TYPES = '[Content_Types].xml';
const MAIN_PART = 'word/document.xml';
const STYLES_PART = 'word/styles.xml';
const TEXT_PART_RE = /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/;
const TEMPLATE_MAIN = 'application/vnd.openxmlformats-officedocument.wordprocessingml.template.main+xml';
const DOCUMENT_MAIN = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';
const MACRO_TEMPLATE_MAIN = 'application/vnd.ms-word.template.macroEnabledTemplate.main+xml';
const MACRO_DOCUMENT_MAIN = 'application/vnd.ms-word.document.macroEnabled.main+xml';

const writeEntries = (out: string, entries: Entry[]): void => writePackage(out, entries, [CONTENT_TYPES]);

function textParts(entries: Entry[]): Entry[] {
  // Le corps d'abord, puis en-têtes et pieds de page dans l'ordre des noms.
  return entries.filter((e) => TEXT_PART_RE.test(e.name)).sort((a, b) => (a.name === MAIN_PART ? -1 : b.name === MAIN_PART ? 1 : a.name.localeCompare(b.name)));
}

/**
 * Variante de la famille Word : sans macros (`.docx`, `.dotx` → `.docx`) ou avec macros (`.docm`, `.dotm` → `.docm`,
 * mission 3 de L : traitement natif, macros jamais exécutées, signalées, conservées telles quelles dans le document
 * produit : ADR « format produit par la génération » de la fiche L). `conversions` : type principal d'un modèle → type
 * du document produit.
 */
interface WordVariant {
  format: 'docx' | 'docm';
  label: string;
  what: string;
  extensions: string[];
  outputExtension: string;
  declared: string[];
  conversions: [string, string][];
  /**
   * Types principaux acceptés (variante avec macros : type « macroEnabled » exigé, relance 1 de la mission 3, M3-L-5 ;
   * un document sans macros renommé en `.docm` produirait un fichier dont l'extension ne correspond pas au type).
   */
  types?: { accepted: string[]; expected: string };
}

function wordAdapter(v: WordVariant): DocumentFormatAdapter {
  const invalid = invalidPackage(v.what);
  const readEntries = (file: string): Entry[] => {
    const entries = readPackage(file, invalid, [CONTENT_TYPES, MAIN_PART]);
    if (v.types) checkMainType(entries, MAIN_PART, v.types.accepted, v.what, v.types.expected, invalid);
    return entries;
  };
  const parsePart = (e: Entry): XmlDocument => parseEntry(e, invalid);

  /** Tailles des styles, lues au premier tableau qui en a besoin ; une feuille de styles illisible ne bloque pas le document. */
  const sizesIn = (entries: Entry[]): StyleSizes | undefined => {
    const styles = entries.find((e) => e.name === STYLES_PART);
    if (!styles) return undefined;
    let read: StyleSizes | undefined;
    return (style) => {
      try {
        return (read ??= styleSizes(parsePart(styles)))(style);
      } catch {
        return USUAL_SIZE;
      }
    };
  };

  const renderEntries = (template: string, model: RenderModel): { entries: Entry[]; report: RenderReport; docs: Map<string, XmlDocument> } => {
    const entries = readEntries(template);
    const renderer = new Renderer(model, undefined, sizesIn(entries));
    const docs = new Map<string, XmlDocument>();
    // Le corps d'abord : ses parties cachées disent quelles notes ne servent plus (D-599). L'ordre du paquet ne change pas.
    for (const e of textParts(entries)) {
      const doc = parsePart(e);
      renderer.renderPart(doc);
      docs.set(e.name, doc);
    }
    const out = entries.map((e) => {
      const doc = docs.get(e.name);
      if (doc) return { name: e.name, data: encodeLike(e, serializeXml(doc)) };
      // Un modèle Word produit un document de la même variante (.dotx → .docx, .dotm → .docm).
      if (e.name === CONTENT_TYPES) return v.conversions.reduce((x, [from, to]) => replaceInPart(x, from, to), e);
      return e;
    });
    return { entries: out, report: renderer.report, docs };
  };

  /** Aide à la relecture (EC-33) : texte visible des parties de texte (analysées à part), images du paquet. */
  const reviewOf = (entries: Entry[]): ContentReview => {
    const comments = entries.filter((e) => e.name === 'word/comments.xml');
    const parts = [...textParts(entries), ...comments].map((e) => ({ name: e.name, doc: parsePart(e) }));
    const images = entries.filter((e) => /^word\/media\//.test(e.name)).map((e) => ({ name: e.name.slice('word/media/'.length), bytes: e.data.length }));
    return reviewContent(parts, images);
  };

  return {
    format: v.format,
    label: v.label,
    extensions: v.extensions,
    outputExtension: v.outputExtension,
    readsBack: true,
    declarations: DOCUMENTS_FORMATS.filter((d) => v.declared.includes(d.format)),

    inspect(file) {
      const acc: PartInspection = { slots: new Map(), malformed: [] };
      const entries = readEntries(file);
      for (const e of textParts(entries)) inspectPart(parsePart(e), acc);
      const { slots, problems } = summarizeInspection(acc);
      const activeContent = activeContentOf(entries);
      const identifying = identifyingOf(entries, ooxmlMetadataParts(entries));
      const unreadable = unreadableParts(entries, undefined, ooxmlMetadataParts(entries));
      const remarks = packageRemarks(activeContent, identifying, entries.filter((e) => /^word\/media\//.test(e.name)).length, unreadable);
      return { slots, problems: problems.map((p) => p.message), notices: remarks.map((r) => r.message), remarks, identifying, activeContent, unreadable, review: reviewOf(entries) };
    },

    review(file) {
      return reviewOf(readEntries(file));
    },

    render(template, model, out) {
      const { entries, report } = renderEntries(template, model);
      writeEntries(out, entries);
      return report;
    },

    read(file) {
      const controls: ReadControl[] = [];
      const texts: string[] = [];
      for (const e of textParts(readEntries(file))) {
        const doc = parsePart(e);
        controls.push(...readControls(doc));
        const t = extractText(doc);
        if (t) texts.push(t);
      }
      return { controls, text: texts.join('\n') };
    },

    readingText(file) {
      const main = readEntries(file).find((e) => e.name === MAIN_PART);
      return main ? wordReadingText(parsePart(main)) : '';
    },

    anonymizedCopy(source, out) {
      const entries = readEntries(source);
      return anonymizedCopy(source, out, entries, writeEntries, undefined, ooxmlMetadataParts(entries));
    },

    preview(template, model) {
      const { report, docs } = renderEntries(template, model);
      const main = docs.get(MAIN_PART);
      return { paragraphs: main ? paragraphTexts(main) : [], report };
    },
  };
}

export const docxAdapter = wordAdapter({
  format: 'docx',
  label: 'documents Word',
  what: 'un document Word (.docx)',
  extensions: ['.docx', '.dotx'],
  outputExtension: '.docx',
  declared: ['docx', 'dotx'],
  conversions: [[TEMPLATE_MAIN, DOCUMENT_MAIN]],
});

export const docmAdapter = wordAdapter({
  format: 'docm',
  label: 'documents Word avec macros',
  what: 'un document Word avec macros (.docm, .dotm)',
  extensions: ['.docm', '.dotm'],
  outputExtension: '.docm',
  declared: ['docm'],
  conversions: [[MACRO_TEMPLATE_MAIN, MACRO_DOCUMENT_MAIN]],
  types: { accepted: [MACRO_DOCUMENT_MAIN, MACRO_TEMPLATE_MAIN], expected: 'document ou modèle Word avec macros ; un document sans macros garde l’extension .docx ou .dotx' },
});

/** Contenu actif du paquet : le texte des seules parties de relations et de types est lu. */
function activeContentOf(entries: Entry[]): string[] {
  return findActiveContent(packageParts(entries, /\.rels$|^\[Content_Types\]\.xml$/i), workbooksInside(entries));
}

/** Écrit le paquet DOCX d'un modèle de la bibliothèque générique (sans aucune métadonnée). */
export function writeLibraryPackage(t: LibraryTemplate, out: string): void {
  writeEntries(
    out,
    minimalPackageParts(libraryDocumentXml(t)).map((p) => ({ name: p.name, data: Buffer.from(p.text, 'utf8') })),
  );
}
