/**
 * Anonymisation de l'export — colonnes et champs qui portent une personne, une adresse, un identifiant ou un libellé ; pseudonymes (voir `anonymize.ts`, US-053).
 */
import { UUID_PATTERN } from '../../../core/domain/ids';
import type { FieldValue, HistoryEvent } from '../../../core/contracts/entities';
import type { WorkspaceSession } from '../../workspace/session';

/** Forme des tables ligne à ligne telles que produites par `exportData` (écart EC-28). */
export interface TableDumpLike {
  name: string;
  columns: string[];
  rows: Record<string, unknown>[];
}

/** Colonnes « nom d'une personne » quelle que soit la table (rédaction, décision, application…). */
export const PERSON_NAME_COLUMNS: ReadonlySet<string> = new Set([
  'actor_name',
  'account_name',
  'by_name',
  'author',
  'created_by',
  'updated_by',
  'decided_by',
  'archived_by',
  'placed_by',
  'reverted_by',
  'captured_by',
  'added_by',
  'started_by',
  'installed_by',
  'granted_by',
  'revoked_by',
  'deleted_by',
  'audio_deleted_by',
  'retired_by',
  'published_by_name',
  'by',
  'set_by',
  'enabled_by',
  'requested_by',
  'removed_by',
  'done_by',
  'linked_by',
  'undone_by',
  'deprecated_by',
  'counterpart_name',
]);

/**
 * Colonnes « nom d'une personne » propres à une table (le nom y désigne une personne — pas un rôle,
 * un modèle ou une extension). `meeting_participants` : participants, comptes ou extérieurs.
 */
export const PERSON_NAME_TABLE_COLUMNS: Readonly<Record<string, ReadonlySet<string>>> = {
  meeting_participants: new Set(['name']),
  // D-565 : intervenant d'un point de l'ordre du jour (nom libre, souvent une personne sans compte).
  meeting_agenda: new Set(['presenter']),
  // Compte Microsoft 365 d'une personne : son nom. Son adresse, son libellé et ses destinataires ont leurs propres listes plus bas.
  connector_m365_accounts: new Set(['display_name']),
  // CAL-c : personne sans compte des jours de travail (nom libre ; les personnes à compte n'ont pas de nom propre, vu par le compte).
  workcal_people: new Set(['name']),
  // CAL-i (Demande I3) : copie des jours portés par un prêt, une ligne par personne nommée (nom seul ; `data` ne porte que des dates).
  workcal_project_copies: new Set(['name']),
  // RES-PERS (relance 1, B1) : liste des personnes — nom d'une personne (souvent sans compte, citée dans aucun élément), ses autres écritures,
  // et qui a confirmé une fusion.
  people: new Set(['name', 'followed']),
  people_aliases: new Set(['alias', 'came_with', 'confirmed_by']),
  // D-539 : personnes citées dans un projet partagé avec une équipe, et dernier nom suivi d'un membre.
  people_cited: new Set(['name']),
  // RES-PERS2 : refus mémorisés (« deux personnes différentes ») — les deux noms de la paire (souvent cités dans aucun élément) et qui a décidé.
  people_distinct: new Set(['name_a', 'name_b', 'decided_by']),
  // SONDAGES (D1, D11) : nom saisi du répondant d'un sondage nominatif (souvent écrit nulle part ailleurs).
  survey_responses: new Set(['respondent_name']),
  // D-704 : personne qui a rempli un formulaire ; l'élément créé la cite dans son texte (« Transmis par… »).
  form_receipts: new Set(['respondent_name']),
  // EQ-6 : avis d'annulation d'une réservation — nom affiché, recopié, de la personne qui a annulé.
  booking_cancel_notices: new Set(['by_name']),
  // BAO-21 étape 3 (D8, CH-242, D-274) : nom du relecteur d'un circuit de visa, souvent une personne sans compte (« Maître Durand »).
  // Relevé ici, il est aussi remplacé par le passage général dans les données et le résumé des événements `document_review`.
  doc_review_reviewers: new Set(['reviewer_name']),
  // Mandat D-288, r1-sources (CH-345) : nom saisi de la personne qui a autorisé la collecte d'une transcription importée.
  recordings: new Set(['authorized_by']),
  // Audit du 2026-12-11 (FUN-02) : demandeur et sponsor pressenti d'une demande, saisis (souvent une personne sans compte) ; D-575 : personne
  // chargée de la réponse.
  portfolio_requests: new Set(['requester', 'sponsor', 'owner']),
  portfolio_programs: new Set(['sponsor', 'owner']),
  portfolio_goals: new Set(['owner']),
  // D-786 : personne à joindre chez un fournisseur.
  suppliers_cards: new Set(['contact']),
  // D-789 : responsable d'une étape de déroulé.
  runsheet_steps: new Set(['assignee']),
};

/**
 * Colonnes JSON (rangées en texte) qui portent des noms de personnes : table → colonne → **chemins** des valeurs à relever.
 * Un chemin lit le JSON pas à pas, séparés par « . » : une clé ; « * » : chaque valeur d'un objet ; « [] » collé derrière (ou
 * seul) : chaque élément d'une liste. Chaque valeur trouvée est relevée comme une colonne de personnes (même boucle), puis
 * remplacée par le passage général partout où elle est écrite — sauf un libellé (relance 1) : valeur vide, mot gardé, nombre ou
 * date (`loggedName`), moins de deux lettres ou libellé générique d'un outil de réunion (`speakerLabel`).
 * - Mandat D-288, anon-intervenants (CH-360) : intervenant d'un passage de transcription (`segments[].speaker`, balise `<v Nom>`
 *   d'un VTT importé), souvent ni un compte ni un participant (« Paul Durand » d'un COPIL d'un partenaire) ; il est aussi recopié
 *   dans les brouillons et les versions publiées (« Nom : » du texte parlé).
 * - Mandat D-288, anon-v2 (CH-362) : les mêmes intervenants, gardés avec le brouillon et les versions publiées (`speakers`,
 *   migration `meetings.0009`), restent relevés quand la conservation a vidé la transcription ; titulaires des rôles du projet,
 *   titulaire et délégataires relevés dans une absence (`projects.role_assignments`, j4a) ; titulaire absent nommé par le rôle
 *   au moment d'un visa (`doc_review_reviewers.given_as`, j4b, D-298). Les libellés des rôles (`label`, `asLabel`) ne sont pas
 *   relevés. `projects` n'est pas une table ligne à ligne de l'export (section structurée) : sa colonne est lue en base.
 */
export const PERSON_NAME_JSON_COLUMNS: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  recording_transcripts: { segments: ['[].speaker'] },
  // RGL-09 : responsable écrit dans la notice aux participants, en vigueur et telle que gardée avec chaque accord.
  recording_settings: { value: ['controller'] },
  recording_consents: { notice: ['controller'] },
  meeting_minutes_drafts: { speakers: ['[].speaker'] },
  meeting_minutes: { speakers: ['[].speaker'] },
  projects: { role_assignments: ['*.person', '*.absences[].holder.person', '*.absences[].delegates[].person'] },
  doc_review_reviewers: { given_as: ['delegations[].holder'] },
  // D-603 : personnes citées par un automatisme.
  flows: { spec: ['only[].name', 'then[].name', 'otherwise[].name'] },
  // Personne posée par un bouton du tableau ; personnes d'un filtre gardé.
  automation_buttons: { steps: ['steps[].name'] },
  board_views: { config: ['filter.people[]', 'filter.rules.groups[].rules[].people[]'] },
  // Simulation de charge jointe à un arbitrage : personne visée, autres personnes touchées, personne et parts avant et après.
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
  // D-600 : responsable d'une recherche enregistrée.
  ui_preferences: { data: ['searches[].person.name', 'lists.*.saved[].display.filter.people[]', 'lists.*.saved[].display.filter.rules.groups[].rules[].people[]', 'colors[].rules.groups[].rules[].people[]'] },
};

/**
 * Responsable d'une notice : souvent un service. D'un seul mot (« Direction »), il est remplacé sur place, sans quoi ce mot changerait partout
 * dans la copie ; un nom de plusieurs mots suit la règle des noms ci-dessus.
 */
export const IN_PLACE_JSON: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  recording_settings: { value: 'controller' },
  recording_consents: { notice: 'controller' },
};
export const IN_PLACE_VALUE = 'Responsable';

/** Valeurs d'un JSON au chemin donné (forme de `PERSON_NAME_JSON_COLUMNS`) ; une forme inattendue ne rend rien. */
export function jsonPathValues(value: unknown, path: string): unknown[] {
  let current: unknown[] = [value];
  for (const part of path.split('.')) {
    const each = part.endsWith('[]');
    const key = each ? part.slice(0, -2) : part;
    const objects = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
    let next: unknown[] = key === '' ? current : key === '*' ? current.filter(objects).flatMap((v) => Object.values(v)) : current.filter(objects).map((v) => v[key]);
    if (each) next = next.filter(Array.isArray).flat();
    current = next;
  }
  return current;
}

/**
 * Journal : où l'application écrit le nom d'une personne, hors champs de la méthode (relevés par leur genre). Une fois la personne remplacée,
 * retirée ou renommée, son nom n'est souvent plus que là. Une action nouvelle qui nomme une personne s'ajoute ici ; l'essai
 * `noms-export-anonyme` pose un nom unique à chaque endroit et n'en laisse aucun.
 */
const EVENT_NAME_CHANGES: readonly [action: RegExp, field: RegExp][] = [
  // D-565 : intervenant d'un point d'ordre du jour.
  [/^meetings\./, /^agenda\..+\.presenter$/],
  [/^role_assigned$/, /^roles\.[^.]+$/],
  [/^portfolio\./, /^(?:owner|sponsor|requester)$/],
];
/** Chemins lus dans les données d'un événement (forme de `PERSON_NAME_JSON_COLUMNS`). */
const EVENT_NAME_DATA: readonly [action: RegExp, path: string][] = [
  [/^(?:resources|workcal|ui)\./, 'person'],
  [/^(?:checklist|runsheet)/, 'Responsable avant'],
  [/^(?:checklist|runsheet)/, 'Responsable après'],
  [/^docReview\./, 'reviewer.name'],
  [/^docReview\./, 'reviewers[].name'],
  [/^docReview\./, 'givenAs.delegations[].holder'],
];
/** Un nom par groupe pris dans une expression. */
const phrase = (re: RegExp) => (summary: string): readonly (string | undefined)[] => re.exec(summary)?.slice(1) ?? [];

/**
 * « … reprise par <qui> (avant : <avant>) » : les noms sont relevés par des repères plutôt que par une expression à deux
 * groupes « .+ » gloutons dont le retour arrière grandit vite sur un Journal fabriqué. Relevé identique à cette expression :
 * <qui> va du premier « reprise par » jusqu'au dernier « (avant : » qui laisse un ancien non vide avant la parenthèse
 * finale, <avant> va de là jusqu'à cette parenthèse, les deux non vides.
 */
const RESUMED_BY = ' reprise par ';
const BEFORE_MARK = ' (avant : ';
function resumedByNames(summary: string): readonly (string | undefined)[] {
  if (!summary.endsWith(')')) return [];
  const start = summary.indexOf(RESUMED_BY);
  if (start < 0) return [];
  const nameStart = start + RESUMED_BY.length;
  // Dernier « (avant : » qui laisse au moins un caractère avant la parenthèse finale. Comme l'ancienne expression gloutonne,
  // un « (avant : » collé à « ) » (ancien vide) fait reculer sur un « (avant : » plus à gauche ; chaque caractère n'est lu
  // qu'un nombre borné de fois, donc le relevé reste linéaire.
  const close = summary.length - 1;
  let before = summary.lastIndexOf(BEFORE_MARK);
  while (before >= 0 && before + BEFORE_MARK.length >= close) before = summary.lastIndexOf(BEFORE_MARK, before - 1);
  if (before <= nameStart) return [];
  const who = summary.slice(nameStart, before);
  const previous = summary.slice(before + BEFORE_MARK.length, -1);
  return who && previous ? [who, previous] : [];
}

/** Phrases du Journal qui portent un nom : chaque groupe pris est un nom. */
const EVENT_NAME_PHRASES: readonly [action: RegExp, names: (summary: string) => readonly (string | undefined)[]][] = [
  [/^timesheets\.entries_set$/, phrase(/^Temps passés de (.+) saisis$/)],
  [/^meetings\.participant_/, phrase(/^Participant (?:ajouté|modifié|retiré) : (.+?)(?: \(adresse (?:ajoutée|modifiée|retirée)\))?$/)],
  [/^people\.profile_filled$/, phrase(/^Profil « ([^«»]+) » confié à « ([^«»]+) »$/)],
  [/^resources\.taken_over$/, resumedByNames],
  // Personne renommée ou fusionnée, profil confié : l'objet réécrit garde les deux noms (« renommée » : lignes d'avant la 0.10.3).
  [/./, phrase(/« ([^«»]+) » (?:renommée|devient) « ([^«»]+) »$/)],
];
/** Affectations d'un élément, « Nom 60 % » : le texte de chaque part. */
const PART_TEXT = /^(.+) [\d\s.,]+ %$/;

/** Valeurs du Journal qui portent le nom d'une personne, telles qu'écrites. */
export function eventPersonNames(e: Pick<HistoryEvent, 'action' | 'changes' | 'data'>): unknown[] {
  const out: unknown[] = [];
  for (const c of e.changes ?? []) {
    if (EVENT_NAME_CHANGES.some(([action, field]) => action.test(e.action) && field.test(c.field))) out.push(c.before, c.after);
    if (e.action === 'resources.assignment_set' && c.field === 'assignments') {
      for (const part of [c.before, c.after].flat()) if (typeof part === 'string') out.push(PART_TEXT.exec(part)?.[1]);
    }
  }
  for (const [action, path] of EVENT_NAME_DATA) if (action.test(e.action)) out.push(...jsonPathValues(e.data, path));
  const summary = (e.data as { summary?: unknown } | null)?.summary;
  if (typeof summary === 'string') for (const [action, names] of EVENT_NAME_PHRASES) if (action.test(e.action)) out.push(...names(summary));
  return out;
}

/**
 * Libellés génériques des outils de réunion (Teams, Zoom, Meet, Webex…), en français et en anglais, seuls ou suivis d'un
 * numéro (collé ou non : « Speaker1 », « Intervenant 1 ») ou d'une lettre seule **après un séparateur** (« Salle B »,
 * « Guest B ») : ce ne sont pas des noms. Une lettre collée fait un autre mot, qui reste un nom (« Salles », « Hoste »).
 */
export const GENERIC_SPEAKER_LABEL =
  /^(?:intervenant|intervenante|participant|participante|orateur|oratrice|locuteur|locutrice|voix|interlocuteur|interlocutrice|invité|invitée|hôte|hote|co-hôte|co-hote|organisateur|organisatrice|présentateur|présentatrice|presentateur|presentatrice|animateur|animatrice|salle|inconnu|inconnue|anonyme|utilisateur|utilisatrice|speaker|attendee|guest|host|co-host|cohost|organizer|organiser|presenter|moderator|room|unknown|anonymous|user|caller)(?:[\s_#.\-]*\p{N}+|[\s_#.\-]+\p{L})?$/iu;

/**
 * Intervenant d'une transcription qui n'est pas un nom (anon-intervenants, relance 1, R1) : moins de deux lettres
 * (« 1 », « A », « B2 ») ou libellé générique d'un outil de réunion (`GENERIC_SPEAKER_LABEL`).
 */
export const speakerLabel = (v: string): boolean => {
  const t = v.trim();
  return (t.match(/\p{L}/gu) ?? []).length < 2 || GENERIC_SPEAKER_LABEL.test(t);
};

/** Colonnes « identifiant d'un compte » : la valeur est un identifiant, pas un nom. */
export const PERSON_ID_COLUMN = /(^|_)(account|account_id|author_id|counterpart_id|profile_id|actor_id|account_key|granted_by_id)$|^published_by$/;

/**
 * Colonnes « identifiant d'un compte » propres à une table, que le motif général ne reconnaît pas. `owner_id` : le compte
 * Project OS qui a relié un compte Microsoft 365 — relevé même si ce compte a été retiré de l'annuaire.
 */
export const PERSON_ID_TABLE_COLUMNS: Readonly<Record<string, ReadonlySet<string>>> = {
  connector_m365_accounts: new Set(['owner_id']),
  connector_google_accounts: new Set(['owner_id']),
  connector_storage_accounts: new Set(['owner_id']),
  connector_agenda_connections: new Set(['owner_id']),
};

/** Colonnes « adresse ou identifiant de connexion » : une adresse devient une adresse fictive, un autre identifiant « Personne N ». */
export const ADDRESS_COLUMNS: Readonly<Record<string, ReadonlySet<string>>> = {
  connector_m365_accounts: new Set(['username']),
  connector_google_accounts: new Set(['username']),
  // L'adresse d'un dossier Nextcloud porte l'identifiant de la personne : elle est retirée (`WITHHELD_COLUMNS`).
  connector_storage_accounts: new Set(['username']),
};

/**
 * Colonnes « liste JSON d'adresses » (destinataires d'un envoi) : chaque élément est relevé tel quel, quelle que soit sa
 * forme, et remplacé à sa place — la colonne reste une liste JSON d'autant d'adresses, dans le même ordre.
 */
export const ADDRESS_LIST_COLUMNS: Readonly<Record<string, ReadonlySet<string>>> = {
  connector_m365_sends: new Set(['recipients']),
  connector_mail_sends: new Set(['recipients']),
};

/**
 * Colonnes JSON qui rangent un identifiant de connexion ou une adresse : clés lues dans l'objet (jamais un secret, qui
 * reste dans le coffre du poste). Les autres clés (hôte, port, adresse du serveur) ne sont pas des données de personne.
 */
export const JSON_IDENTIFIER_COLUMNS: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  connector_connections: { remote: ['username'] },
  connector_agenda_connections: { server: ['username'] },
  connector_mail_accounts: { imap: ['username'], smtp: ['username', 'from'] },
};

/** Colonnes « libellé d'un compte ou d'une connexion » (souvent un nom ou une adresse) : remplacé partout dans le document. */
export const LABEL_COLUMNS: Readonly<Record<string, ReadonlySet<string>>> = {
  connector_m365_accounts: new Set(['label']),
  connector_google_accounts: new Set(['label']),
  connector_storage_accounts: new Set(['label']),
  connector_mail_accounts: new Set(['label']),
  connector_channels: new Set(['label']),
  connector_connections: new Set(['label']),
  // D-586 : nom donné à l'agenda relié, et nom de l'agenda chez le service (souvent celui d'une personne).
  // L'identifiant d'un agenda Google partagé est l'adresse électronique de son titulaire.
  connector_agenda_connections: new Set(['label', 'calendar_label', 'calendar_id']),
};

/**
 * Colonnes **retirées** de l'export anonymisé (valeur rendue `null` par `row`) : ni un nom ni une adresse, mais une donnée
 * que ce fichier ne doit pas emporter.
 * - `resources_rates.amount` (BAO-5 D1) et `later` (D-1335) : montants du taux d'une personne ;
 * - `resources_known_people.name_key` (BAO-5 D1) : empreinte du nom d'une personne (retrouvable par essais sur des noms) ;
 */
export const WITHHELD_COLUMNS: Readonly<Record<string, ReadonlySet<string>>> = {
  resources_rates: new Set(['amount', 'later']),
  // D-544 : les mêmes, dans un projet partagé ; valeurs fermées et clés remises, illisibles hors de l'équipe.
  resources_project_rates: new Set(['amount', 'later', 'sealed']),
  sealed_rates: new Set(['sealed']),
  sealed_notes: new Set(['sealed']),
  sealed_keys: new Set(['wrap']),
  resources_known_people: new Set(['name_key']),
  // BAO-4, relance D-264 R-b1 (passage borné) : note facultative d'un temps, texte libre qui peut citer un nom inconnu de l'espace.
  timesheets_entries: new Set(['note']),
  // BAO-4, relance D-264 R-c1 (passage borné) : motif d'un refus de visa, texte libre lu par la personne et le viseur seulement.
  timesheets_visas: new Set(['reason']),
  // D-602 : note d'un rappel personnel, texte libre lu par la personne seulement.
  personal_reminders: new Set(['note']),
  // D-704 : l'empreinte d'une réponse courte permet de vérifier un nom que l'on suppose.
  form_receipts: new Set(['digest']),
  // Mandat D-288, r3-avant (RD-1a) : lien d'accès d'une réunion à distance ; il peut porter un code de réunion (passage de la
  // coordination). La modalité (« À distance »…) est technique et reste.
  meeting_details: new Set(['access_link']),
  // D-358 : lien pour rejoindre une réunion Teams (donne accès à la réunion) : jamais dans l'export anonymisé.
  connector_m365_sends: new Set(['join_url']),
  // D-587 : adresse d'un dossier Nextcloud, qui contient l'identifiant de la personne.
  connector_storage_accounts: new Set(['url']),
  // Mandat D-288, suites-cr (D-310 Q6) : adresse facultative d'un participant de réunion, donnée personnelle.
  meeting_participants: new Set(['email']),
  // D-1012 : mots que la personne a demandé de toujours masquer.
  provider_project_rules: new Set(['words']),
  // D-786 : de quoi joindre une personne chez un fournisseur.
  suppliers_cards: new Set(['phone', 'email', 'address', 'notes']),
};

/** Domaine des adresses fictives : `.invalid` est réservé (RFC 2606), une telle adresse n'est jamais joignable. */
export const FICTITIOUS_DOMAIN = 'anonyme.invalid';
export const fictitiousAddress = (n: number): string => `personne-${n}@${FICTITIOUS_DOMAIN}`;
export const pseudonym = (n: number): string => `Personne ${n}`;
export const numberOf = (pseudo: string): number => Number(pseudo.slice('Personne '.length));

/**
 * Couples (colonne d'identifiant, colonne de nom) d'une même ligne : le nom est un alias du compte
 * (le nom actuel du compte peut avoir changé depuis).
 */
export const ID_NAME_BINDINGS: readonly [table: string, idColumn: string, nameColumn: string][] = [
  ['meeting_participants', 'account_id', 'name'],
  ['automation_runs', 'started_account', 'started_by'],
  ['automation_due_occurrences', 'account', 'created_by'],
  ['card_comments', 'author_id', 'created_by'],
];

/** Étiquettes qui ne sont pas des personnes (auteur des éléments fournis : le logiciel lui-même). */
export const NON_PERSON_LABELS = new Set(['Project OS']);

export const norm = (v: string) => v.trim().toLocaleLowerCase('fr');

export const isIdentityId = (v: unknown): v is string => typeof v === 'string' && UUID_PATTERN.test(v);

export function tableExists(s: WorkspaceSession, name: string): boolean {
  return !!s.db.get("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", name);
}

/** Valeurs d'un champ `person` (nom libre, possiblement plusieurs). */
export function personFieldValues(v: FieldValue | undefined): string[] {
  if (typeof v === 'string') return v.trim() ? [v] : [];
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === 'string' && x.trim() !== '');
  return [];
}
