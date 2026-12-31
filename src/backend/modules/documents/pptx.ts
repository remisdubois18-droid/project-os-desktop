/**
 * Adaptateur des présentations PowerPoint (`.pptx`, modèle `.potx`, diaporama `.ppsx`, qui produisent un `.pptx`) —
 * mission 2 du chantier L (FMT-3). Moteur DrawingML du noyau (`core/presentations/drawingml.ts`), couche commune des
 * paquets (`package.ts`), détecteur unique du contenu actif (`active-content.ts`). Mêmes garanties que les documents
 * pour l'import, la génération (seuls les paragraphes à emplacement changent), l'aperçu (texte des diapositives) et
 * l'export (copie sans métadonnées identifiantes). Relecture des valeurs d'une présentation `.pptx` modifiée (FMT-PPTX,
 * UC-28) : chaque valeur générée est encadrée de repères invisibles (`core/documents/pptx-divergence.ts`), relus ensuite ;
 * un repère abîmé fait refuser la relecture (jamais de valeur devinée), comme une présentation sans aucun repère (produite
 * avant FMT-PPTX, ou repères retirés) ou une valeur collée depuis une autre présentation (sceau tiré à chaque génération).
 * Les présentations avec macros (`.pptm`) ne sont pas relues (aucun repère posé).
 */
import type { ContentReview } from '../../../core/contracts/api/documents';
import { findActiveContent } from '../../../core/documents/active-content';
import { reviewParagraphs } from '../../../core/documents/content-review';
import { summarizeInspection, type PartInspection, type RenderModel, type RenderReport } from '../../../core/documents/wordml';
import { serializeXml, type XmlDocument } from '../../../core/documents/xml';
import { DOCUMENTS_FORMATS } from '../../../core/formats/documents';
import { chartSources } from '../../../core/presentations/deck-chart';
import { DrawingRenderer, drawingParagraphTexts, inspectDrawingPart } from '../../../core/presentations/drawingml';
import { readPresentationMarkers, stripMarkers, stripPartMarkers } from '../../../core/documents/pptx-divergence';
import type { ReadControl } from '../../../core/documents/wordml';
import type { DocumentFormatAdapter } from './adapters';
import { anonymizedCopy, checkMainType, decodeXmlPart, encodeXmlPart, PACKAGE_EXPANDED_MAX_BYTES, entryByPartName, ooxmlMetadataParts, encodeLike, identifyingOf, invalidPackage, ooxmlXmlParts, packageParts, packageRemarks, parsePart as parseEntry, readEntries as readPackage, replaceInPart, unreadableParts, workbooksInside, writeEntries as writePackage, type Entry } from './package';
import { withoutDesign } from './template-design-file';

const CONTENT_TYPES = '[Content_Types].xml';
const PRESENTATION = 'ppt/presentation.xml';
const MAIN = 'application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml';
const TEMPLATE_MAIN = 'application/vnd.openxmlformats-officedocument.presentationml.template.main+xml';
const SLIDESHOW_MAIN = 'application/vnd.openxmlformats-officedocument.presentationml.slideshow.main+xml';

/** Parties de texte : diapositives, notes de l'orateur, dispositions et masques (dans l'ordre de leur numéro). */
const TEXT_PART_RE = /^ppt\/(slides\/slide|notesSlides\/notesSlide|slideLayouts\/slideLayout|slideMasters\/slideMaster)(\d+)\.xml$/;
const KIND_ORDER = ['slides/slide', 'notesSlides/notesSlide', 'slideLayouts/slideLayout', 'slideMasters/slideMaster'];

/** Types principaux avec macros (mission 3 de L : `.pptm`, `.potm`). */
const MACRO_MAIN = 'application/vnd.ms-powerpoint.presentation.macroEnabled.main+xml';
const MACRO_TEMPLATE_MAIN = 'application/vnd.ms-powerpoint.template.macroEnabled.main+xml';

/**
 * Variante des présentations : sans macros (`.pptx`, `.potx`, `.ppsx` → `.pptx`) ou avec macros (`.pptm`, `.potm` →
 * `.pptm`, mission 3 de L ; macros jamais exécutées, signalées, conservées dans la présentation produite).
 */
interface SlidesVariant {
  format: 'pptx' | 'pptm';
  label: string;
  what: string;
  extensions: string[];
  outputExtension: string;
  declared: string[];
  types: string[];
  expected: string;
  conversions: [string, string][];
  /** Repères posés à la génération et relus ensuite (FMT-PPTX : `.pptx` seulement). */
  readsBack: boolean;
}
const defaultInvalid = invalidPackage('une présentation PowerPoint (.pptx, .potx, .ppsx)');
// Profondeur contrôlée par la lecture commune des parties (`package.ts`, 256 niveaux, M2R1-L-5).
const parsePart = (e: Entry, invalid = defaultInvalid): XmlDocument => parseEntry(e, invalid);
const writeEntries = (out: string, entries: Entry[]): void => writePackage(out, entries, [CONTENT_TYPES]);

function textParts(entries: Entry[]): { entry: Entry; kind: string; n: number }[] {
  return entries
    .map((entry) => ({ entry, m: TEXT_PART_RE.exec(entry.name) }))
    .filter((x) => x.m)
    .map(({ entry, m }) => ({ entry, kind: m![1]!, n: Number(m![2]) }))
    .sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.n - b.n);
}

/** Graphiques qu'un modèle remplit (D-694) ; les autres gardent leurs octets. Lus seulement s'ils portent un emplacement. */
function chartsToFill(entries: Entry[], invalid = defaultInvalid): { entry: Entry; doc: XmlDocument }[] {
  return entries
    .filter((e) => /^ppt\/charts\/chart[^/]*\.xml$/i.test(e.name) && e.data.includes('{{'))
    .map((entry) => ({ entry, doc: parsePart(entry, invalid) }))
    .filter(({ doc }) => chartSources(doc).length > 0);
}

function render(entries: Entry[], model: RenderModel, v: SlidesVariant, invalid: ReturnType<typeof invalidPackage>, mark = false): { entries: Entry[]; report: RenderReport; slides: { n: number; paragraphs: string[] }[] } {
  const renderer = new DrawingRenderer(model);
  // Repères seulement dans la présentation produite d'une variante relue, jamais dans l'aperçu (FMT-PPTX).
  // Tiré par `newId` : un geste mené deux fois sur un dossier partagé doit écrire la même chose (D-490).
  // Sceau de cette génération (I2) : une valeur repérée collée depuis une autre présentation porte un autre sceau.
  renderer.markers = mark && v.readsBack ? sha256(newId()).slice(0, 12) : null;
  const slides: { n: number; paragraphs: string[] }[] = [];
  const rendered = new Map<string, Buffer>();
  const paged = new Map<string, Buffer[]>();
  // L'aperçu, en texte, n'a pas besoin de diapositives de suite.
  const height = mark ? slideHeight(entries) : 0;
  // Une diapositive qui ne se copie pas (graphique, vidéo) ou absente du déroulé garde toute sa liste.
  const locks = height > 0 ? slideCopyLocks(entries) : new Map<string, string | null>();
  let room = height > 0 ? PAGED_SLIDES_MAX - textParts(entries).filter((p) => p.kind === 'slides/slide').length : 0;
  for (const { entry, kind, n } of textParts(entries)) {
    const doc = parsePart(entry, invalid);
    // Un modèle qui serait une présentation produite garde des repères anciens : retirés, jamais relus comme des valeurs.
    stripPartMarkers(doc);
    renderer.renderPart(doc);
    const pages = kind === 'slides/slide' && room > 0 && renderer.grown.length === 1 && locks.get(entry.name) === null ? pagedSlide(doc, renderer.grown, height, room + 1) : [serializeXml(doc)];
    room -= pages.length - 1;
    rendered.set(entry.name, encodeLike(entry, pages[0]!));
    if (pages.length > 1) paged.set(entry.name, pages.slice(1).map((x) => encodeLike(entry, x)));
    if (kind === 'slides/slide') slides.push({ n, paragraphs: drawingParagraphTexts(doc).map(stripMarkers) });
  }
  for (const { entry, doc } of chartsToFill(entries, invalid)) {
    renderer.renderChart(doc);
    rendered.set(entry.name, encodeLike(entry, serializeXml(doc)));
  }
  const unread = mark && v.readsBack ? renderer.unread() : [];
  if (unread.length) renderer.report.hidden = unread;
  const out = entries.map((e) => {
    const data = rendered.get(e.name);
    if (data) return { name: e.name, data };
    // Un modèle ou un diaporama produit une présentation de la même variante (.potx, .ppsx → .pptx ; .potm → .pptm).
    if (e.name === CONTENT_TYPES) return v.conversions.reduce((x, [from, to]) => replaceInPart(x, from, to), e);
    return e;
  });
  return { entries: paged.size ? withNextSlides(out, paged) : out, report: renderer.report, slides };
}

/** Diapositives au plus après la suite d'une longue liste : au-delà, la dernière garde le reste de la liste. */
const PAGED_SLIDES_MAX = 200;

/** Hauteur des diapositives ; 0 : illisible, rien n'est découpé. */
function slideHeight(entries: Entry[]): number {
  const pres = entryByPartName(entries, PRESENTATION);
  const size = pres && firstElement(rootElement(parsePart(pres)), 'p:sldSz');
  return Number((size && attr(size, 'cy')) ?? 0) || 0;
}

/** Diapositives de suite (D-671), chacune après la sienne : copie de la diapositive, puis son propre contenu. */
function withNextSlides(entries: Entry[], paged: ReadonlyMap<string, Buffer[]>): Entry[] {
  const order = allSlides(entries).flatMap((s) => [s.part, ...(paged.get(s.part) ?? []).map(() => s.part)]);
  const made = restructureSlides(entries, orderPlan(entries, order));
  const content = new Map<string, Buffer>();
  allSlides(made).forEach((s, i) => {
    const part = order[i]!;
    const rank = i - order.indexOf(part);
    if (rank > 0) content.set(s.part, paged.get(part)![rank - 1]!);
  });
  return made.map((e) => (content.has(e.name) ? { name: e.name, data: freshCreationId({ name: e.name, data: content.get(e.name)! }) } : e));
}

const isImage = (name: string) => /^ppt\/media\//.test(name);

const LABELS: Record<string, string> = {
  'slides/slide': 'Diapositives',
  'notesSlides/notesSlide': 'Notes de l’orateur',
  'slideLayouts/slideLayout': 'Dispositions',
  'slideMasters/slideMaster': 'Masques des diapositives',
};

function reviewOf(entries: Entry[]): ContentReview {
  const groups = textParts(entries).map(({ entry, kind }) => ({ label: LABELS[kind]!, paragraphs: drawingParagraphTexts(parsePart(entry)).map(stripMarkers) }));
  const charts = chartsToFill(entries).flatMap(({ doc }) => drawingParagraphTexts(doc));
  if (charts.length) groups.push({ label: 'Graphiques', paragraphs: charts });
  const images = entries.filter((e) => isImage(e.name)).map((e) => ({ name: e.name.slice('ppt/media/'.length), bytes: e.data.length }));
  return reviewParagraphs(groups, images);
}

function slidesAdapter(v: SlidesVariant): DocumentFormatAdapter {
  const invalid = invalidPackage(v.what);
  const readEntries = (file: string): Entry[] => {
    const entries = readPackage(file, invalid, [CONTENT_TYPES, PRESENTATION]);
    checkMainType(entries, PRESENTATION, v.types, v.what, v.expected, invalid);
    return entries;
  };
  return {
    format: v.format,
    label: v.label,
    extensions: v.extensions,
    outputExtension: v.outputExtension,
    readsBack: v.readsBack,
    declarations: DOCUMENTS_FORMATS.filter((d) => v.declared.includes(d.format)),

    inspect(file) {
      const entries = readEntries(file);
      const acc: PartInspection = { slots: new Map(), malformed: [] };
      for (const { entry } of textParts(entries)) inspectDrawingPart(parsePart(entry, invalid), acc);
      for (const { doc } of chartsToFill(entries, invalid)) inspectDrawingPart(doc, acc);
      const { slots, problems } = summarizeInspection(acc);
      // Toutes les parties XML, type déclaré compris : actions `ppaction://` et contrôles, quel que soit le nom (M2R1-L-4).
      const activeContent = findActiveContent(packageParts(entries, ooxmlXmlParts(entries)), workbooksInside(entries));
      const identifying = identifyingOf(entries, ooxmlMetadataParts(entries));
      const unreadable = unreadableParts(entries, undefined, ooxmlMetadataParts(entries));
      const remarks = packageRemarks(activeContent, identifying, entries.filter((e) => isImage(e.name)).length, unreadable);
      return { slots, problems: problems.map((p) => p.message), notices: remarks.map((r) => r.message), remarks, identifying, activeContent, unreadable, review: reviewOf(entries) };
    },

    review(file) {
      return reviewOf(readEntries(file));
    },

    render(template, model, out) {
      const r = render(readEntries(template), model, v, invalid, true);
      writeEntries(out, withoutDesign(r.entries));
      return r.report;
    },

    read(file) {
      const entries = readEntries(file);
      const parts = textParts(entries).map((p) => ({ ...p, doc: parsePart(p.entry, invalid) }));
      const texts = parts
        .filter((p) => p.kind === 'slides/slide' || p.kind === 'notesSlides/notesSlide')
        .flatMap(({ doc }) => drawingParagraphTexts(doc).map(stripMarkers))
        .filter((t) => t.trim() !== '');
      // Valeurs repérées (FMT-PPTX) ; une variante sans repère (`.pptm`) n'en rend aucune (`readsBack` faux). Une variante
      // relue sans aucun repère, à repère abîmé, ou avec une valeur collée d'une autre présentation, est refusée (`PosError`,
      // relance 1) **à la lecture des valeurs seulement** : le texte (recherche, relecture de contrôle) reste rendu.
      const text = texts.join('\n');
      if (!v.readsBack) return { controls: [] as ReadControl[], text };
      const order = slideOrder(entries);
      return {
        text,
        get controls(): ReadControl[] {
          return readPresentationMarkers(parts.map((p) => ({ doc: p.doc, where: partLabel(p.kind, p.n, p.entry.name, order) })));
        },
      };
    },

    anonymizedCopy(source, out) {
      const entries = readEntries(source);
      return anonymizedCopy(source, out, entries, writeEntries, undefined, ooxmlMetadataParts(entries));
    },

    preview(template, model) {
      const r = render(readEntries(template), model, v, invalid);
      return { paragraphs: r.slides.flatMap((s) => [`Diapositive ${s.n}`, ...s.paragraphs]), report: r.report };
    },
  };
}

export const pptxAdapter = slidesAdapter({
  format: 'pptx',
  label: 'présentations PowerPoint',
  what: 'une présentation PowerPoint (.pptx, .potx, .ppsx)',
  extensions: ['.pptx', '.potx', '.ppsx'],
  outputExtension: '.pptx',
  declared: ['pptx'],
  types: [MAIN, TEMPLATE_MAIN, SLIDESHOW_MAIN],
  expected: 'présentation, modèle ou diaporama PowerPoint sans macros',
  conversions: [[TEMPLATE_MAIN, MAIN], [SLIDESHOW_MAIN, MAIN]],
  readsBack: true,
});

export const pptmAdapter = slidesAdapter({
  format: 'pptm',
  label: 'présentations PowerPoint avec macros',
  what: 'une présentation PowerPoint avec macros (.pptm, .potm)',
  extensions: ['.pptm', '.potm'],
  outputExtension: '.pptm',
  declared: ['pptm'],
  // Type « macroEnabled » exigé (M3-L-5), comme pour les classeurs.
  types: [MACRO_MAIN, MACRO_TEMPLATE_MAIN],
  expected: 'présentation ou modèle PowerPoint avec macros ; une présentation sans macros garde l’extension .pptx, .potx ou .ppsx',
  conversions: [[MACRO_TEMPLATE_MAIN, MACRO_MAIN]],
  // Hors du périmètre de FMT-PPTX (déclaration `.pptx` seulement) : aucun repère, relecture dite indisponible.
  readsBack: false,
});

interface PartRelationship {
  id: string;
  type: string;
  target: string;
}

/**
 * Relations d'une partie (`ppt/slides/slide2.xml` → `ppt/slides/_rels/slide2.xml.rels`) ; internes seulement, sauf `withExternal`.
 * Règle de l'OPC commune aux paquets : reprise par les classeurs (Doc-G, objets « Tableau » d'une feuille), avec leur refus.
 */
export function relationshipsOf(entries: Entry[], part: string, withExternal = false, invalid = defaultInvalid): PartRelationship[] {
  const slash = part.lastIndexOf('/');
  const rels = entryByPartName(entries, `${part.slice(0, slash + 1)}_rels/${part.slice(slash + 1)}.rels`);
  if (!rels) return [];
  return elements(rootElement(parsePart(rels, invalid)), 'Relationship')
    .filter((r) => withExternal || attr(r, 'TargetMode') !== 'External')
    .map((r) => ({ id: attr(r, 'Id') ?? '', type: attr(r, 'Type') ?? '', target: attr(r, 'Target') ?? '' }));
}

/** Nom de partie visé par une relation : absolu (`/ppt/…`) ou relatif au dossier de la partie source (`../notesSlides/…`). */
export function relatedPart(from: string, target: string): string {
  const parts = target.startsWith('/') ? [] : from.split('/').slice(0, -1);
  for (const seg of target.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') parts.pop();
    else parts.push(seg);
  }
  return parts.join('/');
}

/** Rang de présentation (1, 2…) de chaque diapositive, d'après `sldIdLst` ; partie absente de la liste : pas de rang. */
function slideOrder(entries: Entry[]): Map<string, number> {
  const order = new Map<string, number>();
  const presentation = entryByPartName(entries, PRESENTATION);
  if (!presentation) return order;
  const rels = relationshipsOf(entries, PRESENTATION);
  const ids = elements(firstElement(rootElement(parsePart(presentation)), 'p:sldIdLst') ?? el('x'), 'p:sldId');
  ids.forEach((sld, i) => {
    const rel = rels.find((r) => r.id === attr(sld, 'r:id') && /\/slide$/.test(r.type));
    if (rel) order.set(relatedPart(PRESENTATION, rel.target), i + 1);
  });
  return order;
}

/** Où se trouve une valeur, pour un message : « Diapositive 2 » (rang de présentation), « Notes de l'orateur (notesSlide1.xml) »… */
function partLabel(kind: string, n: number, name: string, order: Map<string, number>): string {
  if (kind === 'slides/slide') {
    const rank = order.get(name);
    return rank === undefined ? `Diapositive (partie ${name})` : `Diapositive ${rank}`;
  }
  return `${LABELS[kind]!} (partie ${name.slice(name.lastIndexOf('/') + 1)}, n° ${n})`;
}

/**
 * Diapositives **montrées**, dans l'ordre de présentation (`sldIdLst`) : partie de chaque diapositive, ou `null` quand la
 * relation manque (rang gardé, rien à lire). Une diapositive masquée (`show="0"`) n'est pas exportée dans le PDF par
 * LibreOffice : elle est ignorée, pour que le rang suive les pages du PDF (sinon tout ce qui suit serait décalé d'un rang).
 * Règle unique des notes de l'orateur (`slideNotes`) et des effets non restitués (`slideEffects`, mandat D-288, B-4).
 */
function shownSlides(entries: Entry[]): Array<{ part: string; xml: Entry | undefined } | null> {
  const slideRels = relationshipsOf(entries, PRESENTATION);
  const ids = elements(firstElement(rootElement(parsePart(entryByPartName(entries, PRESENTATION)!)), 'p:sldIdLst') ?? el('x'), 'p:sldId');
  const out: Array<{ part: string; xml: Entry | undefined } | null> = [];
  for (const sld of ids) {
    const slideRel = slideRels.find((r) => r.id === attr(sld, 'r:id') && /\/slide$/.test(r.type));
    if (!slideRel) {
      out.push(null);
      continue;
    }
    const part = relatedPart(PRESENTATION, slideRel.target);
    const xml = entryByPartName(entries, part);
    if (xml && attr(rootElement(parsePart(xml)), 'show') === '0') continue;
    out.push({ part, xml });
  }
  return out;
}

/**
 * Notes de l'orateur de chaque diapositive, **dans l'ordre de présentation** (`sldIdLst`), obtenues en suivant la
 * relation `notesSlide` de chaque diapositive : le numéro d'un fichier de notes n'est pas celui de sa diapositive.
 * Diapositives masquées ignorées (`shownSlides`).
 * `null` : pas de notes (ou notes sans texte). Seul le cadre « corps » des notes compte (ni vignette ni numéro de page).
 * Lecture seule ; ne change pas l'aperçu ni l'extraction de texte. Fichier inexploitable : erreur du lecteur commun.
 */
export function slideNotes(file: string): Array<string | null> {
  const entries = readPackage(file, defaultInvalid, [CONTENT_TYPES, PRESENTATION]);
  const out: Array<string | null> = [];
  for (const shown of shownSlides(entries)) {
    if (!shown) {
      out.push(null);
      continue;
    }
    const notesRel = relationshipsOf(entries, shown.part).find((r) => /\/notesSlide$/.test(r.type));
    const notes = notesRel ? entryByPartName(entries, relatedPart(shown.part, notesRel.target)) : undefined;
    if (!notes) {
      out.push(null);
      continue;
    }
    const lines: string[] = [];
    walk(rootElement(parsePart(notes)), (shape) => {
      if (shape.name !== 'p:sp') return;
      const ph = firstElement(firstElement(firstElement(shape, 'p:nvSpPr') ?? el('x'), 'p:nvPr') ?? el('x'), 'p:ph');
      if (ph && attr(ph, 'type') === 'body') lines.push(...drawingParagraphTexts({ nodes: [shape] }).map(stripMarkers));
      return false;
    });
    const text = lines.join('\n').trim();
    out.push(text === '' ? null : text);
  }
  return out;
}

/** Effets d'une diapositive que la séance ne restitue pas (image fixe, D-42 D6 (a)). */
export type SlideEffectKind = 'transition' | 'animation' | 'video' | 'audio';
export const SLIDE_EFFECT_KINDS: readonly SlideEffectKind[] = ['transition', 'animation', 'video', 'audio'];

/** Éléments d'animation de la ligne de temps d'une diapositive (`p:timing`) ; la lecture d'un média n'en est pas une. */
const ANIMATION_ELEMENTS = new Set(['p:anim', 'p:animEffect', 'p:animMotion', 'p:animRot', 'p:animScale', 'p:animClr', 'p:set']);
const VIDEO_ELEMENTS = new Set(['a:videoFile', 'a:quickTimeFile', 'p:video']);
const AUDIO_ELEMENTS = new Set(['a:audioFile', 'a:wavAudioFile', 'a:audioCd', 'p:audio', 'p:snd']);

/**
 * Mandat D-288, tranche B-4 (L2bis-D10) : effets **non restitués** par la séance, par diapositive montrée (rang = page du
 * PDF dérivé, même ordre que `slideNotes`) — transition (`p:transition`, aussi sous `mc:AlternateContent`), animation
 * (éléments d'animation sous `p:timing`), vidéo et son (fichiers ou relations de média de la diapositive). Seules les
 * diapositives qui en portent sont rendues. Lecture seule : rien n'est joué ni modifié (D-42 D6 (a) : image fixe).
 */
export function slideEffects(file: string): Array<{ slide: number; kinds: SlideEffectKind[] }> {
  const entries = readPackage(file, defaultInvalid, [CONTENT_TYPES, PRESENTATION]);
  const out: Array<{ slide: number; kinds: SlideEffectKind[] }> = [];
  shownSlides(entries).forEach((shown, i) => {
    if (!shown?.xml) return;
    const found = new Set<SlideEffectKind>();
    walk(rootElement(parsePart(shown.xml)), (e) => {
      if (e.name === 'p:transition') found.add('transition');
      if (ANIMATION_ELEMENTS.has(e.name)) found.add('animation');
      if (VIDEO_ELEMENTS.has(e.name)) found.add('video');
      if (AUDIO_ELEMENTS.has(e.name)) found.add('audio');
    });
    // Relations externes comprises : un média lié reste un média, il ne sera pas joué non plus.
    for (const r of relationshipsOf(entries, shown.part, true)) {
      if (/\/video$/.test(r.type)) found.add('video');
      if (/\/audio$/.test(r.type)) found.add('audio');
    }
    if (found.size > 0) out.push({ slide: i + 1, kinds: SLIDE_EFFECT_KINDS.filter((k) => found.has(k)) });
  });
  return out;
}

/* ============================================================ Modification ciblée d'une présentation reçue (D-288, tranche Doc-G) */

/** Présentation sans macros, seule variante modifiée dans Project OS (Doc-G) : un `.pptm`, un modèle ou un diaporama ne l'est pas. */
const NATIVE_WHAT = 'une présentation PowerPoint sans macros (.pptx)';

/** Entrées d'une présentation `.pptx` à modifier : type principal « présentation sans macros » exigé (refus expliqué sinon). */
export function nativePresentationEntries(file: string): Entry[] {
  const invalid = invalidPackage(NATIVE_WHAT);
  const entries = readPackage(file, invalid, [CONTENT_TYPES, PRESENTATION]);
  checkMainType(entries, PRESENTATION, [MAIN], NATIVE_WHAT, 'présentation PowerPoint sans macros', invalid);
  return entries;
}

/**
 * Toutes les diapositives, dans l'ordre de présentation (`sldIdLst`), **masquées comprises** (signalées) ; notes trouvées par la
 * relation `notesSlide` de chaque diapositive (règle de `slideNotes`), jamais par le numéro de fichier. Relation ou partie
 * absente : diapositive ignorée (rien à lire).
 */
function allSlides(entries: Entry[]): { part: string; entry: Entry; hidden: boolean; notes: Entry | undefined }[] {
  const slideRels = relationshipsOf(entries, PRESENTATION);
  const ids = elements(firstElement(rootElement(parsePart(entryByPartName(entries, PRESENTATION)!)), 'p:sldIdLst') ?? el('x'), 'p:sldId');
  const out: { part: string; entry: Entry; hidden: boolean; notes: Entry | undefined }[] = [];
  for (const sld of ids) {
    const rel = slideRels.find((r) => r.id === attr(sld, 'r:id') && /\/slide$/.test(r.type));
    const part = rel ? relatedPart(PRESENTATION, rel.target) : null;
    const entry = part ? entryByPartName(entries, part) : undefined;
    if (!entry) continue;
    const notesRel = relationshipsOf(entries, entry.name).find((r) => /\/notesSlide$/.test(r.type));
    const notes = notesRel ? entryByPartName(entries, relatedPart(entry.name, notesRel.target)) : undefined;
    out.push({ part: entry.name, entry, hidden: ['0', 'false'].includes(attr(rootElement(parsePart(entry)), 'show') ?? ''), notes });
  }
  return out;
}

/**
 * Diapositive lue avec le motif du verrouillage de sa duplication (b3-editeur ; `null` : se duplique). Champ demandé en ajout au
 * contrat `NativeSlide` (`documents.ts`, passage de la coordination) ; d'ici là, porté tel quel par la réponse de `readNative`.
 */
export type EditableSlide = NativeSlide & { copyLock: string | null };

const nativeParagraphs = (part: string, doc: XmlDocument, kind: 'slide' | 'notes'): NativeSlideParagraph[] => readSlideText(doc, kind).map((p) => ({ part, ...p }));

/**
 * Diapositives d'une présentation reçue (texte modifiable ou verrouillé avec motif, notes de l'orateur) et pertes dites avant
 * toute saisie : règles communes (`SLIDE_LOSSES`), puis ce que cette présentation contient et qui est gardé tel quel.
 */
export function readNativeSlides(entries: Entry[]): { slides: EditableSlide[]; losses: string[] } {
  const locks = slideCopyLocks(entries);
  const slides = allSlides(entries).map((s, i): EditableSlide => ({
    number: i + 1,
    part: s.part,
    hidden: s.hidden,
    copyLock: locks.get(s.part) ?? null,
    paragraphs: nativeParagraphs(s.part, parsePart(s.entry), 'slide'),
    notes: s.notes ? nativeParagraphs(s.notes.name, parsePart(s.notes), 'notes') : [],
  }));
  const count = (re: RegExp) => entries.filter((e) => re.test(e.name)).length;
  const charts = count(/^ppt\/charts\/chart[^/]*\.xml$/i);
  const diagrams = count(/^ppt\/diagrams\/data[^/]*\.xml$/i);
  const media = count(/^ppt\/media\//i);
  const hidden = slides.filter((s) => s.hidden).length;
  const locked = slides.flatMap((s) => [...s.paragraphs, ...s.notes]).filter((p) => p.locked !== null).length;
  const kept = [charts ? plural(charts, 'graphique', 'graphiques') : '', diagrams ? plural(diagrams, 'SmartArt', 'SmartArt') : '', media ? plural(media, 'image ou média', 'images ou médias') : ''].filter(Boolean);
  const losses = [...SLIDE_LOSSES];
  if (kept.length) losses.push(`Gardés tels quels, non modifiables ici : ${kept.join(', ')}.`);
  if (hidden) losses.push(`${plural(hidden, 'diapositive masquée', 'diapositives masquées')} : ${hidden > 1 ? 'comprises et signalées' : 'comprise et signalée'}.`);
  const uncopyable = slides.filter((s) => s.copyLock !== null).length;
  if (uncopyable) losses.push(`${plural(uncopyable, 'diapositive ne se duplique pas', 'diapositives ne se dupliquent pas')} ici (motif sur chacune) ; ${uncopyable > 1 ? 'elles se déplacent et se retirent' : 'elle se déplace et se retire'} comme les autres.`);
  if (locked) losses.push(`${plural(locked, 'paragraphe verrouillé', 'paragraphes verrouillés')} (mise en forme différente selon les passages, champ, fusion…) : ${locked > 1 ? 'montrés et gardés' : 'montré et gardé'} tel${locked > 1 ? 's' : ''} quel${locked > 1 ? 's' : ''}.`);
  return { slides, losses };
}

/**
 * Applique les paragraphes réécrits à une présentation reçue : seules les parties touchées (diapositive ou notes) sont
 * réécrites, les autres entrées sont rendues telles quelles (masques, dispositions, thème, graphiques et leur classeur, SmartArt,
 * médias, `presentation.xml`). Partie hors des diapositives et de leurs notes, paragraphe inconnu, verrouillé ou visé deux fois,
 * demande vide : `VALIDATION`, rien n'est écrit.
 */
export function editNativeSlides(entries: Entry[], edits: readonly { part: string; paragraph: number; text: string }[], order?: readonly string[]): Entry[] {
  const refuse = (why: string) => new PosError('VALIDATION', `${why} : rien n’a été enregistré.`);
  if (edits.length === 0 && order === undefined) throw new PosError('VALIDATION', 'Aucune modification à enregistrer.');
  // b3-editeur : l'ordre est contrôlé avant toute écriture (refus motivé, rien d'écrit) ; il s'applique après les textes, pour
  // qu'une copie emporte le texte corrigé de son original.
  const plan = order === undefined ? null : orderPlan(entries, order);
  if (plan) {
    const gone = new Set(allSlides(entries).filter((s) => plan.removed.includes(s.part)).flatMap((s) => [s.part, ...(s.notes ? [s.notes.name] : [])]));
    const removedEdit = edits.find((e) => gone.has(e.part));
    if (removedEdit) throw refuse(`Un paragraphe modifié (partie ${removedEdit.part}) appartient à une diapositive retirée`);
  }
  const kinds = new Map<string, 'slide' | 'notes'>();
  const labels = new Map<string, string>();
  allSlides(entries).forEach((s, i) => {
    kinds.set(s.part, 'slide');
    labels.set(s.part, `Diapositive ${i + 1}`);
    if (s.notes) {
      kinds.set(s.notes.name, 'notes');
      labels.set(s.notes.name, `Notes de la diapositive ${i + 1}`);
    }
  });
  const byPart = new Map<string, { paragraph: number; text: string }[]>();
  for (const e of edits) {
    if (!kinds.has(e.part)) throw refuse(`La partie ${e.part} n’est ni une diapositive ni des notes de cette présentation`);
    byPart.set(e.part, [...(byPart.get(e.part) ?? []), { paragraph: e.paragraph, text: e.text }]);
  }
  const rewritten = new Map<string, Buffer>();
  for (const [part, list] of byPart) {
    const entry = entries.find((x) => x.name === part)!;
    const doc = parsePart(entry);
    try {
      if (rewriteSlideText(doc, kinds.get(part)!, list) > 0) rewritten.set(part, encodeLike(entry, serializeXml(doc)));
    } catch (err) {
      if (err instanceof SlideTextError) throw refuse(`${labels.get(part)!} : ${err.message}`);
      throw err;
    }
  }
  const texted = entries.map((e) => (rewritten.has(e.name) ? { name: e.name, data: rewritten.get(e.name)! } : e));
  if (rewritten.size === 0 && (!plan || plan.unchanged)) throw new PosError('VALIDATION', 'Aucune modification à enregistrer : les textes et l’ordre envoyés sont ceux de la version de départ.');
  return plan && !plan.unchanged ? restructureSlides(texted, plan) : texted;
}

/* ============================================================ Ordre des diapositives : réordonner, dupliquer, retirer (b3-editeur) */

const REL_SLIDE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide';
const SLIDE_TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.slide+xml';
const NOTES_TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml';

/** Partie `_rels` d'une partie (`''` : racine du paquet). */
const relsNameOf = (part: string) => (part === '' ? '_rels/.rels' : `${part.slice(0, part.lastIndexOf('/') + 1)}_rels/${part.slice(part.lastIndexOf('/') + 1)}.rels`);

/** Chemin relatif d'une partie vue depuis le dossier d'une autre (`ppt/slides/slide1.xml` → `../notesSlides/notesSlide3.xml`). */
function relativeTarget(from: string, to: string): string {
  const a = from.split('/').slice(0, -1);
  const b = to.split('/');
  let i = 0;
  while (i < a.length && i < b.length - 1 && a[i] === b[i]) i++;
  return [...a.slice(i).map(() => '..'), ...b.slice(i)].join('/');
}

function setAttr(e: XmlElement, name: string, value: string): void {
  const raw = escapeXml(value);
  const a = e.attrs.find((x) => x.name === name);
  if (a) a.raw = raw;
  else e.attrs.push({ name, raw });
}

/** Motif du verrouillage de la duplication de chaque diapositive (relations internes et externes, règle `slideCopyLock`). */
export function slideCopyLocks(entries: Entry[]): Map<string, string | null> {
  return new Map(
    allSlides(entries).map((s) => {
      const rels = entryByPartName(entries, relsNameOf(s.part));
      const list = rels ? elements(rootElement(parsePart(rels)), 'Relationship').map((r) => ({ type: attr(r, 'Type') ?? '', external: attr(r, 'TargetMode') === 'External' })) : [];
      return [s.part, slideCopyLock(list)];
    }),
  );
}

function orderPlan(entries: Entry[], order: readonly string[]): SlideOrderPlan {
  const locks = slideCopyLocks(entries);
  const current = allSlides(entries).map((s, i) => ({ part: s.part, label: `diapositive ${i + 1}`, copyLock: locks.get(s.part) ?? null }));
  try {
    return planSlideOrder(current, order);
  } catch (err) {
    if (err instanceof SlideOrderError) throw new PosError('VALIDATION', `Ordre des diapositives refusé : ${err.message}. Rien n’a été enregistré.`);
    throw err;
  }
}

/**
 * Diapositive recopiée à l'octet, sauf son identifiant de création PowerPoint (`p14:creationId`, s'il existe), tiré de nouveau : deux
 * diapositives ne portent pas le même.
 */
function freshCreationId(e: Entry): Buffer {
  const d = decodeXmlPart(e.data);
  if ('error' in d || !/<p14:creationId\b/.test(d.text)) return e.data;
  // Remplacement dans le texte (et non par réécriture du XML analysé) : tout le reste de la diapositive reste à l'octet.
  const text = d.text.replace(/(<p14:creationId\b[^>]*?\bval=")\d*(")/g, (_m, a: string, b: string) => `${a}${Number.parseInt(sha256(newId()).slice(0, 8), 16) || 1}${b}`);
  return encodeXmlPart(text, d.encoding, d.bom);
}

/** Parties atteintes depuis la racine du paquet par les relations internes (règle de l'OPC). */
function reachableParts(entries: Entry[]): Set<string> {
  const seen = new Set<string>();
  const todo = [''];
  while (todo.length > 0) {
    const part = todo.pop()!;
    const rels = entryByPartName(entries, relsNameOf(part));
    if (!rels) continue;
    for (const r of elements(rootElement(parsePart(rels)), 'Relationship')) {
      if (attr(r, 'TargetMode') === 'External') continue;
      const target = entryByPartName(entries, relatedPart(part, attr(r, 'Target') ?? ''));
      if (target && !seen.has(target.name)) {
        seen.add(target.name);
        todo.push(target.name);
      }
    }
  }
  return seen;
}

/**
 * Applique un ordre contrôlé (`planSlideOrder`) au paquet. Toutes les relations suivent :
 * - `presentation.xml` : `sldIdLst` dans l'ordre final ; une copie reçoit un identifiant neuf (plus grand que tous) et une relation
 *   neuve ; un diaporama personnalisé (`custShowLst`) perd les diapositives retirées ; les sections (`p14:sectionLst`) perdent les
 *   diapositives retirées et reçoivent chaque copie après son original — un ordre qui couperait une section est refusé ;
 * - une copie est la diapositive à l'octet et ses relations (disposition, images partagées) ; ses notes de l'orateur sont recopiées
 *   et renvoient à la copie ; `[Content_Types].xml` déclare les parties neuves ;
 * - une partie qui n'est plus atteinte depuis la racine (diapositive retirée, ses notes, une image qu'elle seule portait) est retirée
 *   avec ses relations et sa déclaration ; une partie déjà orpheline dans la version de départ est gardée telle quelle ;
 * - une diapositive retirée encore visée par un lien d'une diapositive gardée est refusée (le lien deviendrait cassé).
 * Toute autre partie est rendue à l'octet.
 */
function restructureSlides(entries: Entry[], plan: SlideOrderPlan): Entry[] {
  const refuse = (why: string) => new PosError('VALIDATION', `Ordre des diapositives refusé : ${why}. Rien n’a été enregistré.`);
  const slides = allSlides(entries);
  const rank = new Map(slides.map((s, i) => [s.part, i + 1]));
  const gone = new Set(plan.removed);
  // Lien d'une diapositive gardée vers une diapositive retirée : refus.
  for (const s of slides) {
    if (gone.has(s.part)) continue;
    for (const r of relationshipsOf(entries, s.part)) {
      const to = relatedPart(s.part, r.target);
      if (/\/slide$/.test(r.type) && gone.has(to)) throw refuse(`la diapositive ${rank.get(to)} est la cible d’un lien de la diapositive ${rank.get(s.part)}`);
    }
  }
  const out = new Map(entries.map((e) => [e.name, e]));
  const lower = new Set(entries.map((e) => e.name.toLowerCase()));
  // Nom neuf : ni la partie ni une partie `_rels` (même orpheline) de ce nom n'existent.
  const fresh = (prefix: string) => {
    let n = 1;
    while (lower.has(`${prefix}${n}.xml`.toLowerCase()) || lower.has(relsNameOf(`${prefix}${n}.xml`).toLowerCase())) n++;
    lower.add(`${prefix}${n}.xml`.toLowerCase());
    return `${prefix}${n}.xml`;
  };
  const types = parsePart(out.get(CONTENT_TYPES)!);
  const typesRoot = rootElement(types);
  const overrideOf = (part: string) => elements(typesRoot, 'Override').find((o) => (attr(o, 'PartName') ?? '').toLowerCase() === `/${part}`.toLowerCase());
  const declare = (part: string, like: string, fallback: string) => typesRoot.children.push(el('Override', { PartName: `/${part}`, ContentType: (overrideOf(like) && attr(overrideOf(like)!, 'ContentType')) || fallback }));

  const presEntry = entryByPartName(entries, PRESENTATION)!;
  const pres = parsePart(presEntry);
  const presRoot = rootElement(pres);
  const sldIdLst = firstElement(presRoot, 'p:sldIdLst')!;
  const presRelsEntry = entryByPartName(entries, relsNameOf(PRESENTATION))!;
  const presRels = parsePart(presRelsEntry);
  const presRelsRoot = rootElement(presRels);
  const relIds = new Set(elements(presRelsRoot, 'Relationship').map((r) => attr(r, 'Id') ?? ''));
  const freshRelId = () => {
    let n = 1;
    while (relIds.has(`rId${n}`)) n++;
    relIds.add(`rId${n}`);
    return `rId${n}`;
  };
  // Élément `p:sldId` de chaque diapositive (relation de présentation → partie).
  const idElement = new Map<string, XmlElement>();
  for (const sld of elements(sldIdLst, 'p:sldId')) {
    const rel = elements(presRelsRoot, 'Relationship').find((r) => attr(r, 'Id') === attr(sld, 'r:id') && /\/slide$/.test(attr(r, 'Type') ?? ''));
    const part = rel ? entryByPartName(entries, relatedPart(PRESENTATION, attr(rel, 'Target') ?? ''))?.name : undefined;
    if (part) idElement.set(part, sld);
  }
  let nextId = Math.max(255, ...elements(sldIdLst, 'p:sldId').map((s) => Number(attr(s, 'id') ?? 0))) + 1;
  if (nextId + plan.order.length >= 2147483648) throw refuse('identifiants de diapositive épuisés');

  // Copies : diapositive à l'octet, relations recopiées (notes recopiées et renvoyées vers la copie).
  const finalIds: XmlElement[] = [];
  const copyOf = new Map<string, string[]>(); // identifiant d'origine → identifiants des copies, dans l'ordre
  for (const o of plan.order) {
    const original = idElement.get(o.part)!;
    if (o.copy === 0) {
      finalIds.push(original);
      continue;
    }
    // La copie est rangée dans le dossier de son original : ses relations recopiées (cibles relatives) restent justes.
    const src = slides.find((s) => s.part === o.part)!;
    const slideName = fresh(`${o.part.slice(0, o.part.lastIndexOf('/') + 1)}slide`);
    out.set(slideName, { name: slideName, data: freshCreationId(src.entry) });
    declare(slideName, o.part, SLIDE_TYPE);
    const srcRels = entryByPartName(entries, relsNameOf(o.part));
    if (srcRels) {
      const rels = parsePart(srcRels);
      const relsRoot = rootElement(rels);
      for (const r of elements(relsRoot, 'Relationship')) {
        if (!/\/notesSlide$/.test(attr(r, 'Type') ?? '')) continue;
        // Relation de notes sans partie : la copie ne la garde pas (elle viserait les notes d'une autre diapositive).
        if (!src.notes) {
          relsRoot.children = relsRoot.children.filter((c) => c !== r);
          continue;
        }
        const notesName = fresh(`${src.notes.name.slice(0, src.notes.name.lastIndexOf('/') + 1)}notesSlide`);
        out.set(notesName, { name: notesName, data: src.notes.data });
        declare(notesName, src.notes.name, NOTES_TYPE);
        const notesRelsEntry = entryByPartName(entries, relsNameOf(src.notes.name));
        if (notesRelsEntry) {
          const nr = parsePart(notesRelsEntry);
          for (const back of elements(rootElement(nr), 'Relationship')) if (/\/slide$/.test(attr(back, 'Type') ?? '')) setAttr(back, 'Target', relativeTarget(notesName, slideName));
          out.set(relsNameOf(notesName), { name: relsNameOf(notesName), data: encodeLike(notesRelsEntry, serializeXml(nr)) });
        }
        setAttr(r, 'Target', relativeTarget(o.part, notesName));
      }
      out.set(relsNameOf(slideName), { name: relsNameOf(slideName), data: encodeLike(srcRels, serializeXml(rels)) });
    }
    const relId = freshRelId();
    presRelsRoot.children.push(el('Relationship', { Id: relId, Type: REL_SLIDE, Target: relativeTarget(PRESENTATION, slideName) }));
    const id = String(nextId++);
    finalIds.push(el('p:sldId', { id, 'r:id': relId }));
    const originalId = attr(original, 'id') ?? '';
    copyOf.set(originalId, [...(copyOf.get(originalId) ?? []), id]);
  }

  // Retraits : relation de présentation et entrées des diaporamas personnalisés.
  const removedRelIds = new Set(plan.removed.map((p) => attr(idElement.get(p)!, 'r:id') ?? ''));
  const removedIds = new Set(plan.removed.map((p) => attr(idElement.get(p)!, 'id') ?? ''));
  presRelsRoot.children = presRelsRoot.children.filter((c) => !(c.type === 'element' && c.name === 'Relationship' && removedRelIds.has(attr(c, 'Id') ?? '')));
  walk(presRoot, (e) => {
    if (e.name === 'p:sldLst') e.children = e.children.filter((c) => !(c.type === 'element' && c.name === 'p:sld' && removedRelIds.has(attr(c, 'r:id') ?? '')));
  });
  // Ordre final (les autres enfants éventuels de `sldIdLst` restent après).
  sldIdLst.children = [...finalIds, ...sldIdLst.children.filter((c) => !(c.type === 'element' && c.name === 'p:sldId'))];

  // Sections : retraits, copies après leur original, puis contrôle de l'ordre (une section reste d'un seul tenant).
  const finalOrder = finalIds.map((e) => attr(e, 'id') ?? '');
  const sections: { name: string; list: XmlElement }[] = [];
  walk(presRoot, (e) => {
    if (e.name === 'p14:section') {
      const list = firstElement(e, 'p14:sldIdLst');
      if (list) sections.push({ name: attr(e, 'name') ?? '', list });
      return false;
    }
  });
  if (sections.length > 0) {
    const position = new Map(finalOrder.map((id, i) => [id, i]));
    for (const { list } of sections) {
      const ids = elements(list, 'p14:sldId')
        .map((x) => attr(x, 'id') ?? '')
        .filter((id) => !removedIds.has(id))
        .flatMap((id) => [id, ...(copyOf.get(id) ?? [])])
        .sort((a, b) => (position.get(a) ?? 0) - (position.get(b) ?? 0));
      list.children = ids.map((id) => el('p14:sldId', { id }));
    }
    const flat = sections.flatMap((s) => elements(s.list, 'p14:sldId').map((x) => attr(x, 'id') ?? ''));
    if (flat.join(',') !== finalOrder.filter((id) => flat.includes(id)).join(',')) {
      throw refuse('la présentation est rangée en sections ; une diapositive se déplace à l’intérieur de sa section');
    }
  }

  out.set(presEntry.name, { name: presEntry.name, data: encodeLike(presEntry, serializeXml(pres)) });
  out.set(presRelsEntry.name, { name: presRelsEntry.name, data: encodeLike(presRelsEntry, serializeXml(presRels)) });

  // Parties qui ne sont plus atteintes (atteintes dans la version de départ) : retirées avec leurs relations et leur déclaration.
  const before = reachableParts(entries);
  let list = [...out.values()];
  const after = reachableParts(list);
  const dropped = new Set([...before].filter((p) => !after.has(p)));
  const droppedRels = new Set([...dropped].map(relsNameOf));
  const droppedLower = new Set([...dropped].map((p) => p.toLowerCase()));
  typesRoot.children = typesRoot.children.filter((c) => !(c.type === 'element' && c.name === 'Override' && droppedLower.has((attr(c, 'PartName') ?? '').replace(/^\//, '').toLowerCase())));
  list = list.filter((e) => !dropped.has(e.name) && !droppedRels.has(e.name));
  // Paquet produit borné comme un paquet lu (une copie répétée d'une grosse diapositive ne passe pas).
  if (list.reduce((n, e) => n + e.data.length, 0) > PACKAGE_EXPANDED_MAX_BYTES) throw refuse('la présentation obtenue dépasserait la taille admise');
  const typesEntry = entryByPartName(entries, CONTENT_TYPES)!;
  return list.map((e) => (e.name === CONTENT_TYPES ? { name: e.name, data: encodeLike(typesEntry, serializeXml(types)) } : e));
}

import { PosError } from '../../../core/contracts/errors';
import { newId } from '../../../core/domain/ids';
import { sha256 } from '../../util/hash';
import type { NativeSlide, NativeSlideParagraph } from '../../../core/contracts/api/documents';
import { plural } from '../../../core/domain/text';
import { pagedSlide } from '../../../core/presentations/table-pages';
import { readSlideText, rewriteSlideText, SLIDE_LOSSES, SlideTextError } from '../../../core/presentations/slide-text';
import { attr, el, elements, escapeXml, firstElement, rootElement, walk, type XmlElement } from '../../../core/documents/xml';
import { planSlideOrder, slideCopyLock, SlideOrderError, type SlideOrderPlan } from '../../../core/presentations/slide-order';
