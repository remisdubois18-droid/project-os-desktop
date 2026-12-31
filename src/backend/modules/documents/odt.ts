/**
 * Adaptateurs de la famille ODF (un seul moteur, `core/documents/odf.ts`) : texte (`.odt`, modèle `.ott`, lot FMT-1),
 * classeur (`.ods`, modèle `.ots`) et présentation (`.odp`, modèle `.otp`) — mission 2 (FMT-2 partie modèles, FMT-3).
 * Mêmes garanties que le DOCX : emplacements `{{…}}` (syntaxe commune, dans les paragraphes des cellules, des cadres et
 * des diapositives ; ligne de tableau ou de feuille répétée pour une liste), contenu actif signalé et jamais exécuté,
 * métadonnées identifiantes retirées au choix, aide à la relecture, génération qui reprend à l'identique tout ce qui
 * n'est pas un emplacement, valeurs repérées par des signets `pos:…` (relecture des divergences). Une valeur est
 * toujours écrite comme du texte (paragraphe d'une cellule de type texte) : jamais une formule. Couche commune des
 * paquets (`package.ts`).
 */
import type { ContentReview, TemplateFormat } from '../../../core/contracts/api/documents';
import { findOdfActiveContent, ODF_ACTIVE_CONTENT_PARTS } from '../../../core/documents/active-content';
import { reviewParagraphs } from '../../../core/documents/content-review';
import { FLAT_ROOT, flatViews, inspectOdfPart, MAX_PART_TEXT_CHARS, odfEmbeddedImages, odfCommentTexts, odfSpacesEstimate, odfTextSize, odfExtractText, odfNestedTexts, odfParagraphTexts, OdfRenderer, odfSlides, readOdfControls } from '../../../core/documents/odf';
import { summarizeInspection, type PartInspection, type ReadControl, type RenderModel, type RenderReport } from '../../../core/documents/wordml';
import { attr, rootElement, serializeXml, type XmlDocument } from '../../../core/documents/xml';
import { DOCUMENTS_FORMATS } from '../../../core/formats/documents';
import { capSheetRows, odsListRowProblems, readOdsSheets, sheetPreviewLines } from '../../../core/spreadsheets/ods';
import { PosError } from '../../../core/contracts/errors';
import { readFileSync, statSync } from '../../util/fs';
import { basename } from 'node:path';
import { writeFileAtomic } from '../../util/files';
import type { DocumentFormatAdapter } from './adapters';
import { anonymizedCopy, checkNodeBudget, encodeLike, identifyingOf, odfNoMetadataPart, READ_TOOL_MAX_BYTES, invalidPackage, packageParts, packageRemarks, partText, replaceInPart, unreadableParts, parsePart as parseEntry, readEntries as readPackage, writeEntries as writePackage, type Entry } from './package';

const MIMETYPE = 'mimetype';
const CONTENT = 'content.xml';
const STYLES = 'styles.xml';
const MANIFEST = 'META-INF/manifest.xml';
/** Parties de texte : le corps, puis les pages maîtresses (en-têtes et pieds de page). */
const TEXT_PARTS = [CONTENT, STYLES];
export const ODT_MIMETYPE = 'application/vnd.oasis.opendocument.text';
export const OTT_MIMETYPE = 'application/vnd.oasis.opendocument.text-template';

/** `mimetype` en tête du paquet et stocké sans compression, comme l'exige ODF (option `store`, réponse L-2). */
export const ODF_WRITE = { first: [MIMETYPE], stored: [MIMETYPE] };
const writeEntries = (out: string, entries: Entry[]): void => writePackage(out, entries, ODF_WRITE.first, ODF_WRITE.stored);

type OdfKind = 'text' | 'spreadsheet' | 'presentation';

interface OdfKindConfig {
  format: TemplateFormat;
  label: string;
  /** Article et nom dans les messages (« un texte ODF (.odt, .ott) »). */
  what: string;
  extensions: string[];
  outputExtension: string;
  /** Clés de l'inventaire déclarées par l'adaptateur. */
  keys: string[];
  documentType: string;
  templateType: string;
  /** Libellé du contenu (`content.xml`) et des pages maîtresses (`styles.xml`) dans l'aide à la relecture. */
  contentLabel: string;
  stylesLabel: string;
}

const MIME = 'application/vnd.oasis.opendocument';
const KINDS: Record<OdfKind, OdfKindConfig> = {
  text: {
    format: 'odt', label: 'textes ODF', what: 'un texte ODF (.odt, .ott)', extensions: ['.odt', '.ott'], outputExtension: '.odt', keys: ['odt', 'ott'],
    documentType: ODT_MIMETYPE, templateType: OTT_MIMETYPE, contentLabel: 'Corps du document', stylesLabel: 'En-tête et pied de page',
  },
  spreadsheet: {
    format: 'ods', label: 'classeurs ODF', what: 'un classeur ODF (.ods, .ots)', extensions: ['.ods', '.ots'], outputExtension: '.ods', keys: ['ods'],
    documentType: `${MIME}.spreadsheet`, templateType: `${MIME}.spreadsheet-template`, contentLabel: 'Cellules', stylesLabel: 'En-tête et pied de page',
  },
  presentation: {
    format: 'odp', label: 'présentations ODF', what: 'une présentation ODF (.odp, .otp)', extensions: ['.odp', '.otp'], outputExtension: '.odp', keys: ['odp'],
    documentType: `${MIME}.presentation`, templateType: `${MIME}.presentation-template`, contentLabel: 'Diapositives', stylesLabel: 'Masques des diapositives',
  },
};

/**
 * Documents ODF à plat (mission 3 de L) : un seul fichier XML (`office:document`) qui réunit métadonnées, styles,
 * scripts, corps et images (base64). Même moteur, mêmes garanties ; le document produit est lui aussi à plat.
 */
const FLAT: Record<OdfKind, Pick<OdfKindConfig, 'format' | 'label' | 'what' | 'extensions' | 'outputExtension' | 'keys'>> = {
  text: { format: 'fodt', label: 'textes ODF à plat', what: 'un texte ODF à plat (.fodt)', extensions: ['.fodt'], outputExtension: '.fodt', keys: ['fodt'] },
  spreadsheet: { format: 'fods', label: 'classeurs ODF à plat', what: 'un classeur ODF à plat (.fods)', extensions: ['.fods'], outputExtension: '.fods', keys: ['fods'] },
  presentation: { format: 'fodp', label: 'présentations ODF à plat', what: 'une présentation ODF à plat (.fodp)', extensions: ['.fodp'], outputExtension: '.fodp', keys: ['fodp'] },
};
/** Un document à plat est une seule partie : toujours du XML, toujours analysée. */
const ALL = () => true;

const isImage = (name: string) => /^Pictures\//.test(name) && !name.endsWith('/');

function odfAdapter(kind: OdfKind, flat = false): DocumentFormatAdapter {
  const k: OdfKindConfig = flat ? { ...KINDS[kind], ...FLAT[kind] } : KINDS[kind];
  /** Parties de texte : `content.xml` et `styles.xml` d'un paquet ; l'unique partie d'un document à plat. */
  const isTextPart = (name: string) => flat || TEXT_PARTS.includes(name);
  const isContent = (name: string) => flat || name === CONTENT;
  const xmlPart = flat ? ALL : undefined;
  const invalid = invalidPackage(k.what);
  /**
   * Partie analysée, texte borné (M2R2-L-3) : estimation des espaces avant l'analyse, puis décompte exact ; refus
   * français au-delà de `MAX_PART_TEXT_CHARS`, jamais une mémoire épuisée ni une erreur non traduite.
   */
  const parsePart = (e: Entry): XmlDocument => {
    const raw = partText(e) ?? '';
    const tooLong = () =>
      new PosError(
        'VALIDATION',
        `Texte trop long : la partie ${e.name} contient plus de ${MAX_PART_TEXT_CHARS.toLocaleString('fr-FR')} caractères (espaces répétés compris). Réduisez le document ou découpez-le.`,
        { part: e.name, maxChars: MAX_PART_TEXT_CHARS },
      );
    if (odfSpacesEstimate(raw) > MAX_PART_TEXT_CHARS) throw tooLong();
    const doc = parseEntry(e, invalid);
    if (flat) {
      // Document à plat : racine `office:document` et type annoncé par `office:mimetype` (document ou modèle).
      const root = rootElement(doc);
      const type = (attr(root, 'office:mimetype') ?? '').trim();
      if (root.name !== FLAT_ROOT) throw invalid(`racine « ${root.name.slice(0, 100)} » (office:document attendu)`);
      if (type !== k.documentType && type !== k.templateType) throw invalid(`type « ${type.slice(0, 100)} » (${k.documentType} attendu)`);
    }
    if (odfTextSize(rootElement(doc)) > MAX_PART_TEXT_CHARS) throw tooLong();
    return doc;
  };

  /** Paquet lu et contrôlé : type ODF attendu (document ou modèle), contenu présent. */
  const readEntries = (file: string): Entry[] => {
    if (flat) {
      // Un seul fichier XML : même capacité de lecture (`READ_TOOL_MAX_BYTES`, celle de l'outil, jamais celle du
      // document : D-SD-5) et même budget de nœuds qu'un paquet, avant toute analyse.
      const size = statSync(file).size;
      if (size > READ_TOOL_MAX_BYTES) {
        const refusal = invalid('fichier trop volumineux');
        throw new PosError(refusal.code, refusal.message, { ...(refusal.details as object), toolCapacity: true, size, maxBytes: READ_TOOL_MAX_BYTES });
      }
      const entries = [{ name: basename(file), data: readFileSync(file) }];
      checkNodeBudget(entries);
      return entries;
    }
    const entries = readPackage(file, invalid, [MIMETYPE]);
    const type = entries.find((e) => e.name === MIMETYPE)!.data.toString('utf8').trim();
    if (type !== k.documentType && type !== k.templateType) throw invalid(`type de paquet « ${type.slice(0, 100)} » (${k.what.replace(/^une? /, '').replace(/ \(.*\)$/, '')} ${k.what.startsWith('une ') ? 'attendue' : 'attendu'})`);
    if (!entries.some((e) => e.name === CONTENT)) {
      // Modèle de styles seul (ex. modèles « styles » fournis avec LibreOffice) : message clair (R1-L-14).
      if (entries.some((e) => e.name === STYLES)) {
        throw new PosError(
          'VALIDATION',
          'Ce fichier est un modèle de styles sans contenu (partie content.xml absente) : il ne peut pas servir de modèle de document. Ouvrez-le dans LibreOffice, ajoutez le texte et les emplacements {{…}}, puis enregistrez-le.',
          { detail: 'partie content.xml absente' },
        );
      }
      throw invalid('partie content.xml absente');
    }
    return entries;
  };

  const textParts = (entries: Entry[]): { entry: Entry; doc: XmlDocument }[] =>
    (flat ? entries : TEXT_PARTS.flatMap((n) => entries.filter((e) => e.name === n))).map((entry) => ({ entry, doc: parsePart(entry) }));

  /** Écriture : paquet ZIP (`mimetype` en tête), ou fichier XML unique d'un document à plat (écriture atomique). */
  const write = (out: string, entries: Entry[]): void => {
    if (flat) writeFileAtomic(out, entries[0]!.data, { failure: 'Écriture du document impossible' });
    else writeEntries(out, entries);
  };

  const renderEntries = (template: string, model: RenderModel): { entries: Entry[]; report: RenderReport; docs: Map<string, XmlDocument> } => {
    const entries = readEntries(template);
    // Présentations : aucun signet (LibreOffice Impress refuse de les ouvrir), donc pas de relecture des valeurs.
    const renderer = new OdfRenderer(model, undefined, kind !== 'presentation', kind === 'text');
    const docs = new Map<string, XmlDocument>();
    const out = entries.map((e) => {
      if (isTextPart(e.name)) {
        const doc = parsePart(e);
        renderer.renderPart(doc);
        // Un modèle à plat produit un document : type annoncé par la racine.
        if (flat) {
          const type = rootElement(doc).attrs.find((a) => a.name === 'office:mimetype');
          if (type && type.raw.trim() === k.templateType) type.raw = k.documentType;
        }
        // Classeur : lignes ajoutées par les listes compensées sur la dernière ligne vide répétée.
        if (kind === 'spreadsheet' && isContent(e.name)) {
          const over = capSheetRows(doc);
          if (over.length) {
            throw new PosError(
              'VALIDATION',
              `Génération impossible : les lignes de la liste dépasseraient la dernière ligne du tableur (1 048 576) dans la feuille « ${over.join(' », « ')} ». Remontez la liste dans le modèle ou réduisez la liste.`,
              { sheets: over },
            );
          }
        }
        docs.set(e.name, doc);
        return { name: e.name, data: encodeLike(e, serializeXml(doc)) };
      }
      // Un modèle produit un document : type du paquet et de sa racine dans le manifeste.
      if (e.name === MIMETYPE) return e.data.toString('latin1').trim() === k.templateType ? { name: e.name, data: Buffer.from(k.documentType) } : e;
      if (e.name === MANIFEST) return replaceInPart(e, k.templateType, k.documentType);
      return e;
    });
    return { entries: out, report: renderer.report, docs };
  };

  /** Aide à la relecture (EC-33) : contenu, pages maîtresses, zones de texte, notes, commentaires, images. */
  /** Parties lues comme dans un paquet : un document à plat est vu en « contenu » puis « styles » (lecture seule). */
  const readViews = (entries: Entry[]): { content: boolean; doc: XmlDocument }[] =>
    textParts(entries).flatMap(({ entry, doc }) => {
      if (!flat) return [{ content: entry.name === CONTENT, doc }];
      const v = flatViews(doc);
      return [{ content: true, doc: v.content }, { content: false, doc: v.styles }];
    });

  const reviewOf = (entries: Entry[]): ContentReview => {
    const groups: { label: string; paragraphs: string[] }[] = [];
    for (const { content, doc } of readViews(entries)) {
      const label = content ? k.contentLabel : k.stylesLabel;
      const nested = odfNestedTexts(doc);
      groups.push({ label, paragraphs: odfParagraphTexts(doc) });
      // Présentation : tout le texte est dans des cadres, déjà lu avec les diapositives.
      if (kind !== 'presentation') groups.push({ label: `Zone de texte (${label.toLowerCase()})`, paragraphs: nested.textBoxes });
      groups.push({ label: 'Notes', paragraphs: nested.notes });
      groups.push({ label: 'Commentaires', paragraphs: odfCommentTexts(doc) });
    }
    return reviewParagraphs(groups, imagesOf(entries));
  };

  /** Images du modèle : `Pictures/` d'un paquet ; images incorporées (base64) d'un document à plat. */
  const imagesOf = (entries: Entry[]): { name: string; bytes: number }[] => {
    if (flat) return textParts(entries).flatMap((p) => odfEmbeddedImages(p.doc));
    return entries.filter((e) => isImage(e.name)).map((e) => ({ name: e.name.slice('Pictures/'.length), bytes: e.data.length }));
  };

  /** Aperçu (F1) : paragraphes du texte ; lignes des feuilles d'un classeur ; texte de chaque diapositive. */
  const previewLines = (content: XmlDocument): string[] => {
    if (kind === 'spreadsheet') return sheetPreviewLines(readOdsSheets(content, { shown: true }));
    if (kind === 'presentation') return odfSlides(content).flatMap((s, i) => [`Diapositive ${i + 1} — ${s.name}`, ...s.paragraphs]);
    return odfParagraphTexts(content);
  };

  return {
    format: k.format,
    label: k.label,
    extensions: k.extensions,
    outputExtension: k.outputExtension,
    readsBack: kind !== 'presentation',
    declarations: DOCUMENTS_FORMATS.filter((d) => k.keys.includes(d.format)),

    inspect(file) {
      const entries = readEntries(file);
      const acc: PartInspection = { slots: new Map(), malformed: [] };
      for (const { doc } of textParts(entries)) inspectOdfPart(doc, acc, kind === 'text');
      const { slots, problems } = summarizeInspection(acc);
      const contentParts = textParts(entries).filter((p) => isContent(p.entry.name));
      // Classeur : mêmes bornes de lecture qu'à l'aperçu dès l'inspection (cellules, caractères : M2R2-L-8).
      if (kind === 'spreadsheet') for (const p of contentParts) readOdsSheets(p.doc);
      const extra = kind === 'spreadsheet' ? contentParts.flatMap((p) => odsListRowProblems(p.doc)) : [];
      const activeContent = findOdfActiveContent(packageParts(entries, flat ? ALL : ODF_ACTIVE_CONTENT_PARTS));
      const identifying = identifyingOf(entries, xmlPart);
      const unreadable = unreadableParts(entries, odfNoMetadataPart, xmlPart);
      const remarks = packageRemarks(activeContent, identifying, imagesOf(entries).length, unreadable);
      return { slots, problems: [...problems.map((p) => p.message), ...extra], notices: remarks.map((r) => r.message), remarks, identifying, activeContent, unreadable, review: reviewOf(entries) };
    },

    review(file) {
      return reviewOf(readEntries(file));
    },

    render(template, model, out) {
      const { entries, report } = renderEntries(template, model);
      write(out, entries);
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
      return anonymizedCopy(source, out, readEntries(source), write, odfNoMetadataPart, xmlPart);
    },

    preview(template, model) {
      const { report, docs } = renderEntries(template, model);
      const main = flat ? flatViews([...docs.values()][0]!).content : docs.get(CONTENT);
      return { paragraphs: main ? previewLines(main) : [], report };
    },
  };
}

export const odtAdapter = odfAdapter('text');
export const odsAdapter = odfAdapter('spreadsheet');
export const odpAdapter = odfAdapter('presentation');
export const fodtAdapter = odfAdapter('text', true);
export const fodsAdapter = odfAdapter('spreadsheet', true);
export const fodpAdapter = odfAdapter('presentation', true);
