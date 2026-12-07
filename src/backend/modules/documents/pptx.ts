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
import { randomBytes } from 'node:crypto';
import type { ContentReview } from '../../../core/contracts/api/documents';
import { findActiveContent } from '../../../core/documents/active-content';
import { reviewParagraphs } from '../../../core/documents/content-review';
import { summarizeInspection, type PartInspection, type RenderModel, type RenderReport } from '../../../core/documents/wordml';
import { serializeXml, type XmlDocument } from '../../../core/documents/xml';
import { DOCUMENTS_FORMATS } from '../../../core/formats/documents';
import { DrawingRenderer, drawingParagraphTexts, inspectDrawingPart } from '../../../core/presentations/drawingml';
import { readPresentationMarkers, stripMarkers, stripPartMarkers } from '../../../core/documents/pptx-divergence';
import type { ReadControl } from '../../../core/documents/wordml';
import type { DocumentFormatAdapter } from './adapters';
import { anonymizedCopy, checkMainType, entryByPartName, ooxmlMetadataParts, encodeLike, identifyingOf, invalidPackage, ooxmlXmlParts, packageParts, packageRemarks, parsePart as parseEntry, readEntries as readPackage, replaceInPart, unreadableParts, writeEntries as writePackage, type Entry } from './package';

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

function render(entries: Entry[], model: RenderModel, v: SlidesVariant, invalid: ReturnType<typeof invalidPackage>, mark = false): { entries: Entry[]; report: RenderReport; slides: { n: number; paragraphs: string[] }[] } {
  const renderer = new DrawingRenderer(model);
  // Repères seulement dans la présentation produite d'une variante relue, jamais dans l'aperçu (FMT-PPTX).
  // Sceau de cette génération (I2) : une valeur repérée collée depuis une autre présentation porte un autre sceau.
  renderer.markers = mark && v.readsBack ? randomBytes(6).toString('hex') : null;
  const slides: { n: number; paragraphs: string[] }[] = [];
  const rendered = new Map<string, Buffer>();
  for (const { entry, kind, n } of textParts(entries)) {
    const doc = parsePart(entry, invalid);
    // Un modèle qui serait une présentation produite garde des repères anciens : retirés, jamais relus comme des valeurs.
    stripPartMarkers(doc);
    renderer.renderPart(doc);
    rendered.set(entry.name, encodeLike(entry, serializeXml(doc)));
    if (kind === 'slides/slide') slides.push({ n, paragraphs: drawingParagraphTexts(doc).map(stripMarkers) });
  }
  const out = entries.map((e) => {
    const data = rendered.get(e.name);
    if (data) return { name: e.name, data };
    // Un modèle ou un diaporama produit une présentation de la même variante (.potx, .ppsx → .pptx ; .potm → .pptm).
    if (e.name === CONTENT_TYPES) return v.conversions.reduce((x, [from, to]) => replaceInPart(x, from, to), e);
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
  const groups = textParts(entries).map(({ entry, kind }) => ({ label: LABELS[kind]!, paragraphs: drawingParagraphTexts(parsePart(entry)).map(stripMarkers) }));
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
      const r = render(readEntries(template), model, v, invalid, true);
      writeEntries(out, r.entries);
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

const nativeParagraphs = (part: string, doc: XmlDocument, kind: 'slide' | 'notes'): NativeSlideParagraph[] => readSlideText(doc, kind).map((p) => ({ part, ...p }));

/**
 * Diapositives d'une présentation reçue (texte modifiable ou verrouillé avec motif, notes de l'orateur) et pertes dites avant
 * toute saisie : règles communes (`SLIDE_LOSSES`), puis ce que cette présentation contient et qui est gardé tel quel.
 */
export function readNativeSlides(entries: Entry[]): { slides: NativeSlide[]; losses: string[] } {
  const slides = allSlides(entries).map((s, i): NativeSlide => ({
    number: i + 1,
    part: s.part,
    hidden: s.hidden,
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
  if (locked) losses.push(`${plural(locked, 'paragraphe verrouillé', 'paragraphes verrouillés')} (mise en forme différente selon les passages, champ, fusion…) : ${locked > 1 ? 'montrés et gardés' : 'montré et gardé'} tel${locked > 1 ? 's' : ''} quel${locked > 1 ? 's' : ''}.`);
  return { slides, losses };
}

/**
 * Applique les paragraphes réécrits à une présentation reçue : seules les parties touchées (diapositive ou notes) sont
 * réécrites, les autres entrées sont rendues telles quelles (masques, dispositions, thème, graphiques et leur classeur, SmartArt,
 * médias, `presentation.xml`). Partie hors des diapositives et de leurs notes, paragraphe inconnu, verrouillé ou visé deux fois,
 * demande vide : `VALIDATION`, rien n'est écrit.
 */
export function editNativeSlides(entries: Entry[], edits: readonly { part: string; paragraph: number; text: string }[]): Entry[] {
  const refuse = (why: string) => new PosError('VALIDATION', `${why} : rien n’a été enregistré.`);
  if (edits.length === 0) throw new PosError('VALIDATION', 'Aucune modification à enregistrer.');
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
  if (rewritten.size === 0) throw new PosError('VALIDATION', 'Aucune modification à enregistrer : les textes envoyés sont ceux de la version de départ.');
  return entries.map((e) => (rewritten.has(e.name) ? { name: e.name, data: rewritten.get(e.name)! } : e));
}

import { PosError } from '../../../core/contracts/errors';
import type { NativeSlide, NativeSlideParagraph } from '../../../core/contracts/api/documents';
import { plural } from '../../../core/domain/text';
import { readSlideText, rewriteSlideText, SLIDE_LOSSES, SlideTextError } from '../../../core/presentations/slide-text';
import { attr, el, elements, firstElement, rootElement, walk } from '../../../core/documents/xml';
