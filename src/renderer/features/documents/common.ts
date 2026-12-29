/** Aides communes du module d'interface Documents. */
import type { DivergenceKind, DocumentVersion, ListFilter, VersionSource } from '../../../core/contracts/api/documents';
import type { ChangeNotice } from '../../../core/contracts/entities';
import { isDiagramFileName } from '../../../core/diagrams';
import type { Runner } from '../../components/use-runner';
import { convertedTemplateExtensions, templateExtensions } from '../../../core/formats/matrix';

/**
 * Extensions des modèles pris en charge, tirées des déclarations des formats (textes, classeurs et présentations) ; puis
 * celles importées par conversion avec le convertisseur facultatif du poste (mission 4, FMT-5 : `.doc`, `.xls`, `.ppt`…).
 */
export const TEMPLATE_EXTENSIONS = [...templateExtensions(), ...convertedTemplateExtensions()];
export const TEMPLATE_FILTERS = [{ name: 'Modèles de document', extensions: TEMPLATE_EXTENSIONS.map((e) => e.slice(1)) }];
export const isTemplateFile = (path: string) => TEMPLATE_EXTENSIONS.some((e) => path.trim().toLowerCase().endsWith(e));
export const withoutTemplateExtension = (name: string) => {
  const ext = TEMPLATE_EXTENSIONS.find((e) => name.toLowerCase().endsWith(e));
  return ext ? name.slice(0, -ext.length) : name;
};

/**
 * Contrôle R-16 : retirer les métadonnées identifiantes d'une copie ne rend pas un modèle anonyme ; le contenu visible
 * est copié tel quel et reste à relire avant tout partage ou ajout à la bibliothèque générique.
 */
export const CONTENT_REVIEW_WARNING =
  'Retirer les métadonnées ne rend pas le modèle anonyme : son contenu visible (texte, noms, logos, images) est copié tel quel. Relisez-le avant de le partager ou de le verser dans la bibliothèque générique.';

export const SOURCE_LABELS: Record<VersionSource, string> = {
  generated: 'Générée depuis le modèle',
  external: 'Modifiée hors application',
  imported: 'Ajoutée',
};

/** Début des notes que Project OS écrit lui-même sur une version saisie ici (page créée, saisie, fusion d'un brouillon). */
const WRITTEN_HERE = ['Page créée dans Project OS', 'Modifiée dans Project OS'];

/** Origine montrée d'une version : une saisie dans Project OS ou une fusion n'est pas un fichier ajouté (G-documents-10). */
export function versionOrigin(v: Pick<DocumentVersion, 'source' | 'note' | 'merged' | 'resumedFrom' | 'fileName'>): string {
  if (v.source !== 'imported') return SOURCE_LABELS[v.source];
  if (v.resumedFrom) return 'Reprise';
  if (v.merged) return 'Fusionnée';
  if (isDiagramFileName(v.fileName) || WRITTEN_HERE.some((start) => v.note?.startsWith(start))) return 'Écrite dans Project OS';
  return SOURCE_LABELS.imported;
}

export const DIVERGENCE_LABELS: Record<DivergenceKind, string> = {
  document_changed: 'Modifiée dans le document',
  data_changed: 'Donnée de référence modifiée',
  both_changed: 'Modifiées des deux côtés',
  removed_from_document: 'Champ retiré du document',
  row_removed: 'Ligne sortie de la liste',
  row_added: 'Ligne à ajouter',
};

export const FILTER_LABELS: Record<ListFilter, string> = {
  all: 'Tous',
  open: 'Ouverts seulement',
  closed: 'Terminés ou annulés seulement',
};

/** Rafraîchit sur toute écriture du module Documents ou du projet. */
export const concernsDocuments = (projectId: string | null) => (n: ChangeNotice[]) =>
  n.some((x) => (projectId !== null && x.projectId === projectId) || x.entityKind === 'document_template' || x.entityKind === 'method');

/** Version visée par une entrée du menu « … » de sa ligne (aperçu, exports). */
export interface VersionTarget {
  documentId: string;
  versionId: string;
  version: number;
  fileName: string;
  title: string;
  runner: Runner;
  /** Conversion longue qui commence (sa phrase) ou finit (`null`) : la page du document montre l'attente (D-1087). */
  onConverting?: (what: string | null) => void;
}

/** Entrée de menu inactive pendant qu'un autre geste s'exécute. */
export const whileBusy = (busy: boolean): { disabled?: string } => (busy ? { disabled: 'Attendez la fin du geste en cours.' } : {});
