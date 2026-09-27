/**
 * Adaptateur de format DOCX (hypothèse réversible : d'autres formats — ODT, Markdown — pourront implémenter
 * `DocumentFormatAdapter`). Lecture et écriture par l'utilitaire ZIP partagé (`util/zip.ts`) et le traitement
 * XML maîtrisé du noyau (`core/documents`). Aucune dépendance externe, aucun réseau.
 */
import { copyFileSync, existsSync, renameSync, statSync, unlinkSync } from 'node:fs';
import type { ContentReview, TemplateFormat, TemplateRemark, TemplateSlot } from '../../../core/contracts/api/documents';
import { PosError } from '../../../core/contracts/errors';
import { extractText, inspectPart, paragraphTexts, readControls, Renderer, summarizeInspection, type PartInspection, type ReadControl, type RenderModel, type RenderReport } from '../../../core/documents/wordml';
import { parseXml, serializeXml, XmlError, type XmlDocument } from '../../../core/documents/xml';
import { anonymizePart, findIdentifyingMetadata, libraryDocumentXml, type LibraryTemplate } from '../../../core/documents/library';
import { findActiveContent } from '../../../core/documents/active-content';
import { reviewContent } from '../../../core/documents/content-review';
import { minimalPackageParts } from '../../../core/documents/wordml-build';
import { ZipReader, ZipWriter } from '../../util/zip';

export interface Inspection {
  slots: TemplateSlot[];
  problems: string[];
  /** Informations non bloquantes : contenu actif, métadonnées identifiantes, images (textes de `remarks`). */
  notices: string[];
  /** Les mêmes, avec un code stable. */
  remarks: TemplateRemark[];
  /** Métadonnées identifiantes présentes (« Auteur : … »), retirées d'une copie à la demande. */
  identifying: string[];
  /**
   * Contenu actif (macros, objets incorporés ou ActiveX, ressources externes chargées à l'ouverture ; écart EC-31) :
   * jamais exécuté par l'application ; son import exige une confirmation explicite.
   */
  activeContent: string[];
  /** Aide à la relecture du contenu visible (EC-33) : texte hors emplacements, images. */
  review: ContentReview;
}

export interface DocumentFormatAdapter {
  format: TemplateFormat;
  /** Extensions acceptées (minuscules, avec le point). */
  extensions: string[];
  /** Extension des documents produits. */
  outputExtension: string;
  inspect(file: string): Inspection;
  render(template: string, model: RenderModel, out: string): RenderReport;
  /** Contrôles balisés relus et texte intégral (recherche). */
  read(file: string): { controls: ReadControl[]; text: string };
  /** Texte de chaque paragraphe du rendu (aperçu). */
  preview(template: string, model: RenderModel): { paragraphs: string[]; report: RenderReport };
  /** Copie `source` vers `out` en retirant les métadonnées identifiantes ; retourne ce qui a été retiré. */
  anonymizedCopy(source: string, out: string): string[];
  /** Aide à la relecture du contenu visible d'un modèle (EC-33) ; lecture seule. */
  review(file: string): ContentReview;
}

/** Taille maximale d'un modèle ou d'un document traité. */
export const MAX_DOCUMENT_BYTES = 50 * 1024 * 1024;

const CONTENT_TYPES = '[Content_Types].xml';
const MAIN_PART = 'word/document.xml';
const TEXT_PART_RE = /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/;
const TEMPLATE_MAIN = 'application/vnd.openxmlformats-officedocument.wordprocessingml.template.main+xml';
const DOCUMENT_MAIN = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';

const invalid = (detail: string, fileName?: string) =>
  new PosError('VALIDATION', `Ce fichier n’est pas un document Word (.docx) exploitable${fileName ? ` : ${fileName}` : ''}.`, { detail });

interface Entry {
  name: string;
  data: Buffer;
}

function readEntries(file: string): Entry[] {
  let size: number;
  try {
    const st = statSync(file);
    if (!st.isFile()) throw new PosError('VALIDATION', 'Le chemin indiqué n’est pas un fichier.', { path: file });
    size = st.size;
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw new PosError('NOT_FOUND', 'Fichier introuvable ou illisible.', { path: file });
  }
  if (size > MAX_DOCUMENT_BYTES) throw new PosError('VALIDATION', `Le fichier dépasse la taille maximale de ${MAX_DOCUMENT_BYTES / 1024 / 1024} Mo.`);
  let zip: ZipReader;
  try {
    zip = ZipReader.open(file);
  } catch (e) {
    if (PosError.is(e) && e.code === 'NOT_FOUND') throw new PosError('NOT_FOUND', 'Fichier introuvable ou illisible.', { path: file });
    throw invalid(e instanceof Error ? e.message : String(e));
  }
  try {
    let total = 0;
    const entries: Entry[] = [];
    for (const entry of zip.entries) {
      total += entry.size;
      if (total > 4 * MAX_DOCUMENT_BYTES) throw invalid('contenu décompressé trop volumineux');
      entries.push({ name: entry.name, data: zip.read(entry) });
    }
    if (!entries.some((e) => e.name === CONTENT_TYPES) || !entries.some((e) => e.name === MAIN_PART)) {
      throw invalid('parties [Content_Types].xml ou word/document.xml absentes');
    }
    return entries;
  } catch (e) {
    if (PosError.is(e) && e.code === 'VALIDATION') throw e;
    throw invalid(e instanceof Error ? e.message : String(e));
  } finally {
    zip.close();
  }
}

function parsePart(e: Entry): XmlDocument {
  try {
    return parseXml(e.data.toString('utf8'));
  } catch (err) {
    throw invalid(`${e.name} : ${err instanceof XmlError ? err.message : String(err)}`);
  }
}

function textParts(entries: Entry[]): Entry[] {
  // Le corps d'abord, puis en-têtes et pieds de page dans l'ordre des noms.
  return entries.filter((e) => TEXT_PART_RE.test(e.name)).sort((a, b) => (a.name === MAIN_PART ? -1 : b.name === MAIN_PART ? 1 : a.name.localeCompare(b.name)));
}

function writeEntries(out: string, entries: Entry[]): void {
  const temp = `${out}.part`;
  if (existsSync(temp)) unlinkSync(temp);
  const w = new ZipWriter(temp);
  try {
    // [Content_Types].xml en premier, comme le font les suites bureautiques.
    const ordered = [...entries.filter((e) => e.name === CONTENT_TYPES), ...entries.filter((e) => e.name !== CONTENT_TYPES)];
    for (const e of ordered) w.add(e.name, e.data);
    w.finish();
    renameSync(temp, out);
  } catch (e) {
    w.close();
    if (existsSync(temp)) unlinkSync(temp);
    throw e;
  }
}

function renderEntries(template: string, model: RenderModel): { entries: Entry[]; report: RenderReport; docs: Map<string, XmlDocument> } {
  const entries = readEntries(template);
  const renderer = new Renderer(model);
  const docs = new Map<string, XmlDocument>();
  const out = entries.map((e) => {
    if (TEXT_PART_RE.test(e.name)) {
      const doc = parsePart(e);
      renderer.renderPart(doc);
      docs.set(e.name, doc);
      return { name: e.name, data: Buffer.from(serializeXml(doc), 'utf8') };
    }
    if (e.name === CONTENT_TYPES) {
      // Un modèle Word (.dotx) produit un document (.docx).
      const text = e.data.toString('utf8');
      return text.includes(TEMPLATE_MAIN) ? { name: e.name, data: Buffer.from(text.split(TEMPLATE_MAIN).join(DOCUMENT_MAIN), 'utf8') } : e;
    }
    return e;
  });
  return { entries: out, report: renderer.report, docs };
}

export const docxAdapter: DocumentFormatAdapter = {
  format: 'docx',
  extensions: ['.docx', '.dotx'],
  outputExtension: '.docx',

  inspect(file) {
    const acc: PartInspection = { slots: new Map(), malformed: [] };
    const entries = readEntries(file);
    for (const e of textParts(entries)) inspectPart(parsePart(e), acc);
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
    for (const e of textParts(readEntries(file))) {
      const doc = parsePart(e);
      controls.push(...readControls(doc));
      const t = extractText(doc);
      if (t) texts.push(t);
    }
    return { controls, text: texts.join('\n') };
  },

  anonymizedCopy(source, out) {
    const removed: string[] = [];
    const entries = readEntries(source).map((e) => {
      if (!/\.xml$/.test(e.name)) return e;
      const text = e.data.toString('utf8');
      const found = findIdentifyingMetadata(e.name, text);
      if (found.length === 0) return e;
      const cleaned = anonymizePart(e.name, text);
      if (cleaned === null) return e;
      removed.push(...found.map((f) => `${f.label} : ${f.value}`));
      return { name: e.name, data: Buffer.from(cleaned, 'utf8') };
    });
    // Rien à retirer : copie à l'identique (mêmes octets, mêmes dates des parties), jamais une archive réécrite.
    if (removed.length === 0) copyFileSync(source, out);
    else writeEntries(out, entries);
    return [...new Set(removed)];
  },

  preview(template, model) {
    const { report, docs } = renderEntries(template, model);
    const main = docs.get(MAIN_PART);
    return { paragraphs: main ? paragraphTexts(main) : [], report };
  },
};

/** Contenu actif du paquet : le texte des seules parties de relations et de types est lu. */
function activeContentOf(entries: Entry[]): string[] {
  return findActiveContent(entries.map((e) => ({ name: e.name, text: /\.rels$|^\[Content_Types\]\.xml$/i.test(e.name) ? e.data.toString('utf8') : undefined })));
}

function identifyingOf(entries: Entry[]): string[] {
  const found = entries.filter((e) => /\.xml$/.test(e.name)).flatMap((e) => findIdentifyingMetadata(e.name, e.data.toString('utf8')));
  return [...new Set(found.map((f) => `${f.label} : ${f.value}`))];
}

/** Aide à la relecture (EC-33) : texte visible des parties de texte (analysées à part), images du paquet. */
function reviewOf(entries: Entry[]): ContentReview {
  const comments = entries.filter((e) => e.name === 'word/comments.xml');
  const parts = [...textParts(entries), ...comments].map((e) => ({ name: e.name, doc: parsePart(e) }));
  const images = entries.filter((e) => /^word\/media\//.test(e.name)).map((e) => ({ name: e.name.slice('word/media/'.length), bytes: e.data.length }));
  return reviewContent(parts, images);
}

/** Informations non bloquantes sur un paquet : métadonnées identifiantes, images (logo possible). */
function remarksOf(entries: Entry[], identifying: string[]): TemplateRemark[] {
  const remarks: TemplateRemark[] = [];
  if (identifying.length) {
    remarks.push({
      code: 'identifying_metadata',
      message: `Métadonnées identifiantes présentes (${identifying.join(' ; ')}) : faites une copie qui les retire si le modèle doit rester sans appartenance ; ce retrait ne modifie pas le contenu visible (texte, noms, logos, images), qui reste à relire.`,
    });
  }
  const images = entries.filter((e) => /^word\/media\//.test(e.name)).length;
  if (images) remarks.push({ code: 'images', message: `${images} image(s) dans le modèle : vérifiez qu’il ne s’agit pas d’un logo ou d’une donnée réelle.` });
  return remarks;
}

/** Écrit le paquet DOCX d'un modèle de la bibliothèque générique (sans aucune métadonnée). */
export function writeLibraryPackage(t: LibraryTemplate, out: string): void {
  writeEntries(
    out,
    minimalPackageParts(libraryDocumentXml(t)).map((p) => ({ name: p.name, data: Buffer.from(p.text, 'utf8') })),
  );
}

export const ADAPTERS: DocumentFormatAdapter[] = [docxAdapter];

export function adapterFor(fileName: string): DocumentFormatAdapter {
  const lower = fileName.toLowerCase();
  const a = ADAPTERS.find((x) => x.extensions.some((ext) => lower.endsWith(ext)));
  if (!a) {
    throw new PosError('VALIDATION', `Format de fichier non pris en charge : seuls les documents Word (${ADAPTERS.flatMap((x) => x.extensions).join(', ')}) sont acceptés pour l’instant.`);
  }
  return a;
}

export function adapterOf(format: string): DocumentFormatAdapter {
  const a = ADAPTERS.find((x) => x.format === format);
  if (!a) throw new PosError('UNSUPPORTED', `Format de modèle inconnu : ${format}.`);
  return a;
}
