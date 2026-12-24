/** Libellés français des notions du format de méthode, pour le Studio. */
import type { MethodOrigin, MethodStatus, FieldType, RoleKey } from '../../../core/contracts/method';
export { BUILTIN_COLUMNS, CATEGORY_LABELS, FIELD_TYPE_LABELS, ROLE_LABELS, VIEW_KIND_LABELS } from '../../../core/studio/method-words';
import { METHOD_STATUS_LABELS } from '../projects/method-choices';

/** Types de champ compatibles avec chaque rôle (règle de validation du noyau). */
export const ROLE_FIELD_TYPES: Record<RoleKey, FieldType[]> = {
  start: ['date'],
  due: ['date'],
  date: ['date'],
  assignee: ['person', 'text'],
  priority: ['enum'],
  description: ['longtext', 'text'],
};

export const ORIGIN_LABELS: Record<MethodOrigin, string> = {
  builtin: 'Fournie',
  user: 'De l’Espace de travail',
  imported: 'Importée',
};

/** Statut d'une version de méthode : libellés communs (`features/projects/method-choices.ts`, CH-29). */
export const STATUS_LABELS: Record<MethodStatus, string> = METHOD_STATUS_LABELS;

export const STATUS_TONES: Record<MethodStatus, string> = {
  draft: 'warning',
  published: 'success',
  deprecated: 'neutral',
};
