/**
 * Adaptateur de format DOCX (et modèle `.dotx`, qui produit un `.docx`). Lecture et écriture par la couche commune des
 * paquets (`package.ts`, utilitaire ZIP partagé) et le traitement XML maîtrisé du noyau (`core/documents`). Aucune
 * dépendance externe, aucun réseau. Déclarations de formats : `core/formats/documents.ts`.
 */
import type { ContentReview } from '../../../core/contracts/api/documents';
import { extractText, inspectPart, paragraphTexts, readControls, Renderer, summarizeInspection, type PartInspection, type ReadControl, type RenderModel, type RenderReport } from '../../../core/documents/wordml';
import { serializeXml, type XmlDocument } from '../../../core/documents/xml';
import { libraryDocumentXml, type LibraryTemplate } from '../../../core/documents/library';
import { findActiveContent } from '../../../core/documents/active-content';
import { reviewContent } from '../../../core/documents/content-review';
import { minimalPackageParts } from '../../../core/documents/wordml-build';
import { DOCUMENTS_FORMATS } from '../../../core/formats/documents';
import type { DocumentFormatAdapter } from './adapters';
import { anonymizedCopy, checkRenderBudget, ooxmlMetadataParts, encodeLike, identifyingOf, invalidPackage, packageParts, packageRemarks, replaceInPart, unreadableParts, parsePart as parseEntry, readEntries as readPackage, writeEntries as writePackage, type Entry } from './package';

const CONTENT_TYPES = '[Content_Types].xml';
const MAIN_PART = 'word/document.xml';
const TEXT_PART_RE = /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/;
const TEMPLATE_MAIN = 'application/vnd.openxmlformats-officedocument.wordprocessingml.template.main+xml';
const DOCUMENT_MAIN = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';

const invalid = invalidPackage('un document Word (.docx)');

const readEntries = (file: string): Entry[] => readPackage(file, invalid, [CONTENT_TYPES, MAIN_PART]);
const parsePart = (e: Entry): XmlDocument => parseEntry(e, invalid);
const writeEntries = (out: string, entries: Entry[]): void => writePackage(out, entries, [CONTENT_TYPES]);

function textParts(entries: Entry[]): Entry[] {
  // Le corps d'abord, puis en-têtes et pieds de page dans l'ordre des noms.
  return entries.filter((e) => TEXT_PART_RE.test(e.name)).sort((a, b) => (a.name === MAIN_PART ? -1 : b.name === MAIN_PART ? 1 : a.name.localeCompare(b.name)));
}

function renderEntries(template: string, model: RenderModel): { entries: Entry[]; report: RenderReport; docs: Map<string, XmlDocument> } {
  const entries = readEntries(template);
  checkRenderBudget(entries, model);
  const renderer = new Renderer(model);
  const docs = new Map<string, XmlDocument>();
  const out = entries.map((e) => {
    if (TEXT_PART_RE.test(e.name)) {
      const doc = parsePart(e);
      renderer.renderPart(doc);
      docs.set(e.name, doc);
      return { name: e.name, data: encodeLike(e, serializeXml(doc)) };
    }
    if (e.name === CONTENT_TYPES) {
      // Un modèle Word (.dotx) produit un document (.docx).
      return replaceInPart(e, TEMPLATE_MAIN, DOCUMENT_MAIN);
    }
    return e;
  });
  return { entries: out, report: renderer.report, docs };
}

export const docxAdapter: DocumentFormatAdapter = {
  format: 'docx',
  label: 'documents Word',
  extensions: ['.docx', '.dotx'],
  outputExtension: '.docx',
  readsBack: true,
  declarations: DOCUMENTS_FORMATS.filter((d) => d.format === 'docx' || d.format === 'dotx'),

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

/** Contenu actif du paquet : le texte des seules parties de relations et de types est lu. */
function activeContentOf(entries: Entry[]): string[] {
  return findActiveContent(packageParts(entries, /\.rels$|^\[Content_Types\]\.xml$/i));
}

/** Aide à la relecture (EC-33) : texte visible des parties de texte (analysées à part), images du paquet. */
function reviewOf(entries: Entry[]): ContentReview {
  const comments = entries.filter((e) => e.name === 'word/comments.xml');
  const parts = [...textParts(entries), ...comments].map((e) => ({ name: e.name, doc: parsePart(e) }));
  const images = entries.filter((e) => /^word\/media\//.test(e.name)).map((e) => ({ name: e.name.slice('word/media/'.length), bytes: e.data.length }));
  return reviewContent(parts, images);
}

/** Écrit le paquet DOCX d'un modèle de la bibliothèque générique (sans aucune métadonnée). */
export function writeLibraryPackage(t: LibraryTemplate, out: string): void {
  writeEntries(
    out,
    minimalPackageParts(libraryDocumentXml(t)).map((p) => ({ name: p.name, data: Buffer.from(p.text, 'utf8') })),
  );
}
