/**
 * Sources de la recherche globale (T10) : **le seul fichier qui dit quelles tables et quelles colonnes sont lues, avec leur
 * propriétaire**. Le module `search` n'importe aucun autre module : il lit ces tables en SQL, en lecture seule. L'essai
 * `tests/unit/t10-sources.test.ts` compare cette liste à `PRAGMA table_info` d'un espace neuf : si la migration d'un autre
 * chantier change une colonne lue, l'essai casse au lieu de renvoyer des résultats faux.
 *
 * INVARIANT (écrit aussi dans `contracts/api/search.ts`) : le service rend un résultat **brut** ; il n'est appelé que par le
 * gestionnaire `search.run`, qui le met en forme et le coupe avant toute sortie (`shapeSearch`).
 * Aucun module n'appelle `search.run`.
 *
 * Les cartes archivées ne se lisent pas ici : le module des tableaux les donne par sa règle (`HIDDEN_CARDS_SERVICE`).
 *
 * Données hostiles (D-60 (14)) : un commentaire dont le projet diffère de celui de sa carte est ignoré ; un `fields` illisible ou un
 * `type_key` inconnu de la méthode ignore la ligne.
 */

export interface SearchSource {
  table: string;
  /** Module qui possède la table (et sa migration). */
  owner: string;
  columns: readonly string[];
}

export const SEARCH_SOURCES: readonly SearchSource[] = [
  { table: 'projects', owner: 'core', columns: ['id', 'name', 'code', 'description', 'fields', 'method_key', 'method_version', 'status', 'updated_at', 'deleted_at'] },
  { table: 'items', owner: 'core', columns: ['id', 'project_id', 'type_key', 'ref', 'title', 'state', 'fields', 'updated_at', 'deleted_at'] },
  { table: 'meeting_details', owner: 'meetings', columns: ['meeting_id', 'project_id', 'meeting_type', 'general_notes'] },
  { table: 'meeting_agenda', owner: 'meetings', columns: ['meeting_id', 'title', 'notes'] },
  // Audit du 2026-12-16, FUN-N22 : noms des participants d'une réunion (une seule liste depuis FUN-N21).
  { table: 'meeting_participants', owner: 'meetings', columns: ['meeting_id', 'name'] },
  { table: 'card_comments', owner: 'comments', columns: ['id', 'item_id', 'project_id', 'text', 'created_at', 'edited_at', 'deleted_at'] },
  { table: 'checklist_items', owner: 'checklists', columns: ['id', 'item_id', 'project_id', 'list_id', 'text', 'updated_at'] },
  { table: 'checklist_lists', owner: 'checklists', columns: ['id', 'item_id', 'project_id', 'title'] },
  // Case « Terminé » d'une carte sans statuts : elle n'est plus à faire ni en retard (critères de la recherche).
  { table: 'board_done', owner: 'boards', columns: ['item_id', 'project_id'] },
  // Mandat D-288, tranche X-S (S32-a) : texte de chaque version d'un document (lu tel que le module Documents l'a gardé à
  // l'écriture), archivage du document, état des visas de la version. Lecture seule.
  { table: 'document_versions', owner: 'documents', columns: ['id', 'document_id', 'project_id', 'version', 'file_name', 'relative_path', 'sha256', 'content_text', 'created_at'] },
  // D-1084 : texte reconnu sur les scans, par empreinte ; seule table du module, écrite par `scan-texts.ts`.
  { table: 'search_scans', owner: 'search', columns: ['sha256', 'state', 'text', 'tries', 'read_at'] },
  { table: 'document_details', owner: 'documents', columns: ['document_id', 'project_id', 'archived_at'] },
  { table: 'doc_review_circuits', owner: 'docreviews', columns: ['id', 'project_id', 'document_id', 'version_id', 'state'] },
  { table: 'doc_review_reviewers', owner: 'docreviews', columns: ['circuit_id', 'project_id', 'verdict'] },
  // Audit FUN-09 (D-322) : pièces jointes des cartes et des réunions (nom, chemin dérivé vérifié, empreinte pour la lecture du texte).
  { table: 'card_files', owner: 'cardfiles', columns: ['id', 'item_id', 'project_id', 'file_name', 'relative_path', 'sha256', 'added_at'] },
  { table: 'meeting_attachments', owner: 'meetings', columns: ['id', 'meeting_id', 'file_name', 'relative_path', 'sha256', 'added_at'] },
  // D-830 : annuaire des fournisseurs, salles et matériel (à l'Espace de travail, sans projet), déroulés d'un projet et leurs étapes.
  { table: 'suppliers_cards', owner: 'suppliers', columns: ['id', 'name', 'other_names', 'contact', 'phone', 'email', 'address', 'notes', 'updated_at'] },
  { table: 'bookings_things', owner: 'bookings', columns: ['id', 'name', 'kind', 'place', 'count', 'notes', 'retired_at', 'updated_at'] },
  { table: 'runsheets', owner: 'runsheets', columns: ['id', 'project_id', 'item_id', 'title', 'notes', 'start_at', 'started_at', 'back_at', 'ended_at', 'updated_at'] },
  { table: 'runsheet_steps', owner: 'runsheets', columns: ['id', 'runsheet_id', 'project_id', 'title', 'details', 'assignee', 'note', 'ended_at', 'decision'] },
  // D-1074 : ce qui s'est dit en réunion (texte de chaque enregistrement, dernière version gardée).
  { table: 'recording_transcripts', owner: 'recordings', columns: ['id', 'recording_id', 'meeting_id', 'project_id', 'version', 'text', 'segments', 'created_at', 'deleted_at'] },
  // D-1380 : réservations (par leur motif), formulaires, rappels de la personne, modèles de projet.
  { table: 'bookings_slots', owner: 'bookings', columns: ['id', 'thing_id', 'project_id', 'start_at', 'end_at', 'label', 'series_id', 'updated_at'] },
  { table: 'form_defs', owner: 'forms', columns: ['id', 'project_id', 'title', 'definition', 'updated_at', 'removed_at'] },
  { table: 'personal_reminders', owner: 'reminders', columns: ['id', 'project_id', 'item_id', 'note', 'remind_at', 'days_before', 'time_of_day', 'updated_at'] },
  { table: 'project_templates', owner: 'projecttemplates', columns: ['id', 'title', 'method_name', 'content', 'archived_at', 'updated_at'] },
];

/** Lignes lues par page : la lecture cède la main entre deux pages. */
export const PAGE_SIZE = 1000;
/** Versions de documents lues par page : un texte de version peut être long, la page est plus courte (X-S). */
export const DOCUMENT_PAGE_SIZE = 100;

export const SQL = {
  projects: 'SELECT id, name, code, description, fields, method_key, method_version, status, updated_at, deleted_at FROM projects ORDER BY id',
  project: 'SELECT id, name, code, description, fields, method_key, method_version, status, updated_at, deleted_at FROM projects WHERE id = ?',
  itemsPage: 'SELECT id, type_key, ref, title, state, fields, updated_at, deleted_at FROM items WHERE project_id = ? AND id > ? ORDER BY id LIMIT ?',
  meetingTypes: 'SELECT meeting_id, meeting_type, general_notes FROM meeting_details WHERE project_id = ?',
  /** Points de l'ordre du jour des réunions d'un projet (joints à `items` avec ce projet : une ligne d'un autre projet est ignorée). */
  /** Participants des réunions d'un projet (FUN-N22), joints à `items` avec ce projet. */
  meetingParticipants: 'SELECT p.meeting_id AS meeting_id, p.name AS name FROM meeting_participants p JOIN items i ON i.id = p.meeting_id WHERE i.project_id = ? ORDER BY p.position',
  agendaPoints: 'SELECT a.meeting_id AS meeting_id, a.title AS title, a.notes AS notes FROM meeting_agenda a JOIN items i ON i.id = a.meeting_id WHERE i.project_id = ?',
  /** Cartes cochées « Terminé », jointes à `items` avec le même projet. */
  doneCards: 'SELECT d.item_id AS item_id FROM board_done d JOIN items i ON i.id = d.item_id AND i.project_id = d.project_id WHERE d.project_id = ?',
  /** Commentaires non supprimés d'un projet, avec leur carte (jointure sur le même projet : un commentaire discordant est ignoré). */
  commentsPage:
    'SELECT c.id AS id, c.item_id AS item_id, c.text AS text, c.created_at AS created_at, c.edited_at AS edited_at, ' +
    'i.type_key AS type_key, i.ref AS ref, i.title AS title, i.deleted_at AS item_deleted_at ' +
    'FROM card_comments c JOIN items i ON i.id = c.item_id AND i.project_id = c.project_id ' +
    "WHERE c.project_id = ? AND c.deleted_at IS NULL AND c.text <> '' AND c.id > ? ORDER BY c.id LIMIT ?",
  /**
   * Cases des listes à cocher d'un projet (T10c, après `checklists.0002_lists`), avec leur carte (jointure sur le même projet : une
   * case forgée d'un autre projet est ignorée) et le titre de leur liste (liste jointe sur la même carte et le même projet ; absente,
   * le titre est vide). Seul le texte de la case et le titre de sa liste sont lus : ni l'état coché, ni le responsable, ni l'échéance.
   */
  casesPage:
    'SELECT c.id AS id, c.item_id AS item_id, c.text AS text, c.updated_at AS updated_at, l.title AS list_title, ' +
    'i.type_key AS type_key, i.ref AS ref, i.title AS title, i.deleted_at AS item_deleted_at ' +
    'FROM checklist_items c JOIN items i ON i.id = c.item_id AND i.project_id = c.project_id ' +
    'LEFT JOIN checklist_lists l ON l.id = c.list_id AND l.item_id = c.item_id AND l.project_id = c.project_id ' +
    "WHERE c.project_id = ? AND c.text <> '' AND c.id > ? ORDER BY c.id LIMIT ?",
  /**
   * Versions des documents d'un projet (mandat D-288, X-S) : **toutes** les versions, pas seulement la dernière, avec leur document
   * (jointure sur le même projet : une version forgée d'un autre projet est ignorée) et l'archivage du document (détails joints sur
   * le même projet ; absents, le document n'est pas archivé ; leur présence dit « document géré » comme le module Documents). Une
   * version sans texte n'est jamais lue ; celle d'un scan l'est par le texte reconnu (D-1084). Ordre : document puis numéro de version (clé unique `document_id, version`), pour comparer
   * une version à la précédente du même document. Paramètres : projet, document et version après lesquels lire, taille de la page.
   */
  documentVersionsPage:
    'SELECT v.id AS id, v.document_id AS document_id, v.version AS version, CASE WHEN v.content_text <> \'\' THEN v.content_text ELSE s.text END AS content_text, v.created_at AS created_at, ' +
    'i.type_key AS type_key, i.ref AS ref, i.title AS title, i.deleted_at AS item_deleted_at, d.archived_at AS archived_at, ' +
    'd.document_id AS details_id ' +
    'FROM document_versions v JOIN items i ON i.id = v.document_id AND i.project_id = v.project_id ' +
    'LEFT JOIN document_details d ON d.document_id = v.document_id AND d.project_id = v.project_id ' +
    "LEFT JOIN search_scans s ON s.sha256 = v.sha256 AND v.content_text = '' " +
    "WHERE v.project_id = ?1 AND (v.content_text <> '' OR s.text <> '') AND (v.document_id > ?2 OR (v.document_id = ?2 AND v.version > ?3)) " +
    'ORDER BY v.document_id, v.version LIMIT ?4',
  /** Circuits de visa d'un projet (X-S), joints à leur document sur le même projet ; lus seulement si une version est trouvée. */
  reviewCircuits:
    'SELECT c.id AS id, c.document_id AS document_id, c.version_id AS version_id, c.state AS state FROM doc_review_circuits c ' +
    'JOIN items i ON i.id = c.document_id AND i.project_id = c.project_id WHERE c.project_id = ? ORDER BY c.id',
  /** Visas des relecteurs d'un projet (X-S) : le visa seul (ni nom, ni motif, ni source), joint à son circuit sur le même projet. */
  reviewVerdicts:
    'SELECT r.circuit_id AS circuit_id, r.verdict AS verdict FROM doc_review_reviewers r ' +
    'JOIN doc_review_circuits c ON c.id = r.circuit_id AND c.project_id = r.project_id WHERE r.project_id = ?',
  /** Pièces jointes des cartes d'un projet (D-322), avec leur carte (jointure sur le même projet : une ligne forgée est ignorée). */
  cardFilesPage:
    'SELECT f.id AS id, f.item_id AS item_id, f.file_name AS file_name, f.relative_path AS relative_path, f.sha256 AS sha256, f.added_at AS added_at, ' +
    'i.type_key AS type_key, i.ref AS ref, i.title AS title, i.deleted_at AS item_deleted_at ' +
    'FROM card_files f JOIN items i ON i.id = f.item_id AND i.project_id = f.project_id WHERE f.project_id = ? AND f.id > ? ORDER BY f.id LIMIT ?',
  /** Pièces jointes des réunions d'un projet (D-322) : projet lu sur la réunion (la colonne de la pièce est venue plus tard). */
  meetingFilesPage:
    'SELECT a.id AS id, a.meeting_id AS item_id, a.file_name AS file_name, a.relative_path AS relative_path, a.sha256 AS sha256, a.added_at AS added_at, ' +
    'i.type_key AS type_key, i.ref AS ref, i.title AS title, i.deleted_at AS item_deleted_at ' +
    'FROM meeting_attachments a JOIN items i ON i.id = a.meeting_id WHERE i.project_id = ? AND a.id > ? ORDER BY a.id LIMIT ?',
  /** Annuaire, salles et matériel (D-830) : à l'Espace de travail, lus une fois par recherche. */
  suppliers: 'SELECT id, name, other_names, contact, phone, email, address, notes, updated_at FROM suppliers_cards ORDER BY id',
  things: 'SELECT id, name, kind, place, count, notes, retired_at, updated_at FROM bookings_things ORDER BY id',
  /** Déroulés d'un projet (D-830), et leurs étapes (jointes sur le même projet : une étape d'un autre projet est ignorée). */
  runsheets: 'SELECT * FROM runsheets WHERE project_id = ? ORDER BY id',
  runsheetSteps: 'SELECT s.* FROM runsheet_steps s JOIN runsheets r ON r.id = s.runsheet_id AND r.project_id = s.project_id WHERE s.runsheet_id = ? ORDER BY s.track, s.offset_min, s.id',
  /** Ce qui s'est dit (D-1074) : par enregistrement, la version la plus récente non supprimée, avec sa réunion (même projet). */
  spokenPage:
    'SELECT t.id AS id, t.recording_id AS recording_id, t.meeting_id AS meeting_id, t.text AS text, t.segments AS segments, t.created_at AS created_at, ' +
    'i.type_key AS type_key, i.ref AS ref, i.title AS title, i.deleted_at AS item_deleted_at ' +
    'FROM recording_transcripts t JOIN items i ON i.id = t.meeting_id AND i.project_id = t.project_id ' +
    'WHERE t.project_id = ? AND t.deleted_at IS NULL AND NOT EXISTS ' +
    '(SELECT 1 FROM recording_transcripts n WHERE n.recording_id = t.recording_id AND n.deleted_at IS NULL AND n.version > t.version) ' +
    'AND t.id > ? ORDER BY t.id LIMIT ?',
  /**
   * Réservations qui ont un motif, formulaires et rappels (D-1380) d'un projet, ou de l'Espace de travail (projet vide). Le motif d'une
   * réservation faite pour un projet absent d'ici ne se cherche pas : il peut en dire le sujet (D-830) ; le rappel d'un élément à la corbeille se tait, comme dans le panneau « Rappels ».
   */
  bookings:
    'SELECT b.id AS id, b.start_at AS start_at, b.end_at AS end_at, b.label AS label, b.series_id AS series_id, b.updated_at AS updated_at, t.name AS thing_name ' +
    'FROM bookings_slots b JOIN bookings_things t ON t.id = b.thing_id LEFT JOIN projects p ON p.id = b.project_id ' +
    "WHERE b.label <> '' AND (b.project_id IS NULL OR p.id IS NOT NULL) AND IFNULL(p.id, '') = ? ORDER BY b.start_at, b.id",
  forms: "SELECT id, title, definition, updated_at FROM form_defs WHERE removed_at IS NULL AND IFNULL(project_id, '') = ? ORDER BY id",
  /** Sondages (D-1499) : ni leurs réponses, ni leurs résultats. */
  surveys: 'SELECT id, title, intro, questions, state, updated_at FROM survey_defs WHERE project_id = ? AND deleted_at IS NULL ORDER BY id',
  reminders:
    'SELECT r.id AS id, r.item_id AS item_id, r.note AS note, r.remind_at AS remind_at, r.days_before AS days_before, r.time_of_day AS time_of_day, r.updated_at AS updated_at, i.title AS item_title ' +
    "FROM personal_reminders r LEFT JOIN items i ON i.id = r.item_id AND i.deleted_at IS NULL WHERE r.note <> '' AND IFNULL(r.project_id, '') = ? AND (r.item_id IS NULL OR i.id IS NOT NULL) ORDER BY r.id",
  /** Modèles de projet (D-1380) : à l'Espace de travail, lus une fois par recherche. */
  models: 'SELECT id, title, method_name, content, archived_at, updated_at FROM project_templates ORDER BY id',
} as const;

/**
 * Mêmes lectures, **restreintes aux candidats de l'index** (`text-index.ts`) : liste JSON des identifiants retenus pour ce projet
 * (`json_each`), lue en plus des conditions d'origine, jamais à leur place. Mêmes colonnes, même ordre, mêmes pages.
 */
export const SQL_CANDIDATES = {
  itemsPage: 'SELECT id, type_key, ref, title, state, fields, updated_at, deleted_at FROM items WHERE project_id = ? AND id > ? AND id IN (SELECT value FROM json_each(?)) ORDER BY id LIMIT ?',
  commentsPage: SQL.commentsPage.replace('AND c.id > ? ORDER BY', 'AND c.id > ? AND c.id IN (SELECT value FROM json_each(?)) ORDER BY'),
  casesPage: SQL.casesPage.replace('AND c.id > ? ORDER BY', 'AND c.id > ? AND c.id IN (SELECT value FROM json_each(?)) ORDER BY'),
  cardFilesPage: SQL.cardFilesPage.replace('AND f.id > ? ORDER BY', 'AND f.id > ? AND f.id IN (SELECT value FROM json_each(?)) ORDER BY'),
  meetingFilesPage: SQL.meetingFilesPage.replace('AND a.id > ? ORDER BY', 'AND a.id > ? AND a.id IN (SELECT value FROM json_each(?)) ORDER BY'),
  documentVersionsPage: SQL.documentVersionsPage.replace('ORDER BY v.document_id', 'AND v.id IN (SELECT value FROM json_each(?5)) ORDER BY v.document_id'),
  spokenPage: SQL.spokenPage.replace('AND t.id > ? ORDER BY', 'AND t.id > ? AND t.id IN (SELECT value FROM json_each(?)) ORDER BY'),
  suppliers: SQL.suppliers.replace('ORDER BY', 'WHERE id IN (SELECT value FROM json_each(?)) ORDER BY'),
  things: SQL.things.replace('ORDER BY', 'WHERE id IN (SELECT value FROM json_each(?)) ORDER BY'),
  runsheets: SQL.runsheets.replace('ORDER BY', 'AND id IN (SELECT value FROM json_each(?)) ORDER BY'),
  bookings: SQL.bookings.replace('ORDER BY', 'AND b.id IN (SELECT value FROM json_each(?)) ORDER BY'),
  forms: SQL.forms.replace('ORDER BY', 'AND id IN (SELECT value FROM json_each(?)) ORDER BY'),
  surveys: SQL.surveys.replace('ORDER BY', 'AND id IN (SELECT value FROM json_each(?)) ORDER BY'),
  reminders: SQL.reminders.replace('ORDER BY', 'AND r.id IN (SELECT value FROM json_each(?)) ORDER BY'),
  models: SQL.models.replace('ORDER BY', 'WHERE id IN (SELECT value FROM json_each(?)) ORDER BY'),
} as const;
