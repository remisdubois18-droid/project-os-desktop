/**
 * Anonymisation de l'export JSON (EC-61 bis, UC-03/UC-37) : option `privacy.anonymizeOthers` de
 * `backup.exportData`. Le compte exportateur (`s.actor`) garde son identité ; les **autres** comptes
 * et les noms relevés dans les positions de personnes sont remplacés par des pseudonymes stables
 * « Personne 1 », « Personne 2 »… — déterministes : le même compte (identifiant) ou le même nom reçoit
 * le même libellé dans tout le document.
 *
 * Périmètre :
 * - identités connues de l'espace : `actors` (profils des postes et comptes), `access_accounts`
 *   (comptes d'équipe) et les couples `events.actor_id`/`actor_name` (les noms historiques d'un compte
 *   — renommages — restent ainsi rattachés à son pseudonyme) ;
 * - liaisons identifiant ↔ nom propres aux modules (`meeting_participants`, `recording_share_outbox`,
 *   `ui_team_templates`, `recordings`, `recording_transcripts`) : un nom affiché à côté de
 *   l'identifiant du compte est un alias du même pseudonyme ;
 * - identifiants de compte oubliés de l'annuaire (colonnes `*_account_id`, `profile_id`…) ;
 * - noms « orphelins » : valeurs des colonnes et champs dédiés aux personnes (`*_by`, `by_name`,
 *   `meeting_participants.name`, champs `person` des objets, du projet et des propositions…) qui ne
 *   correspondent à aucun compte connu (participant extérieur, nom saisi librement) ;
 * - intervenants d'une transcription (`recording_transcripts.segments[].speaker`, balise `<v Nom>` d'un VTT importé ;
 *   `PERSON_NAME_JSON_COLUMNS`, mandat D-288, anon-intervenants) : relevés comme des noms orphelins, donc remplacés aussi
 *   dans les brouillons et les versions publiées du compte rendu ; un libellé n'est pas relevé (moins de deux lettres,
 *   nombre, date, libellé générique d'un outil de réunion : « Intervenant 1 », « Speaker 2 », « Salle », « Hôte ») ;
 * - remplacement ensuite générique : dans tout le document, chaque occurrence d'un identifiant ou
 *   d'un nom connu des autres comptes est remplacée par son pseudonyme (y compris dans les textes
 *   libres : transcriptions, citations, motifs, valeurs JSON des tables ligne à ligne).
 *
 * Jamais d'écriture dans l'espace : seules les données du document exporté sont transformées.
 *
 * Adresses, identifiants de connexion et libellés (chantier SAV-ANON-COURRIELS, réponse du propriétaire du 2026-11-19) :
 * - une adresse **enregistrée** (élément d'une liste de destinataires, adresse d'un compte, identifiant de connexion ou
 *   expéditeur rangé en JSON) est relevée telle quelle, quelle que soit sa forme, et remplacée partout par une adresse
 *   fictive `personne-N@anonyme.invalid` (domaine réservé, jamais joignable) — sans égard à la casse ; N est le numéro
 *   de « Personne N » quand l'adresse est liée à une personne connue (adresse et nom d'un même compte Microsoft 365, ou
 *   compte dont le nom est cette adresse), sinon un numéro propre, pris à la suite ;
 * - une adresse **découverte** dans un texte (résumé, texte libre, lien `mailto:`) l'est par la règle de l'anonymisation
 *   avant envoi à une IA (`maskText`, IA-ANON) — une seule règle de découverte dans le produit ;
 * - un identifiant de connexion qui n'est pas une adresse et le libellé d'un compte ou d'une connexion reçoivent un
 *   pseudonyme « Personne N », remplacé partout (question Q1 de la fiche : choix prudent en attendant) ;
 * - une seule passe de remplacement, sur le texte d'origine : une adresse l'emporte toujours sur le nom qu'elle contient.
 *
 * Relance 1 du même chantier :
 * - le nom écrit devant une adresse (« Nom <adresse> » : expéditeur d'un message proposé, ou deux à quatre mots à majuscule
 *   devant une adresse entre chevrons) est relevé et prend le numéro de cette adresse ;
 * - chaque valeur relevée est aussi cherchée sous sa forme composée (NFC) et sous sa forme rangée dans un texte JSON
 *   (« STRUCTURE\\jdupont », guillemets échappés) ;
 * - un libellé ou un identifiant fait d'un seul signe, d'un nombre, d'un mot réservé JSON ou d'un mot vide n'est remplacé
 *   que dans sa colonne (`columnOnlyWord`) : ailleurs il reste (titre et résumé d'un événement, chemin d'une adresse) ;
 * - une adresse enregistrée trouvée à l'intérieur d'une adresse plus longue désigne cette autre adresse, remplacée entière ;
 * - une adresse qui est le nom d'un compte prend toujours le numéro de ce compte, enregistrée ou non.
 * Relecture de suivi et vague D-258/D-259 (intégration D-260) :
 * - un nombre ne reste « mot gardé » que s'il a un à trois chiffres : un matricule ou un téléphone servant d'identifiant
 *   de connexion est remplacé partout ; un identifiant gardé est aussi remplacé dans les autres clés de sa colonne JSON
 *   (chemin de `remote.url`) et dans la colonne qui recopie cette valeur (`file_path`) ;
 * - un nom entre guillemets devant une adresse est relevé sans la barre oblique d'un JSON rangé en texte (`\"Nom\" <a@b>`),
 *   et un nom placé juste après un retour à la ligne échappé (`\n`) d'un JSON rangé en texte est remplacé ;
 * - chaque valeur est aussi cherchée sous sa forme décomposée (NFD) ;
 * - colonnes retirées de l'export anonymisé (`WITHHELD_COLUMNS`, appliquées par `row`) : montant d'un taux, empreinte du nom
 *   d'une personne, paramètres d'une opération du journal local restée sur ce poste ;
 * - le titre d'un élément d'un type « partie prenante » (bloc `modules.stakeholders` de la méthode) est un nom : relevé,
 *   sauf si la personne choisie dans l'élément y est déjà citée (le remplacement général s'en charge) ;
 * - le nom d'un répondant d'un sondage nominatif (`survey_responses.respondent_name`) est un nom de personne, lié au
 *   compte du répondant quand ce compte n'est pas celui de l'exportateur.
 * Relecture indépendante de l'intégration D-260 :
 * - un nombre relevé (matricule, libellé « 2026 ») n'est jamais remplacé dans un JSON rangé en texte hors d'une chaîne (le
 *   JSON se relit toujours), ni quand il fait partie d'une date, d'un montant ou du port d'une adresse (`numberAt`) ;
 * - le titre d'une partie prenante est relevé aussi dans une proposition (toute source, tout état) et dans ses événements ;
 *   un titre plus long que la personne qu'il cite est relevé entier, sous le numéro de cette personne ;
 * - l'auteur (`createdBy`) gardé par l'événement d'un lien remplacé (GANTT-LIENS) est un nom de personne ;
 * - les paramètres d'une opération du journal local **restée sur ce poste** sont retirés, opération en attente d'envoi comprise.
 * Seconde relecture indépendante (décisions de l'orchestrateur en attendant le propriétaire, le plus strict) :
 * - le titre d'une partie prenante est remplacé **partout**, quelle que soit sa forme (un mot, particule, virgule, minuscules,
 *   parenthèses, nom de groupe comme « Presse »), sous le même pseudonyme dans toutes ses positions : élément, historique,
 *   proposition, événement d'un autre genre qui le recopie (étiquette, carte du tableau, affectation), paramètres d'une
 *   opération du journal reçue par le point, texte libre. Seul un titre fait d'un mot gardé (`columnOnlyWord` : un signe, un
 *   nombre d'un à trois chiffres, un mot vide) n'est remplacé que dans les positions de titre et dans le titre recopié par
 *   un événement de l'élément ;
 * - dates protégées quand un nombre de quatre chiffres est un libellé : voir `partOfDateOrAmount` (formes exactes) ;
 * - un JSON écrit dans un texte (après un préfixe, ou une ligne par objet) est lu comme un JSON : nombre nu gardé ;
 * - port d'un hôte écrit sans « :// » (« smtp.ville.fr:1430 », « localhost:1430 ») : jamais remplacé.
 * Quatrième passage (intégration D-260, relecture indépendante) :
 * - un nom relevé est aussi remplacé juste après une élision (`ELISIONS` : « l’ », « d’ », « qu' », « jusqu’ »… — toutes casses,
 *   les deux apostrophes ; l'élision reste écrite : « d’Personne 2 »), collé derrière « _ » ou « - » (« CR_Nom.docx ») et
 *   suivi de « _ » (« Nom_CR.docx ») ; un **nombre** relevé est remplacé derrière « _ », jamais derrière « - » (date à
 *   tirets « 19-11-2026 », plage « 2025-2026 ») ;
 * - un nom écrit dans une position de personne, ou un titre de partie prenante qui est la personne choisie, dans une autre
 *   casse que le nom d'un compte, est relevé sous sa forme exacte (il sortait en clair) ;
 * - le nom du compte exportateur est protégé dans un texte : un nom relevé qui est un mot de ce nom n'y est pas remplacé
 *   (`protectedPatterns`) ;
 * - dates protégées en plus : aaaa/mm (« 2026/11 ») et aaaa–aaaa (tiret demi-cadratin), voir `partOfDateOrAmount` ;
 * - `jsonSegments` : une lecture qui n'aboutit pas compte dans la borne des 200 essais ;
 * - `deep` remplace toute chaîne, quelle que soit sa clé, valeur de structure comprise (nom d'une table ou d'une colonne,
 *   clé d'un type, état) : choix le plus strict, écrit au guide.
 * Cinquième passage (intégration D-260 ; relecture indépendante et décisions de l'orchestrateur, le plus strict) :
 * - bornes d'un nom relevé, en plus : une élision ou une apostrophe ouvrante juste après un échappement d'un JSON rangé en
 *   texte (« \nl’Association », `AFTER_ESCAPE`) ; une apostrophe ouvrante précédée d'un non-mot (« 'Nom' », « ‘Nom’ ») ; une
 *   apostrophe derrière le nom, suivie d'un non-mot ou de « s » en fin de mot (« Nom's », `APOSTROPHE_AFTER`) ; un trait
 *   d'union derrière le nom (« Nom-v2.docx », « Lemarchand-Dupuis » devient « Personne N-Dupuis ») ; l'apostrophe U+02BC vaut
 *   une apostrophe (élision comprise). Un **nombre** relevé collé à un trait d'union, devant ou derrière, reste ;
 * - un nom de **plusieurs mots** (nom, titre ou libellé relevé) est cherché sans égard à la casse et quel que soit le blanc
 *   entre ses mots (`NAME_GAP`, `foldedPlaces`) ; un nom d'un seul mot, un nombre et un identifiant gardent leur écriture
 *   exacte (« Presse » ne remplace pas « presse ») ;
 * - une autre casse que le nom d'un compte, écrite dans une position de personne ou dans un titre, reçoit **le numéro de ce
 *   compte** (`named`, `caseAliases`) — sauf une écriture rangée à part dans la liste des personnes ou les jours de travail,
 *   qui garde son propre numéro (décisions D-157 et RES-PERS, essais de ces chantiers) ;
 * - `deep` remplace aussi les **clés** d'un objet, par la règle de tout texte (`rekeyed`) ; deux clés qui tombent sur le même
 *   texte restent deux clés (suffixe « (2) », « (3) »… dans l'ordre des clés) ;
 * - un nom relevé qui commence à l'intérieur d'un autre (« Octave Lemarchand Vasseur ») est remplacé lui aussi (`overlapping`),
 *   le blanc entre les deux gardé ; le nom de l'exportateur à cheval sur un nom relevé n'est pas protégé ;
 * - nom de l'exportateur protégé dans ses autres écritures (casse et blancs, s'il a plusieurs mots), entre apostrophes, devant
 *   « ’s », après un échappement d'un JSON ; jamais collé à un trait d'union ;
 * - date aaaa_mm_jj et jj_mm_aaaa protégée (`partOfDateOrAmount`).
 * Limites du cinquième passage : un segment d'un identifiant technique égal à un nom relevé est remplacé (titre « people » :
 * `people_aliases` devient « Personne N_aliases », clé ou valeur) ; un nom d'un seul mot écrit dans une autre casse reste, sauf
 * là où cette écriture est elle-même relevée ; un nom dont les mots sont écrits dans un autre ordre, abrégés ou séparés par
 * autre chose qu'un blanc reste ; un nom placé après un échappement dans un JSON rangé dans une chaîne d'un JSON (« \\n »)
 * reste ; dans un JSON rangé en texte, deux clés qui tombent sur le même pseudonyme portent le même texte (pas de suffixe : le
 * texte n'est pas relu comme un objet) ; aaaa_mm seul (« export_2026_11.json ») n'est pas une date reconnue.
 * Sixième passage (intégration D-260, relecture indépendante : coût) :
 * - la lecture sans la casse des noms de plusieurs mots ne passe plus par une alternance sans la casse de tous les noms (son
 *   coût croissait avec le nombre de noms à chaque signe) : premiers mots cherchés sur une copie du texte en minuscules, puis
 *   les seuls noms de ce premier mot (`foldedPlaces`, `loweredForNames`). Mêmes remplacements ; si un **nom** relevé porte
 *   un signe hors des signes sûrs (`CASE_UNSAFE` : grec, cyrillique), tous gardent l'ancienne lecture, donc l'ancien coût ;
 * - un identifiant de compte écrit tout en majuscules est remplacé ; en casse mêlée, il reste (limite) ;
 * - limite écrite : un nombre ou un identifiant relevé avec des blancs (téléphone « 04 65 71 55 55 ») n'est remplacé que sous
 *   ces mêmes blancs (« 04  65 71 55 55 » reste) — les blancs libres ne valent que pour les noms de plusieurs mots.
 * Limite : « 104233,12 » dans une liste de matricules est pris pour un montant (le matricule reste).
 * Limite : un nom entre guillemets doublement échappés (JSON rangé dans une chaîne d'un JSON) est relevé de l'intérieur, donc
 * remplacé ; plus profond (trois niveaux), seule l'adresse est remplacée et le nom reste.
 * Limites : devant une adresse entre chevrons, un nom d'un seul mot ou à particule n'est relevé qu'en partie hors de
 * l'extrait d'un message ; une adresse à apostrophe citée seulement dans un texte libre garde ce qui précède l'apostrophe.
 *
 * Limites connues : une adresse d'une forme inhabituelle (sans point dans le domaine, comme `x@localhost`) n'est
 * remplacée que si elle est enregistrée ; une adresse encodée (`%40`, `&amp;`) dans un texte libre n'est reconnue que
 * pour les adresses enregistrées (forme d'URL et forme JSON) ; le nom de session d'un chemin local (`C:\Users\<nom>\…`)
 * et un nom venu d'un outil relié rangé dans un champ de texte restent tels quels ; un nom de personne qui n'est ni un compte ni relevé dans une position dédiée
 * (par exemple cité uniquement dans un texte libre sous une orthographe inconnue de l'espace) n'est
 * pas traçable et reste tel quel ; la correspondance d'un nom d'un seul mot est sensible à la casse enregistrée ; deux
 * comptes portant le même nom partagent le pseudonyme de ce nom.
 */
import { UUID_PATTERN } from '../../../core/domain/ids';
import { maskText, NO_KNOWN_DATA } from '../../../core/providers/anonymize';
import type { FieldValue, HistoryEvent, Item, Link, MethodVersionRecord, Project, Proposal } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { quoteIdent } from '../../db/sqlite';
import type { WorkspaceSession } from '../../workspace/session';

export interface ExportAnonymizer {
  /** Nombre de numéros attribués (autres comptes, noms orphelins, identifiants de connexion, libellés, adresses sans personne connue). */
  readonly persons: number;
  /** Remplace les valeurs connues dans un texte (sous-chaînes délimitées ; ce qui n'est pas remplacé reste tel qu'il est écrit). */
  text(value: string): string;
  /**
   * Applique le pseudonymage en profondeur : objets, listes, textes. Toute chaîne est traitée, quelle que soit sa clé — une
   * valeur de structure (nom d'une table ou d'une colonne, clé d'un type, état) qui porte un nom relevé est remplacée elle
   * aussi (le plus strict), y compris quand ce nom n'en est qu'un segment entre « _ », « - » ou « . » (titre « people » :
   * `people_aliases` devient « Personne N_aliases ») ; seul un contenu `base64` est laissé. Les **clés** d'un objet suivent la
   * même règle (cinquième passage) : une clé qui porte un nom relevé est remplacée ; deux clés qui tombent sur le même texte
   * restent deux clés, la seconde avec un suffixe « (2) ».
   */
  deep<T>(value: T): T;
  /**
   * Ligne d'une table ligne à ligne, avant `deep` : les colonnes retirées de l'export anonymisé (`WITHHELD_COLUMNS`) y sont
   * rendues `null`. Les autres colonnes sont inchangées (`deep` les traite ensuite).
   */
  row(table: string, row: Record<string, unknown>): Record<string, unknown>;
}

/** Forme des tables ligne à ligne telles que produites par `exportData` (écart EC-28). */
interface TableDumpLike {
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
]);

/**
 * Colonnes « nom d'une personne » propres à une table (le nom y désigne une personne — pas un rôle,
 * un modèle ou une extension). `meeting_participants` : participants, comptes ou extérieurs.
 */
export const PERSON_NAME_TABLE_COLUMNS: Readonly<Record<string, ReadonlySet<string>>> = {
  meeting_participants: new Set(['name']),
  // Compte Microsoft 365 d'une personne : son nom. Son adresse, son libellé et ses destinataires ont leurs propres listes plus bas.
  connector_m365_accounts: new Set(['display_name']),
  // CAL-c : personne sans compte des jours de travail (nom libre ; les personnes à compte n'ont pas de nom propre, vu par le compte).
  workcal_people: new Set(['name']),
  // CAL-i (Demande I3) : copie des jours portés par un prêt, une ligne par personne nommée (nom seul ; `data` ne porte que des dates).
  workcal_project_copies: new Set(['name']),
  // RES-PERS (relance 1, B1) : liste des personnes — nom d'une personne (souvent sans compte, citée dans aucun élément), ses autres écritures,
  // et qui a confirmé une fusion. `people.account_id` est déjà reconnu comme identifiant de compte (`PERSON_ID_COLUMN`).
  people: new Set(['name']),
  people_aliases: new Set(['alias', 'confirmed_by']),
  // RES-PERS2 : refus mémorisés (« deux personnes différentes ») — les deux noms de la paire (souvent cités dans aucun élément) et qui a décidé.
  people_distinct: new Set(['name_a', 'name_b', 'decided_by']),
  // SONDAGES (D1, D11) : nom saisi du répondant d'un sondage nominatif (souvent écrit nulle part ailleurs).
  survey_responses: new Set(['respondent_name']),
  // BAO-21 étape 3 (D8, CH-242, D-274) : nom du relecteur d'un circuit de visa, souvent une personne sans compte (« Maître Durand »).
  // Relevé ici, il est aussi remplacé par le passage général dans les données et le résumé des événements `document_review`.
  doc_review_reviewers: new Set(['reviewer_name']),
  // Mandat D-288, r1-sources (CH-345) : nom saisi de la personne qui a autorisé la collecte d'une transcription importée.
  recordings: new Set(['authorized_by']),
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
  meeting_minutes_drafts: { speakers: ['[].speaker'] },
  meeting_minutes: { speakers: ['[].speaker'] },
  projects: { role_assignments: ['*.person', '*.absences[].holder.person', '*.absences[].delegates[].person'] },
  doc_review_reviewers: { given_as: ['delegations[].holder'] },
};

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
 * Libellés génériques des outils de réunion (Teams, Zoom, Meet, Webex…), en français et en anglais, seuls ou suivis d'un
 * numéro (collé ou non : « Speaker1 », « Intervenant 1 ») ou d'une lettre seule **après un séparateur** (« Salle B »,
 * « Guest B ») : ce ne sont pas des noms. Une lettre collée fait un autre mot, qui reste un nom (« Salles », « Hoste »).
 */
const GENERIC_SPEAKER_LABEL =
  /^(?:intervenant|intervenante|participant|participante|orateur|oratrice|locuteur|locutrice|interlocuteur|interlocutrice|invité|invitée|hôte|hote|co-hôte|co-hote|organisateur|organisatrice|présentateur|présentatrice|presentateur|presentatrice|animateur|animatrice|salle|inconnu|inconnue|anonyme|utilisateur|utilisatrice|speaker|attendee|guest|host|co-host|cohost|organizer|organiser|presenter|moderator|room|unknown|anonymous|user|caller)(?:[\s_#.\-]*\p{N}+|[\s_#.\-]+\p{L})?$/iu;

/**
 * Intervenant d'une transcription qui n'est pas un nom (anon-intervenants, relance 1, R1) : moins de deux lettres
 * (« 1 », « A », « B2 ») ou libellé générique d'un outil de réunion (`GENERIC_SPEAKER_LABEL`).
 */
const speakerLabel = (v: string): boolean => {
  const t = v.trim();
  return (t.match(/\p{L}/gu) ?? []).length < 2 || GENERIC_SPEAKER_LABEL.test(t);
};

/** Colonnes « identifiant d'un compte » : la valeur est un identifiant, pas un nom. */
export const PERSON_ID_COLUMN = /(^|_)(account_id|profile_id|actor_id|account_key|granted_by_id)$|^published_by$/;

/**
 * Colonnes « identifiant d'un compte » propres à une table, que le motif général ne reconnaît pas. `owner_id` : le compte
 * Project OS qui a relié un compte Microsoft 365 — relevé même si ce compte a été retiré de l'annuaire.
 */
export const PERSON_ID_TABLE_COLUMNS: Readonly<Record<string, ReadonlySet<string>>> = {
  connector_m365_accounts: new Set(['owner_id']),
};

/** Colonnes « adresse ou identifiant de connexion » : une adresse devient une adresse fictive, un autre identifiant « Personne N ». */
export const ADDRESS_COLUMNS: Readonly<Record<string, ReadonlySet<string>>> = {
  connector_m365_accounts: new Set(['username']),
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
  connector_mail_accounts: { imap: ['username'], smtp: ['username', 'from'] },
};

/** Colonnes « libellé d'un compte ou d'une connexion » (souvent un nom ou une adresse) : remplacé partout dans le document. */
export const LABEL_COLUMNS: Readonly<Record<string, ReadonlySet<string>>> = {
  connector_m365_accounts: new Set(['label']),
  connector_mail_accounts: new Set(['label']),
  connector_connections: new Set(['label']),
};

/**
 * Colonnes **retirées** de l'export anonymisé (valeur rendue `null` par `row`) : ni un nom ni une adresse, mais une donnée
 * que ce fichier ne doit pas emporter.
 * - `resources_rates.amount` (BAO-5 D1) : montant du taux d'une personne ;
 * - `resources_known_people.name_key` (BAO-5 D1) : empreinte du nom d'une personne (retrouvable par essais sur des noms) ;
 * - `sync_ops.params` (BAO-4 D12, BAO-5 D8) : paramètres d'une opération du journal local du poste **restée sur ce poste**
 *   (`WITHHELD_SYNC_STATES`) — ils gardent ce que le reste de l'espace ne garde pas (montant d'un taux, temps d'une personne
 *   jour par jour, nom d'une personne retirée depuis). Les opérations reçues par le point gardent leurs paramètres (noms remplacés).
 */
export const WITHHELD_COLUMNS: Readonly<Record<string, ReadonlySet<string>>> = {
  resources_rates: new Set(['amount']),
  resources_known_people: new Set(['name_key']),
  sync_ops: new Set(['params']),
  // BAO-4, relance D-264 R-b1 (passage borné) : note facultative d'un temps, texte libre qui peut citer un nom inconnu de l'espace.
  timesheets_entries: new Set(['note']),
  // BAO-4, relance D-264 R-c1 (passage borné) : motif d'un refus de visa, texte libre lu par la personne et le viseur seulement.
  timesheets_visas: new Set(['reason']),
  // Mandat D-288, r3-avant (RD-1a) : lien d'accès d'une réunion à distance ; il peut porter un code de réunion (passage de la
  // coordination). La modalité (« À distance »…) est technique et reste.
  meeting_details: new Set(['access_link']),
  // Mandat D-288, suites-cr (D-310 Q6) : adresse facultative d'un participant de réunion, donnée personnelle.
  meeting_participants: new Set(['email']),
};
/**
 * États d'une opération du journal local restée sur ce poste (`src/core/sync/journal.ts`) : propre au poste (`local`),
 * interrompue, encore ouverte, ou en attente d'envoi (`pending` : pas encore reçue par le point).
 */
export const WITHHELD_SYNC_STATES: ReadonlySet<string> = new Set(['local', 'interrupted', 'open', 'pending']);

/** Domaine des adresses fictives : `.invalid` est réservé (RFC 2606), une telle adresse n'est jamais joignable. */
export const FICTITIOUS_DOMAIN = 'anonyme.invalid';
const fictitiousAddress = (n: number): string => `personne-${n}@${FICTITIOUS_DOMAIN}`;
const pseudonym = (n: number): string => `Personne ${n}`;
const numberOf = (pseudo: string): number => Number(pseudo.slice('Personne '.length));

/** Une valeur entière a la forme d'une adresse (un seul mot avec « @ ») : elle devient une adresse fictive, pas « Personne N ». */
const addressShaped = (v: string): boolean => /^\S+@\S+$/.test(v.trim());
/** Clé d'une adresse dans la table de correspondance : forme composée, sans la casse. */
const addressKey = (v: string): string => v.trim().normalize('NFC').toLowerCase();
const escapeRegExp = (v: string): string => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Mot qu'on ne remplace jamais partout quand il sert de libellé ou d'identifiant de connexion : un seul signe, un nombre
 * d'un à trois chiffres (au-delà, c'est un matricule ou un téléphone : remplacé partout),
 * un mot réservé JSON (« true », « null ») ou un mot vide de la langue (« de », « le »). Le remplacer dans tout le document
 * casserait les JSON rangés en texte et les phrases ; il n'est remplacé que dans sa colonne.
 */
const JSON_RESERVED = new Set(['true', 'false', 'null']);
const EMPTY_WORDS = new Set(
  'a à au aux avec ce ces cet cette d dans de des du elle elles en est et il ils je l la le les ma mes mon ne nous on ou où par pas pour que qui sa sans se ses si son sont sous sur tu un une vous y and in of or the to'.split(' '),
);
export const columnOnlyWord = (v: string): boolean => {
  const w = v.trim().toLocaleLowerCase('fr');
  const shortNumber = /^[\p{N}\s.,+\-]+$/u.test(w) && (w.match(/\p{N}/gu)?.length ?? 0) <= 3;
  return [...w].length <= 1 || shortNumber || JSON_RESERVED.has(w) || EMPTY_WORDS.has(w);
};

/** Valeur faite de chiffres (et de signes de nombre) : matricule, téléphone, année servant de libellé. */
const NUMERIC = /^[\p{N}\s.,+\-]*\p{N}[\p{N}\s.,+\-]*$/u;
/** Borne de début de mot : ni lettre, ni chiffre, ni « _ », apostrophe ou trait d'union juste avant. */
const WORD_BEFORE = String.raw`(?<![\p{L}\p{N}_'’\-])`;
/** Borne de fin de mot. */
const WORD_AFTER = String.raw`(?![\p{L}\p{M}\p{N}_'’\-])`;
/**
 * Apostrophe derrière un nom (« ' », « ’ », « ʼ » U+02BC) : elle ne ferme le nom que suivie d'un non-mot (« 'Nom' », « d’Nom’ »)
 * ou de « s » en fin de mot (« Nom's », « Nom’s ») ; suivie d'un autre mot (« Nom’il »), le nom reste.
 */
const APOSTROPHE_AFTER = String.raw`(?!['’ʼ](?![sS](?![\p{L}\p{M}\p{N}_]))[\p{L}\p{M}\p{N}_])`;
/**
 * Fin d'un nom relevé dans un texte : ni lettre ni chiffre juste après (U+02BC, qui est une lettre, compte pour une
 * apostrophe). Suivi de « _ » (« Nom_CR.docx ») ou d'un trait d'union (« Nom-v2.docx », « Nom-Dupuis » : cinquième passage),
 * le nom est remplacé ; suivi d'une apostrophe, selon `APOSTROPHE_AFTER`.
 */
const NAME_AFTER = String.raw`(?!(?!ʼ)[\p{L}\p{M}\p{N}])${APOSTROPHE_AFTER}`;
/** Fin du nom de l'exportateur à protéger : comme un nom relevé, sauf devant « - » (« Noémie Durand-Petit » est un autre nom). */
const PROTECTED_AFTER = String.raw`(?!(?!ʼ)[\p{L}\p{M}\p{N}\-])${APOSTROPHE_AFTER}`;
/**
 * Élisions admises juste devant un nom relevé (« l’Association », « d’Octave », « qu'Octave », « jusqu’Octave ») : le mot élidé
 * entier, toutes casses, suivi de « ' », de « ’ » ou de « ʼ » (U+02BC). Une autre apostrophe (« prud’… », « O’… ») n'ouvre pas
 * le mot.
 */
const ELISIONS: readonly string[] = ['l', 'd', 'j', 'm', 'n', 's', 't', 'c', 'qu', 'jusqu', 'lorsqu', 'puisqu', 'quoiqu', 'presqu', 'quelqu'];
/** Le motif général est sensible à la casse des noms : l'élision est écrite dans les deux casses, lettre par lettre. */
const anyCase = (word: string): string => [...word].map((c) => `[${c}${c.toUpperCase()}]`).join('');
const ELISION = `(?:${ELISIONS.map(anyCase).join('|')})['’ʼ]`;
const AFTER_ELISION = `(?<=${WORD_BEFORE}${ELISION})`;
/**
 * Apostrophe ouvrante (« 'Nom' », « ‘Nom’ ») : une apostrophe (« ' », « ’ », « ‘ », « ʼ ») elle-même précédée d'un non-mot
 * (ni lettre, ni chiffre, ni « _ ») ou placée au début du texte.
 */
const OPENING_QUOTE = String.raw`['’‘ʼ]`;
const AFTER_OPENING_QUOTE = String.raw`(?<=(?<![\p{L}\p{N}_])${OPENING_QUOTE})`;
/** Début d'un nom relevé dans un texte : borne de mot, élision, apostrophe ouvrante, ou nom collé derrière « _ » ou « - » (« CR_Nom.docx »). */
const NAME_BEFORE = `(?:${WORD_BEFORE}|${AFTER_ELISION}|${AFTER_OPENING_QUOTE}|(?<=[_\\-]))`;
/** Début du nom de l'exportateur à protéger : comme un nom relevé, sauf derrière « - » (« Anne-Noémie » est un autre prénom). */
const PROTECTED_BEFORE = `(?:${WORD_BEFORE}|${AFTER_ELISION}|${AFTER_OPENING_QUOTE}|(?<=_))`;
/**
 * Début d'un nom placé juste après un échappement d'un JSON rangé en texte (« \nJean Dupont ») : la lettre de l'échappement
 * n'est pas une lettre du mot. Entre l'échappement et le nom, une élision ou une apostrophe ouvrante sont admises
 * (« \nl’Association », « \n'Nom' » : cinquième passage). Motif appliqué aux seuls textes qui sont un JSON.
 */
const AFTER_ESCAPE = String.raw`(?<=(?<!\\)(?:\\\\)*\\[nrtbf](?:${ELISION}|${OPENING_QUOTE})?)`;
/**
 * Nom de plusieurs mots (cinquième passage) : cherché sans égard à la casse, et quel que soit le blanc entre ses mots — espace,
 * espace insécable (U+00A0, U+202F), tabulation, retour à la ligne réel, ou échappé (« \n », « \r », « \t » : écriture d'un
 * JSON rangé en texte), un à quarante de suite (borne de coût). Un nombre, un identifiant technique et un nom d'un seul mot
 * gardent leur écriture exacte.
 */
const NAME_GAP = String.raw`(?:[ \t\r\n\u00A0\u202F]|\\[nrt]){1,40}`;
const GAP_RUN = /(?:\s|\\[nrt])+/gu;
const multiWord = (v: string): boolean => /\S\s+\S/u.test(v) && !NUMERIC.test(v) && !UUID_PATTERN.test(v.trim());
/** Motif d'un nom de plusieurs mots : ses mots, séparés par `NAME_GAP`. */
const gapped = (v: string): string => v.trim().split(/\s+/u).map(escapeRegExp).join(NAME_GAP);
/** Clé d'un nom de plusieurs mots : forme composée, un seul espace entre les mots, sans la casse. */
const foldKey = (v: string): string => v.trim().replace(GAP_RUN, ' ').normalize('NFC').toLowerCase();
/**
 * Signe **hors des signes sûrs** de la lecture rapide sans la casse (sixième passage). Pour un signe sûr, la mise en
 * minuscules (`toLowerCase`) garde la longueur, la nature du signe (lettre, accent, chiffre) et vaut exactement la casse d'un
 * motif sans la casse (drapeaux `iu`). Signes sûrs : latin de base, Latin-1 et latin étendu A (U+0000 à U+017E, sauf U+00B5
 * et U+0130), et les signes sans casse — autres écritures (`Lo`), lettres modificatives (`Lm`), accents combinants (sauf
 * U+0345), chiffres, ponctuation, espaces, symboles et pictogrammes (sauf les lettres cerclées), commandes.
 * Un **nom** qui porte un autre signe (grec, cyrillique, latin étendu B) renvoie tous les noms à la lecture d'avant. Vérifié signe par signe
 * par `sav-anon-relecture5.test.ts`.
 */
export const CASE_UNSAFE = /[\u0345\u24B6-\u24E9]|[^\u0000-\u00B4\u00B6-\u012F\u0131-\u017E\p{Lo}\p{Lm}\p{M}\p{Nd}\p{No}\p{P}\p{Z}\p{S}\p{Cc}\p{Cf}]/u;
/**
 * Copie d'un texte en minuscules pour y chercher des noms faits de signes sûrs, écrits en minuscules : même longueur, mêmes
 * places qu'un motif sans la casse sur le texte d'origine. Un signe hors des signes sûrs ne peut valoir un signe sûr que
 * dans quatre cas, ramenés à ce signe : s long U+017F (« s »), signe kelvin U+212A (« k »), signe ångström U+212B (« å »),
 * eszett majuscule U+1E9E (« ß ») — les trois derniers par `toLowerCase`. U+0130, dont les minuscules prennent deux signes,
 * est remplacé par une lettre hors des signes sûrs (il ne vaut que lui-même). Rend `null` si la longueur change malgré tout.
 */
export const loweredForNames = (value: string): string | null => {
  const lowered = CASE_UNSAFE.test(value) ? value.replace(/\u0130/g, '\u03A9').toLowerCase().replace(/\u017F/g, 's') : value.toLowerCase();
  return lowered.length === value.length ? lowered : null;
};
/**
 * Un seul nom entre bornes de mot ; `open` : les bornes du motif général (pour un nom cité dans un titre), et la règle des
 * noms de plusieurs mots (toutes casses, tous blancs).
 */
const wordIn = (word: string, open = false): RegExp =>
  open && multiWord(word) ? new RegExp(`${NAME_BEFORE}${gapped(word)}${NAME_AFTER}`, 'giu') : new RegExp(`${open ? NAME_BEFORE : WORD_BEFORE}${escapeRegExp(word)}${open ? NAME_AFTER : WORD_AFTER}`, 'gu');
/**
 * Le nombre placé là est le port d'une adresse : après « ://hôte: » (« https://hôte:443/… »), ou après un hôte écrit sans
 * « :// » — « localhost », un nom à point (« smtp.ville.fr:1430 ») ou une adresse IPv4 —, s'il vaut au plus 65535 et n'est
 * pas suivi de « @ » (ce serait un mot de passe ou un identifiant devant un hôte). Jamais remplacé.
 */
const BARE_HOST_BEFORE = /(?<![\p{L}\p{N}._\-@])(?:localhost|[\p{L}\p{N}\-]+(?:\.[\p{L}\p{N}\-]+)+):$/iu;
const portAt = (value: string, start: number, end: number): boolean => {
  if (value[end] === '@') return false;
  const before = value.slice(Math.max(0, start - 300), start);
  if (/:\/\/[^\s/?#@]*:$/.test(before)) return true;
  return /^\d{1,5}$/.test(value.slice(start, end)) && Number(value.slice(start, end)) <= 65535 && BARE_HOST_BEFORE.test(before);
};
/** Espaces d'une date ou d'un montant : espace, espace insécable, espace fine insécable. */
const SP = '[ \\u00A0\\u202F]';
/**
 * Mois devant l'année, en toutes lettres ou abrégé, avec ou sans point (« novembre », « nov. », « sept », « févr. », « déc »),
 * sans la casse, suivi d'une à trois espaces.
 */
const MONTH_BEFORE = new RegExp(
  String.raw`(?<![\p{L}\p{N}])(?:janvier|janv\.?|jan\.?|f[ée]vrier|f[ée]vr\.?|f[ée]v\.?|mars|avril|avr\.?|mai|juin|juillet|juil\.?|ao[ûu]t|septembre|sept\.?|octobre|oct\.?|novembre|nov\.?|d[ée]cembre|d[ée]c\.?)${SP}{1,3}$`,
  'iu',
);
/** Trimestre devant l'année : « T1 » à « T4 », suivi d'une à trois espaces. */
const QUARTER_BEFORE = new RegExp(String.raw`(?<![\p{L}\p{N}])T[1-4]${SP}{1,3}$`, 'u');
/** Unité d'un montant derrière le nombre (au plus une espace) : €, k€, M€, EUR, euro ou euros, $, £, CHF, USD, GBP, HT, TTC, %. */
const AMOUNT_AFTER = new RegExp(String.raw`^${SP}?(?:[kM]?€|k?(?:eur|EUR)(?![\p{L}\p{N}])|(?:[eE]uros?|EUROS?)(?![\p{L}\p{N}])|\$|£|%|(?:CHF|USD|GBP|HT|TTC)(?![\p{L}\p{N}]))`, 'u');
/** Monnaie devant le nombre (au plus une espace) : €, $, £, CHF, USD, GBP, EUR. */
const AMOUNT_BEFORE = new RegExp(String.raw`(?:[€$£]|(?<![\p{L}\p{N}])(?:CHF|USD|GBP|EUR))${SP}?$`, 'u');
/**
 * Dans un texte libre, le nombre placé là fait partie d'une date, d'un montant ou d'une adresse (port) : il n'est pas
 * l'identifiant relevé, et reste. Formes protégées, exactement :
 * - date, pour un nombre de **quatre chiffres** : jj/mm/aaaa et aaaa/mm/jj (aussi avec des points) ; mois en toutes lettres
 *   ou abrégé, avec ou sans point, devant l'année (« 19 novembre 2026 », « 19 nov. 2026 », « Sept. 2026 ») ; mm/aaaa
 *   (« 11/2026 », mois de 1 à 12) ; aaaa/aaaa (« 2025/2026 », années 19xx ou 20xx) ; trimestre « T1 » à « T4 » devant l'année
 *   (« T4 2026 ») ; une à trois espaces (insécables comprises) entre le mois ou le trimestre et l'année. mm/aaaa et aaaa/aaaa
 *   ne sont pas reconnus dans un chemin (précédés ou suivis d'une barre oblique : « /dav/11/2026/ ») ; aaaa/mm (« 2026/11 »,
 *   année 19xx ou 20xx, mois de 1 à 12) et aaaa–aaaa avec un tiret demi-cadratin sans espace (« 2026–2027 », deux années
 *   19xx ou 20xx), hors d'un chemin eux aussi ; aaaa_mm_jj et jj_mm_aaaa (« export_2026_11_19.json », année 19xx ou 20xx, mois
 *   de 1 à 12, jour de 1 à 31) — aaaa_mm seul (« export_2026_11.json ») n'est pas une date reconnue ;
 * - montant : partie décimale d'un ou deux chiffres (« 104233,12 ») ; unité derrière (`AMOUNT_AFTER`) ou monnaie devant
 *   (`AMOUNT_BEFORE`). Trois décimales ne sont pas un montant reconnu (ce peut être une liste : dans le doute, remplacé).
 *   Limite : dans une liste de matricules, « 104233,12 » est pris pour un montant (le matricule reste) ;
 * - port (`portAt`).
 */
function partOfDateOrAmount(value: string, start: number, end: number): boolean {
  const before = value.slice(Math.max(0, start - 24), start);
  const after = value.slice(end, end + 12);
  if (/^\d{4}$/.test(value.slice(start, end))) {
    if (/(?<!\d)\d{1,2}[/.]\d{1,2}[/.]$/.test(before) || /^[/.]\d{1,2}[/.]\d{1,2}(?!\d)/.test(after) || MONTH_BEFORE.test(before) || QUARTER_BEFORE.test(before)) return true;
    // mm/aaaa et aaaa/aaaa, hors d'un chemin.
    if (!/^[/\d]/.test(after) && /(?<![\p{L}\p{N}/.\\_\-])(?:0?[1-9]|1[0-2]|(?:19|20)\d{2})\/$/u.test(before)) return true;
    if (!/[\p{L}\p{N}/.\\_\-]$/u.test(before) && /^(?:19|20)\d{2}$/.test(value.slice(start, end)) && /^\/(?:19|20)\d{2}(?![\d/\p{L}_\-])/u.test(after)) return true;
    if (/^(?:19|20)\d{2}$/.test(value.slice(start, end))) {
      // aaaa_mm_jj et jj_mm_aaaa (nom de fichier « export_2026_11_19.json ») : mois de 1 à 12, jour de 1 à 31.
      if (/^_(?:0?[1-9]|1[0-2])_(?:0?[1-9]|[12]\d|3[01])(?!\d)/.test(after) || /(?<!\d)(?:0?[1-9]|[12]\d|3[01])_(?:0?[1-9]|1[0-2])_$/.test(before)) return true;
      // aaaa/mm, et aaaa–aaaa (tiret demi-cadratin) pour l'une ou l'autre année, hors d'un chemin.
      if (!/[\p{L}\p{N}/.\\_\-–]$/u.test(before) && /^(?:\/(?:0?[1-9]|1[0-2])|–(?:19|20)\d{2})(?![\d/\p{L}_\-–])/u.test(after)) return true;
      if (!/^[/\d\p{L}_\-–]/u.test(after) && /(?<![\p{L}\p{N}/.\\_\-–])(?:19|20)\d{2}–$/u.test(before)) return true;
    }
  }
  if (/^[.,]\d{1,2}(?!\d)/.test(after)) return true;
  if (AMOUNT_AFTER.test(after) || AMOUNT_BEFORE.test(before)) return true;
  return portAt(value, start, end);
}
/** Chaînes d'un JSON rangé en texte : place du guillemet ouvrant et du guillemet fermant de chacune. */
function jsonStrings(value: string): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < value.length; i++) {
    if (value[i] !== '"') continue;
    let j = i + 1;
    while (j < value.length && value[j] !== '"') j += value[j] === '\\' ? 2 : 1;
    out.push([i, j]);
    i = j;
  }
  return out;
}
/**
 * Objets JSON écrits dans un texte qui n'est pas lui-même un JSON (« Réponse : {"size":104233} », une ligne par objet) :
 * place de chacun (début, fin exclue). Seul un objet, ou une liste qui commence par un objet, est reconnu — une liste de
 * nombres entre crochets dans une phrase reste du texte libre. Au plus 200 essais de lecture par texte, lectures qui
 * n'aboutissent pas comprises (accolade ouverte jamais refermée) : au-delà, la suite est du texte libre.
 */
function jsonSegments(value: string): [number, number][] {
  const out: [number, number][] = [];
  let tries = 0;
  for (let i = 0; i < value.length && tries < 200; i++) {
    if (value[i] !== '{' && !(value[i] === '[' && /^\[\s*\{/.test(value.slice(i, i + 40)))) continue;
    let depth = 0;
    let j = i;
    for (; j < value.length; j++) {
      const c = value[j];
      if (c === '"') {
        j++;
        while (j < value.length && value[j] !== '"') j += value[j] === '\\' ? 2 : 1;
      } else if (c === '{' || c === '[') depth++;
      else if ((c === '}' || c === ']') && --depth === 0) break;
    }
    tries++;
    if (j >= value.length) continue;
    if (parseStored(value.slice(i, j + 1)) === undefined) continue;
    out.push([i, j + 1]);
    i = j;
  }
  return out;
}

/** Extrait d'une proposition venue d'un message (`connectors/mail-service.ts`) : « Message de <expéditeur>[ du <date>], objet « … ». */
const SENDER_EXCERPT = /^Message de (.+?)(?: du \d{4}-\d{2}-\d{2})?, objet «/s;
/** Expéditeur « Nom <adresse> » entier. */
const NAMED_ADDRESS = /^(.*?)\s*<([^<>\s]+@[^<>\s]+)>$/s;
/**
 * Forme « Nom <adresse> » dans un texte : un nom entre guillemets, ou deux à quatre mots à majuscule initiale, juste
 * devant une adresse entre chevrons. Dans un JSON rangé en texte le guillemet est écrit `\"` : la barre oblique n'entre
 * jamais dans le nom (sinon le remplacement emporterait l'échappement et le JSON ne se relirait plus).
 */
const NAME_WORD = String.raw`\p{Lu}[\p{L}\p{M}'’.\-]*`;
const NAME_BEFORE_ADDRESS = new RegExp(String.raw`(?:\\?"([^"<>\n\\]{1,80})\\?"|(?<![\p{L}\p{N}_'’\-])(${NAME_WORD}(?:[ \u00A0]${NAME_WORD}){1,3}))[ \u00A0]?<([^<>\s"]+@[^<>\s"]+)>`, 'gu');
/** Signes d'une adresse autour d'une adresse enregistrée (jamais l'apostrophe : « d'alice@… » est une élision). */
const LOCAL_CHAR = /[\p{L}\p{N}._+&\-]/u;
const HOST_CHAR = /[\p{L}\p{N}\-]/u;

/** Lecture tolérante d'un JSON rangé en texte (une valeur illisible ne fait jamais échouer l'export). */
function parseStored(v: unknown): unknown {
  if (typeof v !== 'string') return undefined;
  try {
    return JSON.parse(v);
  } catch {
    return undefined;
  }
}

/** Tous les textes d'une valeur (objets, listes), sauf un contenu binaire en base64. */
function eachText(value: unknown, visit: (text: string) => void, key?: string): void {
  if (typeof value === 'string') {
    if (key !== 'base64') visit(value);
  } else if (Array.isArray(value)) {
    for (const v of value) eachText(v, visit);
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) eachText(v, visit, k);
  }
}

interface Span {
  start: number;
  end: number;
  /** Texte remplaçant (nom) ; une adresse porte sa clé, et reçoit son adresse fictive une fois la portée retenue. */
  to?: string;
  key?: string;
  /** Portée du nom de l'exportateur, rendue telle quelle. */
  kept?: boolean;
}

/**
 * Couples (colonne d'identifiant, colonne de nom) d'une même ligne : le nom est un alias du compte
 * (le nom actuel du compte peut avoir changé depuis).
 */
const ID_NAME_BINDINGS: readonly [table: string, idColumn: string, nameColumn: string][] = [
  ['meeting_participants', 'account_id', 'name'],
  ['recording_share_outbox', 'account_id', 'account_name'],
  ['ui_team_templates', 'published_by', 'published_by_name'],
  ['recordings', 'created_by_account_id', 'created_by'],
  ['recording_transcripts', 'created_by_account_id', 'created_by'],
];

/** Étiquettes qui ne sont pas des personnes (auteur des éléments fournis : le logiciel lui-même). */
const NON_PERSON_LABELS = new Set(['Project OS']);

const norm = (v: string) => v.trim().toLocaleLowerCase('fr');

const isIdentityId = (v: unknown): v is string => typeof v === 'string' && UUID_PATTERN.test(v);

function tableExists(s: WorkspaceSession, name: string): boolean {
  return !!s.db.get("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", name);
}

/** Valeurs d'un champ `person` (nom libre, possiblement plusieurs). */
function personFieldValues(v: FieldValue | undefined): string[] {
  if (typeof v === 'string') return v.trim() ? [v] : [];
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === 'string' && x.trim() !== '');
  return [];
}

/**
 * Construit le pseudonymeur pour l'export de la session `s`, à partir des sections déjà lues
 * (méthodes pour repérer les champs `person`, projets, objets, liens, propositions, événements et
 * tables ligne à ligne).
 */
export function buildExportAnonymizer(
  s: WorkspaceSession,
  data: {
    methods: MethodVersionRecord[];
    projects: Project[];
    items: Item[];
    links: Link[];
    proposals: Proposal[];
    events: HistoryEvent[];
    tables: TableDumpLike[];
  },
): ExportAnonymizer {
  // 1. Identités connues : annuaire des acteurs, comptes d'équipe, auteurs de l'historique (alias compris).
  const identities = new Map<string, Set<string>>(); // identifiant → noms connus
  const addIdentity = (id: unknown, name?: unknown): void => {
    if (!isIdentityId(id)) return;
    if (!identities.has(id)) identities.set(id, new Set());
    if (typeof name === 'string' && name.trim()) identities.get(id)!.add(name);
  };
  for (const r of s.db.all<{ id: string; name: string }>('SELECT id, name FROM actors')) addIdentity(r.id, r.name);
  if (tableExists(s, 'access_accounts')) {
    for (const r of s.db.all<{ id: string; name: string }>('SELECT id, name FROM access_accounts')) addIdentity(r.id, r.name);
  }
  for (const r of s.db.all<{ actor_id: string | null; actor_name: string | null }>(
    'SELECT DISTINCT actor_id, actor_name FROM events WHERE actor_id IS NOT NULL',
  )) {
    addIdentity(r.actor_id, r.actor_name);
  }
  // Liaisons identifiant ↔ nom propres aux modules (alias du même compte).
  for (const [table, idColumn, nameColumn] of ID_NAME_BINDINGS) {
    if (!tableExists(s, table)) continue;
    for (const r of s.db.all<Record<string, unknown>>(`SELECT ${quoteIdent(idColumn)} AS i, ${quoteIdent(nameColumn)} AS n FROM ${quoteIdent(table)} WHERE ${quoteIdent(idColumn)} IS NOT NULL`)) {
      addIdentity(r.i, r.n);
    }
  }
  // Sondage nominatif (SONDAGES D1) : le nom saisi du répondant est un alias de son compte — jamais quand ce compte est celui
  // de l'exportateur (identifiant ou nom) : l'identité serait protégée et un nom saisi pour une autre personne resterait en
  // clair. Dans ce cas le nom est relevé seul, comme un nom sans compte.
  {
    const exporter = s.actor.name.trim().toLocaleLowerCase('fr');
    for (const row of data.tables.find((t) => t.name === 'survey_responses')?.rows ?? []) {
      const id = row.respondent_account_id;
      if (!isIdentityId(id) || id === s.actor.id) continue;
      if ([...(identities.get(id) ?? [])].some((n) => n.trim().toLocaleLowerCase('fr') === exporter)) continue;
      if (typeof row.respondent_name === 'string' && row.respondent_name.trim().toLocaleLowerCase('fr') === exporter) continue;
      addIdentity(id, row.respondent_name);
    }
  }
  // Identifiants de compte sans ligne d'annuaire (compte retiré, copie partielle…) : colonnes d'id des tables.
  for (const t of data.tables) {
    for (const c of t.columns.filter((x) => PERSON_ID_COLUMN.test(x) || PERSON_ID_TABLE_COLUMNS[t.name]?.has(x))) {
      for (const row of t.rows) addIdentity(row[c]);
    }
  }

  // Compte exportateur : protégé — son identifiant, et toute identité portant son nom (son profil de
  // poste peut être un identifiant distinct de son compte d'équipe).
  const exporterName = norm(s.actor.name);

  // Adresses enregistrées, identifiants de connexion et libellés (SAV-ANON-COURRIELS). Une adresse est relevée telle quelle,
  // quelle que soit sa forme ; `link` désigne la valeur (nom ou identifiant) dont elle prend le numéro.
  const rowsOf = (table: string): Record<string, unknown>[] => data.tables.find((t) => t.name === table)?.rows ?? [];
  const addressLinks = new Map<string, string | null>(); // clé d'adresse → valeur liée (ou aucune)
  const lateNames = new Map<string, string | null>(); // identifiant de connexion ou libellé → valeur liée (ou aucune)
  const urlNames = new Set<string>(); // identifiants de connexion : aussi cherchés sous leur forme d'URL
  const registerAddress = (v: unknown, link: string | null = null): void => {
    if (typeof v !== 'string' || v.trim() === '') return;
    const k = addressKey(v);
    if (!addressLinks.get(k)) addressLinks.set(k, link);
  };
  const registerName = (v: unknown, link: string | null = null): void => {
    if (typeof v !== 'string' || v.trim() === '') return;
    if (addressShaped(v)) return registerAddress(v, link);
    const name = v.trim();
    if (NON_PERSON_LABELS.has(name) || isIdentityId(name) || norm(name) === exporterName) return;
    if (!lateNames.get(name)) lateNames.set(name, link);
  };
  // Lignes dont un libellé ou un identifiant est un mot à ne pas remplacer partout (`columnOnlyWord`) : identifiant de la
  // ligne → table ; ces valeurs sont remplacées dans leur colonne seulement (`deep`).
  const columnOnlyRows = new Map<string, string>();
  const registerColumn = (table: string, row: Record<string, unknown>, v: unknown, link: string | null = null): void => {
    registerName(v, link);
    if (typeof v === 'string' && v.trim() !== '' && !addressShaped(v) && columnOnlyWord(v) && typeof row.id === 'string') columnOnlyRows.set(row.id, table);
  };
  // Compte Microsoft 365 : la ligne du compte (son identifiant, repris par ses envois), son nom et son adresse sont une seule
  // personne, sous un seul numéro. Si le nom est celui de l'exportateur, il n'est pas lié : sinon l'identité serait protégée
  // et l'adresse resterait en clair — l'identifiant et l'adresse prennent alors un numéro à eux et restent remplacés.
  for (const row of rowsOf('connector_m365_accounts')) {
    const name = typeof row.display_name === 'string' && row.display_name.trim() !== '' && norm(row.display_name) !== exporterName ? row.display_name : null;
    addIdentity(row.id, name);
    for (const c of ADDRESS_COLUMNS.connector_m365_accounts ?? []) registerColumn('connector_m365_accounts', row, row[c], name ?? (isIdentityId(row.id) ? row.id : null));
  }
  for (const [table, columns] of Object.entries(ADDRESS_COLUMNS)) {
    for (const row of rowsOf(table)) for (const c of columns) registerColumn(table, row, row[c]);
  }
  for (const [table, columns] of Object.entries(ADDRESS_LIST_COLUMNS)) {
    for (const row of rowsOf(table)) {
      for (const c of columns) {
        const list = parseStored(row[c]);
        // Une liste illisible est relevée entière : dans le doute, remplacer.
        if (!Array.isArray(list)) registerAddress(row[c]);
        else for (const address of list) registerAddress(address);
      }
    }
  }
  for (const [table, columns] of Object.entries(JSON_IDENTIFIER_COLUMNS)) {
    for (const row of rowsOf(table)) {
      for (const [c, keys] of Object.entries(columns)) {
        const stored = parseStored(row[c]);
        if (!stored || typeof stored !== 'object') continue;
        for (const k of keys) {
          const v = (stored as Record<string, unknown>)[k];
          registerColumn(table, row, v);
          if (typeof v === 'string' && v.trim() !== '' && !addressShaped(v)) urlNames.add(v.trim());
        }
      }
    }
  }
  for (const [table, columns] of Object.entries(LABEL_COLUMNS)) {
    for (const row of rowsOf(table)) for (const c of columns) registerColumn(table, row, row[c]);
  }
  // Formes « Nom <adresse> » (relance 1) : le nom écrit devant une adresse est relevé et prend le numéro de la personne de
  // cette adresse. Relevées après les comptes et les connexions : une adresse déjà liée garde sa personne.
  const senderAddress = new Map<string, string>(); // nom relevé → clé de son adresse
  const registerSender = (rawName: string, address: string | null): void => {
    const name = rawName.trim().replace(/^"(.*)"$/s, '$1').trim();
    const named = name !== '' && !addressShaped(name) && !NON_PERSON_LABELS.has(name) && !isIdentityId(name) && norm(name) !== exporterName && !columnOnlyWord(name);
    if (address === null) return named ? registerName(name) : undefined;
    if (!named) return registerAddress(address);
    const key = addressKey(address);
    const linked = addressLinks.get(key);
    if (!linked) addressLinks.set(key, name);
    if (!lateNames.has(name)) lateNames.set(name, linked ?? null);
    if (!senderAddress.has(name)) senderAddress.set(name, key);
  };
  // Extrait d'une proposition venue d'un message : l'expéditeur entier, quelle que soit la forme de son nom.
  for (const p of data.proposals) {
    if (p.sourceKind !== 'mail' || typeof p.sourceExcerpt !== 'string') continue;
    const excerpt = p.sourceExcerpt.includes('@') ? p.sourceExcerpt.normalize('NFC') : p.sourceExcerpt;
    const sender = SENDER_EXCERPT.exec(excerpt)?.[1]?.trim();
    if (!sender || sender === '(expéditeur inconnu)') continue;
    const named = NAMED_ADDRESS.exec(sender);
    if (named) registerSender(named[1]!, named[2]!);
    else if (addressShaped(sender)) registerAddress(sender);
    else registerSender(sender, null);
  }
  // Partout ailleurs : un nom entre guillemets, ou deux à quatre mots à majuscule initiale, juste devant « <adresse> ».
  // Un JSON rangé en texte est aussi lu de l'intérieur : un nom placé juste après un retour à la ligne échappé (`\n`) y est
  // précédé de la lettre de l'échappement dans le texte brut, et ne serait pas relevé.
  const senders = (raw: string, inner = false): void => {
    if (!raw.includes('<') || !raw.includes('@')) return;
    for (const m of raw.normalize('NFC').matchAll(NAME_BEFORE_ADDRESS)) registerSender((m[1] ?? m[2])!, m[3]!);
    if (inner || !/^\s*[{["]/.test(raw)) return;
    const stored = parseStored(raw);
    if (stored !== undefined) eachText(stored, (text) => senders(text, true));
  };
  eachText(data, (raw) => senders(raw));
  const isProtected = (id: string): boolean => id === s.actor.id || [...(identities.get(id) ?? [])].some((n) => norm(n) === exporterName);

  // 2. (Collision de nom entre deux identifiants : le plus petit identifiant gagne, voir l'étape 5.)

  // 3. Noms orphelins : positions de personnes sans identité connue (participants externes, saisies libres).
  const exactKnown = new Set([...identities.values()].flatMap((names) => [...names]));
  const orphans = new Set<string>();
  // Autre casse (ou autres blancs) que le nom d'un compte, écrite dans une position de personne ou dans un titre : elle est
  // relevée sous son écriture exacte et reçoit **le numéro de ce compte** (cinquième passage ; le quatrième lui donnait un
  // numéro à elle). Plusieurs comptes de même nom sans la casse : le plus petit identifiant.
  const accountOfFolded = new Map<string, string>(); // nom d'un compte, sans la casse → identifiant du compte
  for (const id of [...identities.keys()].sort()) {
    if (isProtected(id)) continue;
    for (const n of [...identities.get(id)!].sort()) if (!accountOfFolded.has(foldKey(n))) accountOfFolded.set(foldKey(n), id);
  }
  const caseAliases = new Map<string, string>(); // écriture relevée → identifiant du compte dont elle prend le numéro
  /** Relève un nom : rien si c'est l'écriture exacte d'un compte ; autre casse d'un compte : son numéro ; sinon nom sans compte. */
  const named = (v: string): void => {
    if (exactKnown.has(v)) return;
    const account = accountOfFolded.get(foldKey(v));
    if (account === undefined) orphans.add(v);
    else if (!caseAliases.has(v)) caseAliases.set(v, account);
  };
  const orphan = (v: unknown) => {
    if (typeof v !== 'string' || v.trim() === '' || NON_PERSON_LABELS.has(v) || isIdentityId(v)) return;
    if (norm(v) === exporterName) return;
    named(v);
  };
  // Nom rangé dans un JSON (historique, point figé, intervenant d'une transcription) : jamais un mot gardé (`columnOnlyWord` :
  // « ? », « - »…), un nombre (`NUMERIC`) ni une date. Voir plus bas (v4-suites) pour les positions de l'historique.
  const DATE_LIKE = /^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}(?:[T ][\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)?$/;
  const loggedName = (v: unknown): void => {
    if (typeof v !== 'string') return;
    const t = v.trim();
    if (t === '' || columnOnlyWord(t) || NUMERIC.test(t) || DATE_LIKE.test(t)) return;
    orphan(v);
  };
  // Anon-v2 : une colonne de `PERSON_NAME_JSON_COLUMNS` d'une section structurée (pas une table ligne à ligne : `projects`) est
  // lue en base et passe par la même boucle.
  const structuredJson: TableDumpLike[] = Object.entries(PERSON_NAME_JSON_COLUMNS)
    .filter(([table]) => !data.tables.some((t) => t.name === table) && tableExists(s, table))
    .map(([table, cols]) => {
      const real = new Set(s.db.all<{ name: string }>(`PRAGMA table_info(${quoteIdent(table)})`).map((c) => c.name));
      const columns = Object.keys(cols).filter((c) => real.has(c));
      const rows = columns.length ? s.db.all<Record<string, unknown>>(`SELECT ${columns.map(quoteIdent).join(', ')} FROM ${quoteIdent(table)}`) : [];
      return { name: table, columns, rows };
    });
  for (const t of [...data.tables, ...structuredJson]) {
    for (const c of t.columns.filter((x) => PERSON_NAME_COLUMNS.has(x) || PERSON_NAME_TABLE_COLUMNS[t.name]?.has(x))) {
      for (const row of t.rows) orphan(row[c]);
    }
    // Même relevé pour les noms rangés dans un JSON (`PERSON_NAME_JSON_COLUMNS`, chemins) ; un JSON illisible ou une forme
    // inattendue ne relève rien. Anon-intervenants, relance 1 (R1) : un libellé n'est pas un nom — la valeur passe par la garde
    // des noms rangés en JSON (`loggedName`), et un libellé de moins de deux lettres ou un libellé générique d'un outil de
    // réunion (`speakerLabel`) n'est pas relevé.
    for (const [c, paths] of Object.entries(PERSON_NAME_JSON_COLUMNS[t.name] ?? {})) {
      if (!t.columns.includes(c)) continue;
      for (const row of t.rows) {
        const stored = parseStored(row[c]);
        if (stored === undefined) continue;
        for (const path of paths) {
          for (const v of jsonPathValues(stored, path)) if (typeof v === 'string' && !speakerLabel(v)) loggedName(v);
        }
      }
    }
  }
  // ... et dans les sections structurées : champs `person` des méthodes et positions d'attribution.
  const definitionOf = new Map<string, MethodVersionRecord>();
  for (const m of data.methods) definitionOf.set(`${m.key}@${m.version}`, m);
  const personKeysOf = (projectId: string, typeKey: string | null): Set<string> => {
    const project = data.projects.find((p) => p.id === projectId);
    const def = project ? definitionOf.get(`${project.methodKey}@${project.methodVersion}`)?.definition : undefined;
    if (!def) return new Set();
    const fields = typeKey === null ? def.projectFields : (def.objectTypes.find((t) => t.key === typeKey)?.fields ?? []);
    return new Set(fields.filter((f) => f.type === 'person').map((f) => f.key));
  };
  for (const p of data.projects) {
    for (const k of personKeysOf(p.id, null)) for (const v of personFieldValues(p.fields[k])) orphan(v);
    orphan(p.createdBy);
    orphan(p.updatedBy);
  }
  for (const i of data.items) {
    for (const k of personKeysOf(i.projectId, i.typeKey)) for (const v of personFieldValues(i.fields[k])) orphan(v);
    orphan(i.createdBy);
    orphan(i.updatedBy);
    if (i.origin.kind === 'proposal') orphan(i.origin.validatedBy);
  }
  for (const p of data.proposals) {
    for (const k of personKeysOf(p.projectId, p.targetTypeKey)) {
      for (const v of personFieldValues(p.payload.fields[k])) orphan(v);
      for (const v of personFieldValues(p.expected?.fields?.[k])) orphan(v);
    }
    orphan(p.createdBy);
    orphan(p.decidedBy);
  }
  for (const l of data.links) orphan(l.createdBy);
  // Mandat D-288, tranche v4-suites (F, passages l3-5 P2 ; relance 1) : deux positions où un nom saisi à la main peut rester seul
  // écrit une fois remplacé dans l'élément — le responsable d'un retard figé par un point (`progress_reports.snapshot`,
  // `frozen.overdue[].assignee`, D-290 Q13) et les valeurs avant/après d'un champ « personne » dans l'historique (`fields.<clé>`).
  // Relance 1 : n'y est relevée qu'une valeur d'un champ qui était de genre « personne » **à ce moment-là** (version de la méthode du
  // projet à la date du point, ou au rang de l'événement, relue dans les changements `methodVersion` de l'historique du projet ;
  // illisible : version courante), et jamais un mot gardé (`columnOnlyWord` : « ? », « - »…), un nombre (`NUMERIC`) ni une date.
  // (`DATE_LIKE` et `loggedName` sont déclarés plus haut, avant la boucle des colonnes de personnes, qui les emploie aussi.)
  const itemById = new Map(data.items.map((i) => [i.id, i] as const));
  const projectById = new Map(data.projects.map((p) => [p.id, p] as const));
  /** Changements de version de la méthode de chaque projet (migration, retour arrière), du plus récent au plus ancien. */
  const versionChanges = new Map<string, { seq: number; at: string; key: unknown; version: unknown }[]>();
  for (const e of data.events) {
    if (e.entityKind !== 'project' || !e.projectId) continue;
    const v = e.changes?.find((c) => c.field === 'methodVersion');
    if (!v) continue;
    const k = e.changes.find((c) => c.field === 'methodKey');
    const list = versionChanges.get(e.projectId) ?? [];
    list.push({ seq: e.seq, at: e.at, key: k ? k.before : undefined, version: v.before });
    versionChanges.set(e.projectId, list);
  }
  for (const list of versionChanges.values()) list.sort((x, y) => y.seq - x.seq);
  /** Définition en vigueur dans le projet avant les changements que `after` désigne ; `undefined` : illisible. */
  const definitionAt = (projectId: string, after: (c: { seq: number; at: string }) => boolean): MethodDefinition | undefined => {
    const project = projectById.get(projectId);
    if (!project) return undefined;
    let key: unknown = project.methodKey;
    let version: unknown = project.methodVersion;
    for (const c of versionChanges.get(projectId) ?? []) {
      if (!after(c)) break;
      if (c.key !== undefined) key = c.key;
      version = c.version;
    }
    return typeof key === 'string' && typeof version === 'string' ? definitionOf.get(`${key}@${version}`)?.definition : undefined;
  };
  const fieldsOf = (def: MethodDefinition, typeKey: string | null) => (typeKey === null ? def.projectFields : (def.objectTypes.find((t) => t.key === typeKey)?.fields ?? []));
  const personKeysIn = (def: MethodDefinition | undefined, projectId: string, typeKey: string | null): Set<string> =>
    def ? new Set(fieldsOf(def, typeKey).filter((f) => f.type === 'person').map((f) => f.key)) : personKeysOf(projectId, typeKey);
  for (const e of data.events) {
    if (!e.changes?.some((c) => c.field.startsWith('fields.'))) continue;
    const item = e.entityKind === 'item' ? itemById.get(e.entityId) : undefined;
    const projectId = e.entityKind === 'project' ? e.entityId : item?.projectId;
    if (!projectId || (e.entityKind !== 'project' && !item)) continue;
    // Événement d'un élément écrit par une migration : sa version de départ est dite dans ses données.
    const from = (e.data as { fromVersion?: unknown; fromKey?: unknown } | null) ?? null;
    const project = projectById.get(projectId);
    const def =
      typeof from?.fromVersion === 'string' && project
        ? definitionOf.get(`${typeof from.fromKey === 'string' ? from.fromKey : project.methodKey}@${from.fromVersion}`)?.definition
        : definitionAt(projectId, (c) => c.seq > e.seq);
    const keys = personKeysIn(def, projectId, item ? item.typeKey : null);
    for (const c of e.changes) {
      if (c.field.startsWith('fields.') && keys.has(c.field.slice('fields.'.length))) for (const v of [...personFieldValues(c.before as FieldValue), ...personFieldValues(c.after as FieldValue)]) loggedName(v);
    }
  }
  const reports = data.tables.find((t) => t.name === 'progress_reports');
  for (const row of reports && reports.columns.includes('snapshot') ? reports.rows : []) {
    if (typeof row.snapshot !== 'string') continue;
    let overdue: unknown;
    try {
      overdue = (JSON.parse(row.snapshot) as { frozen?: { overdue?: unknown } } | null)?.frozen?.overdue;
    } catch {
      continue; // Cliché illisible : rien n'est relevé (le texte reste traité comme les autres colonnes libres).
    }
    if (!Array.isArray(overdue)) continue;
    const projectId = typeof row.project_id === 'string' ? row.project_id : null;
    const at = typeof row.created_at === 'string' ? row.created_at : null;
    const def = projectId && at ? definitionAt(projectId, (c) => c.at > at) : undefined;
    for (const e of overdue as ({ id?: unknown; assignee?: unknown } | null)[]) {
      const item = typeof e?.id === 'string' ? itemById.get(e.id) : undefined;
      const type = def && item ? def.objectTypes.find((t) => t.key === item.typeKey) : undefined;
      const field = type?.roles?.assignee ? type.fields.find((f) => f.key === type.roles!.assignee) : undefined;
      // Responsable lu dans un champ d'un autre genre (texte : « Prestataire ») : ce n'est pas un nom ; illisible : gardes seules.
      if (field && field.type !== 'person') continue;
      loggedName(e?.assignee);
    }
  }
  for (const e of data.events) {
    orphan(e.actorName);
    // GANTT-LIENS : l'événement « retiré » d'un lien remplacé garde l'auteur du lien (`createdBy`), écrit nulle part ailleurs
    // une fois la ligne du lien effacée.
    if (e.entityKind === 'link') orphan((e.data as { createdBy?: unknown } | null)?.createdBy);
  }
  // Parties prenantes (BAO-12 D2) : le titre d'un élément d'un type désigné par le bloc `modules.stakeholders` de la méthode
  // est un nom (lecture tolérante du bloc, sans dépendre du module) — titres d'avant un renommage (historique) et titres des
  // propositions de ce type compris (toute source, tout état, avec leurs événements).
  // - Titre qui est exactement la personne choisie : relevé sous cette forme exacte s'il n'est pas déjà le nom exact d'un
  //   compte (quatrième passage : la personne choisie peut n'être relevée nulle part ailleurs sous cette casse) ; autre
  //   casse du nom d'un compte : le numéro de ce compte (cinquième passage).
  // - Tout autre titre, **quelle que soit sa forme** (un mot, particule, virgule, minuscules, parenthèses, nom de groupe) :
  //   relevé comme un nom, donc remplacé partout où il est écrit (décision de l'orchestrateur, le plus strict). Une autre
  //   casse que le nom d'un compte est relevée sous sa forme exacte, avec le numéro de ce compte (`named`).
  // - Titre qui cite une seule personne choisie, entre bornes de mot : il prend le numéro de cette personne.
  // - Titre fait d'un mot gardé (`columnOnlyWord`) : remplacé dans les positions de titre seulement (`titleOnly`).
  const titleOnly = new Map<string, string | null>(); // mot gardé servant de titre → personne citée (ou aucune)
  const linkedTitles = new Map<string, string>(); // titre → personne citée, dont il prend le numéro
  const titleItems = new Set<string>(); // éléments « partie prenante »
  const titleProposals = new Set<string>(); // propositions d'un type « partie prenante »
  {
    const stakeholderTypes = (projectId: string): { typeKey: string; personField?: string }[] => {
      const project = data.projects.find((p) => p.id === projectId);
      const def = project ? definitionOf.get(`${project.methodKey}@${project.methodVersion}`)?.definition : undefined;
      const types = ((def?.modules as Record<string, unknown> | undefined)?.stakeholders as { types?: unknown } | undefined)?.types;
      if (!Array.isArray(types)) return [];
      return types.filter((t): t is { typeKey: string; personField?: string } => !!t && typeof t === 'object' && typeof (t as { typeKey?: unknown }).typeKey === 'string');
    };
    const personsOf = (projectId: string, typeKey: string, personField: string | undefined, fields: Record<string, FieldValue> | undefined): string[] =>
      fields ? [...(personField ? personFieldValues(fields[personField]) : []), ...[...personKeysOf(projectId, typeKey)].flatMap((k) => personFieldValues(fields[k]))] : [];
    const namedBy = new Map<string, string[]>(); // élément « partie prenante » → personnes choisies
    const proposedBy = new Map<string, string[]>(); // proposition d'une partie prenante → personnes choisies
    const title = (v: unknown, persons: readonly string[]): void => {
      if (typeof v !== 'string' || v.trim() === '') return;
      const t = v.trim();
      if (NON_PERSON_LABELS.has(t) || UUID_PATTERN.test(t) || norm(t) === exporterName) return;
      const chosen = [...new Set(persons.map((p) => p.trim()).filter((p) => p !== '' && norm(p) !== exporterName))];
      if (chosen.includes(t) && !columnOnlyWord(t)) return named(t);
      // Même borne de mot que le motif général : « Martin » n'est pas cité dans « Martine Dubosc ».
      const cited = chosen.filter((p) => wordIn(p, true).test(t));
      const link = cited.length === 1 ? cited[0]! : null;
      if (columnOnlyWord(t)) {
        if (!titleOnly.get(t)) titleOnly.set(t, link);
      } else if (link) linkedTitles.set(t, link);
      else named(t);
    };
    for (const i of data.items) {
      const type = stakeholderTypes(i.projectId).find((t) => t.typeKey === i.typeKey);
      if (!type) continue;
      const persons = personsOf(i.projectId, i.typeKey, type.personField, i.fields);
      namedBy.set(i.id, persons);
      titleItems.add(i.id);
      title(i.title, persons);
    }
    for (const p of data.proposals) {
      const type = stakeholderTypes(p.projectId).find((t) => t.typeKey === p.targetTypeKey);
      if (!type) continue;
      const persons = [
        ...personsOf(p.projectId, p.targetTypeKey, type.personField, p.payload.fields),
        ...personsOf(p.projectId, p.targetTypeKey, type.personField, p.expected?.fields),
        ...((p.targetItemId ? namedBy.get(p.targetItemId) : undefined) ?? []),
      ];
      proposedBy.set(p.id, persons);
      titleProposals.add(p.id);
      title(p.payload.title, persons);
      title(p.expected?.title, persons);
    }
    for (const e of data.events) {
      const persons = e.entityKind === 'item' ? namedBy.get(e.entityId) : e.entityKind === 'proposal' ? proposedBy.get(e.entityId) : undefined;
      if (!persons) continue;
      title((e.data as { title?: unknown } | null)?.title, persons);
      for (const c of e.changes ?? []) if (c.field === 'title') for (const v of [c.before, c.after]) title(v, persons);
    }
  }
  for (const m of data.methods) {
    orphan(m.deprecation?.by);
    // SM-11 : auteur du brouillon et de la publication d'une version.
    orphan(m.createdBy);
    orphan(m.publishedBy);
  }
  // Personnes sans compte des jours de travail (intégration de CAL-c, D-157) : rapprochées d'une identité par leur forme
  // EXACTE seulement. Une variante de casse (« jean dupont » à côté du compte « Jean Dupont ») est une autre personne :
  // elle reçoit son propre pseudonyme, jamais celui du compte (sinon son nom en clair désignerait ce compte, et deux
  // personnes seraient fusionnées).
  if (tableExists(s, 'workcal_people')) {
    for (const r of s.db.all<{ name: string }>("SELECT name FROM workcal_people WHERE account IS NULL AND id LIKE 'n:%'")) {
      if (typeof r.name === 'string' && r.name.trim() !== '' && norm(r.name) !== exporterName && !exactKnown.has(r.name)) orphans.add(r.name);
    }
  }
  // Copie des jours portés par un prêt (CAL-i, Demande I3) : même règle de forme exacte pour le nom de chaque personne de la copie
  // (chez le prêteur comme chez l'emprunteur, où ce nom peut n'être écrit nulle part ailleurs).
  if (tableExists(s, 'workcal_project_copies')) {
    for (const r of s.db.all<{ name: string }>("SELECT name FROM workcal_project_copies WHERE kind = 'person'")) {
      if (typeof r.name === 'string' && r.name.trim() !== '' && norm(r.name) !== exporterName && !exactKnown.has(r.name)) orphans.add(r.name);
    }
  }

  // Liste des personnes (RES-PERS, D-255, relecture de suivi) : même règle de forme EXACTE. « sophie roy », écriture fusionnée
  // sous le compte « Sophie Roy », n'est pas le nom de ce compte : elle reçoit son propre pseudonyme (sinon elle sortirait en clair,
  // le remplacement ne visant que la forme exacte du compte).
  if (tableExists(s, 'people')) {
    for (const r of s.db.all<{ name: string }>('SELECT name FROM people')) {
      if (typeof r.name === 'string' && r.name.trim() !== '' && norm(r.name) !== exporterName && !exactKnown.has(r.name)) orphans.add(r.name);
    }
  }
  if (tableExists(s, 'people_aliases')) {
    for (const r of s.db.all<{ alias: string; confirmed_by: string | null }>('SELECT alias, confirmed_by FROM people_aliases')) {
      for (const v of [r.alias, r.confirmed_by]) {
        if (typeof v === 'string' && v.trim() !== '' && norm(v) !== exporterName && !exactKnown.has(v)) orphans.add(v);
      }
    }
  }
  // Refus mémorisés (RES-PERS2) : même règle de forme EXACTE pour les deux noms de chaque paire et pour qui a décidé (deux écritures
  // voisines reçoivent chacune leur pseudonyme : elles ont été dites deux personnes différentes).
  if (tableExists(s, 'people_distinct')) {
    for (const r of s.db.all<{ name_a: string; name_b: string; decided_by: string | null }>('SELECT name_a, name_b, decided_by FROM people_distinct')) {
      for (const v of [r.name_a, r.name_b, r.decided_by]) {
        if (typeof v === 'string' && v.trim() !== '' && norm(v) !== exporterName && !exactKnown.has(v)) orphans.add(v);
      }
    }
  }

  // 4. Pseudonymes : comptes d'abord (identifiants triés — UUID v7 ≈ chronologique), puis orphelins (nom trié).
  const pseudoByIdentity = new Map<string, string>();
  let next = 1;
  for (const id of [...identities.keys()].filter((x) => !isProtected(x)).sort()) pseudoByIdentity.set(id, pseudonym(next++));
  const pseudoByOrphan = new Map<string, string>();
  for (const name of [...orphans].sort((a, b) => a.localeCompare(b, 'fr'))) pseudoByOrphan.set(name, pseudonym(next++));

  // 5. Paires valeur → pseudonyme : identifiants, noms connus et orphelins ; un nom partagé par deux
  // comptes rend le pseudonyme du plus petit identifiant (choix stable).
  const replacements = new Map<string, string>();
  const pseudoByFoldedName = new Map<string, string>(); // valeur connue, sans la casse → son pseudonyme
  const put = (value: string, pseudo: string) => {
    if (!replacements.has(value)) replacements.set(value, pseudo);
    if (!pseudoByFoldedName.has(addressKey(value))) pseudoByFoldedName.set(addressKey(value), pseudo);
  };
  for (const id of [...identities.keys()].sort()) {
    const pseudo = pseudoByIdentity.get(id);
    if (!pseudo) continue; // identité du compte exportateur : inchangée
    put(id, pseudo);
    // Identifiant écrit en majuscules (sixième passage) : même pseudonyme. Une casse mêlée reste (limite écrite).
    if (id.toUpperCase() !== id) put(id.toUpperCase(), pseudo);
    for (const n of [...identities.get(id)!].sort()) put(n, pseudo);
  }
  for (const [name, pseudo] of [...pseudoByOrphan.entries()].sort(([a], [b]) => a.localeCompare(b))) put(name, pseudo);
  // Autres casses du nom d'un compte : le numéro de ce compte. Une écriture rangée à part dans la liste des personnes ou les
  // jours de travail (relevée plus haut comme un nom sans compte, décisions D-157 et RES-PERS) garde son propre numéro.
  for (const [written, id] of [...caseAliases].sort(([a], [b]) => a.localeCompare(b))) {
    const pseudo = pseudoByIdentity.get(id);
    if (pseudo) put(written, pseudo);
  }

  // CAL-c, relance 1 (D-156) : l'identifiant `n:<empreinte>` d'une personne sans compte (jours de travail) se calcule depuis son nom ; il reçoit
  // le pseudonyme de ce nom, donc le même dans `workcal_people`, `workcal_person_days`/`_rhythms` (`person`, `id`) et `events.entity_id`.
  if (tableExists(s, 'workcal_people')) {
    for (const r of s.db.all<{ id: string; name: string }>("SELECT id, name FROM workcal_people WHERE account IS NULL AND id LIKE 'n:%'")) {
      // Le pseudonyme réellement appliqué au nom exact (jamais une correspondance en minuscules, intégration de CAL-c, D-157).
      const pseudo = replacements.get(r.name);
      if (pseudo) put(r.id, pseudo);
    }
  }

  // Identifiants de connexion et libellés (SAV-ANON-COURRIELS) : numérotés **après** les comptes et les noms — les numéros
  // d'un espace sans compte de courriel ni connexion ne bougent pas. Une valeur déjà connue garde son pseudonyme ; une
  // valeur liée prend celui de sa personne.
  // Un mot à ne pas remplacer partout (`columnOnlyWord`) reçoit son numéro ici, mais n'entre pas dans la table générale.
  const columnOnly = new Map<string, string>();
  const lateSorted = [...lateNames.keys()].sort((a, b) => a.localeCompare(b, 'fr'));
  // Deux tours : une valeur liée à une autre valeur tardive (nom d'expéditeur relevé deux fois) attend le numéro de celle-ci.
  for (const waiting of [false, true]) {
    for (const name of lateSorted) {
      if (replacements.has(name) || columnOnly.has(name)) continue;
      const link = lateNames.get(name);
      if (!waiting && link && !replacements.has(link) && lateNames.has(link)) continue;
      if (columnOnlyWord(name)) {
        columnOnly.set(name, pseudonym(next++));
        continue;
      }
      // Nom écrit devant une adresse qui est le nom d'un compte : le numéro de ce compte.
      const sender = senderAddress.get(name);
      const ofAddress = sender ? pseudoByFoldedName.get(sender) : undefined;
      put(name, (link ? replacements.get(link) : undefined) ?? (ofAddress && /^Personne \d+$/.test(ofAddress) ? ofAddress : undefined) ?? pseudonym(next++));
    }
  }
  // Titres de parties prenantes : un titre qui cite une personne prend son numéro et entre dans la table générale, comme
  // tout autre titre (relevé plus haut) ; un mot gardé n'est remplacé que dans les positions de titre (`titlePseudo`,
  // appliqué par `deep`).
  for (const [t, link] of [...linkedTitles].sort(([a], [b]) => a.localeCompare(b, 'fr'))) {
    if (!replacements.has(t)) put(t, replacements.get(link) ?? pseudonym(next++));
  }
  const titlePseudo = new Map<string, string>();
  for (const [t, link] of [...titleOnly].sort(([a], [b]) => a.localeCompare(b, 'fr'))) {
    titlePseudo.set(t, replacements.get(t) ?? (link ? replacements.get(link) : undefined) ?? pseudonym(next++));
  }
  // Forme d'URL d'un identifiant de connexion (chemin de l'adresse d'un fichier distant).
  for (const name of urlNames) {
    const pseudo = replacements.get(name);
    if (pseudo && encodeURIComponent(name) !== name) put(encodeURIComponent(name), encodeURIComponent(pseudo));
  }
  // Autres écritures d'une même valeur, même pseudonyme (relance 1) : forme composée (NFC) — un texte qui porte « @ » est
  // lu en forme composée —, forme décomposée (NFD : un texte sans « @ » n'est pas recomposé, relecture de suivi) et forme
  // rangée dans un texte JSON (guillemet et barre oblique échappés : « STRUCTURE\\jdupont »).
  for (const [value, pseudo] of [...replacements]) {
    for (const form of new Set([value, value.normalize('NFC'), value.normalize('NFD')])) {
      put(form, pseudo);
      const inJson = JSON.stringify(form).slice(1, -1);
      if (inJson !== form) put(inJson, pseudo);
    }
  }

  // Adresses : même table de correspondance, clé sans la casse. Liée à une personne connue (nom du même compte, ou compte
  // dont le nom est cette adresse) : le numéro de cette personne ; sinon un numéro propre, à la suite.
  const addresses = new Map<string, string>(); // forme cherchée (minuscules) → texte remplaçant
  const addressOf = (key: string): string => {
    let to = addresses.get(key);
    if (to === undefined) {
      // Adresse qui est le nom d'une personne connue (compte dont le nom est une adresse) : le numéro de cette personne.
      const known = pseudoByFoldedName.get(addressKey(key));
      to = known && /^Personne \d+$/.test(known) ? fictitiousAddress(numberOf(known)) : fictitiousAddress(next++);
      addresses.set(key, to);
    }
    return to;
  };
  for (const key of [...addressLinks.keys()].sort()) {
    const link = addressLinks.get(key);
    const known = (link ? replacements.get(link) : undefined) ?? pseudoByFoldedName.get(key);
    const to = known && /^Personne \d+$/.test(known) ? fictitiousAddress(numberOf(known)) : addressOf(key);
    addresses.set(key, to);
    // Formes rangées : dans une adresse d'URL (`%40`) et dans un texte JSON (guillemet ou barre oblique échappés).
    const inUrl = encodeURIComponent(key).toLowerCase();
    if (inUrl !== key) addresses.set(inUrl, encodeURIComponent(to));
    const inJson = JSON.stringify(key).slice(1, -1);
    if (inJson !== key) addresses.set(inJson, to);
  }
  // Adresses enregistrées : cherchées partout sans la casse, la plus longue d'abord ; la portée trouvée est étendue à
  // l'adresse entière qui la contient (`whole`), qui reçoit alors sa propre adresse fictive.
  const addressPattern =
    addresses.size === 0
      ? null
      : new RegExp(
          [...addresses.keys()]
            .sort((a, b) => b.length - a.length || a.localeCompare(b))
            .map(escapeRegExp)
            .join('|'),
          'giu',
        );
  // Adresses découvertes dans un texte : règle d'IA-ANON (`maskText`), jamais un motif recopié. Seuls les textes qui portent
  // « @ » sont lus (une adresse en porte toujours une) ; écritures exactes des découvertes, gardées par texte.
  const discoveredIn = new Map<string, readonly string[]>();
  const discover = (composed: string): readonly string[] => {
    let found = discoveredIn.get(composed);
    if (!found) {
      found = [...new Set(maskText(composed, NO_KNOWN_DATA).spans.map((x) => x.original).filter((x) => x.includes('@')))];
      discoveredIn.set(composed, found);
    }
    return found;
  };
  /** Le texte est un JSON rangé en texte : la lettre qui suit une barre oblique seule y est un échappement (« \n »). */
  const jsonTexts = new Map<string, boolean>();
  const isJsonText = (value: string): boolean => {
    let is = jsonTexts.get(value);
    if (is === undefined) {
      is = /^\s*[{["]/.test(value) && parseStored(value) !== undefined;
      jsonTexts.set(value, is);
    }
    return is;
  };
  const escapeLetterAt = (value: string, at: number): boolean => {
    if (!'nrtbf'.includes(value[at] ?? ' ')) return false;
    let slashes = 0;
    while (at - 1 - slashes >= 0 && value[at - 1 - slashes] === '\\') slashes++;
    return slashes % 2 === 1 && isJsonText(value);
  };
  /**
   * Portée d'une adresse enregistrée, étendue à l'adresse entière qui la contient : « a@localhost » trouvée dans
   * « anna@localhost » ou dans « a@localhost.exemple.test » désigne une autre adresse, remplacée entière.
   */
  const whole = (value: string, start: number, end: number): [number, number] => {
    let s = start;
    while (s > 0 && LOCAL_CHAR.test(value[s - 1]!)) s--;
    if (s < start && escapeLetterAt(value, s)) s++;
    let e = end;
    while (e < value.length && (HOST_CHAR.test(value[e]!) || (value[e] === '.' && e + 1 < value.length && HOST_CHAR.test(value[e + 1]!)))) e++;
    return [s, e];
  };
  /** Adresses d'un texte en forme composée : enregistrées (sans la casse) et découvertes, chacune avec sa clé. */
  const addressSpans = (value: string): Span[] => {
    const spans: Span[] = [];
    const add = (start: number, end: number) => spans.push({ start, end, key: value.slice(start, end).toLowerCase() });
    if (addressPattern) for (const m of value.matchAll(addressPattern)) add(...whole(value, m.index, m.index + m[0].length));
    if (value.includes('@')) {
      for (const written of discover(value)) {
        for (let i = value.indexOf(written); i !== -1; i = value.indexOf(written, i + written.length)) {
          add(written.length > 1 && escapeLetterAt(value, i) ? i + 1 : i, i + written.length);
        }
      }
    }
    return spans;
  };
  /** Portées retenues : la plus à gauche d'abord, puis la plus longue ; une portée contenue dans une autre est écartée. */
  const kept = (spans: Span[]): Span[] => {
    const out: Span[] = [];
    let at = 0;
    for (const span of spans.sort((a, b) => a.start - b.start || b.end - a.end)) {
      if (span.end <= at) continue;
      out.push(span);
      at = span.end;
    }
    return out;
  };
  // Numéros des adresses découvertes fixés d'avance, par ordre de clé : ils ne dépendent pas de l'ordre de lecture du document.
  // (Une adresse d'un texte hors de ces sections — nom de l'espace, chemin d'un fichier — reçoit son numéro à la lecture.)
  {
    const fresh = new Set<string>();
    const scan = (raw: string): void => {
      if (!raw.includes('@')) return;
      for (const span of kept(addressSpans(raw.normalize('NFC')))) if (!addresses.has(span.key!)) fresh.add(span.key!);
    };
    eachText(data, scan);
    for (const key of [...fresh].sort()) addressOf(key);
  }

  // Motifs des noms relevés. Écriture exacte (sensible à la casse) pour toute valeur ; en plus, pour un nom de plusieurs mots,
  // toutes casses et tous blancs entre les mots (`NAME_GAP`). Chacun en deux bornes de début : la borne générale, et la place
  // juste après un échappement d'un JSON rangé en texte (`AFTER_ESCAPE`, lu seulement dans un texte qui est un JSON).
  const longestFirst = (list: Iterable<string>): string[] => [...new Set(list)].sort((a, b) => b.length - a.length || a.localeCompare(b));
  const both = (sources: string[], flags: string, before = NAME_BEFORE, after = NAME_AFTER): [RegExp, RegExp] | null =>
    sources.length === 0 ? null : [new RegExp(`${before}(?:${sources.join('|')})${after}`, flags), new RegExp(`${AFTER_ESCAPE}(?:${sources.join('|')})${after}`, flags)];
  const exactPatterns = both(longestFirst(replacements.keys()).map(escapeRegExp), 'gu');
  // Noms de plusieurs mots : clé sans la casse ni les blancs → pseudonyme. Deux valeurs de même clé (compte « Jean DUPONT » et
  // écriture « jean dupont » de la liste des personnes) : la première relevée l'emporte (les comptes d'abord) ; l'écriture
  // exacte de chacune garde son propre pseudonyme (le motif exact passe en premier, voir `text`).
  const folded = new Map<string, string>();
  const foldedSources = new Map<string, string>(); // motif → pseudonyme (secours quand la casse d'un signe sort de `toLowerCase`)
  for (const [value, pseudo] of replacements) {
    if (!multiWord(value)) continue;
    if (!folded.has(foldKey(value))) folded.set(foldKey(value), pseudo);
    if (!foldedSources.has(gapped(value))) foldedSources.set(gapped(value), folded.get(foldKey(value))!);
  }
  // Lecture sans la casse (sixième passage : coût). L'alternance sans la casse de tous les noms (`slowFolded`, drapeaux `giu`)
  // coûte le nombre de noms à chaque signe du texte. Lecture rapide, mêmes places : sur la copie du texte en minuscules, un
  // motif sensible à la casse cherche les seuls **premiers mots** des noms (`firstWords`) ; à chaque place trouvée, un motif
  // collé à cette place essaie les seuls noms qui commencent là (`startingWith`), dans l'ordre de l'ancienne alternance.
  // Condition : tous les noms de plusieurs mots sont faits de signes sûrs (`CASE_UNSAFE`) ; sinon, lecture d'avant. Le texte,
  // lui, est toujours lu sur sa copie en minuscules (`loweredForNames`).
  const foldedOrder = longestFirst(foldedSources.keys());
  let slowFoldedBuilt: [RegExp, RegExp] | null | undefined;
  const slowFolded = (): [RegExp, RegExp] | null => (slowFoldedBuilt === undefined ? (slowFoldedBuilt = both(foldedOrder, 'giu')) : slowFoldedBuilt);
  const multiWords = [...replacements.keys()].filter(multiWord);
  const fastFolded = multiWords.length > 0 && !multiWords.some((v) => CASE_UNSAFE.test(v));
  // Premier mot en minuscules → noms qui commencent par ce mot (motif en minuscules, rang dans l'ancienne alternance).
  const byFirstWord = new Map<string, Map<string, number>>();
  if (fastFolded) {
    const rank = new Map(foldedOrder.map((source, n) => [source, n]));
    for (const value of multiWords) {
      const lower = value.toLowerCase();
      const first = lower.trim().split(/\s+/u)[0]!;
      const names = byFirstWord.get(first) ?? new Map<string, number>();
      byFirstWord.set(first, names);
      names.set(gapped(lower), Math.min(names.get(gapped(lower)) ?? Infinity, rank.get(gapped(value))!));
    }
  }
  const firstWords = fastFolded ? both(longestFirst(byFirstWord.keys()).map(escapeRegExp), 'gu', NAME_BEFORE, '') : null;
  // Noms à essayer à une place où `first` est le plus long premier mot écrit : ceux de ce mot et de chaque premier mot qui
  // en est le début (« jean » pour « jean-pierre »), le premier de l'ancienne alternance d'abord. Motif collé à la place (`y`).
  const startingWithBuilt = new Map<string, RegExp>();
  const startingWith = (first: string): RegExp => {
    let re = startingWithBuilt.get(first);
    if (!re) {
      const names: [string, number][] = [];
      for (let n = 1; n <= first.length; n++) names.push(...(byFirstWord.get(first.slice(0, n)) ?? []));
      re = new RegExp(`(?:${names.sort((a, b) => a[1] - b[1]).map(([source]) => source).join('|')})${NAME_AFTER}`, 'yu');
      startingWithBuilt.set(first, re);
    }
    return re;
  };
  /** Places des noms de plusieurs mots dans un texte, sans la casse : début et fin (exclue) de chacune. */
  function* foldedPlaces(value: string, escaped: boolean): Generator<[number, number]> {
    const lowered = firstWords ? loweredForNames(value) : null;
    if (!firstWords || lowered === null) {
      const slow = slowFolded();
      if (slow) for (const p of escaped ? slow : [slow[0]]) for (const m of overlapping(p, value)) yield [m.index, m.index + m[0].length];
      return;
    }
    for (const p of escaped ? firstWords : [firstWords[0]]) {
      for (const m of overlapping(p, lowered)) {
        const names = startingWith(m[0]);
        names.lastIndex = m.index;
        const found = names.exec(lowered);
        if (found) yield [m.index, m.index + found[0].length];
      }
    }
  }
  let foldedAnchored: [RegExp, string][] | null = null;
  const foldedOf = (written: string): string | undefined => {
    const known = folded.get(foldKey(written));
    if (known !== undefined) return known;
    foldedAnchored ??= [...foldedSources].map(([source, pseudo]) => [new RegExp(`^(?:${source})$`, 'iu'), pseudo]);
    return foldedAnchored.find(([re]) => re.test(written))?.[1];
  };
  // Nom du compte exportateur : ses portées sont protégées — un nom relevé qui n'en est qu'une partie (titre « Durand »,
  // exportateur « Noémie Durand ») n'y est pas remplacé. Un nom relevé plus long qui contient ce nom (titre « Noémie Durand
  // (élue) ») reste remplacé entier. Même règle d'écriture qu'un nom relevé : nom de plusieurs mots, toutes casses et tous
  // blancs ; nom d'un seul mot, écriture exacte (formes composée, décomposée et rangée dans un texte JSON). Bornes : comme un
  // nom relevé (élision, apostrophes, « _ », échappement d'un JSON), sauf collé à un trait d'union, devant ou derrière.
  const protectedPatterns = ((): [RegExp, RegExp] | null => {
    const name = s.actor.name.trim();
    if (replacements.size === 0 || name === '') return null;
    const forms = [name, name.normalize('NFC'), name.normalize('NFD')].flatMap((f) => [f, JSON.stringify(f).slice(1, -1)]);
    return multiWord(name) ? both(longestFirst(forms.map(gapped)), 'giu', PROTECTED_BEFORE, PROTECTED_AFTER) : both(longestFirst(forms).map(escapeRegExp), 'gu', PROTECTED_BEFORE, PROTECTED_AFTER);
  })();
  // Une seule passe, sur le texte d'origine : adresses et noms relevés ensemble, puis un seul remplacement. Une adresse
  // l'emporte sur le nom qu'elle contient (« Bernard.Martin@ville.fr » ne devient jamais « Personne N.Martin@ville.fr ») ;
  // un nom qui déborde d'une adresse est remplacé lui aussi. Un texte qui porte « @ » est lu en forme composée.
  /**
   * Un nombre relevé (matricule, année servant de libellé) est-il à remplacer à cette place ? Dans un JSON rangé en texte :
   * seulement à l'intérieur d'une chaîne (un nombre nu est une valeur du JSON : le remplacer le rendrait illisible) — la
   * chaîne entière (valeur ou clé exactement égale à l'identifiant relevé), ou une place qui suit la règle du texte libre,
   * la chaîne étant lue de l'intérieur (JSON rangé dans une chaîne compris). Dans un texte libre : partout, sauf dans une
   * date, un montant ou le port d'une adresse ; un objet JSON écrit dans ce texte y est lu comme un JSON.
   */
  // Chaînes et objets JSON d'un texte, gardés par texte (la lecture de l'intérieur ne les efface plus : coût seulement).
  const stringsOf = new Map<string, [number, number][]>();
  const segmentsOf = new Map<string, [number, number][]>();
  const cached = (cache: Map<string, [number, number][]>, value: string, read: (v: string) => [number, number][]): [number, number][] => {
    let ranges = cache.get(value);
    if (!ranges) {
      if (cache.size >= 64) cache.clear();
      ranges = read(value);
      cache.set(value, ranges);
    }
    return ranges;
  };
  const numberAt = (value: string, start: number, end: number, depth = 0): boolean => {
    if (!isJsonText(value)) {
      // Objet JSON écrit dans un texte (après un préfixe, une ligne par objet) : lu comme un JSON.
      const segment = depth < 4 && value.includes('{') ? cached(segmentsOf, value, jsonSegments).find(([from, to]) => from <= start && end <= to) : undefined;
      if (segment) return numberAt(value.slice(segment[0], segment[1]), start - segment[0], end - segment[0], depth + 1);
      return !partOfDateOrAmount(value, start, end);
    }
    const range = cached(stringsOf, value, jsonStrings).find(([open, close]) => open < start && end <= close);
    if (!range) return false;
    if (range[0] + 1 === start && end === range[1]) return true;
    if (depth < 4) {
      try {
        const inner = JSON.parse(value.slice(range[0], range[1] + 1)) as string;
        const at = (JSON.parse(`"${value.slice(range[0] + 1, start)}"`) as string).length;
        if (inner.slice(at, at + end - start) === value.slice(start, end)) return numberAt(inner, at, at + end - start, depth + 1);
      } catch {
        // Chaîne illisible de l'intérieur : règle du texte libre, sur le texte tel qu'il est écrit.
      }
    }
    return !partOfDateOrAmount(value, start, end);
  };
  /**
   * Toutes les places d'un motif de noms, y compris celles qui commencent à l'intérieur d'une place déjà trouvée : la lecture
   * reprend au signe suivant le début de chaque place (« Octave Lemarchand Vasseur » porte « Octave Lemarchand » et
   * « Lemarchand Vasseur »). Coût : une reprise par place trouvée, bornée par la longueur du plus long nom.
   */
  function* overlapping(p: RegExp, value: string): Generator<RegExpExecArray> {
    p.lastIndex = 0;
    for (let m = p.exec(value); m; m = p.exec(value)) {
      const next = m.index + ((value.codePointAt(m.index) ?? 0) > 0xffff ? 2 : 1);
      yield m;
      p.lastIndex = next;
    }
  }
  const text = (raw: string): string => {
    const value = raw.includes('@') ? raw.normalize('NFC') : raw;
    const spans: Span[] = addressSpans(value);
    const escaped = value.includes('\\') && isJsonText(value);
    // Le motif exact d'abord : à portée égale, l'écriture exacte d'une valeur l'emporte sur sa lecture sans la casse.
    if (exactPatterns) {
      for (const p of escaped ? exactPatterns : [exactPatterns[0]]) {
        for (const m of overlapping(p, value)) {
          const to = replacements.get(m[0]);
          if (to === undefined) continue;
          // Un nombre relevé n'est jamais remplacé collé à un trait d'union, devant ou derrière (date à tirets, plage d'années,
          // nombre négatif).
          if (NUMERIC.test(m[0]) && !UUID_PATTERN.test(m[0]) && (value[m.index - 1] === '-' || value[m.index + m[0].length] === '-' || !numberAt(value, m.index, m.index + m[0].length))) continue;
          spans.push({ start: m.index, end: m.index + m[0].length, to });
        }
      }
    }
    if (folded.size > 0) {
      for (const [start, end] of foldedPlaces(value, escaped)) {
        const to = foldedOf(value.slice(start, end));
        if (to !== undefined) spans.push({ start, end, to });
      }
    }
    if (spans.length === 0) return raw;
    // Portées du nom de l'exportateur : rendues telles quelles (une portée relevée qu'elles contiennent est écartée).
    if (protectedPatterns) {
      for (const p of escaped ? protectedPatterns : [protectedPatterns[0]]) for (const m of value.matchAll(p)) spans.push({ start: m.index, end: m.index + m[0].length, to: m[0], kept: true });
    }
    // Portées retenues : la plus à gauche d'abord, puis la plus longue ; une portée contenue dans la précédente est écartée.
    // Portée à cheval sur la précédente : le nom de l'exportateur est écarté (il n'est protégé qu'écrit à part : ses mots
    // restants suivent la règle générale) ; une autre portée est remplacée, le blanc qui la sépare de la précédente gardé.
    let out = '';
    let at = 0;
    for (const span of spans.sort((a, b) => a.start - b.start || b.end - a.end)) {
      if (span.end <= at) continue;
      if (span.start < at) {
        if (span.kept) continue;
        out += /^(?:\s|\\[nrt])*/u.exec(value.slice(at, span.end))![0];
      } else out += value.slice(at, span.start);
      out += span.to ?? addressOf(span.key!);
      at = span.end;
    }
    return out + value.slice(at);
  };
  // Colonne d'une ligne qui porte un mot à ne pas remplacer partout : la valeur entière (libellé, identifiant), ou la clé
  // lue dans le JSON, reçoit son pseudonyme ; le reste de la colonne suit la règle générale. Un identifiant gardé est aussi
  // remplacé dans les autres clés du même JSON (chemin de `remote.url`), entre bornes de mot, forme d'URL comprise — jamais
  // le port de l'adresse.
  const inOtherKeys = (value: unknown, word: string, pseudo: string): unknown => {
    if (typeof value === 'string') {
      const encoded = encodeURIComponent(word);
      // Jamais le port d'une adresse (« :443 »), qui n'est pas l'identifiant.
      const out = value.replace(wordIn(word), (m: string, at: number) => (portAt(value, at, at + m.length) ? m : pseudo));
      return encoded === word ? out : out.replace(wordIn(encoded), () => encodeURIComponent(pseudo));
    }
    if (Array.isArray(value)) return value.map((v) => inOtherKeys(v, word, pseudo));
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, inOtherKeys(v, word, pseudo)]));
    return value;
  };
  /** Rend la colonne traitée et, pour un JSON à identifiant gardé, les textes changés de ses autres clés (avant → après). */
  const column = (table: string, k: string, v: string, copies?: Map<string, string>): string => {
    if (LABEL_COLUMNS[table]?.has(k) || ADDRESS_COLUMNS[table]?.has(k)) return columnOnly.get(v.trim()) ?? text(v);
    const keys = JSON_IDENTIFIER_COLUMNS[table]?.[k];
    const out = text(v);
    if (!keys) return out;
    const before = parseStored(v);
    const after = parseStored(out);
    if (!before || typeof before !== 'object' || !after || typeof after !== 'object') return out;
    let changed = false;
    for (const key of keys) {
      const stored = (before as Record<string, unknown>)[key];
      const pseudo = typeof stored === 'string' ? columnOnly.get(stored.trim()) : undefined;
      if (pseudo === undefined) continue;
      for (const [other, value] of Object.entries(after as Record<string, unknown>)) {
        if (keys.includes(other)) continue;
        const replaced = inOtherKeys(value, (stored as string).trim(), pseudo);
        if (typeof value === 'string' && typeof replaced === 'string' && replaced !== value) copies?.set(String((before as Record<string, unknown>)[other]), replaced);
        (after as Record<string, unknown>)[other] = replaced;
      }
      (after as Record<string, unknown>)[key] = pseudo;
      changed = true;
    }
    return changed ? JSON.stringify(after) : out;
  };
  // Positions de titre d'une partie prenante, pour un titre fait d'un mot gardé (les autres sont remplacés partout) : titre
  // de l'élément, titre (nouveau et attendu) d'une proposition, titre gardé par leur historique (données de l'événement,
  // changement de titre) et titre recopié par un événement d'un autre genre dont l'entité est l'élément (étiquette, carte
  // du tableau, affectation). Le titre y reçoit son pseudonyme, la valeur entière.
  const titleAt = (source: unknown, generic: unknown): unknown => (typeof source === 'string' ? (titlePseudo.get(source.trim()) ?? generic) : generic);
  const titled = (source: Record<string, unknown>, out: Record<string, unknown>): Record<string, unknown> => {
    if (titlePseudo.size === 0) return out;
    const part = (k: string): [Record<string, unknown>, Record<string, unknown>] | null => {
      const from = source[k];
      const to = out[k];
      return from && typeof from === 'object' && !Array.isArray(from) && to && typeof to === 'object' ? [from as Record<string, unknown>, to as Record<string, unknown>] : null;
    };
    const id = source.id;
    if (typeof id === 'string' && titleItems.has(id)) out.title = titleAt(source.title, out.title);
    if (typeof id === 'string' && titleProposals.has(id)) {
      for (const k of ['payload', 'expected']) {
        const p = part(k);
        if (p) p[1].title = titleAt(p[0].title, p[1].title);
      }
    }
    const entity = source.entityId;
    if (typeof entity === 'string' && (titleItems.has(entity) || (source.entityKind === 'proposal' && titleProposals.has(entity)))) {
      const d = part('data');
      if (d) d[1].title = titleAt(d[0].title, d[1].title);
      if (Array.isArray(source.changes) && Array.isArray(out.changes)) {
        source.changes.forEach((c: unknown, n: number) => {
          const o = (out.changes as unknown[])[n];
          if (!c || typeof c !== 'object' || (c as { field?: unknown }).field !== 'title' || !o || typeof o !== 'object') return;
          for (const k of ['before', 'after']) (o as Record<string, unknown>)[k] = titleAt((c as Record<string, unknown>)[k], (o as Record<string, unknown>)[k]);
        });
      }
    }
    return out;
  };
  // Clés d'un objet (cinquième passage) : une clé suit la règle de tout texte, comme dans un JSON rangé en texte — une clé qui
  // porte un nom ou un titre relevé est remplacée (clé d'une colonne ou d'une section comprise). Deux clés qui tombent sur le
  // même texte restent deux clés : une clé inchangée garde son nom ; chaque clé remplacée déjà prise reçoit un suffixe
  // « (2) », « (3) »…, dans l'ordre des clés de l'objet. Lectures gardées (les clés se répètent d'une ligne à l'autre).
  const keyTexts = new Map<string, string>();
  const keyText = (k: string): string => {
    let to = keyTexts.get(k);
    if (to === undefined) {
      if (keyTexts.size >= 5000) keyTexts.clear();
      to = text(k);
      keyTexts.set(k, to);
    }
    return to;
  };
  const rekeyed = (out: Record<string, unknown>): Record<string, unknown> => {
    const keys = Object.keys(out);
    if (keys.every((k) => keyText(k) === k)) return out;
    const taken = new Set(keys.filter((k) => keyText(k) === k));
    return Object.fromEntries(
      keys.map((k): [string, unknown] => {
        const base = keyText(k);
        if (base === k) return [k, out[k]];
        let name = base;
        for (let n = 2; taken.has(name); n++) name = `${base} (${n})`;
        taken.add(name);
        return [name, out[k]];
      }),
    );
  };
  const deep = <T,>(value: T, key?: string): T => {
    if (typeof value === 'string') return (key === 'base64' ? value : text(value)) as T;
    if (Array.isArray(value)) return value.map((v) => deep(v)) as T;
    if (value && typeof value === 'object') {
      const id = (value as Record<string, unknown>).id;
      const table = columnOnly.size > 0 && typeof id === 'string' ? columnOnlyRows.get(id) : undefined;
      if (!table) return rekeyed(titled(value as Record<string, unknown>, Object.fromEntries(Object.entries(value).map(([k, v]) => [k, deep(v, k)])))) as T;
      // Ligne à mot gardé : ses colonnes d'abord ; une colonne qui recopie telle quelle un texte changé d'un JSON de la même
      // ligne (`file_path` = `remote.url`) prend le même texte.
      const copies = new Map<string, string>();
      const out = Object.entries(value).map(([k, v]): [string, unknown] => [k, typeof v === 'string' ? column(table, k, v, copies) : deep(v, k)]);
      const source = value as Record<string, unknown>;
      return rekeyed(Object.fromEntries(out.map(([k, v]) => [k, typeof source[k] === 'string' && !JSON_IDENTIFIER_COLUMNS[table]?.[k] && copies.has(source[k]) ? copies.get(source[k])! : v]))) as T;
    }
    return value;
  };
  const row = (table: string, source: Record<string, unknown>): Record<string, unknown> => {
    const withheld = WITHHELD_COLUMNS[table];
    if (!withheld) return source;
    if (table === 'sync_ops' && !(typeof source.state === 'string' && WITHHELD_SYNC_STATES.has(source.state))) return source;
    return Object.fromEntries(Object.entries(source).map(([k, v]) => [k, withheld.has(k) ? null : v]));
  };
  return {
    get persons() {
      return next - 1;
    },
    text,
    deep,
    row,
  };
}
