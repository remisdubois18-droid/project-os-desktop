/**
 * Adaptateur de format ODF texte (`.odt`, et modèle `.ott` qui produit un `.odt`) — lot FMT-1. Mêmes garanties que le
 * DOCX : emplacements `{{…}}` (syntaxe commune), contenu actif signalé et jamais exécuté, métadonnées identifiantes
 * retirées au choix, aide à la relecture, génération qui reprend à l'identique tout ce qui n'est pas un emplacement.
 * Couche commune des paquets (`package.ts`) et traitement du noyau (`core/documents/odf.ts`).
 */
import type { ContentReview, TemplateRemark } from '../../../core/contracts/api/documents';
import { findOdfActiveContent, ODF_ACTIVE_CONTENT_PARTS } from '../../../core/documents/active-content';
import { reviewParagraphs } from '../../../core/documents/content-review';
import { inspectOdfPart, odfCommentTexts, odfExtractText, odfNestedTexts, odfParagraphTexts, OdfRenderer, readOdfControls } from '../../../core/documents/odf';
import { summarizeInspection, type PartInspection, type ReadControl, type RenderModel, type RenderReport } from '../../../core/documents/wordml';
import { serializeXml, type XmlDocument } from '../../../core/documents/xml';
import { DOCUMENTS_FORMATS } from '../../../core/formats/documents';
import type { DocumentFormatAdapter } from './adapters';
import { anonymizedCopy, identifyingOf, invalidPackage, parsePart as parseEntry, readEntries as readPackage, writeEntries as writePackage, type Entry } from './package';

const MIMETYPE = 'mimetype';
const CONTENT = 'content.xml';
const STYLES = 'styles.xml';
const MANIFEST = 'META-INF/manifest.xml';
/** Parties de texte : le corps, puis les pages maîtresses (en-têtes et pieds de page). */
const TEXT_PARTS = [CONTENT, STYLES];
export const ODT_MIMETYPE = 'application/vnd.oasis.opendocument.text';
export const OTT_MIMETYPE = 'application/vnd.oasis.opendocument.text-template';

const invalid = invalidPackage('un texte ODF (.odt, .ott)');

/** Paquet lu et contrôlé : type ODF texte (document ou modèle), contenu présent. */
function readEntries(file: string): Entry[] {
  const entries = readPackage(file, invalid, [MIMETYPE, CONTENT]);
  const type = entries.find((e) => e.name === MIMETYPE)!.data.toString('utf8').trim();
  if (type !== ODT_MIMETYPE && type !== OTT_MIMETYPE) throw invalid(`type de paquet « ${type.slice(0, 100)} » (texte ODF attendu)`);
  return entries;
}

const parsePart = (e: Entry): XmlDocument => parseEntry(e, invalid);
/** `mimetype` en tête du paquet, comme l'exige ODF (et non compressé : garanti par sa taille, vérifié par les tests). */
const writeEntries = (out: string, entries: Entry[]): void => writePackage(out, entries, [MIMETYPE]);

function textParts(entries: Entry[]): { entry: Entry; doc: XmlDocument }[] {
  return TEXT_PARTS.flatMap((n) => entries.filter((e) => e.name === n)).map((entry) => ({ entry, doc: parsePart(entry) }));
}

function renderEntries(template: string, model: RenderModel): { entries: Entry[]; report: RenderReport; docs: Map<string, XmlDocument> } {
  const entries = readEntries(template);
  const renderer = new OdfRenderer(model);
  const docs = new Map<string, XmlDocument>();
  const out = entries.map((e) => {
    if (TEXT_PARTS.includes(e.name)) {
      const doc = parsePart(e);
      renderer.renderPart(doc);
      docs.set(e.name, doc);
      return { name: e.name, data: Buffer.from(serializeXml(doc), 'utf8') };
    }
    // Un modèle (.ott) produit un document (.odt) : type du paquet et de sa racine dans le manifeste.
    if (e.name === MIMETYPE || e.name === MANIFEST) {
      const text = e.data.toString('utf8');
      return text.includes(OTT_MIMETYPE) ? { name: e.name, data: Buffer.from(text.split(OTT_MIMETYPE).join(ODT_MIMETYPE), 'utf8') } : e;
    }
    return e;
  });
  return { entries: out, report: renderer.report, docs };
}

function activeContentOf(entries: Entry[]): string[] {
  return findOdfActiveContent(entries.map((e) => ({ name: e.name, text: ODF_ACTIVE_CONTENT_PARTS.test(e.name) ? e.data.toString('utf8') : undefined })));
}

const isImage = (name: string) => /^Pictures\//.test(name) && !name.endsWith('/');

/** Aide à la relecture (EC-33) : corps, en-têtes et pieds de page, zones de texte, notes, commentaires, images. */
function reviewOf(entries: Entry[]): ContentReview {
  const groups: { label: string; paragraphs: string[] }[] = [];
  for (const { entry, doc } of textParts(entries)) {
    const label = entry.name === CONTENT ? 'Corps du document' : 'En-tête et pied de page';
    const nested = odfNestedTexts(doc);
    groups.push({ label, paragraphs: odfParagraphTexts(doc) });
    groups.push({ label: `Zone de texte (${label.toLowerCase()})`, paragraphs: nested.textBoxes });
    groups.push({ label: 'Notes', paragraphs: nested.notes });
    groups.push({ label: 'Commentaires', paragraphs: odfCommentTexts(doc) });
  }
  const images = entries.filter((e) => isImage(e.name)).map((e) => ({ name: e.name.slice('Pictures/'.length), bytes: e.data.length }));
  return reviewParagraphs(groups, images);
}

function remarksOf(entries: Entry[], identifying: string[]): TemplateRemark[] {
  const remarks: TemplateRemark[] = [];
  if (identifying.length) {
    remarks.push({
      code: 'identifying_metadata',
      message: `Métadonnées identifiantes présentes (${identifying.join(' ; ')}) : faites une copie qui les retire si le modèle doit rester sans appartenance ; ce retrait ne modifie pas le contenu visible (texte, noms, logos, images), qui reste à relire.`,
    });
  }
  const images = entries.filter((e) => isImage(e.name)).length;
  if (images) remarks.push({ code: 'images', message: `${images} image(s) dans le modèle : vérifiez qu’il ne s’agit pas d’un logo ou d’une donnée réelle.` });
  return remarks;
}

export const odtAdapter: DocumentFormatAdapter = {
  format: 'odt',
  label: 'textes ODF',
  extensions: ['.odt', '.ott'],
  outputExtension: '.odt',
  declarations: DOCUMENTS_FORMATS.filter((d) => d.format === 'odt' || d.format === 'ott'),

  inspect(file) {
    const entries = readEntries(file);
    const acc: PartInspection = { slots: new Map(), malformed: [] };
    for (const { doc } of textParts(entries)) inspectOdfPart(doc, acc);
    const { slots, problems } = summarizeInspection(acc);
    const activeContent = activeContentOf(entries);
    const identifying = identifyingOf(entries);
    const remarks: TemplateRemark[] = [...activeContent.map((a) => ({ code: 'active_content' as const, message: `Contenu actif : ${a}` })), ...remarksOf(entries, identifying)];
    return { slots, problems: problems.map((p) => p.message), notices: remarks.map((r) => r.message), remarks, identifying, activeContent, review: reviewOf(entries) };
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
    for (const { doc } of textParts(readEntries(file))) {
      controls.push(...readOdfControls(doc));
      const t = odfExtractText(doc);
      if (t) texts.push(t);
    }
    return { controls, text: texts.join('\n') };
  },

  anonymizedCopy(source, out) {
    return anonymizedCopy(source, out, readEntries(source), writeEntries);
  },

  preview(template, model) {
    const { report, docs } = renderEntries(template, model);
    const main = docs.get(CONTENT);
    return { paragraphs: main ? odfParagraphTexts(main) : [], report };
  },
};
