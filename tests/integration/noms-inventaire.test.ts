/**
 * Inventaire fermé des noms de personnes. Un endroit où une personne se choisit dans la liste suit son renommage et sa fusion, et compte avant
 * son retrait : un porteur (`PersonNameHolders`), ou le noyau pour les champs d'un élément et d'un projet, le tient. Tout autre endroit est
 * écarté ici, avec sa raison.
 *
 * **Cet essai échoue sur une colonne nouvelle.** Peut-elle garder le nom d'une personne ?
 * - choisie dans la liste : l'inscrire dans un porteur, la ranger dans `PORTEES`, et la remplir dans `tests/helpers/noms-partout.ts` ;
 * - texte figé d'un jour passé, ou relu par les autres écritures de la fiche : `ECARTEES`, avec la raison ;
 * - jamais un nom : `SANS_NOM`.
 * L'export sans noms a son propre inventaire : `sav-anon-inventaire.test.ts`, et `noms-export-anonyme.test.ts` pour les noms eux-mêmes.
 */
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Db } from '../../src/backend/db/sqlite';
import { PERSON_NAME_HOLDERS_SERVICE, PersonNameHolders } from '../../src/core/people/fields';
import { testEnv, type TestEnv } from '../helpers/backend';
import { nameEverywhere } from '../helpers/noms-partout';

/** Porteur → colonnes qu'il réécrit. `core` : `PersonNames`, le noyau. */
const PORTEES: Record<string, string[]> = {
  core: ['items.fields', 'projects.fields'],
  'core.roles': ['projects.role_assignments'],
  'checklists.assignee': ['checklist_items.assignee'],
  'automations.buttons': ['automation_buttons.steps'],
  'boards.views': ['board_views.config'],
  'boards.templates': ['board_card_templates.fields'],
  flows: ['flows.spec'],
  'connectors.waiting': ['connector_channel_waiting.before', 'connector_channel_waiting.after'],
  'runsheets.assignee': ['runsheet_steps.assignee'],
  meetings: ['meeting_participants.name', 'meeting_agenda.presenter'],
  docreviews: ['doc_review_reviewers.reviewer_name'],
  portfolio_request: ['portfolio_requests.owner', 'portfolio_requests.requester', 'portfolio_requests.sponsor'],
  portfolio_program: ['portfolio_programs.owner', 'portfolio_programs.sponsor'],
  portfolio_goal: ['portfolio_goals.owner'],
  'ui.searches': ['ui_preferences.data'],
  'ui.lists': ['ui_preferences.data'],
};

const FIGE = 'texte figé au jour où il a été écrit : il ne se réécrit pas';
const LISTE = 'la liste des personnes elle-même : le service `people` la tient';
const LUE = 'relu par les autres écritures de la fiche : rien à réécrire';
const LIBRE = 'nom écrit librement, jamais choisi dans la liste';
const ECARTEES: Record<string, string> = {
  'diagram_templates.content': LIBRE,
  'document_charter.content': LIBRE,
  'document_charter.logo': 'empreinte du logo : aucun nom',
  'project_templates.content': LIBRE,
  'work_templates.content': LIBRE,
  'template_versions.content': LIBRE,
  'suppliers_cards.contact': LIBRE,
  'connector_channel_autos.owner_name': 'nom de session, écrit le jour de l’accord',
  'actors.name': 'nom de session, propre au compte',
  'people.name': LISTE,
  'people.followed': LISTE,
  'people_aliases.alias': LISTE,
  'people_aliases.came_with': LISTE,
  'people_cited.name': LISTE,
  'people_distinct.name_a': LISTE,
  'people_distinct.name_b': LISTE,
  'workcal_people.name': `${LUE} (jours de travail, \`followPeople\`)`,
  'workcal_project_copies.name': `${LUE} (jours portés par un prêt)`,
  'connector_links.base': `${LUE} (dernières valeurs échangées avec un fichier ou un outil, \`spellings\`)`,
  'import_rows.before': `${LUE} (valeurs d'avant un import, réglées de nouveau à l'annulation)`,
  'proposals.payload': `${LUE} (réglée comme un champ quand elle est acceptée)`,
  'proposals.expected': 'relue avec l’élément, jamais écrite seule',
  'recording_extractions.drafts': `${LUE} (devient une proposition)`,
  'method_versions.definition': 'une version publiée ne change pas ; la valeur proposée d’un champ « personne » est réglée à la création de l’élément',
  'method_draft_archive.definition': FIGE,
  'events.actor_name': FIGE,
  'events.changes': FIGE,
  'events.data': FIGE,
  'meeting_minutes.sections': FIGE,
  'meeting_minutes.speakers': FIGE,
  'meeting_minutes_drafts.sections': 'brouillon à la main de la personne : il se régénère avec les noms du jour',
  'meeting_minutes_drafts.generated_sections': 'texte produit, comparé au brouillon',
  'meeting_minutes_drafts.day_items': FIGE,
  'meeting_minutes_drafts.speakers': LIBRE,
  'search_scans.text': 'texte reconnu sur un scan (D-1084) : celui du papier, qui ne change pas avec un nom',
  'ui_drafts.content': 'texte ou méthode en cours d’écriture, repris tel que la personne l’a tapé après un arrêt',
  'recording_transcripts.segments': LIBRE,
  'recordings.authorized_by': LIBRE,
  'survey_responses.respondent_name': LIBRE,
  'form_receipts.respondent_name': LIBRE,
  'project_relays.counterpart_name': 'compte de l’autre poste, pas une personne de la liste',
  'doc_review_reviewers.given_as': FIGE,
  'project_baselines.snapshot': FIGE,
  'project_migrations.snapshot': FIGE,
  'progress_reports.snapshot': FIGE,
  'progress_reports.annex': FIGE,
  'progress_reports.deck': FIGE,
  'portfolio_arbitrations.inputs': FIGE,
  'document_versions.reference_values': FIGE,
  'document_versions.content_text': FIGE,
  'document_versions.report': FIGE,
  'connector_syncs.details': FIGE,
  'connector_syncs.policy': FIGE,
  'connector_syncs.decision_confirmation': FIGE,
  'connector_connections.policy': 'auteur du réglage, pas une personne choisie',
  'team_invitations.name': 'membre invité : son nom est dans une invitation signée, puis dans les actes de l’équipe',
  'connector_m365_accounts.display_name': 'compte Microsoft 365',
};

/** Tables dont aucune colonne ne garde une personne choisie : registre de l'équipe, dossiers, copies et clés, propres au poste ou à l'échange. */
const TABLES_SANS_NOM = /^(?:_migrations|team_(?!invitations)\w+|project_(?:cop|folder|events_aside|files_aside|rows_aside|takes|signers)\w*|extension\w*|provider_\w+|trash_pending_files|stored_contents|workspace_meta|sealed_\w+)$/;

/** Colonnes qui, par leur nom, sont un identifiant, une date, un état ou l'auteur d'un geste (`_by` : figé). */
const TECHNIQUE =
  /^(?:id|.*_id|.*_ids|.*_at|.*_on|at|on|day|.*_day|sha256|.*_sha256|.*checksum|.*_by|by|.*_by_name|by_name|.*_key|key|kind|state|status|mode|unit|currency|color|period|scope|outcome|verdict|direction|format|origin|provider|.*_kind|.*_version|version|.*_station|station|.*_path|language|encoding|delimiter|transport)$/;

/** Textes, réglages et nombres écrits en texte : jamais une personne choisie dans la liste. */
const SANS_NOM = `
analyses title data
automation_buttons title
automation_card_repeats target_column
automation_due_occurrences series card next_card account
automation_due_repeats series target_card
automation_rules name spec
automation_runs target_card effects started_account
board_card_template_entries text
board_card_template_labels label_name
board_card_templates title
board_column_looks note
board_columns label rank
board_display label rank merged_into
board_extra name type_keys
board_models name data
board_views name
booking_cancel_notices for_member title span
bookings_slots start_at end_at label created_by_member
bookings_things name place notes
card_comments text
card_files file_name
checklist_items text
checklist_lists title
communications title subject body
connector_agenda_connections label server calendar_label include
connector_agenda_links event_uid base
connector_agenda_runs counts lines
connector_channel_autos place token spec since stopped last_error
connector_channel_sends error
connector_channels label tool
connector_checks family last_error seen seen_to fresh
connector_connections label config archive_reason remote
connector_google_accounts label uses username auth_state
connector_m365_accounts label tenant authority graph uses username auth_state
connector_m365_sends recipients subject fingerprint error event_ical_uid attachment_name join_url
connector_mail_accounts label imap smtp login
connector_mail_files part
connector_mail_sends recipients subject error attachment_name event
connector_storage_accounts label url username
connector_syncs error file_name file_before file_after previous_copy counts
connector_writeback fields statuses create_choices
connector_writeback_sends targets cause
doc_review_reviewers reason change_cause source
document_folders name
document_openings seen written
document_template_versions file_name slots problems bindings note notices
document_templates name description origin_ref
document_versions source file_name bindings state_at_creation note made_from
events action
flow_due flow item
flow_runs flow flow_name item detail
flow_times flow flow_name detail
flows name since device
form_defs title definition sent
form_receipts form digest item
import_batches file_name settings counts revert_reason decision_confirmation links
import_mappings name entries value_mappings sheet
import_rows item_ref title message external_source
items ref title phase rank plan_rank method_element actual_start actual_end constraint_type constraint_date deadline pauses
labels name
link_ends ref title state_label category
links dep_type
mailsend_phrases body
meeting_agenda title notes purpose carried_from
meeting_attachments file_name
meeting_details meeting_type general_notes briefing modality access_link start_time end_time time_zone series_unit series_origin
meeting_minutes meeting_type reason
meeting_minutes_choice drafted_mode
meeting_minutes_drafts meeting_type source_fingerprint
meeting_participants role attendance email
meeting_private_notes text
meeting_session_log file_name
meeting_unsaved_copies value
message_templates title subject body
diagram_templates title
project_templates title method_name
work_templates title
template_versions family title
method_draft_archive name description method_uid applies_to reason
method_versions name description deprecation_reason release_note applies_to method_uid
migration_resolutions element_label decision
milestone_decisions comment reserves checks
myday_plan start_time
myday_tasks title repeat_rule
packs_versions name description author software content source
people_cited capacities
people_skills skill
personal_reminders note notified_for
portfolio_arbitration_projects note
portfolio_arbitrations ref title decision rationale
portfolio_criteria name
portfolio_freezes title reason
portfolio_goal_gains note
portfolio_goal_measures note
portfolio_goals title source gain_unit
portfolio_programs name description
portfolio_reports name definition
portfolio_request_decisions note
portfolio_requests ref title need expected_result constraints desired_date urgency estimate answer_due
portfolio_selections name note entries
progress_reports report_date weather weather_note budget
project_baselines label
project_phases planned_end
project_relays role closed_reason until_date file_name motive
projects code name description current_phase
proposals source_excerpt decision_note to_state decision_mode decision_ref decision_operation source_label
recording_audio_purges last_error
recording_captures mime_type active_since note gaps
recording_consents decision notice note destination data_sent
recording_excerpts excerpt
recording_retention_runs justification
recording_settings value
recording_transcripts text provider_label model destination
recordings file_name mime_type source_platform audio_deleted_cause
ref_counters prefix
resources_project_rates later sealed
resources_rates later
retention_holds reason
retention_reports copy_name
retention_rule station_token blocked_message
rule_fired rule card
rule_runs rule card reason
plan_studies name content
runsheet_steps track title details decision note
runsheets title notes
survey_ballot_answers question value
survey_defs title intro info questions layout results
survey_responses answers nonce
suppliers_cards name other_names phone email address notes
team_invitations code nonce offer request answer placed
timesheets_entries note
timesheets_visas period_start period_end reason covered
trash_files source file_name
trash_purges counts
ui_unsaved_copies place route fields
workcal_people rhythm account
workcal_person_days person part
workcal_person_rhythms person rhythm
workcal_project_copies data
workcal_project_days rhythm closed worked
workcal_team rhythm
workcal_team_days part
workcal_team_rhythms rhythm
`;

const db = (app: BackendApp): Db => app.requireSession().db;
const columnsOf = (d: Db): string[] => {
  const tables = d.all<{ name: string; sql: string }>("SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' ORDER BY name");
  const virtual = tables.filter((t) => /^\s*CREATE\s+VIRTUAL/i.test(t.sql)).map((t) => t.name);
  return tables
    .filter((t) => !virtual.some((v) => t.name === v || t.name.startsWith(`${v}_`)))
    .flatMap((t) => d.all<{ name: string; type: string }>(`PRAGMA table_info("${t.name}")`).filter((c) => !/INT|REAL|BLOB/i.test(c.type)).map((c) => `${t.name}.${c.name}`));
};
/** Colonnes où ce nom est écrit, seul ou dans un JSON. */
const found = (d: Db, name: string): string[] =>
  columnsOf(d).filter((c) => {
    const [table, column] = c.split('.') as [string, string];
    return !!d.get(`SELECT 1 FROM "${table}" WHERE instr("${column}", ?) > 0`, name);
  });

let env: TestEnv;
let app: BackendApp;
beforeAll(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
});
afterAll(() => env.cleanup());

const carried = [...new Set(Object.values(PORTEES).flat())];

describe('inventaire fermé des noms de personnes', () => {
  it('chaque colonne de texte est portée, écartée avec une raison, ou dite sans nom', () => {
    const plain = SANS_NOM.trim().split('\n').flatMap((line) => {
      const [table, ...columns] = line.trim().split(' ');
      return columns.map((c) => `${table}.${c}`);
    });
    const classed = [...carried, ...Object.keys(ECARTEES), ...plain];
    const real = columnsOf(db(app));
    const open = real.filter((c) => {
      const [table, column] = c.split('.') as [string, string];
      return !classed.includes(c) && !TABLES_SANS_NOM.test(table) && !TECHNIQUE.test(column);
    });
    expect(open, `Colonne nouvelle : peut-elle garder le nom d’une personne ? Voir l’en-tête de cet essai. ${open.join(', ')}`).toEqual([]);
    expect(classed.filter((c) => !real.includes(c)), 'colonne classée qui n’existe pas').toEqual([]);
    expect(classed.filter((c, i) => classed.indexOf(c) !== i), 'colonne classée deux fois').toEqual([]);
  });

  it('les porteurs inscrits sont ceux de l’inventaire', () => {
    const holders = app.requireSession().service(PERSON_NAME_HOLDERS_SERVICE, () => new PersonNameHolders());
    expect([...(holders as unknown as { holders: Map<string, unknown> }).holders.keys(), 'core'].sort()).toEqual(Object.keys(PORTEES).sort());
  });

  it('renommée puis fusionnée : son nom d’avant ne reste qu’aux endroits écartés', async () => {
    await app.call('people.add', { name: 'Noa Persan' });
    await nameEverywhere(app, (_place, moment) => (moment === 'avant' ? 'Noa Persan' : 'Zoé Lambda'));
    // Témoin : chaque colonne portée est bien remplie.
    expect(carried.filter((c) => !found(db(app), 'Zoé Lambda').includes(c))).toEqual([]);
    const id = async (name: string) => (await app.call('people.list')).people.find((p) => p.name === name)!.id;
    const left = (name: string) => found(db(app), name).filter((c) => !(c in ECARTEES));
    await app.call('people.rename', { id: await id('Zoé Lambda'), name: 'Alix Vermeil' });
    expect(left('Zoé Lambda')).toEqual([]);
    await app.call('people.merge', { keep: 'Noa Persan', absorb: 'Alix Vermeil', confirmed: true });
    expect(left('Alix Vermeil')).toEqual([]);
    // Écartées, mais relues : ce que l'écran montre suit la fiche.
    expect((await app.call('workcal.get')).people.map((p) => p.name)).toEqual(['Noa Persan']);
  }, 60_000);

  it('renommage limité aux projets que la personne peut modifier : aucun porteur ne réécrit ailleurs', () => {
    const s = app.requireSession();
    const written = s.tx(() => s.service(PERSON_NAME_HOLDERS_SERVICE, () => new PersonNameHolders()).all().filter((h) => h.replace('Noa Persan', 'Zoé Lambda', 'essai', () => false) > 0).map((h) => h.what[0]));
    // Hors de tout projet : le portefeuille, les recherches et les vues de liste enregistrées de cet ordinateur.
    expect(written.sort()).toEqual(['demande du portefeuille', 'objectif', 'programme', 'recherche enregistrée', 'vue de liste ou couleur enregistrée']);
  });
});
