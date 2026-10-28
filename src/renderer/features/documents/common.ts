/** Aides communes du module d'interface Documents. */
import { useCallback, useState } from 'react';
import type { DivergenceKind, ListFilter, VersionSource } from '../../../core/contracts/api/documents';
import type { ChangeNotice } from '../../../core/contracts/entities';
import { toApiError, type ApiError } from '../../api/client';
import { useToast } from '../../components/toast';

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

/**
 * Formats à macros (D-SD-6 A) : une version reçue d'un autre membre est ouverte après un avertissement, la première fois sur
 * ce poste (Project OS n'exécute jamais les macros ; l'éditeur du poste le peut). Mécanisme commun aux documents
 * (`DocumentView`) et aux versions de modèles (`TemplateView`) : l'accord est gardé par version, sur ce poste seulement.
 */
export const MACRO_FILE = /\.(docm|xlsm|pptm|dotm|xltm|potm)$/i;
const macroAckKey = (versionId: string) => `projectos.documents.macros-ok.${versionId}`;
export const macroAcknowledged = (versionId: string): boolean => {
  try {
    return globalThis.localStorage.getItem(macroAckKey(versionId)) === '1';
  } catch {
    return false;
  }
};
export const acknowledgeMacros = (versionId: string): void => {
  try {
    globalThis.localStorage.setItem(macroAckKey(versionId), '1');
  } catch {
    /* mémoire du poste indisponible : l'avertissement sera redonné */
  }
};

export const SOURCE_LABELS: Record<VersionSource, string> = {
  generated: 'Générée depuis le modèle',
  external: 'Modifiée hors application',
  imported: 'Importée',
};

export const DIVERGENCE_LABELS: Record<DivergenceKind, string> = {
  document_changed: 'Modifiée dans le document',
  data_changed: 'Donnée de référence modifiée',
  both_changed: 'Modifiées des deux côtés',
  removed_from_document: 'Emplacement retiré du document',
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

/** Exécute une écriture : état occupé, erreur affichable, notification de succès. */
export function useRunner() {
  const toast = useToast();
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async <T,>(fn: () => Promise<T>, success?: string | ((r: T) => string), onError?: (e: ApiError) => void): Promise<T | undefined> => {
      setBusy(true);
      setError(null);
      try {
        const r = await fn();
        if (success) toast.success(typeof success === 'function' ? success(r) : success);
        return r;
      } catch (e) {
        const apiError = toApiError(e);
        setError(apiError);
        onError?.(apiError);
        return undefined;
      } finally {
        setBusy(false);
      }
    },
    [toast],
  );
  return { run, error, setError, busy };
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} Ko`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`;
}
