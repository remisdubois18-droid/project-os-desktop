/**
 * Adaptateurs de formats du module Documents (un par famille, lot FMT-0) : interface commune, registre, choix par
 * extension ou par format. Chaque adaptateur référence ses déclarations de formats (`src/core/formats/documents.ts`) :
 * la matrice et l'écran « Types de fichiers lus » en sont déduits ; le test de la matrice vérifie la correspondance.
 */
import type { ContentReview, TemplateFormat, TemplateRemark, TemplateSlot, UnreadablePart } from '../../../core/contracts/api/documents';
import { PosError } from '../../../core/contracts/errors';
import type { ReadControl, RenderModel, RenderReport } from '../../../core/documents/wordml';
import type { FormatDeclaration } from '../../../core/formats/types';
import { docmAdapter, docxAdapter } from './docx';
import { fodpAdapter, fodsAdapter, fodtAdapter, odpAdapter, odsAdapter, odtAdapter } from './odt';
import { pptmAdapter, pptxAdapter } from './pptx';
import { rtfAdapter } from './rtf';
import { xlsmAdapter, xlsxAdapter } from './xlsx';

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
  /** Parties illisibles (relance 2) : signalées à part, jamais mêlées à `identifying`. */
  unreadable: UnreadablePart[];
  /** Aide à la relecture du contenu visible (EC-33) : texte hors emplacements, images. */
  review: ContentReview;
}

export interface DocumentFormatAdapter {
  format: TemplateFormat;
  /** Nom de la famille pour les messages (« documents Word »). */
  label: string;
  /** Extensions acceptées (minuscules, avec le point). */
  extensions: string[];
  /** Extension des documents produits. */
  outputExtension: string;
  /**
   * Vrai si les valeurs générées sont relues dans un document modifié (divergences, UC-28) ; sinon le rapport de
   * divergences le dit (« relecture non prise en charge pour ce format »), sans divergences inventées.
   */
  readsBack: boolean;
  /** Formats déclarés par l'adaptateur : opérations, fidélité, preuves (FMT-0). */
  declarations: readonly FormatDeclaration[];
  inspect(file: string): Inspection;
  render(template: string, model: RenderModel, out: string): RenderReport;
  /** Valeurs balisées relues et texte intégral (recherche). */
  read(file: string): { controls: ReadControl[]; text: string };
  /** Texte à lire d'un trait, lignes de tableau gardées entières (D-1571) ; absent : le texte de `read`. */
  readingText?(file: string): string;
  /** Texte montré à la personne, quand il s'écrit autrement que celui de la recherche : les nombres et les dates d'un classeur (D-1490). */
  shownText?(file: string): string;
  /** Texte de chaque paragraphe du rendu (aperçu). */
  preview(template: string, model: RenderModel): { paragraphs: string[]; report: RenderReport };
  /** Copie `source` vers `out` en retirant les métadonnées identifiantes ; retourne ce qui a été retiré. */
  anonymizedCopy(source: string, out: string): string[];
  /** Aide à la relecture du contenu visible d'un modèle (EC-33) ; lecture seule. */
  review(file: string): ContentReview;
}

export const ADAPTERS: readonly DocumentFormatAdapter[] = [docxAdapter, odtAdapter, odsAdapter, odpAdapter, xlsxAdapter, pptxAdapter, fodtAdapter, fodsAdapter, fodpAdapter, docmAdapter, xlsmAdapter, pptmAdapter, rtfAdapter];

export function adapterFor(fileName: string): DocumentFormatAdapter {
  const lower = fileName.toLowerCase();
  const a = ADAPTERS.find((x) => x.extensions.some((ext) => lower.endsWith(ext)));
  if (!a) {
    throw new PosError(
      'VALIDATION',
      `Format de fichier non pris en charge pour un modèle : formats acceptés ${ADAPTERS.map((x) => `${x.label} (${x.extensions.join(', ')})`).join(', ')}. Les autres formats sont listés, avec leur état, dans « Types de fichiers lus ».`,
    );
  }
  return a;
}

export function adapterOf(format: string): DocumentFormatAdapter {
  const a = ADAPTERS.find((x) => x.format === format);
  if (!a) throw new PosError('UNSUPPORTED', `Format de modèle inconnu : ${format}.`);
  return a;
}
