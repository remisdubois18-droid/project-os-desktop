/** Libellés français des notions du format de méthode, pour le Studio. */
import type { MethodOrigin, MethodStatus, FieldType, RoleKey, StateCategory, Trait, ViewKind } from '../../../core/contracts/method';

export const FIELD_TYPE_LABELS: Record<FieldType, string> = {
  text: 'Texte court',
  longtext: 'Texte long',
  number: 'Nombre',
  boolean: 'Oui / non',
  date: 'Date',
  enum: 'Liste (un choix)',
  multienum: 'Liste (plusieurs choix)',
  person: 'Personne',
  reference: 'Référence à un élément',
  url: 'Lien (URL)',
};

export const CATEGORY_LABELS: Record<StateCategory, string> = {
  todo: 'À faire',
  active: 'En cours',
  done: 'Terminé',
  cancelled: 'Annulé',
};

export const TRAIT_LABELS: Record<Trait, string> = {
  action: 'Action suivie',
  decision: 'Décision',
  meeting: 'Réunion',
  risk: 'Risque (module Risques : matrice et registre)',
  milestone: 'Jalon (prochain jalon du tableau de bord)',
  deliverable: 'Livrable',
  change: 'Demande de changement (références du projet)',
  cost: 'Ligne budgétaire (module Budget)',
  document: 'Document géré (module Documents)',
};

export const ROLE_LABELS: Record<RoleKey, string> = {
  start: 'Date de début (planning)',
  due: 'Échéance (planning, calendrier)',
  date: 'Date ponctuelle (calendrier)',
  assignee: 'Responsable',
  priority: 'Priorité',
  description: 'Description principale',
};

/** Types de champ compatibles avec chaque rôle (règle de validation du noyau). */
export const ROLE_FIELD_TYPES: Record<RoleKey, FieldType[]> = {
  start: ['date'],
  due: ['date'],
  date: ['date'],
  assignee: ['person', 'text'],
  priority: ['enum'],
  description: ['longtext', 'text'],
};

export const VIEW_KIND_LABELS: Record<ViewKind, string> = {
  list: 'Liste',
  kanban: 'Kanban',
  timeline: 'Planning',
  calendar: 'Calendrier',
};

export const ORIGIN_LABELS: Record<MethodOrigin, string> = {
  builtin: 'Fournie',
  user: 'De l’espace',
  imported: 'Importée',
};

export const STATUS_LABELS: Record<MethodStatus, string> = {
  draft: 'Brouillon',
  published: 'Publiée',
  deprecated: 'Dépréciée',
};

export const STATUS_TONES: Record<MethodStatus, string> = {
  draft: 'warning',
  published: 'success',
  deprecated: 'neutral',
};

/** Colonnes fixes disponibles dans une vue liste. */
export const BUILTIN_COLUMNS: Record<string, string> = { ref: 'Référence', title: 'Titre', state: 'Statut' };
