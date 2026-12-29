/**
 * Signal « à examiner » d'un document (réponse D-Q7) : règle unique de l'encart du tableau de bord et de la colonne
 * « À examiner » des vues génériques (écart EC-16). Signal seulement : aucun statut n'est changé.
 */
import type { DocumentSummary } from '../contracts/api/documents';
import type { ModuleCell, ModuleColumnDef } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { typesWithTrait } from '../domain/method-model';

export const DOCUMENT_REVIEW_COLUMN = 'documents.review';

/** Colonne proposée pour les types documentaires (trait `document`) de la méthode. */
export function documentViewColumns(def: MethodDefinition): ModuleColumnDef[] {
  const typeKeys = typesWithTrait(def, 'document').map((t) => t.key);
  if (typeKeys.length === 0) return [];
  return [
    {
      key: DOCUMENT_REVIEW_COLUMN,
      module: 'documents',
      label: 'À examiner',
      typeKeys,
      description:
        'Signal du module Documents : version plus récente que la version validée, ou fichier de travail modifié hors application. Aucun statut n’est changé.',
    },
  ];
}

export interface DocumentReviewSignal {
  /** Texte court (colonne). */
  text: string;
  /** Explication (encart, infobulle), en minuscule initiale. */
  detail: string;
}

/** Signal d'un document, sinon `null`. */
export function documentReviewSignal(d: Pick<DocumentSummary, 'awaitingReview' | 'workingCopy' | 'currentVersion' | 'stateLabel'>): DocumentReviewSignal | null {
  if (d.awaitingReview) {
    return { text: `Version ${d.currentVersion} à examiner`, detail: `version ${d.currentVersion} postérieure à la version au statut « ${d.stateLabel} »` };
  }
  if (d.workingCopy === 'damaged') return { text: 'Fichier abîmé', detail: `fichier abîmé ; la version ${d.currentVersion} reste la version en cours` };
  if (d.workingCopy === 'modified') return { text: 'Modifié hors application', detail: 'fichier modifié hors application, à enregistrer' };
  return null;
}

/** Valeur de la colonne « À examiner » : présente seulement pour un document signalé. */
export function documentReviewCell(d: Parameters<typeof documentReviewSignal>[0]): ModuleCell | null {
  const s = documentReviewSignal(d);
  if (!s) return null;
  return { text: s.text, sort: s.text, tone: 'warning', color: null, detail: s.detail.charAt(0).toUpperCase() + s.detail.slice(1) + '.' };
}
