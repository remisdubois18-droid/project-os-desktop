/**
 * Ce que désigne chaque colonne `*_id` d'une table reprise dans le fichier du projet. Une clé étrangère le dit elle-même ; les autres colonnes
 * sont ici, sans exception (essai `references-fichier-projet`) : une colonne oubliée rendait tout le fichier illisible chez l'autre personne.
 */

/** Colonnes dont la valeur ne désigne aucune ligne du projet, et ce qu'elle est. Leur forme n'est pas jugée. */
export const NOT_A_ROW: Readonly<Record<string, string>> = {
  actor_id: 'personne qui a fait l’action (D-274)',
  author_id: 'personne',
  account_id: 'compte',
  created_by_actor_id: 'personne',
  ended_by_actor_id: 'personne',
  given_by_actor_id: 'personne',
  decided_by_account_id: 'compte',
  reviewer_account_id: 'compte',
  respondent_account_id: 'compte de l’ancien mode équipe',
  source_id: 'origine d’une proposition ou d’un automatisme, qui a pu disparaître',
  entity_id: 'objet d’un événement, qui a pu disparaître',
  correlation_id: 'groupe d’événements d’un même geste',
  series_id: 'groupe de réunions qui se répètent (D-566)',
  template_id: 'modèle de document (vidé à la reprise s’il manque, `outgoingRefs`) ou de carte',
  template_version_id: 'version de modèle, vidée à la reprise si elle manque (`outgoingRefs`)',
};

/**
 * Colonnes qui rattachent une ligne à ce qui la possède : supprimé pour de bon, il l'emporte (`purgeItemData`, `TrashSource.purge`). Toute
 * autre ligne qui le cite reste, sans lui : une référence du planning ne part jamais.
 */
const OWNER_COLUMNS: ReadonlySet<string> = new Set(['item_id', 'document_id', 'meeting_id', 'survey_id', 'circuit_id', 'proposal_id', 'from_id', 'to_id', 'target_item_id', 'result_item_id', 'source_id', 'item', 'card', 'next_card', 'target_card']);
/** Mêmes noms, mais la ligne ne fait que citer : elle reste. */
const ONLY_CITES: ReadonlySet<string> = new Set(['meeting_agenda.item_id', 'survey_defs.meeting_id', 'automation_runs.source_id', 'runsheets.item_id']);
export const ownerColumns = (table: string, columns: readonly string[]): string[] => columns.filter((c) => OWNER_COLUMNS.has(c) && !ONLY_CITES.has(`${table}.${c}`));

export interface LooseReference {
  /** Table de la ligne désignée. */
  target: string;
  /** La ligne désignée a pu partir sans que cette colonne puisse se vider : pourquoi c'est sans danger. */
  mayBeGone?: string;
}

/** Références que la base ne déclare pas (`table.colonne`). */
export const LOOSE_REFERENCES: Readonly<Record<string, LooseReference>> = {
  'board_archived_cards.item_id': { target: 'items' },
  'board_archived_columns.column_id': { target: 'board_columns' },
  'board_card_covers.item_id': { target: 'items' },
  'board_card_covers.file_id': { target: 'card_files', mayBeGone: 'la pièce a pu être retirée de la carte : la carte n’a alors plus de couverture' },
  'board_card_template_entries.card_template_id': { target: 'board_card_templates' },
  'board_card_template_labels.card_template_id': { target: 'board_card_templates' },
  'board_column_looks.column_id': { target: 'board_columns' },
  'board_done.item_id': { target: 'items' },
  'board_extra.label_id': { target: 'labels', mayBeGone: 'l’étiquette d’un tableau retiré peut être supprimée (D-606) : ce tableau ne revient qu’avec une autre' },
  'board_intake.column_id': { target: 'board_columns' },
  'board_placements.column_id': { target: 'board_columns' },
  'board_placements.item_id': { target: 'items' },
  'card_comments.parent_id': { target: 'card_comments', mayBeGone: 'le commentaire peut ne pas être arrivé de l’équipe : sa réponse se lit à la première place' },
  'card_comments.version_id': { target: 'document_versions', mayBeGone: 'la version commentée peut ne pas être arrivée de l’équipe : le commentaire se lit sans son endroit' },
  'checklist_items.converted_item_id': { target: 'items' },
  'checklist_items.list_id': { target: 'checklist_lists' },
  'doc_review_circuits.version_id': { target: 'document_versions' },
  'events.project_id': { target: 'projects' },
  'import_rows.item_id': { target: 'items' },
  'items.parent_id': { target: 'items' },
  'label_assignments.item_id': { target: 'items' },
  'label_assignments.label_id': { target: 'labels' },
  'links.to_id': { target: 'items' },
  'meeting_attachments.project_id': { target: 'projects' },
  'meeting_proposals.agenda_id': { target: 'meeting_agenda' },
  'migration_resolutions.migration_id': { target: 'project_migrations' },
  'migration_resolutions.project_id': { target: 'projects' },
  'progress_reports.baseline_id': { target: 'project_baselines' },
  'runsheets.item_id': { target: 'items' },
  'survey_defs.meeting_id': { target: 'items' },
};
