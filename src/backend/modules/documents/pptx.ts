/**
 * Adaptateur des présentations PowerPoint (`.pptx`, modèle `.potx`, diaporama `.ppsx`, qui produisent un `.pptx`) —
 * mission 2 du chantier L (FMT-3). Moteur DrawingML du noyau (`core/presentations/drawingml.ts`), couche commune des
 * paquets (`package.ts`), détecteur unique du contenu actif (`active-content.ts`). Mêmes garanties que les documents
 * pour l'import, la génération (seuls les paragraphes à emplacement changent), l'aperçu (texte des diapositives) et
 * l'export (copie sans métadonnées identifiantes). Limite : pas de relecture des valeurs dans un document modifié.
 */
import type { ContentReview } from '../../../core/contracts/api/documents';
import { findActiveContent } from '../../../core/documents/active-content';
import { reviewParagraphs } from '../../../core/documents/content-review';
import { summarizeInspection, type PartInspection, type RenderModel, type RenderReport } from '../../../core/documents/wordml';
import { serializeXml, type XmlDocument } from '../../../core/documents/xml';
import { DOCUMENTS_FORMATS } from '../../../core/formats/documents';
import { DrawingRenderer, drawingParagraphTexts, inspectDrawingPart } from '../../../core/presentations/drawingml';
import type { DocumentFormatAdapter } from './adapters';
import { anonymizedCopy, checkRenderBudget, ooxmlMetadataParts, encodeLike, identifyingOf, invalidPackage, ooxmlXmlParts, packageParts, packageRemarks, parsePart as parseEntry, partText, readEntries as readPackage, replaceInPart, unreadableParts, writeEntries as writePackage, type Entry } from './package';

const CONTENT_TYPES = '[Content_Types].xml';
const PRESENTATION = 'ppt/presentation.xml';
const MAIN = 'application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml';
const TEMPLATE_MAIN = 'application/vnd.openxmlformats-officedocument.presentationml.template.main+xml';
const SLIDESHOW_MAIN = 'application/vnd.openxmlformats-officedocument.presentationml.slideshow.main+xml';

/** Parties de texte : diapositives, notes de l'orateur, dispositions et masques (dans l'ordre de leur numéro). */
const TEXT_PART_RE = /^ppt\/(slides\/slide|notesSlides\/notesSlide|slideLayouts\/slideLayout|slideMasters\/slideMaster)(\d+)\.xml$/;
const KIND_ORDER = ['slides/slide', 'notesSlides/notesSlide', 'slideLayouts/slideLayout', 'slideMasters/slideMaster'];

const invalid = invalidPackage('une présentation PowerPoint (.pptx, .potx, .ppsx)');

const readEntries = (file: string): Entry[] => {
  const entries = readPackage(file, invalid, [CONTENT_TYPES, PRESENTATION]);
  const types = partText(entries.find((e) => e.name === CONTENT_TYPES)!) ?? '';
  if (![MAIN, TEMPLATE_MAIN, SLIDESHOW_MAIN].some((t) => types.includes(t))) throw invalid('type de présentation non reconnu (présentation, modèle ou diaporama PowerPoint sans macros attendu)');
  return entries;
};
// Profondeur contrôlée par la lecture commune des parties (`package.ts`, 256 niveaux, M2R1-L-5).
const parsePart = (e: Entry): XmlDocument => parseEntry(e, invalid);
const writeEntries = (out: string, entries: Entry[]): void => writePackage(out, entries, [CONTENT_TYPES]);

function textParts(entries: Entry[]): { entry: Entry; kind: string; n: number }[] {
  return entries
    .map((entry) => ({ entry, m: TEXT_PART_RE.exec(entry.name) }))
    .filter((x) => x.m)
    .map(({ entry, m }) => ({ entry, kind: m![1]!, n: Number(m![2]) }))
    .sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.n - b.n);
}

function render(entries: Entry[], model: RenderModel): { entries: Entry[]; report: RenderReport; slides: { n: number; paragraphs: string[] }[] } {
  checkRenderBudget(entries, model);
  const renderer = new DrawingRenderer(model);
  const slides: { n: number; paragraphs: string[] }[] = [];
  const rendered = new Map<string, Buffer>();
  for (const { entry, kind, n } of textParts(entries)) {
    const doc = parsePart(entry);
    renderer.renderPart(doc);
    rendered.set(entry.name, encodeLike(entry, serializeXml(doc)));
    if (kind === 'slides/slide') slides.push({ n, paragraphs: drawingParagraphTexts(doc) });
  }
  const out = entries.map((e) => {
    const data = rendered.get(e.name);
    if (data) return { name: e.name, data };
    // Un modèle (.potx) ou un diaporama (.ppsx) produit une présentation (.pptx).
    if (e.name === CONTENT_TYPES) return replaceInPart(replaceInPart(e, TEMPLATE_MAIN, MAIN), SLIDESHOW_MAIN, MAIN);
    return e;
  });
  return { entries: out, report: renderer.report, slides };
}

const isImage = (name: string) => /^ppt\/media\//.test(name);

const LABELS: Record<string, string> = {
  'slides/slide': 'Diapositives',
  'notesSlides/notesSlide': 'Notes de l’orateur',
  'slideLayouts/slideLayout': 'Dispositions',
  'slideMasters/slideMaster': 'Masques des diapositives',
};

function reviewOf(entries: Entry[]): ContentReview {
  const groups = textParts(entries).map(({ entry, kind }) => ({ label: LABELS[kind]!, paragraphs: drawingParagraphTexts(parsePart(entry)) }));
  const images = entries.filter((e) => isImage(e.name)).map((e) => ({ name: e.name.slice('ppt/media/'.length), bytes: e.data.length }));
  return reviewParagraphs(groups, images);
}

export const pptxAdapter: DocumentFormatAdapter = {
  format: 'pptx',
  label: 'présentations PowerPoint',
  extensions: ['.pptx', '.potx', '.ppsx'],
  outputExtension: '.pptx',
  readsBack: false,
  declarations: DOCUMENTS_FORMATS.filter((d) => d.format === 'pptx'),

  inspect(file) {
    const entries = readEntries(file);
    const acc: PartInspection = { slots: new Map(), malformed: [] };
    for (const { entry } of textParts(entries)) inspectDrawingPart(parsePart(entry), acc);
    const { slots, problems } = summarizeInspection(acc);
    // Toutes les parties XML, type déclaré compris : actions `ppaction://` et contrôles, quel que soit le nom (M2R1-L-4).
    const activeContent = findActiveContent(packageParts(entries, ooxmlXmlParts(entries)));
    const identifying = identifyingOf(entries, ooxmlMetadataParts(entries));
    const unreadable = unreadableParts(entries, undefined, ooxmlMetadataParts(entries));
    const remarks = packageRemarks(activeContent, identifying, entries.filter((e) => isImage(e.name)).length, unreadable);
    return { slots, problems: problems.map((p) => p.message), notices: remarks.map((r) => r.message), remarks, identifying, activeContent, unreadable, review: reviewOf(entries) };
  },

  review(file) {
    return reviewOf(readEntries(file));
  },

  render(template, model, out) {
    const r = render(readEntries(template), model);
    writeEntries(out, r.entries);
    return r.report;
  },

  read(file) {
    const texts = textParts(readEntries(file))
      .filter((p) => p.kind === 'slides/slide' || p.kind === 'notesSlides/notesSlide')
      .flatMap(({ entry }) => drawingParagraphTexts(parsePart(entry)))
      .filter((t) => t.trim() !== '');
    // Aucune valeur repérée dans une présentation : pas de relecture des divergences (`readsBack` faux).
    return { controls: [], text: texts.join('\n') };
  },

  anonymizedCopy(source, out) {
    const entries = readEntries(source);
    return anonymizedCopy(source, out, entries, writeEntries, undefined, ooxmlMetadataParts(entries));
  },

  preview(template, model) {
    const r = render(readEntries(template), model);
    return { paragraphs: r.slides.flatMap((s) => [`Diapositive ${s.n}`, ...s.paragraphs]), report: r.report };
  },
};
