/**
 * Droit que demande l'écriture d'une ligne, table par table (D-535). Une table absente des deux listes est refusée partout ; l'essai
 * `equipe-droits-tables` compare ces listes au schéma réel : une table neuve y est rangée, avec sa raison, avant d'être échangée.
 *
 * Règle commune (D-275 à D-277) : créer ou changer demande la Modification de la rubrique ; faire disparaître une chose entière (supprimer,
 * archiver, faire revenir) demande la Suppression ; retirer un détail à l'intérieur d'une chose reste une Modification.
 *
 * Tous les postes doivent rendre le même verdict sur le même lot, quel que soit l'ordre d'arrivée. Une règle ne lit donc que le lot lui-même
 * et des colonnes qui ne changent jamais après la création de la ligne (`FIXED_COLUMNS`).
 */
import { runIdFor, type RunKind } from '../../domain/automation-steps';
import { defaultListId } from '../../domain/checklist-lists';
import type { TeamCellRight, TeamRubric } from '../profiles';

/** Où se juge une ligne. */
export type RowPlace =
  /** Une rubrique, toujours la même. */
  | { at: 'rubric'; rubric: TeamRubric }
  /** La rubrique de l'élément que cite chaque colonne (deux bouts d'un lien : les deux). */
  | { at: 'item'; columns: readonly string[] }
  /** La rubrique du type d'élément nommé par la colonne ; `via` : la colonne est celle d'une autre table, jointe par `via.column`. */
  | { at: 'type'; column: string; via?: { table: string; column: string } }
  /** N'importe quelle rubrique : trace d'un geste, jugée surtout par les autres lignes du lot. */
  | { at: 'some' }
  /** Toutes les rubriques d'éléments. */
  | { at: 'every' }
  /** Responsable du projet ou administrateur. */
  | { at: 'owner' };

export interface ProjectTableRule {
  key: readonly string[];
  place: RowPlace;
  /** Voyage dans la portée des temps du projet, à part du reste. Une règle n'y lit jamais un élément : il n'y est pas forcément connu. */
  scope?: 'time';
  /** Droit que demande le retrait de la ligne. */
  remove: TeamCellRight;
  /** Colonnes qui font disparaître ou revenir la chose : les écrire demande la Suppression. */
  hides?: readonly string[];
  /** Colonnes réservées au responsable du projet. */
  ownerColumns?: readonly string[];
  /** Créer ou retirer la ligne, c'est archiver ou faire revenir : Suppression dans tous les cas. */
  isArchive?: true;
  /** La ligne ne se change jamais, sauf par une suppression définitive. */
  frozen?: true;
  /** Une autre personne que le responsable ne change et ne retire que les lignes qu'elle a créées. */
  own?: true;
  /** Colonne de la personne : ses propres lignes ne demandent qu'une Modification quelque part dans le projet. */
  person?: string;
  /** Créer ou changer la ligne ne demande que la Lecture du projet. Retirer cette marque de `card_comments` rend la règle d'avant. */
  readers?: true;
  /** Créer la ligne ne demande qu'une Modification quelque part : une étiquette pour ses tâches, une réponse à un sondage. */
  addAnywhere?: true;
  /** Retirée avec la ligne citée, la ligne ne demande rien de plus. */
  goesWith?: { table: string; column: string };
  /** Colonne du nom affiché de l'auteur : à la création, elle ne porte jamais le nom d'un autre membre. */
  signer?: string;
  /** De même, mais chaque nouvelle décision change ce nom : celui de son auteur, à la création comme ensuite. */
  signs?: string;
  /**
   * Colonnes qui nomment une personne (créée par, modifiée par, cochée par, ajoutée par, décidée par…) : écrites, elles ne portent jamais le nom
   * d'un autre membre. À la différence de `signs`, elles peuvent rester vides ou se vider ; le contrôle ne joue que sur un nom écrit (D-856, EQ-5, EQ-9).
   */
  authored?: readonly string[];
  /**
   * Identifiant calculé, le même sur deux ordinateurs qui créent la même chose ; sans cela, la ligne porte la marque de l'ordinateur qui la crée.
   * Une fonction : ce qu'il doit valoir d'après les colonnes citées.
   */
  derived?: true | { from: readonly string[]; id: (...values: string[]) => string };
  /** Une ligne déjà connue ne se recrée pas, même retirée depuis. Vaut aussi, sans l'écrire, pour `hides`, `frozen` et `addAnywhere`. */
  once?: true;
  /** Créée et refusée, la ligne n'a rien fixé : la création suivante se juge comme une première. */
  retried?: true;
  /** Colonnes écrites à la création seulement, que `FIXED_COLUMNS` ne garde pas après une suppression définitive. */
  settled?: readonly string[];
  /** Lignes citées à la création, qui doivent être du même projet : colonne → table. */
  parents?: Readonly<Record<string, string>>;
  /** Ligne citée (`parents`) dont la nôtre répète une colonne : les deux disent la même chose. Colonne qui cite → colonne répétée. */
  repeats?: Readonly<Record<string, string>>;
  /** Comment le projet de la ligne se lit, quand elle n'a pas de colonne `project_id`. */
  project?: { column: string; table: string } | 'self';
}

const at = {
  pilotage: { at: 'rubric', rubric: 'pilotage' },
  reunions: { at: 'rubric', rubric: 'reunions' },
  documents: { at: 'rubric', rubric: 'documents' },
  temps: { at: 'rubric', rubric: 'temps' },
  item: { at: 'item', columns: ['item_id'] },
  some: { at: 'some' },
  every: { at: 'every' },
  owner: { at: 'owner' },
} as const satisfies Record<string, RowPlace>;

const byId = ['id'] as const;
const ofItem = { item_id: 'items' } as const;
const ofCardTemplate = { card_template_id: 'board_card_templates' } as const;
const ofMeeting = { column: 'meeting_id', table: 'items' } as const;

/** Tables de la portée d'un projet. */
export const PROJECT_TABLE_RULES: Readonly<Record<string, ProjectTableRule>> = {
  /* Projet et étapes */
  projects: { key: byId, project: 'self', place: at.pilotage, remove: 'delete', ownerColumns: ['status', 'deleted_at', 'method_key', 'method_version'] },
  project_phases: { key: ['project_id', 'phase_key'], place: at.pilotage, remove: 'delete' },
  milestone_decisions: { key: byId, place: at.pilotage, remove: 'delete', frozen: true, signer: 'decided_by' },
  project_baselines: { key: byId, place: at.pilotage, remove: 'delete', frozen: true, signer: 'captured_by' },
  project_migrations: { key: byId, place: at.owner, remove: 'delete' },
  migration_resolutions: { key: byId, place: at.owner, remove: 'delete', frozen: true },
  progress_reports: { key: byId, place: at.pilotage, remove: 'delete', hides: ['deleted_at'] },
  analyses: { key: byId, place: at.pilotage, remove: 'delete', hides: ['archived_at'] },
  communications: { key: byId, place: at.pilotage, remove: 'delete', hides: ['archived_at'] },
  mailsend_phrases: { key: byId, derived: true, place: at.pilotage, remove: 'edit' },
  survey_defs: { key: byId, place: at.pilotage, remove: 'delete', hides: ['deleted_at'] },
  survey_responses: { key: byId, place: at.pilotage, remove: 'delete', addAnywhere: true, parents: { survey_id: 'survey_defs' } },
  form_defs: { key: byId, place: at.pilotage, remove: 'delete', hides: ['removed_at'], settled: ['form_key'] },
  plan_studies: { key: byId, place: at.pilotage, remove: 'delete' },
  workcal_project_days: { key: ['project_id'], place: at.pilotage, remove: 'edit' },
  runsheets: { key: byId, place: at.pilotage, remove: 'delete' },
  runsheet_steps: { key: byId, place: at.pilotage, remove: 'edit', parents: { runsheet_id: 'runsheets' }, authored: ['decided_by'] },
  // Quelqu'un qui peut créer l'élément classe une réponse, même sans le droit sur le formulaire.
  form_receipts: { key: byId, place: at.some, remove: 'edit', parents: { form: 'form_defs', item: 'items' } },

  /* Éléments et ce qui s'y rattache */
  items: { key: byId, place: { at: 'type', column: 'type_key' }, remove: 'delete', hides: ['deleted_at'], authored: ['created_by'] },
  links: { key: byId, place: { at: 'item', columns: ['from_id', 'to_id'] }, remove: 'edit' },
  proposals: { key: byId, place: { at: 'type', column: 'target_type_key' }, remove: 'delete' },
  card_comments: { key: byId, place: at.item, remove: 'delete', readers: true, own: true, once: true, parents: { ...ofItem, version_id: 'document_versions', parent_id: 'card_comments' }, settled: ['place_page', 'place_x', 'place_y'], signer: 'created_by' },
  // Fil réglé ou rouvert (D-1390) : par toute personne qui commente, sous son nom, et sur l'élément du commentaire.
  card_comment_threads: { key: ['comment_id'], place: at.item, remove: 'edit', readers: true, parents: { ...ofItem, comment_id: 'card_comments' }, repeats: { comment_id: 'item_id' }, signs: 'updated_by', retried: true },
  card_files: { key: byId, place: at.item, remove: 'delete', parents: ofItem, authored: ['added_by'] },
  checklist_lists: { key: byId, derived: { from: ['item_id'], id: defaultListId }, place: at.item, remove: 'edit', parents: ofItem },
  checklist_items: { key: byId, place: at.item, remove: 'edit', parents: ofItem, authored: ['done_by'] },
  label_assignments: { key: ['item_id', 'label_id'], place: at.item, remove: 'edit', goesWith: { table: 'labels', column: 'label_id' }, parents: { ...ofItem, label_id: 'labels' } },

  /* Tableau et automatisations */
  labels: { key: byId, place: at.pilotage, remove: 'delete', addAnywhere: true },
  board_columns: { key: byId, derived: true, place: at.pilotage, remove: 'delete' },
  board_archived_columns: { key: ['column_id'], place: at.pilotage, remove: 'delete', isArchive: true, parents: { column_id: 'board_columns' } },
  board_limits: { key: ['project_id', 'view_key', 'column_key'], place: at.pilotage, remove: 'edit' },
  board_display: { key: ['project_id', 'view_key', 'state_key'], place: at.pilotage, remove: 'edit' },
  board_intake: { key: ['project_id', 'view_key'], place: at.pilotage, remove: 'edit' },
  board_status_choice: { key: ['project_id'], place: at.pilotage, remove: 'edit' },
  board_placements: { key: ['item_id', 'view_key'], place: at.item, remove: 'edit', parents: ofItem },
  board_column_looks: { key: ['column_id'], place: at.pilotage, remove: 'edit', parents: { column_id: 'board_columns' } },
  board_card_covers: { key: ['item_id'], place: at.item, remove: 'edit', parents: ofItem },
  board_views: { key: byId, place: at.pilotage, remove: 'delete' },
  board_extra: { key: byId, place: at.pilotage, remove: 'delete', hides: ['retired_at'], settled: ['view_key', 'type_keys'] },
  board_done: { key: ['item_id'], place: at.item, remove: 'edit', parents: ofItem },
  board_archived_cards: { key: ['item_id'], place: at.item, remove: 'delete', isArchive: true, parents: ofItem },
  board_card_templates: { key: byId, place: { at: 'type', column: 'type_key' }, remove: 'delete', hides: ['archived_at'] },
  board_card_template_labels: { key: ['card_template_id', 'label_name'], place: { at: 'type', column: 'type_key', via: { table: 'board_card_templates', column: 'card_template_id' } }, remove: 'edit', parents: ofCardTemplate },
  board_card_template_entries: { key: byId, place: { at: 'type', column: 'type_key', via: { table: 'board_card_templates', column: 'card_template_id' } }, remove: 'edit', parents: ofCardTemplate },
  automation_buttons: { key: byId, place: at.pilotage, remove: 'delete', hides: ['archived_at'], settled: ['view_key', 'scope'] },
  automation_card_repeats: { key: byId, place: at.pilotage, remove: 'delete', hides: ['archived_at'], settled: ['view_key'] },
  automation_settings: { key: ['project_id'], place: at.pilotage, remove: 'edit' },
  automation_rules: { key: byId, place: at.pilotage, remove: 'delete', hides: ['archived_at'], settled: ['view_key'] },
  // Interdiction aux IA en ligne et mots masqués (D-1010 à D-1012) : la personne responsable du projet seulement.
  provider_project_rules: { key: ['project_id'], place: at.owner, remove: 'delete' },
  rule_settings: { key: ['project_id'], place: at.pilotage, remove: 'edit' },
  // La carte porteuse d'une série change à chaque avance (D-279) : aucune colonne fixe ne dit la rubrique, une Modification quelque part suffit.
  automation_due_repeats: { key: ['series'], place: at.some, remove: 'delete', hides: ['archived_at'] },
  automation_due_occurrences: { key: byId, derived: { from: ['series', 'due_on'], id: (series, on) => runIdFor('due', series!, on!) }, place: at.some, remove: 'delete', parents: { card: 'items', next_card: 'items', series: 'automation_due_repeats' } },
  automation_runs: { key: byId, derived: { from: ['source_kind', 'source_id', 'occurrence_on'], id: (kind, source, on) => runIdFor(kind as RunKind, source!, on!) }, place: at.some, remove: 'delete' },
  rule_runs: { key: byId, place: at.some, remove: 'delete', parents: { rule: 'automation_rules', card: 'items' } },
  rule_fired: { key: ['rule', 'card', 'fire_key'], place: at.some, remove: 'delete', parents: { rule: 'automation_rules', card: 'items' } },
  flows: { key: byId, place: at.pilotage, remove: 'delete', hides: ['removed_at'] },
  flow_runs: { key: byId, place: at.some, remove: 'edit', parents: { flow: 'flows', item: 'items' } },
  // Partagée : une échéance déjà traitée sur un ordinateur ne l'est pas une seconde fois sur un autre.
  flow_due: { key: ['flow', 'item', 'due_on'], place: at.some, remove: 'edit', parents: { flow: 'flows', item: 'items' } },
  // De même pour un moment programmé (D-705).
  flow_times: { key: ['flow', 'at'], place: at.some, remove: 'edit', parents: { flow: 'flows' } },

  /* Réunions */
  meeting_details: { key: ['meeting_id'], place: at.reunions, remove: 'delete', parents: { meeting_id: 'items' } },
  meeting_agenda: { key: byId, project: ofMeeting, place: at.reunions, remove: 'edit' },
  meeting_participants: { key: byId, project: ofMeeting, place: at.reunions, remove: 'edit' },
  meeting_attachments: { key: byId, project: ofMeeting, place: at.reunions, remove: 'delete', authored: ['added_by'] },
  meeting_proposals: { key: ['proposal_id'], project: ofMeeting, place: at.reunions, remove: 'edit', parents: { proposal_id: 'proposals' } },
  meeting_minutes_drafts: { key: ['meeting_id'], project: ofMeeting, place: at.reunions, remove: 'edit' },
  meeting_minutes: { key: byId, project: ofMeeting, place: at.reunions, remove: 'delete', frozen: true, signer: 'published_by' },

  /* Documents */
  document_details: { key: ['document_id'], place: at.documents, remove: 'delete', hides: ['archived_at'], parents: { document_id: 'items' } },
  document_versions: { key: byId, project: { column: 'document_id', table: 'items' }, place: at.documents, remove: 'delete', frozen: true },
  document_folders: { key: byId, place: at.documents, remove: 'delete' },
  document_shelves: { key: ['document_id'], place: at.documents, remove: 'edit', parents: { document_id: 'items' } },
  doc_review_circuits: { key: byId, place: at.documents, remove: 'delete', once: true, settled: ['version', 'in_turn'], parents: { document_id: 'items', version_id: 'document_versions' } },
  doc_review_reviewers: { key: byId, place: at.documents, remove: 'delete', once: true, settled: ['reviewer_name', 'reviewer_account_id', 'position'], parents: { circuit_id: 'doc_review_circuits' } },

  /* Temps, dans leur propre portée */
  timesheets_entries: { scope: 'time', key: ['item_id', 'person_id', 'day'], place: at.temps, remove: 'edit', person: 'person_id' },
  // Valeurs fermées (D-544). Une note suit la règle de son temps ; un taux est au responsable. Une clé remise l'est au nom de son auteur (`judge.ts`).
  sealed_notes: { scope: 'time', key: ['project_id', 'item_id', 'person_id', 'day'], place: at.temps, remove: 'edit', person: 'person_id' },
  sealed_rates: { scope: 'time', key: ['project_id', 'person_id'], place: at.owner, remove: 'delete' },
  sealed_keys: { scope: 'time', key: ['project_id', 'person_id', 'key_id', 'device_id', 'giver_id'], place: at.temps, remove: 'edit', person: 'person_id' },
  timesheets_remaining: { scope: 'time', key: ['item_id'], place: at.some, remove: 'edit' },
  timesheets_visas: { scope: 'time', key: ['project_id', 'person_id', 'period_start', 'period_end'], place: at.temps, remove: 'edit', signs: 'created_by' },
  timesheets_review_settings: { scope: 'time', key: ['project_id'], place: at.temps, remove: 'edit' },
  people_cited: { scope: 'time', key: ['project_id', 'person_id'], place: at.temps, remove: 'edit' },
  resources_assignments: { scope: 'time', key: ['item_id', 'person_id'], place: at.temps, remove: 'edit' },

  /* Imports : ils peuvent toucher n'importe quel élément (réponse 17 de D-274). */
  import_batches: { key: byId, place: at.every, remove: 'delete', hides: ['reverted_at'] },
  import_mappings: { key: byId, place: at.every, remove: 'edit' },
  import_rows: { key: ['batch_id', 'row_index'], project: { column: 'batch_id', table: 'import_batches' }, place: at.every, remove: 'delete', frozen: true },

  /* Journal et suppression définitive : règles propres, dans `judge.ts`. */
  events: { key: byId, place: at.some, remove: 'delete', frozen: true, signer: 'actor_name' },
  trash_purges: { key: byId, place: at.every, remove: 'delete', isArchive: true, frozen: true },
};

/**
 * De même que `authored`, depuis l'édition 4 des règles (D-1483) : qui a créé, archivé, retiré, placé ou décidé. « Modifié par » n'y est pas (D-858), ni
 * l'auteur d'un lien, qui revient avec le nom de qui l'avait posé.
 */
const LATER_AUTHORED: Readonly<Record<string, readonly string[]>> = {
  projects: ['created_by'],
  progress_reports: ['created_by', 'deleted_by'],
  analyses: ['created_by', 'archived_by'],
  communications: ['created_by'],
  survey_defs: ['created_by', 'deleted_by'],
  survey_responses: ['created_by'],
  form_defs: ['created_by'],
  plan_studies: ['created_by'],
  runsheets: ['created_by'],
  runsheet_steps: ['created_by'],
  proposals: ['created_by', 'decided_by'],
  card_comments: ['deleted_by'],
  checklist_lists: ['created_by'],
  checklist_items: ['created_by'],
  label_assignments: ['created_by'],
  labels: ['created_by'],
  board_columns: ['created_by'],
  board_archived_columns: ['archived_by'],
  board_limits: ['created_by'],
  board_display: ['created_by'],
  board_intake: ['set_by'],
  board_status_choice: ['set_by'],
  board_placements: ['created_by'],
  board_views: ['created_by'],
  board_extra: ['created_by'],
  board_done: ['created_by'],
  board_archived_cards: ['archived_by'],
  board_card_templates: ['created_by', 'archived_by'],
  automation_buttons: ['created_by', 'archived_by'],
  automation_card_repeats: ['created_by', 'archived_by'],
  automation_rules: ['created_by', 'archived_by'],
  automation_due_repeats: ['created_by', 'archived_by'],
  automation_due_occurrences: ['created_by'],
  automation_runs: ['started_by', 'undone_by'],
  rule_runs: ['started_by'],
  flows: ['created_by'],
  meeting_agenda: ['created_by'],
  document_details: ['created_by', 'archived_by'],
  document_versions: ['created_by'],
  document_folders: ['created_by'],
  document_shelves: ['placed_by'],
  import_batches: ['created_by', 'reverted_by'],
  import_mappings: ['created_by'],
};
/** Colonnes qui, écrites, ne portent jamais le nom d'un autre membre. */
export const authoredColumns = (table: string, edition: number): readonly string[] => [...(PROJECT_TABLE_RULES[table]?.authored ?? []), ...(edition >= 4 && Object.hasOwn(LATER_AUTHORED, table) ? LATER_AUTHORED[table]! : [])];

/**
 * Ce qui agit plus tard, chez un autre. `does` : la colonne qui dit quoi faire. `setting` : le réglage, toujours écrit entier ; la colonne `back`,
 * qui remet la ligne en service, l'emporte avec elle. Deux saisies faites en même temps ne se mélangent donc pas en un réglage que personne n'a fait.
 */
export const ACTING_TABLES: Readonly<Record<string, { does: string; setting: readonly string[]; back: string }>> = {
  flows: { does: 'spec', setting: ['spec', 'enabled', 'since'], back: 'removed_at' },
  automation_rules: { does: 'spec', setting: ['spec', 'enabled'], back: 'archived_at' },
  automation_buttons: { does: 'steps', setting: ['steps', 'paused'], back: 'archived_at' },
  automation_card_repeats: { does: 'template_id', setting: ['template_id', 'target_column', 'unit', 'every', 'first_on', 'due_offset', 'paused'], back: 'archived_at' },
  // La carte change à chaque avance, pour une autre du même type (`judge.ts` le vérifie) : une avance ne défait pas une pause faite en même temps.
  automation_due_repeats: { does: 'target_card', setting: [], back: 'archived_at' },
};
/** Colonnes à écrire avec celle-ci, elle comprise. */
export function writtenWith(table: string, column: string): readonly string[] {
  const acting = ACTING_TABLES[table];
  if (!acting) return [];
  return acting.setting.includes(column) ? acting.setting : column === acting.back ? [column, ...acting.setting] : [];
}

/** Qui change une table de la portée « équipe ». */
export type TeamTableWho =
  /** Administrateur seulement. */
  | 'admin'
  /** Ajouter : aussi qui modifie quelque chose dans un projet partagé (sa méthode, ses modèles). Changer ou retirer : administrateur. */
  | 'add'
  /** Réglage d'une méthode de l'équipe, sans contenu : qui peut ajouter le pose, le change et le retire. */
  | 'choice'
  /** Annuaire des fournisseurs : administrateur, ou qui en a reçu le droit de l'un d'eux (D-1207). */
  | 'procurement'
  /** Jours de travail d'une personne : elle-même, ou un administrateur (D-136, D-1482). */
  | 'people'
  /** Fiche d'un membre : lui-même (`ownPerson`), sauf son nom, ou un administrateur. Elle ne se retire pas. */
  | 'card';

export interface TeamTableRule {
  key: readonly string[];
  who: TeamTableWho;
  /** Colonne du nom de la personne : chacun change aussi ses propres lignes. */
  ownName?: string;
  /** Colonne de clé qui désigne la fiche de la personne : chacun change aussi les siennes. */
  ownPerson?: string;
  /** Version publiée : elle ne se recrée jamais, et ces colonnes n'y changent plus, administrateur compris. */
  published?: readonly string[];
  /** Colonnes que change aussi qui peut ajouter. */
  shared?: readonly string[];
  /** Colonne du membre à qui la ligne s'adresse : lui seul l'efface. */
  addressee?: string;
}

export const TEAM_TABLE_RULES: Readonly<Record<string, TeamTableRule>> = {
  method_versions: { key: ['method_key', 'version'], who: 'add', published: ['definition', 'checksum'] },
  method_draft_archive: { key: byId, who: 'admin' },
  packs_versions: { key: ['pack_key', 'version'], who: 'add', published: ['content', 'checksum'] },
  document_templates: { key: byId, who: 'add', shared: ['name', 'description', 'updated_at', 'updated_by'] },
  document_template_versions: { key: byId, who: 'add', published: ['template_id', 'version', 'relative_path', 'size', 'sha256', 'slots', 'bindings'] },
  document_template_links: { key: ['method_key', 'deliverable_id'], who: 'choice' },
  message_templates: { key: byId, who: 'add', shared: ['title', 'subject', 'body', 'updated_at', 'updated_by'] },
  diagram_templates: { key: byId, who: 'add', shared: ['title', 'content', 'updated_at', 'updated_by'] },
  document_charter: { key: byId, who: 'admin' },
  project_templates: { key: byId, who: 'add', shared: ['title', 'method_name', 'content', 'updated_at', 'updated_by'] },
  work_templates: { key: byId, who: 'add', shared: ['title', 'content', 'updated_at', 'updated_by'] },
  portfolio_criteria: { key: byId, who: 'admin' },
  people: { key: byId, who: 'card', ownPerson: 'id' },
  resources_capacities: { key: ['person_id', 'unit', 'period'], who: 'card', ownPerson: 'person_id' },
  // Un droit donné personne par personne (D-1207) : chacun est responsable des projets qu'il partage, aucun droit sur un projet n'y suffit.
  suppliers_cards: { key: byId, who: 'procurement' },
  // Une salle prise l'est pour tous : qui travaille dans un projet partagé en ajoute, en réserve et en libère (D-808).
  bookings_things: { key: byId, who: 'choice' },
  bookings_slots: { key: byId, who: 'choice' },
  // Avis d'annulation (EQ-6) : qui peut réserver (donc annuler) peut en écrire un. Il ne s'efface que par la personne à prévenir, ou avec la réservation
  // qui lui est remise (D-1210). Qui a annulé se lit dans les envois signés, pas dans `by_name`.
  booking_cancel_notices: { key: byId, who: 'choice', addressee: 'for_member' },
  workcal_team: { key: byId, who: 'admin' },
  workcal_team_days: { key: byId, who: 'admin' },
  workcal_team_rhythms: { key: byId, who: 'admin' },
  workcal_people: { key: byId, who: 'people', ownName: 'name' },
  workcal_person_days: { key: byId, who: 'people', ownName: 'person' },
  workcal_person_rhythms: { key: byId, who: 'people', ownName: 'person' },
};

/** Table que seuls les administrateurs s'échangent (D-543). Sans `remove`, une ligne ne se retire pas ; connue, elle ne se recrée pas. */
export interface AdminTableRule {
  key: readonly string[];
  /** Une décision enregistrée ne change plus, administrateur compris. */
  frozen?: true;
  /** Colonne du nom affiché de l'auteur : jamais celui d'un autre membre. */
  signer?: string;
  /** Colonnes écrites à la création seulement. */
  settled?: readonly string[];
  remove?: true;
  /** La ligne n'existe qu'écrite avec celle-ci, dans le même geste. */
  within?: { table: string; column: string };
}
export const ADMIN_TABLE_RULES: Readonly<Record<string, AdminTableRule>> = {
  portfolio_programs: { key: byId, signer: 'created_by', settled: ['created_at'] },
  portfolio_selections: { key: byId, signer: 'created_by', settled: ['created_at'] },
  portfolio_requests: { key: byId, signer: 'created_by', settled: ['ref', 'seq', 'created_at'] },
  portfolio_request_scores: { key: ['request_id', 'criterion_id'], remove: true },
  portfolio_request_decisions: { key: byId, frozen: true, signer: 'decided_by' },
  portfolio_arbitrations: { key: byId, frozen: true, signer: 'created_by' },
  portfolio_arbitration_projects: { key: ['arbitration_id', 'project_id'], frozen: true, within: { table: 'portfolio_arbitrations', column: 'arbitration_id' } },
  // D-1170 : objectifs et périodes. Une mesure, un gain ou un projet cité se corrige et se retire ; un objectif se met de côté ; une période supprimée garde sa ligne.
  portfolio_goals: { key: byId, signer: 'created_by', settled: ['created_at'] },
  portfolio_goal_projects: { key: ['goal_id', 'project_id'], remove: true },
  portfolio_goal_measures: { key: ['goal_id', 'measured_on'], remove: true },
  portfolio_goal_gains: { key: ['goal_id', 'gained_on'], remove: true },
  portfolio_freezes: { key: byId, signer: 'created_by', settled: ['created_at'] },
  portfolio_freeze_projects: { key: ['freeze_id', 'project_id'], remove: true },
  portfolio_release_types: { key: ['type_key'] },
};

/**
 * Colonnes qu'une règle lit sur une ligne déjà créée : le relevé en garde la valeur de naissance, y compris après une suppression définitive
 * (identifiants seulement, jamais un texte saisi). Une modification n'a pas le droit de les écrire. Les colonnes de la clé n'y sont pas : la
 * ligne d'un lot les porte toujours.
 */
export const FIXED_COLUMNS: Readonly<Record<string, readonly string[]>> = Object.fromEntries(
  Object.entries(PROJECT_TABLE_RULES).map(([table, rule]) => {
    const read = new Set<string>();
    if (rule.project !== 'self') read.add(rule.project ? rule.project.column : 'project_id');
    if (rule.place.at === 'item') for (const c of rule.place.columns) read.add(c);
    if (rule.place.at === 'type') read.add(rule.place.via ? rule.place.via.column : rule.place.column);
    for (const c of [rule.person, rule.goesWith?.column, ...Object.keys(rule.parents ?? {})]) if (c) read.add(c);
    if (table === 'proposals') read.add('source_kind');
    if (table === 'card_comments') read.add('author_id');
    if (table === 'automation_due_occurrences') for (const c of ['card', 'next_card']) read.add(c);
    return [table, [...read].filter((c) => !rule.key.includes(c))];
  }),
);

/** Colonnes qui changent, et que `judge.ts` lit pourtant. */
const READ_COLUMNS: Readonly<Record<string, readonly string[]>> = {
  events: ['entity_kind', 'entity_id', 'action'],
  doc_review_circuits: ['state'],
  doc_review_reviewers: ['inscribed'],
  automation_due_occurrences: ['undone'],
  rule_runs: ['status'],
  timesheets_visas: ['state'],
  flows: ['spec', 'enabled'],
  automation_rules: ['spec', 'enabled'],
  automation_buttons: ['steps', 'paused'],
  automation_card_repeats: ['template_id', 'paused'],
  automation_due_repeats: ['target_card', 'paused'],
};

/** La clé est un identifiant fait pour la ligne, et non celui d'une autre ligne qu'elle complète. */
export const hasOwnId = (table: string): boolean => {
  const key = Object.hasOwn(PROJECT_TABLE_RULES, table) ? PROJECT_TABLE_RULES[table]!.key : byId;
  return key.length === 1 && (key[0] === 'id' || key[0] === 'series');
};

/** Une personne en Lecture peut-elle créer et changer les siennes dans cette table ? */
export const readersWrite = (table: string): boolean => Object.hasOwn(PROJECT_TABLE_RULES, table) && PROJECT_TABLE_RULES[table]!.readers === true;

/** Colonnes qu'une règle lit dans le lot : toujours écrites entières et en clair, pour qu'un texte mis à part n'y cache rien. */
export const PLAIN_COLUMNS: Readonly<Record<string, ReadonlySet<string>>> = Object.fromEntries([
  ...Object.entries(PROJECT_TABLE_RULES).map(([table, rule]) => {
    return [table, new Set([...rule.key, ...FIXED_COLUMNS[table]!, ...(rule.settled ?? []), ...(rule.hides ?? []), ...(rule.ownerColumns ?? []), ...(rule.signer ? [rule.signer] : []), ...(rule.signs ? [rule.signs] : []), ...authoredColumns(table, 4), ...(READ_COLUMNS[table] ?? [])])] as const;
  }),
  ...Object.entries(TEAM_TABLE_RULES).map(([table, rule]) => [table, new Set([...rule.key, ...(rule.ownName ? [rule.ownName] : []), ...(rule.addressee ? [rule.addressee] : []), ...(table === 'people' ? ['name'] : [])])] as const),
  ...Object.entries(ADMIN_TABLE_RULES).map(([table, rule]) => [table, new Set([...rule.key, ...(rule.signer ? [rule.signer] : []), ...(rule.settled ?? []), ...(table === 'portfolio_requests' ? ['status', 'project_id'] : [])])] as const),
]);

/** Colonnes qui ne se réécrivent pas, ou pas avec la seule Modification : confirmer une ligne en choisit une autre. */
export const isGuarded = (table: string, column: string): boolean => {
  const admin = ADMIN_TABLE_RULES[table];
  if (admin) return admin.signer === column || (admin.settled ?? []).includes(column);
  const rule = PROJECT_TABLE_RULES[table];
  return rule !== undefined && (rule.signer === column || FIXED_COLUMNS[table]!.includes(column) || (rule.settled ?? []).includes(column) || (rule.hides ?? []).includes(column) || (rule.ownerColumns ?? []).includes(column));
};

/** Tout ce qu'une règle demande au relevé : les colonnes fixes, et le nom porté par les lignes de jours de travail d'une personne. */
export const FACT_COLUMNS: Readonly<Record<string, readonly string[]>> = {
  ...FIXED_COLUMNS,
  ...Object.fromEntries(Object.entries(TEAM_TABLE_RULES).flatMap(([table, rule]) => (rule.ownName ? [[table, [rule.ownName]]] : []))),
};

/** Tables qui ne s'échangent jamais, avec la raison. Un lot qui en porte une ligne est refusé. */
export const KEPT_HERE: Readonly<Record<string, string>> = {
  _migrations: 'moteur de la base de cet ordinateur',
  workspace_meta: 'réglages de cet Espace de travail',
  actors: 'personnes qui ont écrit sur cet ordinateur',
  event_chain: 'contrôle du Journal, recalculé ici',
  stored_contents: 'contenus présents ici, tenus par des déclencheurs',
  ref_counters: 'compteurs des références, recalculés ici',
  link_ends: 'bouts de liens de l’ancien mode équipe',
  search_scans: 'texte reconnu ici sur les scans',
  activity_seen: 'ce que la personne a déjà lu',
  board_models: 'modèles de tableau de la personne',
  document_working_copies: 'copies de travail de cet ordinateur',
  document_openings: 'documents ouverts depuis cet ordinateur',
  template_versions: 'états précédents des modèles, gardés par cet ordinateur (D-738)',
  document_origin_marks: 'marque de provenance d’un fichier reçu ici',
  template_origin_marks: 'marque de provenance d’un fichier reçu ici',
  resources_rates: 'taux des personnes dans la liste de cet ordinateur',
  resources_project_rates: 'taux d’un projet, ouverts ici pour son responsable : ils voyagent fermés (`sealed_rates`)',
  resources_known_people: 'noms déjà vus sur cet ordinateur',
  people_aliases: 'autres écritures et fusions de la liste de cet ordinateur',
  people_distinct: 'rapprochements de noms écartés dans la liste de cet ordinateur',
  people_skills: 'compétences notées dans la liste de cet ordinateur',
  portfolio_scores: 'priorités du portefeuille : la Lecture d’un projet ne doit pas les ouvrir',
  portfolio_project_class: 'pilotage du portefeuille, non échangé',
  portfolio_reports: 'pilotage du portefeuille, non échangé',
  workcal_project_copies: 'jours de travail portés par un projet prêté',
  trash_pending_files: 'fichiers encore à effacer de cet ordinateur',
  trash_files: 'pièces jointes retirées, dans la corbeille de cet ordinateur',
};

/** Familles de tables qui ne s'échangent jamais : connexions, secrets, sons, extensions, dossiers et réglages de l'ordinateur. */
export const KEPT_HERE_PREFIXES: Readonly<Record<string, string>> = {
  connector_: 'connexions et messageries de cet ordinateur',
  extension: 'programmes ajoutés : chaque ordinateur décide des siens',
  meeting_minutes_choice: 'choix d’affichage de cet ordinateur',
  meeting_private_notes: 'notes privées',
  meeting_session_: 'séance en cours sur cet ordinateur',
  meeting_spoken_marks: 'repères liés au son, qui reste ici',
  meeting_unsaved_copies: 'saisies mises à l’abri ici',
  personal_reminders: 'rappels posés par la personne pour elle-même',
  myday_: 'journée et tâches de la personne, minuteur compris',
  project_copies: 'copie chiffrée du projet, tenue par cet ordinateur',
  project_copy_: 'copie chiffrée du projet, tenue par cet ordinateur',
  project_events_aside: 'suite d’un projet mise de côté ici',
  project_files_aside: 'suite d’un projet mise de côté ici',
  project_rows_aside: 'suite d’un projet mise de côté ici',
  project_folder: 'dossier du projet, tenu par cet ordinateur',
  project_relays: 'prêts de projet par fichier',
  project_signers: 'signataires reconnus par cet ordinateur',
  project_takes_begun: 'reprise d’un projet en cours ici',
  provider_answers: 'assistant IA de cet ordinateur',
  provider_configs: 'assistant IA de cet ordinateur',
  provider_data_: 'assistant IA de cet ordinateur',
  provider_fills: 'assistant IA de cet ordinateur',
  provider_formula_runs: 'assistant IA de cet ordinateur',
  provider_reading_: 'assistant IA de cet ordinateur',
  provider_runs: 'assistant IA de cet ordinateur',
  provider_tests: 'assistant IA de cet ordinateur',
  provider_verifications: 'assistant IA de cet ordinateur',
  recording: 'sons et transcriptions, qui restent ici',
  retention_: 'durées de conservation de cet Espace de travail',
  survey_ballot_: 'urne d’un vote secret',
  team_: 'suivi des échanges sur cet ordinateur',
  ui_: 'préférences d’écran de la personne',
};

/** Raison pour laquelle une table reste ici, ou `null`. */
export function keptHere(table: string): string | null {
  if (Object.hasOwn(KEPT_HERE, table)) return KEPT_HERE[table]!;
  return Object.entries(KEPT_HERE_PREFIXES).find(([prefix]) => table.startsWith(prefix))?.[1] ?? null;
}
