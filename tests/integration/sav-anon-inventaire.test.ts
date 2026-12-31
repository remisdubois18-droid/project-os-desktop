/**
 * Chantier SAV-ANON-COURRIELS, R5 — inventaire **fermé** de l'export anonymisé.
 *
 * L'essai ouvre un espace neuf (toutes les migrations), lit les tables et les colonnes réelles (`sqlite_master`,
 * `PRAGMA table_info`) et exige :
 * 1. que la liste des tables de l'espace soit celle figée ci-dessous (`TABLES_FIGEES`) : une table nouvelle le rend rouge —
 *    c'est voulu (règle « export anonymisé pour toute table nouvelle qui garde un nom, une adresse ou un texte libre ») ;
 * 2. que **chaque colonne** des tables de l'inventaire (`INVENTAIRE`) soit classée, une seule fois : soit « traitée » par une
 *    constante de `src/backend/modules/backup/anonymize.ts` (lue ici, jamais recopiée), soit écrite ci-dessous comme
 *    « texte libre », « technique » ou « limite », avec sa raison.
 *
 * **Quand cet essai échoue**, son message dit quoi classer et où. En bref :
 * - colonne qui garde un nom de personne → `PERSON_NAME_TABLE_COLUMNS` ; un identifiant de compte → `PERSON_ID_TABLE_COLUMNS` ;
 *   une adresse ou un identifiant de connexion → `ADDRESS_COLUMNS` ; une liste JSON d'adresses → `ADDRESS_LIST_COLUMNS` ;
 *   un JSON qui range un identifiant → `JSON_IDENTIFIER_COLUMNS` ; un libellé de compte ou de connexion → `LABEL_COLUMNS`
 *   (fichier `src/backend/modules/backup/anonymize.ts`, chantier titulaire : SAV), avec un cas d'essai ;
 * - sinon, une ligne dans `INVENTAIRE` ci-dessous (`libre`, `technique` ou `limite`, raison écrite) ;
 * - colonne à ne pas emporter du tout (montant, empreinte d'un nom) → `WITHHELD_COLUMNS` du même fichier ;
 * - table nouvelle : l'ajouter à `TABLES_FIGEES` après avoir répondu à la question, et à `INVENTAIRE` si elle garde un nom,
 *   une adresse ou un texte libre ; une table propre au poste qui ne doit sortir dans **aucun** export va dans
 *   `STATION_ONLY_TABLES` de `src/backend/modules/backup/export.ts` et dans `HORS_EXPORT` ci-dessous.
 *
 * Intégration D-260 : tables des vagues D-258 et D-259 classées (sondages, rapports, analyses, portefeuille, ressources,
 * temps passés, marque « vu », demandes de congé). 
 */
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADDRESS_COLUMNS, ADDRESS_LIST_COLUMNS, JSON_IDENTIFIER_COLUMNS, LABEL_COLUMNS, PERSON_ID_COLUMN, PERSON_ID_TABLE_COLUMNS, PERSON_NAME_COLUMNS, PERSON_NAME_JSON_COLUMNS, PERSON_NAME_TABLE_COLUMNS, WITHHELD_COLUMNS } from '../../src/backend/modules/backup/anonymize-columns';
import { STATION_ONLY_TABLES } from '../../src/backend/modules/backup/export';
import { testEnv, type TestEnv } from '../helpers/backend';

const ICI = 'tests/integration/sav-anon-inventaire.test.ts';
const AIDE = 'src/backend/modules/backup/anonymize-columns.ts';

/** Tables d'un espace neuf, toutes migrations appliquées (relevé du 2026-11-19, tête de `claude/scr-integration` ; puis `integ-g54`, D-260). */
const TABLES_FIGEES = [
  '_migrations',   'actors', 'automation_buttons', 'automation_card_repeats', 'automation_due_occurrences', 'automation_due_repeats', 'automation_rules',
  'automation_runs', 'automation_settings', 'board_archived_cards', 'board_archived_columns', 'board_card_covers', 'board_card_template_entries',
  'board_card_template_labels', 'board_card_templates', 'board_column_looks', 'board_columns', 'board_display', 'board_done', 'board_extra', 'board_intake', 'board_limits', 'board_models',
  'board_placements', 'board_status_choice', 'board_views', 'booking_cancel_notices', 'bookings_slots', 'bookings_things', 'card_comment_threads', 'card_comments', 'card_files', 'checklist_items', 'checklist_lists', 'communications', 'connector_agenda_connections', 'connector_agenda_links', 'connector_agenda_runs', 'connector_connections', 'connector_google_accounts', 'connector_links',
  'connector_m365_accounts', 'connector_m365_sends', 'connector_mail_accounts', 'connector_mail_files', 'connector_mail_proposals', 'connector_mail_sends', 'connector_storage_accounts', 'connector_syncs',
  'diagram_templates', 'document_charter', 'doc_review_circuits', 'doc_review_reviewers', 'document_details', 'document_folders', 'document_shelves', 'document_template_links', 'document_template_versions', 'document_templates', 'document_openings', 'document_origin_marks', 'document_versions', 'document_working_copies',
  'event_chain', 'events', 'extension_calls', 'extension_contributions', 'extension_grants', 'extension_policy', 'extension_runs', 'extension_schedule_state',
  'extension_versions', 'extensions', 'import_batches', 'import_mappings', 'import_rows', 'items',
  'label_assignments', 'labels', 'link_ends', 'links', 'meeting_agenda', 'meeting_attachments', 'meeting_details', 'meeting_minutes',
  'meeting_minutes_choice', 'meeting_minutes_drafts', 'meeting_participants', 'meeting_proposals', 'meeting_private_notes', 'meeting_session_log', 'meeting_unsaved_copies', 'meeting_session_mark_refusals', 'meeting_spoken_marks', 'message_templates', 'method_draft_archive',
  'method_versions', 'migration_resolutions', 'milestone_decisions', 'packs_versions', 'people', 'people_aliases', 'people_cited', 'people_distinct', 'people_skills',
  'project_baselines', 'project_migrations', 'project_phases', 'project_relays', 'project_signers', 'project_templates', 'work_templates', 'template_versions', 'projects', 'proposals',
  'provider_reading_proposals', 'provider_answers', 'provider_configs', 'provider_data_consents', 'provider_data_settings', 'provider_fills', 'provider_formula_runs', 'provider_project_rules', 'provider_reading_access', 'provider_reading_log',
  'provider_runs', 'provider_tests', 'provider_verifications', 'recording_audio_purges', 'recording_captures', 'recording_consents', 'recording_excerpts',
  'recording_extractions', 'recording_retention_runs', 'recording_settings',   'recording_transcripts', 'recordings',
  'ref_counters', 'rule_fired', 'rule_runs', 'rule_settings',     'ui_preferences', 'ui_unsaved_copies', 'ui_drafts',
  'workcal_people', 'workcal_person_days', 'workcal_person_rhythms', 'workcal_project_copies', 'workcal_project_days', 'workcal_team', 'workcal_team_days',
  'workcal_team_rhythms', 'workspace_meta',
  // D-588 : canaux de discussion (leur adresse reste au coffre du poste).
  'connector_channels', 'connector_channel_sends',
  'suppliers_cards', // D-786
  // Vagues D-258 et D-259 (intégration D-260).
  'flows', 'flow_runs', 'flow_due', 'flow_times', // D-603, D-705
  'plan_studies', // D-1050 : études du planning.
  'runsheets', 'runsheet_steps', // D-789 : déroulés heure par heure.
  'form_defs', 'form_receipts', // D-702 : formulaires à remplir sans Project OS.
  'personal_reminders', // D-602 : rappels posés par la personne ; note retirée de l'export.
  'activity_seen', 'analyses', 'portfolio_criteria', 'portfolio_scores', 'progress_reports', 'resources_assignments', 'resources_known_people',
  'resources_rates', 'resources_capacities', 'survey_ballot_answers', 'survey_ballot_counts', 'survey_defs', 'survey_responses', 'timesheets_entries', 'timesheets_remaining',
  // BAO-9 (relance D-264/D-265, R-2) : phrase d'envoi du compte rendu.
  'mailsend_phrases',
  // D-589 : réglages et trace du renvoi vers un outil, propres au poste.
  'connector_writeback', 'connector_writeback_sends',
  // D-586 : clés du coffre de ce poste encore à retirer après un effacement.
  'connector_secrets_to_forget',
  // D-1020 : dernière lecture, dernière erreur et surveillance des connexions, propres au poste.
  'connector_checks',
  // D-1350 : avis automatiques d'un canal, propres au poste.
  'connector_channel_autos', 'connector_channel_waiting',
  // ATQ-02 (audit du 21/12/2026) : marque « venu d'Internet » d'une version de modèle, propre au poste.
  'template_origin_marks',
  // Corbeille commune (D-326) : trace minimale des suppressions définitives.
  'trash_purges',
  // Audit du 2026-12-11 (FUN-02, FUN-03, FUN-08) : demandes, programmes, classement des projets, arbitrages.
  'portfolio_arbitration_projects', 'portfolio_arbitrations', 'portfolio_programs', 'portfolio_project_class', 'portfolio_request_decisions',
  'portfolio_request_scores', 'portfolio_requests', 'portfolio_selections', 'portfolio_reports',
  'portfolio_goals', 'portfolio_goal_projects', 'portfolio_goal_measures', 'portfolio_goal_gains',
  // D-1062 à D-1064 : périodes sans mise en production et types comptés, propres au poste.
  'portfolio_freezes', 'portfolio_freeze_projects', 'portfolio_release_types',
  // BAO-4, relance D-264 R-c1 (passage borné) : réglage de la validation des temps et visas, propres au poste.
  'timesheets_review_settings', 'timesheets_visas',
  // Ma journée (D-562, D-563), propre au poste.
  'myday_follows', 'myday_plan', 'myday_tasks', 'myday_timer',
  // FDP-09 (D-469) : durées de conservation et fichiers d'un effacement interrompu, propres au poste.
  'retention_announcements', 'retention_holds', 'retention_reports', 'retention_rule', 'trash_files', 'trash_pending_files',
  // D-485 : dossier de chaque projet sur ce poste.
  'project_folders',
  'project_folder_asides', 'project_folder_drawings', 'project_folder_files', 'project_folder_minutes', 'project_folder_move_files', 'project_folder_moves', 'project_folder_removals', 'project_folder_traces',
  'project_copy_keys', 'project_copy_own_signatures', 'project_copies', 'project_copy_folders', 'project_copy_versions',
  // D-500 : à qui sert chaque contenu gardé par l'application.
  'stored_contents',
  'project_events_aside', 'project_rows_aside', 'project_files_aside', 'project_takes_begun',
  // D-532 : registre des changements de l'équipe.
  'team_scopes', 'team_writer', 'team_seens', 'team_ops', 'team_rows', 'team_heads', 'team_texts', 'team_aside', 'team_conflicts', 'team_purged', 'team_book', 'team_sent', 'team_looked', 'team_links', 'team_kept', 'team_given', 'team_unsent',
  // D-538 : fichiers échangés avec l'équipe.
  'team_files_sent', 'team_files_known', 'team_files_doubted', 'team_files_posed',
  // D-533 : l'équipe, vue de cet ordinateur.
  'team_self', 'team_acts', 'team_invitations',
  // D-547 : contenus fermés des feuilles de secours de l'équipe.
  'team_sheets',
  // D-537 : saisies à vérifier.
  'team_review_kept', 'team_review_read', 'team_review_redone',
  // D-618 : avis de l'équipe.
  'team_notices_seen',
  // D-1084 : texte reconnu sur les scans.
  'search_scans',
  // D-544 : taux d'un projet partagé, notes et taux fermés pour leurs lecteurs.
  'resources_project_rates', 'sealed_keys', 'sealed_notes', 'sealed_rates', 'team_shown_notes', 'team_drawn_keys',
];

/**
 * Tables propres au poste qui ne sortent dans **aucun** export, complet ou anonymisé (`STATION_ONLY_TABLES` de `backup/export.ts`) ;
 * la sauvegarde complète les garde. Elles n'ont donc aucune colonne à classer ici.
 */
const HORS_EXPORT: Record<string, string> = {
  provider_reading_proposals: 'changements proposés par l’application Claude ou ChatGPT et pas acceptés (D-1141)',
  team_self: 'place de cet ordinateur dans l’équipe, et sa demande d’entrée (D-533)',
  team_acts: 'actes signés de l’équipe reçus ici : ils se reçoivent de nouveau, jamais d’un export (D-533)',
  team_invitations: 'invitations faites sur ce poste, avec leur code (D-533)',
  team_sheets: 'contenus fermés des feuilles de secours de l’équipe, gardés pour les remettre en place (D-547)',
  project_signers: 'personnes que ce poste a reconnues (F1B, D-88)',
  survey_ballot_answers: 'réponses brutes d’un sondage anonyme encore ouvert (SONDAGES D2 ; réponse du propriétaire D-260 : « Garder et prévenir »)',
  survey_ballot_counts: 'nombre de bulletins d’un sondage anonyme encore ouvert (SONDAGES D2)',
  meeting_private_notes: 'notes privées de l’animateur, propres au poste (r3-avant, D-299) ; la sauvegarde complète les garde',
  meeting_unsaved_copies: 'copies de secours des saisies de réunion non enregistrées, propres au poste (SAP-01, audit du 21/12/2026) ; la sauvegarde complète les garde',
  template_versions: 'versions précédentes des modèles, propres au poste (D-738) ; la sauvegarde complète les garde',
  myday_tasks: 'tâches personnelles, propres au poste (D-563) ; la sauvegarde complète les garde',
  myday_plan: 'plan du jour, propre au poste (D-563) ; la sauvegarde complète le garde',
  myday_follows: 'fiches suivies, propres au poste (D-1105) ; la sauvegarde complète les garde',
  myday_timer: 'minuteur en cours, propre au poste (D-562) ; la sauvegarde complète le garde',
  ui_unsaved_copies: 'saisies mises à l’abri avant le verrouillage de l’espace, propres au poste (FDP-04, audit du 21/12/2026) ; la sauvegarde complète les garde',
  ui_drafts: 'brouillons de documents et de méthodes gardés pendant l’écriture, propres au poste (relecture de la version 2) ; la sauvegarde complète les garde',
  search_scans: 'texte reconnu sur les scans, propre au poste (D-1084) : relu dans les fichiers ; la sauvegarde complète le garde',
  stored_contents: 'empreintes des contenus gardés par l’application (D-500) : refaites par les lignes qui les citent',
  event_chain: 'empreintes chaînées du Journal propres au poste (D-397) : recalculées sur le poste qui reçoit',
  document_origin_marks: 'marque « venu d’Internet » relevée à l’import sur ce poste (SEC-N17, D-377) : un autre poste juge lui-même un document reçu',
  template_origin_marks: 'marque « venu d’Internet » relevée à l’import d’un modèle sur ce poste (ATQ-02) : un autre poste juge lui-même un modèle reçu',
  retention_rule: 'durée de conservation des projets clos choisie sur ce poste (FDP-09, D-469) : un autre poste ne reçoit jamais un ordre d’effacement',
  retention_announcements: 'effacements annoncés sur ce poste (FDP-09) : la prévenance se fait devant la personne du poste',
  retention_holds: 'projets gelés sur ce poste, avec leur motif saisi (FDP-09)',
  retention_reports: 'comptes rendus d’effacement de ce poste, nombres seuls (FDP-09)',
  project_folders: 'chemin du dossier de chaque projet sur ce poste (D-485) : il ne vaut pas ailleurs et peut porter un nom de compte',
  project_folder_asides: 'anciens fichiers mis de côté par un déplacement sur ce poste (D-485)',
  project_folder_files: 'noms des fichiers dans le dossier du projet, valables sur ce poste (D-485)',
  project_folder_drawings: 'dessins des schémas déjà écrits dans le dossier du projet sur ce poste (D-658)',
  project_folder_minutes: 'comptes rendus validés déjà écrits dans le dossier du projet sur ce poste (D-485)',
  project_folder_move_files: 'déplacement en cours sur ce poste (D-485)',
  project_folder_moves: 'déplacement en cours sur ce poste (D-485)',
  project_folder_removals: 'retraits à finir dans un dossier, avec son chemin sur ce poste (D-485)',
  project_copy_keys: 'fichier de clé du dossier de chaque projet (D-485) : des enveloppes, sans valeur hors de cet Espace de travail',
  project_copy_own_signatures: 'empreintes des clés de signature de cet Espace de travail (D-485)',
  project_copies: 'copies chiffrées posées dans les dossiers : noms tirés au hasard et empreintes (D-485)',
  project_copy_folders: 'dossiers où une copie a été posée, avec leur chemin sur ce poste et le dernier compte passé (D-485)',
  project_copy_versions: 'anciennes versions déposées dans les dossiers : noms calculés avec la clé du projet (D-500)',
  project_events_aside: 'événements d’une suite de projet mise de côté sur ce poste (D-485)',
  project_rows_aside: 'lignes de cette suite qui ne voyagent jamais, dont un brouillon tiré d’un enregistrement (D-485)',
  project_files_aside: 'fichiers de cette suite restés sur ce poste (D-485)',
  project_takes_begun: 'reprises de dossier commencées sur ce poste et pas finies (D-485)',
  project_folder_traces: 'nom du dossier qu’avait le projet sur ce poste, laissé par une sauvegarde (D-485)',
  connector_channel_autos: 'accord donné à des avis automatiques, propre à ce poste (D-1350)',
  connector_channel_waiting: 'changements pas encore annoncés, effacés après l’envoi (D-1350)',
  connector_checks: 'dernière lecture, dernière erreur et empreintes des connexions de ce poste (D-1020)',
  connector_secrets_to_forget: 'noms techniques de clés du coffre de ce poste, à retirer après un effacement, sans aucun secret (D-586)',
  trash_files: 'pièces retirées, gardées dans la corbeille de cet ordinateur (D-1031) ; la sauvegarde complète les garde',
  trash_pending_files: 'fichiers d’un effacement interrompu, encore à retirer de ce poste (FDP-09)',
  team_scopes: 'projets que ce poste échange avec l’équipe (D-532)',
  team_writer: 'identité sous laquelle ce poste écrit dans l’équipe (D-532)',
  team_seens: 'listes de numéros de lots (D-532)',
  team_ops: 'en-têtes des lots échangés, et enveloppes prêtes à partir (D-532)',
  team_rows: 'copie des lignes échangées : l’export les a déjà dans leurs tables (D-532)',
  team_heads: 'dernier lot reçu de chaque ordinateur (D-532)',
  team_texts: 'textes longs des lignes échangées (D-532)',
  team_aside: 'lignes mises de côté en réunissant les changements (D-532)',
  team_conflicts: 'saisies faites en même temps, à vérifier (D-532)',
  team_purged: 'identifiants des objets effacés pour de bon (D-532)',
  team_book: 'équipe à qui sont les lots échangés (D-532)',
  team_sent: 'dernier lot déposé par ce poste (D-532)',
  team_looked: 'projets de l’équipe lus en entier sur ce poste (D-532)',
  team_links: 'suite contrôlée des lots reçus, encore chiffrés (D-532)',
  team_kept: 'lots reçus, encore chiffrés, à redonner à un autre ordinateur de l’équipe (D-533)',
  team_given: 'noms des lots redonnés par ce poste, encore dans le dossier partagé (D-533)',
  team_unsent: 'saisies jamais parties, à redonner sous une identité neuve (D-532)',
  team_files_sent: 'fichiers que ce poste a déposés pour l’équipe (D-538)',
  team_files_known: 'fichiers déjà échangés par ce poste, par projet (D-538)',
  team_files_doubted: 'fichiers cités par l’équipe et pas encore reçus sur ce poste, par empreinte',
  team_files_posed: 'pièces jointes reçues de l’équipe et posées sur ce poste (D-538)',
  team_review_kept: 'lignes gardées malgré une suppression, à lire par la personne (D-537)',
  team_review_read: 'saisies à vérifier déjà lues sur ce poste (D-537)',
  team_review_redone: 'identifiant neuf d’une création refusée puis proposée à nouveau (D-537)',
  team_notices_seen: 'ce que la personne de ce poste a déjà vu des changements de l’équipe : des identifiants seulement (D-618)',
  team_shown_notes: 'valeur fermée d’où vient la note montrée, ou note à fermer quand le coffre sera ouvert (D-544)',
  team_drawn_keys: 'identifiants des clés tirées par ce poste, sans aucune clé (D-544)',
};

type Manual = { libre: string } | { technique: string } | { limite: string };
/** Texte libre : les noms connus de l'espace et toutes les adresses y sont remplacés par le passage général. */
const libre = (raison: string): Manual => ({ libre: raison });
/** Technique : ni nom, ni adresse, ni texte saisi par une personne. */
const technique = (raison: string): Manual => ({ technique: raison });
/** Limite écrite : peut garder une donnée de personne que l'export anonymisé ne remplace pas (écrite au guide et à la fiche). */
const limite = (raison: string): Manual => ({ limite: raison });

const ID = technique('identifiant technique de la ligne ou d’une ligne liée (pas un compte)');
const DATE = technique('date');
const REV = technique('numéro de révision');
const SHA = technique('empreinte ou taille');
const ETAT = technique('valeur d’une liste fermée');
const NOMBRE = technique('nombre');
const PERSONNE = technique('identifiant d’une personne de la liste des personnes (`people.id`, tiré au hasard) : il ne désigne dans l’export qu’une ligne au nom remplacé (essai sav-anon-vague)');

/**
 * Colonnes classées à la main, table par table. Une colonne « traitée » par une constante de l'aide n'y figure pas (elle y
 * serait classée deux fois : l'essai le refuse).
 */
const INVENTAIRE: Record<string, Record<string, Manual>> = {
  // Journal de séance de la console (r2-seance, mandat D-288, CH-353) : table propre au poste.
  meeting_session_log: {
    seq: technique('numéro d’ordre de la ligne'),
    meeting_id: ID,
    at: DATE,
    kind: ETAT,
    agenda_id: ID,
    attachment_id: ID,
    file_name: limite('nom de la pièce projetée, relu de la pièce de la réunion : gardé (un nom de personne dans le nom du fichier reste, sauf s’il est connu de l’espace)'),
    sha256: SHA,
    slide: NOMBRE,
  },
  connector_m365_accounts: {
    // `id` : ligne du compte Microsoft 365. Reprise par `connector_m365_sends.account_id`, elle reçoit le numéro de la personne Microsoft
    // (adresse et nom du même compte) ; classée ici car aucune constante ne la désigne dans sa propre table.
    id: technique('ligne du compte ; remplacée par le numéro de la personne Microsoft (liaison écrite dans l’aide, essai sav-anon-courriels)'),
    tenant: technique('annuaire de l’organisation (identifiant ou domaine), pas une personne — « à décider » de M365-2-D2, laissé tel quel'),
    client_id: technique('identifiant de l’application de l’organisation'),
    authority: technique('adresse du service de connexion'),
    graph: technique('adresse du service Microsoft Graph'),
    uses: technique('usages accordés (JSON de booléens)'),
    auth_state: ETAT,
    rev: REV,
    created_at: DATE,
    updated_at: DATE,
    archived_at: DATE,
  },
  connector_google_accounts: {
    id: ID,
    client_id: technique('identifiant de l’application de l’organisation'),
    uses: technique('usages choisis (JSON de listes fermées)'),
    auth_state: ETAT,
    rev: REV,
    created_at: DATE,
    updated_at: DATE,
    archived_at: DATE,
  },
  connector_storage_accounts: {
    id: ID,
    rev: REV,
    created_at: DATE,
    updated_at: DATE,
    archived_at: DATE,
  },
  connector_m365_sends: {
    id: ID,
    project_id: ID,
    meeting_id: ID,
    kind: ETAT,
    at: DATE,
    subject: libre('objet saisi (question Q2 : gardé, noms connus et adresses remplacés ; un nom inconnu de l’espace reste)'),
    body_sha256: SHA,
    size: SHA,
    fingerprint: SHA,
    outcome: ETAT,
    error: libre('cause de l’échec rendue par le service : peut citer une adresse (remplacée) '),
    event_id: technique('identifiant Outlook de l’événement créé'),
    event_ical_uid: technique('identifiant iCalendar de l’événement créé'),
    attachment_name: libre('nom du fichier joint (porte le titre de la réunion)'),
    attachment_size: SHA,
    attachment_sha256: SHA,
    content_sha256: SHA,
  },
  connector_agenda_connections: {
    id: ID,
    project_id: ID,
    provider: ETAT,
    include: technique('ce qui est échangé (JSON de booléens)'),
    propose_new: ETAT,
    back_days: technique('période lue, en jours'),
    ahead_days: technique('période lue, en jours'),
    rev: REV,
    created_at: DATE,
    updated_at: DATE,
    archived_at: DATE,
  },
  connector_agenda_links: {
    connection_id: ID,
    own_key: technique('clé de l’événement, faite de l’identifiant de l’élément'),
    item_id: ID,
    event_id: technique('identifiant de l’événement chez le service'),
    event_uid: technique('identifiant iCalendar de l’événement'),
    origin: ETAT,
    state: ETAT,
    base: limite('JSON du dernier titre, de la date et du lieu échangés : même limite que `connector_links.base` (question Q3)'),
    updated_at: DATE,
  },
  connector_agenda_runs: {
    id: ID,
    connection_id: ID,
    project_id: ID,
    at: DATE,
    counts: technique('JSON de compteurs'),
    lines: technique('JSON des issues par événement : référence, date et message, jamais de titre ni de lieu'),
  },
  connector_writeback: {
    connection_id: ID,
    project_id: ID,
    enabled: ETAT,
    fields: technique('JSON des clés de champs permis'),
    statuses: libre('JSON des statuts de l’outil choisis (nom de statut ou de liste)'),
    create_choices: technique('JSON des identifiants choisis dans l’outil pour une création (type, projet, liste)'),
    scope: SHA,
    rev: REV,
    updated_at: DATE,
  },
  connector_writeback_sends: {
    id: ID,
    connection_id: ID,
    project_id: ID,
    at: DATE,
    kind: ETAT,
    item_id: ID,
    row_key: technique('identifiant de l’enregistrement dans l’outil'),
    outcome: ETAT,
    targets: technique('JSON des libellés de champs envoyés, sans valeur'),
    cause: technique('cause écrite par Project OS, jamais le texte de l’outil'),
    settled: ETAT,
  },
  connector_connections: {
    id: ID,
    project_id: ID,
    kind: ETAT,
    file_path: limite('chemin du fichier : l’identifiant de connexion y est remplacé (adresse distante) ; le nom de session d’un chemin local (C:\\Users\\<nom>\\…) reste'),
    config: libre('JSON des correspondances de colonnes et des options'),
    rev: REV,
    created_at: DATE,
    updated_at: DATE,
    archived_at: DATE,
    archive_reason: libre('motif du retrait, saisi'),
    transport: ETAT,
    policy: libre('JSON de la politique d’écriture, avec le nom de son auteur (compte connu : remplacé)'),
  },
  connector_links: {
    connection_id: ID,
    entry_key: technique('clé de la ligne ou de l’événement relié'),
    item_id: ID,
    row_key: technique('clé de la ligne du fichier'),
    base: limite('JSON des dernières valeurs synchronisées : un nom venu de l’outil relié rangé dans un champ de texte reste (question Q3) ; champ « personne » et adresses remplacés'),
    sync_id: ID,
  },
  connector_syncs: {
    id: ID,
    connection_id: ID,
    project_id: ID,
    at: DATE,
    outcome: ETAT,
    error: libre('cause de l’échec'),
    file_name: limite('nom du fichier d’échange : gardé (un nom de personne dans le nom du fichier reste, sauf s’il est connu de l’espace)'),
    file_before: SHA,
    file_after: SHA,
    previous_copy: technique('nom de la copie de secours du fichier, dans le dossier de travail'),
    counts: technique('JSON de compteurs'),
    pending_conflicts: SHA,
    details: limite('JSON des lignes analysées : même limite que `connector_links.base` (question Q3)'),
    decision_confirmation: ETAT,
    mode: ETAT,
    policy: libre('JSON de la politique appliquée, avec le nom de son auteur (compte connu : remplacé)'),
  },
  connector_channels: {
    id: ID,
    project_id: ID,
    tool: ETAT,
    rev: REV,
    created_at: DATE,
    updated_at: DATE,
    archived_at: DATE,
  },
  connector_channel_sends: {
    id: ID,
    channel_id: ID,
    project_id: ID,
    at: DATE,
    kind: ETAT,
    item_id: ID,
    size: SHA,
    content_sha256: SHA,
    outcome: ETAT,
    error: technique('phrase du produit : jamais la réponse de l’outil ni l’adresse du canal'),
  },
  connector_mail_accounts: {
    id: ID,
    project_id: ID,
    login: limite('JSON : fournisseur, identifiant d’application et annuaire de l’organisation ; ni nom de personne, ni jeton (coffre du poste)'),
    rev: REV,
    created_at: DATE,
    updated_at: DATE,
    archived_at: DATE,
  },
  connector_mail_files: {
    message_key: technique('clé du message dans la boîte (numéros), jamais son contenu'),
    part: technique('numéro de la pièce dans le message'),
    document_id: ID,
    sha256: SHA,
    at: DATE,
  },
  connector_mail_proposals: {
    message_key: technique('clé du message dans la boîte (numéros de la boîte et du message), jamais son contenu'),
    proposal_id: ID,
    at: DATE,
  },
  connector_mail_sends: {
    id: ID,
    at: DATE,
    subject: libre('objet saisi (question Q2)'),
    body_sha256: SHA,
    size: SHA,
    outcome: ETAT,
    error: libre('cause de l’échec rendue par le serveur : peut citer une adresse (remplacée)'),
    attachment_name: libre('nom du fichier joint (porte la référence de la réunion)'),
    attachment_size: SHA,
    attachment_sha256: SHA,
    meeting_id: ID,
    // US-021 (D-353) : message ou invitation.
    kind: ETAT,
    event: technique('JSON : méthode, révision, heures et fuseau d’une invitation envoyée'),
    content_sha256: SHA,
  },
  people: {
    id: ID,
    created_at: DATE,
    // D-319 : marque « moi » de la fiche de ce poste (0 ou 1).
    me: ETAT,
    // D-728 : profil à pourvoir (0 ou 1).
    profile: ETAT,
  },
  people_skills: {
    person_id: ID,
    skill: libre('compétence, saisie par une personne'),
  },
  // Présentation du tableau Kanban (D-551, D-552).
  board_column_looks: {
    column_id: ID,
    project_id: ID,
    view_key: technique('clé de la vue de la méthode'),
    color: ETAT,
    note: libre('consigne de la colonne, saisie par une personne'),
    min_cards: NOMBRE,
    updated_at: DATE,
  },
  board_extra: {
    id: ID,
    project_id: ID,
    view_key: technique('clé de vue tirée de l’identifiant du tableau'),
    name: libre('nom du tableau, saisi par une personne'),
    type_keys: technique('clés de types de la méthode, en JSON'),
    label_id: ID,
    retired_at: DATE,
    created_at: DATE,
    updated_at: DATE,
  },
  board_views: {
    id: ID,
    project_id: ID,
    view_key: technique('clé de la vue de la méthode'),
    name: libre('nom de l’affichage, saisi par une personne'),
    is_default: ETAT,
    created_at: DATE,
    updated_at: DATE,
  },
  people_aliases: {
    person_id: ID,
    absorbed_id: ID,
    position: technique('rang de l’écriture'),
    confirmed_at: DATE,
  },
  people_cited: {
    project_id: ID,
    person_id: ID,
    capacities: technique('JSON : unité, période et capacité, sans nom'),
  },
  people_distinct: {
    decided_at: DATE,
  },
  provider_data_settings: {
    id: technique('clé fixe « space »'),
    classes: technique('JSON de clés de catégories de données'),
    set_at: DATE,
  },
  provider_data_consents: {
    config_id: ID,
    classes: technique('JSON de clés de catégories de données'),
    destination: technique('adresse du service d’IA (hôte), pas une personne'),
    config_consent_at: DATE,
    at: DATE,
  },
  provider_fills: {
    id: ID,
    project_id: ID,
    item_id: ID,
    field_key: technique('clé du champ dans la méthode'),
    field_label: libre('libellé du champ dans la méthode'),
    config_id: ID,
    config_label: libre('libellé de la connexion à l’IA, saisi'),
    destination: technique('adresse du service d’IA (hôte)'),
    model: technique('nom du modèle du service'),
    sent_chars: SHA,
    sent_sha256: SHA,
    outcome: ETAT,
    error_kind: ETAT,
    event_id: ID,
    at: DATE,
    undone_at: DATE,
  },
  // D-603 : automatismes (`spec` : personnes citées, constante de l'aide ; textes repris par le remplacement général).
  // D-1050 : études du planning ; leur contenu n'a que des dates, des liens et des identifiants.
  plan_studies: {
    id: ID,
    project_id: ID,
    kind: ETAT,
    name: libre('nom de l’étude, saisi'),
    content: technique('dates essayées, liens et identifiants (`variantContentSchema`, `chanceContentSchema`) ; aucun texte saisi'),
    rev: REV,
    created_at: DATE,
    updated_at: DATE,
  },
  // D-1367 : jours de travail propres à un projet ; des dates et des jours de semaine, aucun texte saisi.
  workcal_project_days: {
    project_id: ID,
    rhythm: technique('jours de la semaine (`projectDaysSchema`)'),
    closed: technique('dates (`projectDaysSchema`)'),
    worked: technique('dates (`projectDaysSchema`)'),
    open_on_closures: ETAT,
    open_on_holidays: ETAT,
    everyone: ETAT,
    updated_at: DATE,
  },
  // D-789 : déroulés (`assignee` et `decided_by` : personnes, constantes de l'aide).
  runsheets: {
    id: ID,
    project_id: ID,
    item_id: ID,
    title: libre('nom du déroulé, saisi'),
    notes: libre('notes du déroulé, saisies'),
    start_at: DATE,
    started_at: DATE,
    back_at: DATE,
    ended_at: DATE,
    rev: REV,
    created_at: DATE,
    updated_at: DATE,
  },
  runsheet_steps: {
    id: ID,
    runsheet_id: ID,
    project_id: ID,
    track: ETAT,
    kind: ETAT,
    title: libre('nom de l’étape, saisi'),
    details: libre('consignes de l’étape, saisies'),
    offset_min: NOMBRE,
    duration_min: NOMBRE,
    started_at: DATE,
    ended_at: DATE,
    skipped: ETAT,
    decision: ETAT,
    note: libre('ce qui s’est passé, saisi'),
    rev: REV,
    created_at: DATE,
    updated_at: DATE,
  },
  form_defs: {
    id: ID,
    project_id: ID,
    title: libre('titre du formulaire, saisi'),
    definition: libre('JSON du questionnaire (libellés saisis) et de sa destination'),
    sent: libre('la même forme, telle qu’envoyée'),
    form_key: technique('clé du formulaire envoyé en fichier'),
    sent_at: DATE,
    rev: REV,
    created_at: DATE,
    updated_at: DATE,
    removed_at: DATE,
  },
  form_receipts: {
    id: ID,
    project_id: ID,
    form: ID,
    item: ID,
    at: DATE,
  },
  flows: {
    id: ID,
    project_id: ID,
    name: libre('nom de l’automatisme, saisi'),
    enabled: ETAT,
    position: NOMBRE,
    since: DATE,
    rev: REV,
    device: technique('ordinateur de l’équipe : identifiant tiré au hasard'),
    created_at: DATE,
    updated_at: DATE,
    removed_at: DATE,
  },
  // D-602 : rappels posés par la personne (`note` : retirée de l'export, constante de l'aide).
  personal_reminders: {
    id: ID,
    project_id: ID,
    item_id: ID,
    remind_at: DATE,
    days_before: NOMBRE,
    time_of_day: technique('heure du jour'),
    notified_for: DATE,
    rev: REV,
    created_at: DATE,
    updated_at: DATE,
  },
  // --- Vagues D-258 et D-259 (intégration D-260).
  activity_seen: {
    // BAO-21 D1 : marque « vu » du poste. `account_key` (« local » ou identifiant du compte) est reconnu par le motif général.
    seq: technique('rang du dernier événement vu'),
    updated_at: DATE,
  },
  analyses: {
    id: ID,
    project_id: ID,
    kind: ETAT,
    title: libre('titre de l’analyse, saisi'),
    data: libre('JSON de l’analyse (cases, critères, notes saisies) : noms connus et adresses remplacés ; un nom inconnu de l’espace reste'),
    rev: REV,
    created_at: DATE,
    updated_at: DATE,
    archived_at: DATE,
  },
  portfolio_criteria: {
    id: ID,
    name: libre('nom du critère de priorisation, saisi'),
    weight: NOMBRE,
    direction: ETAT,
    position: technique('rang du critère'),
    archived_at: DATE,
    created_at: DATE,
    updated_at: DATE,
  },
  portfolio_scores: {
    project_id: ID,
    criterion_id: ID,
    score: NOMBRE,
    updated_at: DATE,
  },
  // Audit du 2026-12-11 (FUN-02, FUN-03, FUN-08) : auteurs (`created_by`, `updated_by`, `decided_by`, `archived_by`) déjà traités ;
  // demandeur et sponsor d'une demande : colonnes de noms de la table (`PERSON_NAME_TABLE_COLUMNS`).
  // D-786 : le contact est remplacé ; téléphone, courriel, adresse et notes ne sortent pas (`WITHHELD_COLUMNS`).
  suppliers_cards: { id: ID, name: libre('nom de l’entreprise, saisi : règle des titres'), other_names: libre('autres écritures du même nom'), created_at: DATE, updated_at: DATE, rev: REV },
  portfolio_requests: {
    id: ID,
    ref: technique('référence lisible (DEM-001)'),
    seq: NOMBRE,
    title: libre('intitulé de la demande, saisi'),
    direction: libre('direction ou service demandeur, saisi'),
    need: libre('besoin exprimé, saisi'),
    expected_result: libre('résultat attendu, saisi'),
    constraints: libre('contraintes connues, saisies'),
    desired_date: DATE,
    urgency: ETAT,
    estimate: libre('première estimation, saisie'),
    cost: NOMBRE,
    currency: technique('devise du coût prévu'),
    load_days: NOMBRE,
    answer_due: DATE,
    program_id: ID,
    status: ETAT,
    project_id: ID,
    converted_at: DATE,
    created_at: DATE,
    updated_at: DATE,
    rev: REV,
  },
  // D-806, D-807 : les textes libres suivent la règle des titres (un nom connu de l'espace y est remplacé).
  bookings_things: { id: ID, name: libre('nom de la salle ou du matériel, saisi'), kind: ETAT, place: libre('lieu, saisi'), count: NOMBRE, notes: libre('remarques, saisies'), material_id: ID, retired_at: DATE, created_at: DATE, updated_at: DATE, rev: REV },
  bookings_slots: { id: ID, thing_id: ID, project_id: ID, item_id: ID, start_at: DATE, end_at: DATE, quantity: NOMBRE, label: libre('motif de la réservation, saisi'), series_id: ID, created_by_member: technique('identifiant stable du membre qui a réservé, opaque (EQ-3)'), created_at: DATE, updated_at: DATE, rev: REV },
  booking_cancel_notices: { id: ID, booking_id: ID, for_member: technique('identifiant stable du membre à prévenir, opaque (EQ-6)'), title: libre('salle ou matériel réservé, recopié'), span: technique('plage de la réservation, texte de dates'), at: DATE },
  portfolio_request_scores: { request_id: ID, criterion_id: ID, score: NOMBRE, updated_at: DATE },
  portfolio_request_decisions: { id: ID, request_id: ID, outcome: ETAT, note: libre('justification de la décision, saisie'), decided_at: DATE },
  portfolio_programs: { id: ID, name: libre('nom du programme, saisi'), description: libre('but du programme, saisi'), starts_on: DATE, ends_on: DATE, envelope: NOMBRE, currency: technique('devise de l’enveloppe'), rev: REV, archived_at: DATE, created_at: DATE, updated_at: DATE },
  portfolio_goals: {
    id: ID,
    program_id: ID,
    title: libre('objectif, saisi'),
    kind: ETAT,
    source: ETAT,
    gain_planned: NOMBRE,
    gain_unit: libre('unité du gain, saisie'),
    unit: libre('unité de la mesure, saisie'),
    start_value: NOMBRE,
    target_value: NOMBRE,
    starts_on: DATE,
    due_on: DATE,
    archived_at: DATE,
    created_at: DATE,
    updated_at: DATE,
    rev: REV,
  },
  portfolio_goal_projects: { goal_id: ID, project_id: ID },
  portfolio_goal_measures: { goal_id: ID, measured_on: DATE, value: NOMBRE, note: libre('remarque sur la mesure, saisie') },
  portfolio_goal_gains: { goal_id: ID, gained_on: DATE, amount: NOMBRE, note: libre('remarque sur le gain, saisie') },
  portfolio_freezes: { id: ID, title: libre('nom de la période, saisi'), reason: libre('raison de la période, saisie'), starts_on: DATE, ends_on: DATE, scope: ETAT, archived_at: DATE, created_at: DATE, updated_at: DATE, rev: REV },
  portfolio_freeze_projects: { freeze_id: ID, project_id: ID },
  portfolio_release_types: { type_key: technique('clé d’un type de la méthode'), counted: ETAT },
  portfolio_selections: {
    id: ID,
    name: libre('nom de l’essai, saisi'),
    budget: NOMBRE,
    currency: technique('devise du budget'),
    load_days: NOMBRE,
    note: libre('note de l’essai, saisie'),
    entries: technique('choix imposés : identifiants, modes et nombres (JSON)'),
    archived_at: DATE,
    created_at: DATE,
    updated_at: DATE,
    rev: REV,
  },
  portfolio_reports: {
    id: ID,
    name: libre('nom du rapport, saisi'),
    definition: libre('titres des cadres, saisis ; filtres sans aucun nom de personne (JSON)'),
    archived_at: DATE,
    created_at: DATE,
    updated_at: DATE,
    rev: REV,
  },
  portfolio_project_class: { project_id: ID, program_id: ID, direction: libre('direction ou service du projet, saisi'), updated_at: DATE },
  portfolio_arbitrations: {
    id: ID,
    ref: technique('référence lisible (ARB-001)'),
    seq: NOMBRE,
    title: libre('intitulé de l’arbitrage, saisi'),
    decided_on: DATE,
    decision: libre('texte de la décision, saisi'),
    rationale: libre('motifs, saisis'),
    created_at: DATE,
  },
  portfolio_arbitration_projects: { arbitration_id: ID, project_id: ID, position: technique('rang du projet dans l’arbitrage'), note: libre('effet sur le projet, saisi') },
  // BAO-9 (relance D-264/D-265, R-2 ; passage CH-130) : phrase d'envoi du compte rendu de l'espace et des projets ; `updated_by` déjà traité.
  mailsend_phrases: {
    id: ID,
    project_id: ID,
    body: libre('phrase d’envoi saisie (BAO-9 R-2) : noms connus et adresses remplacés (essai bao9-phrase-deux-postes) ; un nom inconnu de l’espace reste'),
    updated_at: DATE,
    rev: REV,
  },
  trash_purges: {
    id: ID,
    project_id: ID,
    at: DATE,
    counts: technique('JSON des genres et nombres d’objets effacés (D-326) : aucun titre, aucune référence'),
    events: NOMBRE,
  },
  progress_reports: {
    id: ID,
    project_id: ID,
    report_date: DATE,
    weather: ETAT,
    weather_note: libre('note de météo saisie (BAO-7 D2) : noms connus et adresses remplacés (essai sav-anon-vague) ; un nom inconnu de l’espace reste'),
    snapshot: libre('JSON du cliché (BAO-7 D2) : références, titres, états et échéances des éléments — titres traités comme ceux des éléments ; valeurs figées : nom du responsable de chaque retard (MANDAT-AUTONOMIE l3-5, D-290 Q13), remplacé comme un nom de personne, même saisi à la main puis remplacé dans l’élément (MANDAT-AUTONOMIE v4-suites F)'),
    baseline_id: ID,
    budget: libre('JSON des totaux du budget au jour du point (devise, montants) : contenu du projet, gardé comme les montants des éléments'),
    deck: limite('JSON des choix du diaporama du point (MANDAT-AUTONOMIE b3-editeur, CH-387) : notes de l’orateur, textes de remplacement et légendes saisis (noms connus et adresses remplacés par le passage général) ; photo ou schéma choisis gardés tels quels : une personne visible sur une photo reste (écrit au guide 02)'),
    annex: libre('JSON de l’annexe du point (MANDAT-AUTONOMIE l3-4b) : éditions diffusées (document, version, nom de fichier, empreinte, taille, date) et pièces ajoutées (références, titres et versions de documents) — titres traités comme ceux des éléments ; aucun nom de personne'),
    deleted_at: DATE,
    created_at: DATE,
    updated_at: DATE,
    rev: REV,
  },
  resources_assignments: {
    project_id: ID,
    item_id: ID,
    person_id: PERSONNE,
    percent: NOMBRE,
    updated_at: DATE,
  },
  resources_known_people: {
    person_id: PERSONNE,
  },
  // D-328 (audit US-012) : capacité unique d'une personne, par unité et par période.
  resources_capacities: {
    person_id: PERSONNE,
    unit: technique('unité de charge de la capacité'),
    period: ETAT,
    capacity: NOMBRE,
    updated_at: DATE,
  },
  // Mandat D-288, suites-cr (D-310 Q6) : table entrée à l'inventaire avec l'adresse facultative d'un participant, retirée de
  // l'export anonymisé (`WITHHELD_COLUMNS`) ; le nom est traité par `PERSON_NAME_TABLE_COLUMNS`.
  meeting_participants: {
    id: ID,
    meeting_id: ID,
    position: NOMBRE,
    role: libre('rôle du participant dans la réunion, saisi'),
    attendance: technique('présence du participant : présent, excusé, absent ou non renseignée'),
  },
  // r3-avant (RD-1a) : `access_link` est retiré de l'export anonymisé (`WITHHELD_COLUMNS`), sans entrée ici.
  meeting_details: {
    meeting_id: ID,
    project_id: ID,
    meeting_type: technique('type de la réunion, clé de la méthode'),
    general_notes: libre('notes générales de la réunion, saisies'),
    briefing: libre('texte de la page à lire avant la réunion, saisi (D-1072)'),
    updated_at: DATE,
    modality: technique('modalité de la réunion : en salle, à distance ou hybride'),
    series_id: ID,
    series_unit: technique('rythme de la série (D-566) : jour, semaine, mois'),
    series_interval: technique('pas du rythme de la série, un nombre'),
    series_origin: DATE,
    start_time: technique('heure de début de la réunion (hh:mm ; MANDAT-AUTONOMIE heures, CH-385)'),
    end_time: technique('heure de fin de la réunion (hh:mm ; MANDAT-AUTONOMIE heures, CH-385)'),
    time_zone: technique('fuseau horaire des heures de la réunion (MANDAT-AUTONOMIE heures, CH-385), nom IANA'),
  },
  resources_rates: {
    person_id: PERSONNE,
    currency: technique('devise du taux (le montant est retiré)'),
    unit: technique('unité de charge du taux'),
    updated_at: DATE,
  },
  resources_project_rates: {
    project_id: ID,
    person_id: PERSONNE,
    currency: technique('devise du taux (le montant et sa valeur fermée sont retirés)'),
    unit: technique('unité de charge du taux'),
    updated_at: DATE,
    due_at: DATE,
  },
  sealed_keys: {
    project_id: ID,
    person_id: PERSONNE,
    key_id: ID,
    device_id: ID,
    giver_id: ID,
  },
  sealed_notes: { item_id: ID, person_id: PERSONNE, day: DATE, project_id: ID },
  sealed_rates: { project_id: ID, person_id: PERSONNE },
  survey_defs: {
    deleted_at: DATE,
    id: ID,
    project_id: ID,
    meeting_id: ID,
    title: libre('titre du sondage, saisi'),
    intro: libre('texte d’introduction, saisi'),
    info: libre('texte d’information des répondants, saisi'),
    questions: libre('JSON des questions (libellés saisis)'),
    layout: libre('JSON de mise en page du questionnaire (titres de rubriques saisis)'),
    mode: ETAT,
    threshold: NOMBRE,
    state: ETAT,
    rev: REV,
    urn_station: technique('identifiant du poste de l’urne (un ordinateur, pas un compte)'),
    results: limite('JSON des résultats figés à la clôture : les commentaires anonymes y sont du texte libre — un nom inconnu de l’espace écrit dans un commentaire reste (SONDAGES D11)'),
    form_key: technique('clé du questionnaire exporté en fichier'),
    opened_at: DATE,
    closed_at: DATE,
    created_at: DATE,
    updated_at: DATE,
  },
  // BAO-21 étape 3 (D8, CH-242, D-274) : circuit de visa d'un document. Les colonnes `…_actor_id` et `reviewer_account_id` sont
  // traitées comme identifiants de compte (`PERSON_ID_COLUMN`) ; `reviewer_name` comme nom de personne (`PERSON_NAME_TABLE_COLUMNS`).
  doc_review_circuits: {
    id: ID,
    project_id: ID,
    document_id: ID,
    version_id: ID,
    version: NOMBRE,
    due_on: DATE,
    in_turn: ETAT,
    state: ETAT,
    created_at: DATE,
    ended_at: DATE,
    rev: REV,
  },
  doc_review_reviewers: {
    id: ID,
    circuit_id: ID,
    project_id: ID,
    position: NOMBRE,
    verdict: ETAT,
    reason: limite('motif d’un visa, texte libre : noms connus et adresses remplacés ; un nom inconnu de l’espace écrit dans le motif reste'),
    change_cause: limite('cause d’un changement de visa, texte libre : noms connus et adresses remplacés ; un nom inconnu reste'),
    source: limite('source d’un visa reçu (« courriel du 3 mars »), texte libre : noms connus et adresses remplacés ; un nom inconnu reste'),
    inscribed: ETAT,
    given_at: DATE,
    // j4b (D-298, D-301) : date déclarée d'un visa reçu. Le rôle tenu au moment du visa (`given_as`) est traité par l'aide depuis
    // anon-v2 (CH-362) : `PERSON_NAME_JSON_COLUMNS`, titulaire absent nommé dans `delegations[].holder`.
    received_on: DATE,
  },
  survey_responses: {
    id: ID,
    survey_id: ID,
    project_id: ID,
    answers: limite('JSON des réponses d’un sondage nominatif : texte libre — noms connus et adresses remplacés ; un nom inconnu de l’espace écrit dans une réponse reste'),
    nonce: technique('valeur à usage unique d’un fichier de réponse importé'),
    created_at: DATE,
    updated_at: DATE,
  },
  timesheets_entries: {
    project_id: ID,
    item_id: ID,
    person_id: PERSONNE,
    day: DATE,
    quantity: NOMBRE,
    unit: technique('unité de charge'),
    updated_at: DATE,
  },
  timesheets_remaining: {
    item_id: ID,
    project_id: ID,
    remaining: NOMBRE,
    unit: technique('unité de charge'),
    updated_at: DATE,
  },
  // BAO-4, relance D-264 R-c1 : `updated_by` et `created_by` sont traités (noms) ; `reason` (motif d'un refus) est retiré de l'export
  // anonymisé (`WITHHELD_COLUMNS`), sans entrée ici.
  timesheets_review_settings: {
    project_id: ID,
    mode: ETAT,
    period: ETAT,
    updated_at: DATE,
  },
  timesheets_visas: {
    project_id: ID,
    person_id: PERSONNE,
    period_start: DATE,
    period_end: DATE,
    state: ETAT,
    covered: technique('JSON : élément et jour, avec la quantité visée, sans nom'),
    created_at: DATE,
  },

  provider_formula_runs: {
    id: ID,
    kind: ETAT,
    config_id: ID,
    config_label: libre('libellé de la connexion à l’IA, saisi'),
    destination: technique('adresse du service d’IA (hôte)'),
    model: technique('nom du modèle du service'),
    sent_chars: SHA,
    sent_sha256: SHA,
    outcome: ETAT,
    error_kind: ETAT,
    at: DATE,
  },
  // Lecture par Claude ou ChatGPT (D-740) : choix et trace, sans aucun contenu lu.
  provider_reading_access: {
    app: ETAT,
    projects: technique('identifiants de projets (JSON)'),
    classes: technique('données ouvertes (JSON, liste fermée)'),
    propose: ETAT,
    at: DATE,
  },
  // Règles de l'IA d'un projet (D-1010 à D-1012) : les mots toujours masqués sont saisis par la personne.
  provider_project_rules: {
    project_id: ID,
    online_forbidden: ETAT,
    always_preview: ETAT,
    updated_at: DATE,
  },
  provider_reading_log: {
    id: ID,
    at: DATE,
    app: ETAT,
    tool: ETAT,
    projects: technique('identifiants de projets (JSON)'),
    items: NOMBRE,
    chars: NOMBRE,
    outcome: ETAT,
  },
  // Vérification complète d'une connexion d'assistant (US-043, D-346) : contrôles en textes fixes, jamais la réponse du fournisseur.
  provider_verifications: {
    id: ID,
    config_id: ID,
    provider_id: technique('identifiant du fournisseur au catalogue'),
    scope: technique('réglage vérifié (adresse du service d’IA, modèle, version d’API), comme provider_tests.scope'),
    model: technique('nom du modèle du service'),
    destination: technique('adresse du service d’IA (hôte)'),
    at: DATE,
    ok: ETAT,
    checks: technique('contrôles en textes fixes de Project OS (JSON) : ni question, ni réponse, ni message du fournisseur'),
    on_station: technique('vrai si l’adresse vérifiée est celle du poste'),
    duration_ms: NOMBRE,
  },
};

/** Classes « traitées » d'une colonne, lues dans les constantes de l'aide. */
function treated(table: string, column: string): string[] {
  const out: string[] = [];
  if (PERSON_ID_COLUMN.test(column) || PERSON_ID_TABLE_COLUMNS[table]?.has(column)) out.push('identifiant de compte');
  if (PERSON_NAME_COLUMNS.has(column) || PERSON_NAME_TABLE_COLUMNS[table]?.has(column)) out.push('nom de personne');
  if (PERSON_NAME_JSON_COLUMNS[table]?.[column]) out.push('noms de personnes dans un JSON');
  if (ADDRESS_COLUMNS[table]?.has(column)) out.push('adresse');
  if (ADDRESS_LIST_COLUMNS[table]?.has(column)) out.push('liste JSON d’adresses');
  if (JSON_IDENTIFIER_COLUMNS[table]?.[column]) out.push('JSON à identifiants');
  if (LABEL_COLUMNS[table]?.has(column)) out.push('libellé');
  if (WITHHELD_COLUMNS[table]?.has(column)) out.push('retirée de l’export anonymisé');
  return out;
}

let env: TestEnv;
let tables: string[];
const columns = new Map<string, string[]>();

beforeAll(async () => {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const db = app.requireSession().db;
  const all = db.all<{ name: string; sql: string | null }>("SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' ORDER BY name");
  const virtual = all.filter((t) => /^\s*CREATE\s+VIRTUAL\s+TABLE/i.test(t.sql ?? '')).map((t) => t.name);
  tables = all.map((t) => t.name).filter((n) => !virtual.some((v) => n === v || n.startsWith(`${v}_`)));
  for (const t of tables) columns.set(t, db.all<{ name: string }>(`PRAGMA table_info("${t}")`).map((c) => c.name));
});
afterAll(() => env.cleanup());

describe('inventaire fermé de l’export anonymisé (R5)', () => {
  it('les tables d’un espace neuf sont celles de la liste figée', () => {
    const added = tables.filter((t) => !TABLES_FIGEES.includes(t));
    const removed = TABLES_FIGEES.filter((t) => !tables.includes(t));
    const message = [
      ...added.map(
        (t) =>
          `Table nouvelle « ${t} » (colonnes : ${columns.get(t)!.join(', ')}). Garde-t-elle un nom de personne, une adresse, un identifiant de connexion ou un texte libre ? ` +
          `Si oui : classez chaque colonne (constantes de ${AIDE}, ou INVENTAIRE de ${ICI}) et ajoutez un cas d’essai. Dans tous les cas, ajoutez « ${t} » à TABLES_FIGEES de ${ICI}.`,
      ),
      ...removed.map((t) => `Table « ${t} » absente de l’espace : retirez-la de TABLES_FIGEES (et d’INVENTAIRE) de ${ICI}.`),
    ].join('\n');
    expect(message, message).toBe('');
  });

  it('toute colonne qui dit « par qui » ou « avec qui » est traitée, même dans une table hors de l’inventaire', () => {
    const oublis = [...columns]
      .filter(([table]) => !STATION_ONLY_TABLES.has(table))
      .flatMap(([table, cols]) => cols.filter((c) => /_by(_name)?$|^counterpart_|(^|_)(account|author_id)$/.test(c) && treated(table, c).length === 0).map((c) => `${table}.${c}`));
    expect(oublis).toEqual([]);
  });

  it('chaque colonne des tables de l’inventaire est classée, une seule fois', () => {
    const problems: string[] = [];
    for (const [table, manual] of Object.entries(INVENTAIRE)) {
      const real = columns.get(table);
      if (!real) {
        problems.push(`Table « ${table} » d’INVENTAIRE absente de l’espace : retirez-la de ${ICI}.`);
        continue;
      }
      for (const column of real) {
        const byAide = treated(table, column);
        if (byAide.length === 0 && !manual[column]) {
          problems.push(
            `Colonne non classée : ${table}.${column}. Si elle garde un nom, une adresse, un identifiant de connexion ou un libellé : ajoutez-la à la constante qui convient de ${AIDE} ` +
              `(PERSON_NAME_TABLE_COLUMNS, PERSON_ID_TABLE_COLUMNS, ADDRESS_COLUMNS, ADDRESS_LIST_COLUMNS, JSON_IDENTIFIER_COLUMNS, LABEL_COLUMNS) avec un cas d’essai. ` +
              `Sinon : ajoutez « ${column} » à INVENTAIRE.${table} de ${ICI} (libre, technique ou limite, avec la raison).`,
          );
        }
        if (byAide.length > 0 && manual[column]) problems.push(`Colonne classée deux fois : ${table}.${column} est traitée par ${AIDE} (${byAide.join(', ')}) et écrite dans INVENTAIRE de ${ICI} : retirez l’une des deux.`);
      }
      for (const column of Object.keys(manual)) if (!real.includes(column)) problems.push(`Colonne « ${table}.${column} » d’INVENTAIRE absente de la table : retirez-la de ${ICI}.`);
    }
    expect(problems.join('\n'), problems.join('\n')).toBe('');
  });

  it('les constantes par table de l’aide ne désignent que des tables et des colonnes réelles (aucune déclaration morte)', () => {
    const declared: [string, string, string][] = [];
    for (const [name, constant] of Object.entries({ PERSON_NAME_TABLE_COLUMNS, PERSON_ID_TABLE_COLUMNS, ADDRESS_COLUMNS, ADDRESS_LIST_COLUMNS, LABEL_COLUMNS, WITHHELD_COLUMNS })) {
      for (const [table, cols] of Object.entries(constant)) for (const c of cols) declared.push([name, table, c]);
    }
    for (const [table, cols] of Object.entries(JSON_IDENTIFIER_COLUMNS)) for (const c of Object.keys(cols)) declared.push(['JSON_IDENTIFIER_COLUMNS', table, c]);
    for (const [table, cols] of Object.entries(PERSON_NAME_JSON_COLUMNS)) for (const c of Object.keys(cols)) declared.push(['PERSON_NAME_JSON_COLUMNS', table, c]);
    const dead = declared.filter(([, table, c]) => !columns.get(table)?.includes(c)).map(([name, table, c]) => `${name} de ${AIDE} désigne ${table}.${c}, qui n’existe pas : corrigez ou retirez.`);
    expect(dead.join('\n'), dead.join('\n')).toBe('');
  });

  it('toute table qu’une constante de l’aide désigne pour une adresse, une liste, un JSON ou un libellé est dans l’inventaire', () => {
    const named = new Set([ADDRESS_COLUMNS, ADDRESS_LIST_COLUMNS, JSON_IDENTIFIER_COLUMNS, LABEL_COLUMNS, PERSON_ID_TABLE_COLUMNS, WITHHELD_COLUMNS].flatMap((c) => Object.keys(c)));
    expect([...named].filter((t) => !INVENTAIRE[t])).toEqual([]);
  });

  it('classement attendu des colonnes traitées (lu dans l’aide) : adresses, listes, JSON, libellés, `owner_id`', () => {
    expect(treated('connector_m365_sends', 'recipients')).toEqual(['liste JSON d’adresses']);
    expect(treated('connector_mail_sends', 'recipients')).toEqual(['liste JSON d’adresses']);
    expect(treated('connector_m365_accounts', 'username')).toEqual(['adresse']);
    expect(treated('connector_m365_accounts', 'display_name')).toEqual(['nom de personne']);
    expect(treated('connector_m365_accounts', 'owner_id')).toEqual(['identifiant de compte']);
    for (const t of ['connector_m365_accounts', 'connector_mail_accounts', 'connector_connections']) expect(treated(t, 'label')).toEqual(['libellé']);
    expect(JSON_IDENTIFIER_COLUMNS.connector_connections).toEqual({ remote: ['username'] });
    expect(JSON_IDENTIFIER_COLUMNS.connector_mail_accounts).toEqual({ imap: ['username'], smtp: ['username', 'from'] });
    // Lignes de comptes (pas des comptes Project OS) reconnues par le motif général : elles reçoivent un numéro à elles.
    expect(treated('connector_m365_sends', 'account_id')).toEqual(['identifiant de compte']);
    expect(treated('connector_mail_sends', 'account_id')).toEqual(['identifiant de compte']);
    expect(treated('connector_mail_proposals', 'account_id')).toEqual(['identifiant de compte']);
  });

  it('tables jamais exportées : la liste écrite ici est celle de `STATION_ONLY_TABLES`, et aucune n’est dans l’inventaire des colonnes', () => {
    expect([...STATION_ONLY_TABLES].sort()).toEqual(Object.keys(HORS_EXPORT).sort());
    for (const t of Object.keys(HORS_EXPORT)) {
      expect(tables, t).toContain(t);
      expect(INVENTAIRE[t], t).toBeUndefined();
    }
  });

  it('classement attendu des colonnes des vagues D-258 et D-259 (lu dans l’aide)', () => {
    expect(treated('survey_responses', 'respondent_name')).toEqual(['nom de personne']);
    expect(treated('doc_review_reviewers', 'reviewer_name')).toEqual(['nom de personne']);
    // Mandat D-288, r1-sources (CH-345) : qui a autorisé la collecte d'une transcription importée (nom saisi).
    expect(treated('recordings', 'authorized_by')).toEqual(['nom de personne']);
    // Mandat D-288, anon-intervenants (CH-360) : intervenants d'une transcription (`segments[].speaker`, balise `<v Nom>` d'un VTT
    // importé) relevés comme noms ; le remplacement général les remplace aussi dans les brouillons et les versions publiées.
    // Cas d'essai : `tests/integration/mandat-anon-intervenants.test.ts`.
    expect(treated('recording_transcripts', 'segments')).toEqual(['noms de personnes dans un JSON']);
    // Mandat D-288, anon-v2 (CH-362) : les mêmes intervenants, gardés avec le brouillon et les versions publiées du compte rendu
    // (migration `meetings.0009`), restent relevés après la conservation. Cas d'essai : `tests/integration/mandat-anon-v2.test.ts`.
    expect(treated('meeting_minutes_drafts', 'speakers')).toEqual(['noms de personnes dans un JSON']);
    expect(treated('meeting_minutes', 'speakers')).toEqual(['noms de personnes dans un JSON']);
    // Anon-v2, étape 2 : noms rangés dans les JSON des rôles du projet (titulaires ; titulaire et délégataires relevés dans une
    // absence, j4a) et du rôle au moment d'un visa (titulaire absent, j4b, D-298) ; `given_as` quitte les limites écrites.
    expect(treated('projects', 'role_assignments')).toEqual(['noms de personnes dans un JSON']);
    expect(treated('doc_review_reviewers', 'given_as')).toEqual(['noms de personnes dans un JSON']);
    expect(PERSON_NAME_JSON_COLUMNS).toEqual({
      recording_transcripts: { segments: ['[].speaker'] },
      recording_settings: { value: ['controller'] },
      recording_consents: { notice: ['controller'] },
      meeting_minutes_drafts: { speakers: ['[].speaker'] },
      meeting_minutes: { speakers: ['[].speaker'] },
      projects: { role_assignments: ['*.person', '*.absences[].holder.person', '*.absences[].delegates[].person'] },
      doc_review_reviewers: { given_as: ['delegations[].holder'] },
      flows: { spec: ['only[].name', 'then[].name', 'otherwise[].name'] },
      automation_buttons: { steps: ['steps[].name'] },
      board_views: { config: ['filter.people[]', 'filter.rules.groups[].rules[].people[]'] },
      portfolio_arbitrations: {
        inputs: [
          'workload.result.resource',
          'workload.result.persons[].resource',
          'workload.result.options[].projects[].moves[].resourceBefore',
          'workload.result.options[].projects[].moves[].resourceAfter',
          'workload.result.options[].writes[].fields.*',
          'workload.result.options[].writes[].before.*',
          'workload.result.options[].writes[].parts.before[].resource',
          'workload.result.options[].writes[].parts.after[].resource',
        ],
      },
      ui_preferences: { data: ['searches[].person.name', 'lists.*.saved[].display.filter.people[]', 'lists.*.saved[].display.filter.rules.groups[].rules[].people[]', 'colors[].rules.groups[].rules[].people[]'] },
    });
    expect(treated('doc_review_reviewers', 'reviewer_account_id')).toEqual(['identifiant de compte']);
    expect(treated('doc_review_circuits', 'created_by_actor_id')).toEqual(['identifiant de compte']);
    expect(treated('survey_responses', 'respondent_account_id')).toEqual(['identifiant de compte']);
    expect(treated('activity_seen', 'account_key')).toEqual(['identifiant de compte']);
    expect(treated('resources_rates', 'amount')).toEqual(['retirée de l’export anonymisé']);
    expect(treated('resources_known_people', 'name_key')).toEqual(['retirée de l’export anonymisé']);
    // Mandat D-288, suites-cr (D-310 Q6) : adresse facultative d'un participant de réunion.
    expect(treated('meeting_participants', 'email')).toEqual(['retirée de l’export anonymisé']);
    for (const t of ['timesheets_entries', 'timesheets_remaining', 'resources_rates', 'resources_assignments', 'progress_reports', 'survey_defs', 'analyses', 'portfolio_criteria', 'portfolio_scores', 'mailsend_phrases']) {
      expect(treated(t, 'updated_by'), t).toEqual(['nom de personne']);
    }
  });
});
