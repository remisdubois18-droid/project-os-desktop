/**
 * Liste des champs saisis par la personne, méthode par méthode (tranche T1c de la fiche `sync-documents`, §2.8 ; décision
 * D-SD-9 A ; responsable K). Le dossier de récupération ne verse d'une écriture de ce poste non retenue par l'équipe que
 * les champs déclarés ici **et réellement écrits** par l'opération ; jamais un autre champ des paramètres (liste blanche,
 * jamais une liste d'exclusions), jamais une valeur d'avant l'écriture.
 *
 * Une entrée par méthode :
 * - `create` : l'opération crée l'entité qu'elle décrit ; un champ déclaré présent dans les paramètres est versé si
 *   l'opération a bien créé son entité (`sync_ops.created_ids` non vide, lu dans la copie d'origine) ;
 * - `update` : l'opération modifie une entité existante ; un champ déclaré présent dans les paramètres n'est versé que si
 *   les changements de l'opération (`sync_ops.changes`, lus dans l'événement de sa transaction) portent sa **clé de
 *   changement** avec `normalize(before)` ≠ `after` ; la valeur versée est `after`, `before` n'est jamais versé. Clé par
 *   défaut : le chemin lui-même (`title` → `title`, `fields.*` → `fields.<clé>`) ; une clé peut être **paramétrée** par la
 *   valeur d'un autre paramètre (`roles.{roleKey}`). Normalisation déclarée de la méthode (`trim`, `trim-empty-null`) :
 *   sans elle, une valeur du point stockée sans `trim` (import, connecteur) et renvoyée telle quelle par un écran
 *   (`ItemEditor.tsx`, `ProjectSheet.tsx`) serait comptée écrite. Changements absents (opération qui touche plusieurs
 *   entités, ou bornée) : aucune valeur, seulement le libellé, la date et le motif (limite écrite) ;
 * - `whole` (« valeur entière », majeur 2 de la relecture de T1c) : méthode dont l'événement ne porte qu'un résumé (pas de
 *   changements par clé : réunions), mais qui **écrit tel quel** (normalisation déclarée) le paramètre saisi et **n'écrit
 *   rien** quand tous les paramètres qu'elle écrit (`writes`) égalent la valeur en place. Un champ déclaré est versé
 *   seulement si l'opération a écrit (au moins une transaction comptée : `sync_ops.transactions > 0`) **et** s'il est le
 *   **seul** paramètre de `writes` présent : il est alors forcément celui qui a changé. Plusieurs paramètres de `writes`
 *   présents : rien n'est versé (l'un d'eux peut être la valeur en place, renvoyée telle quelle) ;
 * - `none` : rien de saisi à verser (libellé, date, motif ; au plus le **nombre** d'éléments de tableaux nommés) ;
 * - `no-replicated-effect` : la méthode n'écrit que des données propres au poste (tables `stationTables`, dossiers
 *   `stationFileDirs`, coffre du poste) ou rien du tout : le réalignement ne lui retire aucun effet, aucune entrée.
 *
 * Classement initial (T1c) : toutes les méthodes d'écriture (nature `write` ou `admin` du catalogue d'accès) hors méthodes
 * du poste (`STATION_METHOD_PATTERNS`, jamais journalisées), modules sans `replication` compris (`documents.*`, `imports.*`,
 * `packs.*`, `studio.*` : journalisées « locales », `undeclared` ou `local-path`). Une méthode absente de la liste ne verse
 * rien (liste blanche) ; l'essai de structure `tests/integration/recovery-fields-inventory.test.ts` refuse une méthode non
 * classée, un champ absent du schéma de ses paramètres, une clé paramétrée par un paramètre absent. Chaque tranche qui
 * ajoute une méthode d'écriture la classe dans la même tranche (ordre de passage du registre). Les changements des
 * réunions ne sont pas tenus par leurs événements (résumé seul) : `meetings.updateNotes` et `meetings.updateAgendaPoint`
 * sont classées `whole` ; `meetings.saveMinutesDraft` (texte fusionné, sections non changées possibles),
 * `meetings.updateParticipant` et `meetings.setMeetingType` restent `none` : **limite écrite**, leur texte saisi n'est
 * gardé qu'au journal (`sync_ops.params`) tant que le module des réunions n'écrit pas ses changements par clé (demande à
 * la tranche des réunions, T0m).
 */
import { sameValue } from '../../../core/sync/conflicts';

/** Normalisation appliquée par la méthode avant d'écrire une valeur (comparée à `after`). */
export type RecoveryNormalize = 'trim' | 'trim-empty-null';

/** Champ saisi : chemin dans les paramètres, clé de changement (`update`), normalisation. */
export interface RecoveryFieldSpec {
  /** Chemin de premier niveau des paramètres ; `fields.*` : chaque clé de l'objet `fields`. */
  path: string;
  /** Clé de changement (`update`) : défaut le chemin ; `{param}` est remplacé par la valeur du paramètre nommé. */
  key?: string;
  normalize?: RecoveryNormalize;
}

export type RecoveryFields =
  | { kind: 'create'; fields: readonly (string | RecoveryFieldSpec)[]; counts?: readonly string[] }
  | { kind: 'update'; fields: readonly (string | RecoveryFieldSpec)[]; counts?: readonly string[] }
  | { kind: 'whole'; fields: readonly (string | RecoveryFieldSpec)[]; writes: readonly string[]; counts?: readonly string[] }
  | { kind: 'none'; counts?: readonly string[] }
  | { kind: 'no-replicated-effect'; reason: string };

const create = (...fields: (string | RecoveryFieldSpec)[]): RecoveryFields => ({ kind: 'create', fields });
const update = (...fields: (string | RecoveryFieldSpec)[]): RecoveryFields => ({ kind: 'update', fields });
const none = (counts?: readonly string[]): RecoveryFields => (counts ? { kind: 'none', counts } : { kind: 'none' });
const station = (reason: string): RecoveryFields => ({ kind: 'no-replicated-effect', reason });
const whole = (writes: readonly string[], ...fields: (string | RecoveryFieldSpec)[]): RecoveryFields => ({ kind: 'whole', fields, writes });
const trim = (path: string): RecoveryFieldSpec => ({ path, normalize: 'trim' });

const STATION_CONNECTION = 'n’écrit que les connexions de ce poste (`connector_connections`, `connector_links`, `connector_syncs`, dossier `files/connectors`), propres au poste';
const STATION_PROVIDER = 'n’écrit que les fournisseurs de ce poste (`provider_configs`, `provider_tests`, `provider_runs`, `provider_answers`) ou son coffre, propres au poste';
const STATION_HOSTING = 'point lancé sur ce poste (`hosting_local_point`, dossier du point hors de l’espace), propre au poste';
const STATION_RECORDING = 'enregistrements de ce poste (`recordings`, `recording_*` propres au poste, dossier `files/recordings`)';
const SECRET = 'coffre des secrets de ce poste : jamais dans l’espace';
const STATION_M365 = 'n’écrit que les comptes Microsoft 365 de ce poste et les traces de leurs envois (`connector_m365_accounts`, `connector_m365_sends`), propres au poste';
const READING = 'lecture seule (nature « administration » du catalogue) : aucune écriture';

/**
 * Classement des méthodes d'écriture. Ordre : modules du registre. `none` est le choix prudent quand la méthode écrit une
 * table répliquée sans saisie simple à verser (identifiants, choix, définitions entières).
 */
export const RECOVERY_FIELDS: Readonly<Record<string, RecoveryFields>> = {
  /* ------------------------------------------------------------ Noyau (`core`) */
  'methods.createDraft': create('key', 'version', 'name', 'appliesTo'),
  'methods.updateDraft': none(),
  'methods.deleteDraft': none(),
  'methods.archiveDraft': none(),
  'methods.restoreDraft': none(),
  'methods.publish': none(),
  'methods.deprecate': none(),
  'methods.reinstate': none(),
  'methods.importDefinition': none(),
  'projects.create': create('name', 'code', 'description', 'fields.*'),
  // `core/projects.ts` : nom et description `trim`, code `trim` ou nul (`params.code?.trim() || null`).
  'projects.update': update(trim('name'), { path: 'code', normalize: 'trim-empty-null' }, trim('description'), 'fields.*'),
  'projects.migrate': none(),
  'projects.close': none(),
  'projects.reopen': none(),
  'projects.archive': none(),
  'projects.unarchive': none(),
  'projects.delete': none(),
  'projects.restore': none(),
  'projects.revertMigration': none(),
  'projects.resolveLeftBehind': none(),
  'baselines.capture': create('label'),
  // Journalisée sous `baselines.apply` (S3 de `COLLAB_CONFLITS`) : même libellé saisi, créé par l'opération ; l'instantané n'est pas saisi.
  'baselines.apply': create('label'),
  'phases.decide': create('kind', 'comment', 'reserves'),
  // `core/phases.ts` : clé `phases.<phaseKey>.plannedEnd` (changement du projet, seule entité notifiée) ; majeur 1 de la
  // relecture de T1c (la clé par défaut `plannedEnd` n'était jamais écrite : la date saisie n'était jamais gardée).
  'phases.plan': update({ path: 'plannedEnd', key: 'phases.{phaseKey}.plannedEnd' }),
  // `core/phases.ts` : `person?.trim() || null`, clé `roles.<roleKey>` (changement de la seule entité notifiée, le projet).
  // COLLAB-S1-ROLES : le compte associé au rôle a sa propre clé `roles.<roleKey>.accountId` (conflit A6 présenté, valeur refusée versée).
  'phases.assignRole': update({ path: 'person', key: 'roles.{roleKey}', normalize: 'trim-empty-null' }, { path: 'accountId', key: 'roles.{roleKey}.accountId' }),
  'items.create': create('title', 'fields.*', 'phase'),
  // `core/items.ts` : titre `trim` ; champs et phase comparés tels quels.
  'items.update': update(trim('title'), 'fields.*', 'phase'),
  'items.transition': update({ path: 'to', key: 'state' }),
  // D1A : le rang d'une carte est un rangement, pas une saisie (ni conflit présenté ni valeur versée).
  'items.reorder': none(),
  // BAO-2 : le choix d'un parent n'est pas un texte saisi (rien à verser au dossier de récupération).
  'items.setParent': none(),
  'items.delete': none(),
  'items.restore': none(),
  'links.create': create('kind', 'dependencyType', 'lagDays'),
  'links.delete': none(),
  // GANTT-LIENS (D-258) : `core/links.ts` inscrit `dependencyType` et `lagDays` (valeurs effectives, jamais `NULL`) dans `changes`.
  'links.update': update('dependencyType', 'lagDays'),
  'proposals.create': none(),
  'proposals.accept': none(),
  'proposals.reject': none(),
  /* ------------------------------------------------------------ Atelier (`studio`, sans réplication) */
  'studio.importPack': none(),
  /* ------------------------------------------------------------ Réunions */
  'meetings.schedule': create('title', 'date', 'meetingType', 'phase', 'fields.*'),
  'meetings.setMeetingType': none(),
  // Mandat D-288, r3-avant : le lien d'accès peut porter un code de réunion ; rien n'est versé au dossier de récupération.
  'meetings.setAccess': none(),
  'meetings.savePrivateNotes': station('n’écrit que les notes privées de ce poste (`meeting_private_notes`), propres au poste (D-299)'),
  // `meetings/service.ts` : `generalNotes` écrit tel quel, rien si égal ; COLLAB-S2-REUNIONS : clé `generalNotes` dans
  // l'événement (changement de la seule entité notifiée, la réunion).
  'meetings.updateNotes': update('generalNotes'),
  'meetings.addAgendaPoint': create('title'),
  // `meetings/service.ts` : `title?.trim() || title en place`, `notes` tel quel, `uncertain` ; rien si tout est égal.
  // COLLAB-S2-REUNIONS : une clé par champ changé, préfixée par le point (`agenda.<id>.title|notes|uncertain`).
  'meetings.updateAgendaPoint': update({ path: 'title', key: 'agenda.{id}.title', normalize: 'trim' }, { path: 'notes', key: 'agenda.{id}.notes' }),
  'meetings.moveAgendaPoint': none(),
  'meetings.removeAgendaPoint': none(),
  'meetings.addParticipant': create('name', 'role', 'attendance'),
  'meetings.updateParticipant': none(),
  'meetings.removeParticipant': none(),
  // Le contenu de la pièce est versé à part (sorte `contents`) ; le nom du fichier est dans la référence.
  'meetings.addAttachment': create('fileRef'),
  'meetings.removeAttachment': none(),
  'meetings.restoreAttachmentFile': station('remet en place, depuis le magasin, le fichier d’une pièce déjà désignée : aucune ligne écrite'),
  'meetings.createProposal': create('title', 'fields.*', 'excerpt'),
  'meetings.acceptProposal': none(),
  'meetings.rejectProposal': none(),
  'meetings.generateMinutes': none(),
  'meetings.setMinutesMode': station('n’écrit que le choix du compte rendu de ce poste (`meeting_minutes_choice`), propre au poste'),
  'meetings.setSpokenMark': station('n’écrit que des données de ce poste : les repères de point (`meeting_spoken_marks`) et, au retrait, le refus du repère de séance (`meeting_session_mark_refusals`), propres au poste'),
  'meetings.logSession': station('n’écrit que le journal de séance de ce poste (`meeting_session_log`), propre au poste'),
  'meetings.saveMinutesDraft': none(),
  'meetings.publishMinutes': none(),
  /* ------------------------------------------------------------ Documents (DOC-1a : documents et versions répliqués ; DOC-2 : modèles) */
  // DOC-2 : `importTemplate`, `addFromLibrary`, `copyTemplate` et `importTemplateVersion` se journalisent sous
  // `documents.recordTemplate` / `documents.recordTemplateVersion` ; ces entrées ne concernent plus que les écritures « locales »
  // d'avant la mise à jour. Les autres gestes de modèles (`associate…`, `update…`, `setBindings`, `publish…`, `discard…`) sont
  // captés tels quels, sans saisie simple à verser (descriptions, correspondances, identifiants : `none`).
  'documents.importTemplate': create('name', 'description', 'sourcePath'),
  'documents.addFromLibrary': create('name'),
  'documents.copyTemplate': create('name'),
  'documents.associateTemplate': none(),
  'documents.dissociateTemplate': none(),
  'documents.setDeliverableTemplate': none(),
  'documents.importTemplateVersion': create('note', 'sourcePath'),
  'documents.updateTemplate': none(),
  'documents.setBindings': none(),
  'documents.publishTemplateVersion': none(),
  'documents.discardTemplateDraft': none(),
  'documents.generate': create('title', 'fields.*'),
  // `sourcePath` : chemin gardé sur ce poste seulement (fiche §2.8).
  'documents.importFile': create('title', 'fields.*', 'sourcePath'),
  'documents.importVersion': create('note', 'sourcePath'),
  // SCHEMAS (ajout) : créer un schéma et en enregistrer une version (le contenu est versé à part, sorte `contents`, comme un fichier importé).
  'documents.createDiagram': create('title', 'fields.*'),
  'documents.saveDiagramVersion': create('note'),
  'documents.saveNativeVersion': create('note'),
  'documents.syncExternal': none(),
  // DOC-1a : `generate` (nouveau document), `importFile` et le relevé d'un document se journalisent sous
  // `documents.recordCreation` / `documents.recordVersion` (rejeu seul, jamais saisies par un écran). Une création non
  // retenue verse le titre et les champs saisis (le fichier est versé à part, sorte `contents`) ; une version, seulement
  // le nombre de versions (note et fichier : sorte `contents`).
  'documents.recordCreation': create('title', 'fields.*'),
  'documents.recordVersion': none(['versions']),
  // DOC-2 : un modèle créé ou une version de modèle non retenu(e) par l'équipe verse le nom et la description saisis ; le fichier est versé
  // à part (sorte `contents`). La version d'un modèle existant ne verse que son libellé (note et fichier : sorte `contents`).
  'documents.recordTemplate': create('name', 'description'),
  'documents.recordTemplateVersion': none(),
  'documents.setArchived': none(),
  // Méthode désignante : la valeur reportée est lue dans une version du document, jamais versée (fiche §2.8).
  'documents.applyDivergence': none(),
  // P4B : réglage du poste, hors espace, jamais capturé.
  'documents.getFolder': none(),
  'documents.setFolder': none(),
  'documents.checkFolder': none(),
  /* ------------------------------------------------------------ Finance et portefeuille */
  'finance.setCapacity': update('capacity'),
  'portfolio.setCapacity': update('capacity'),
  /* BAO-4 — début du bloc du chantier (temps passés) */
  'timesheets.set': station('temps passés de ce poste (`timesheets_entries`), propres au poste tant que le partage en équipe est en pause : ni réplication ni capture'),
  'timesheets.setFor': station('temps passés de ce poste (`timesheets_entries`), propres au poste tant que le partage en équipe est en pause : ni réplication ni capture'),
  'timesheets.setRemaining': station('reste à faire réestimé sur ce poste (`timesheets_remaining`), propre au poste tant que le partage en équipe est en pause : ni réplication ni capture'),
  'timesheets.erasePerson': station('temps passés de ce poste (`timesheets_entries`), propres au poste tant que le partage en équipe est en pause : ni réplication ni capture'),
  // Relance D-264, R-c (m16) : réglage et visas propres au poste comme les temps.
  'timesheets.setReviewSettings': station('réglage de la validation des temps de ce poste (`timesheets_review_settings`), propre au poste tant que le partage en équipe est en pause : ni réplication ni capture'),
  'timesheets.approve': station('visa des temps de ce poste (`timesheets_visas`), propre au poste tant que le partage en équipe est en pause : ni réplication ni capture'),
  'timesheets.unapprove': station('visa ou refus des temps de ce poste (`timesheets_visas`), propre au poste tant que le partage en équipe est en pause : ni réplication ni capture'),
  'timesheets.refuse': station('refus des temps de ce poste (`timesheets_visas`), propre au poste tant que le partage en équipe est en pause : ni réplication ni capture'),
  /* BAO-4 — fin du bloc du chantier */
  /* ------------------------------------------------------------ BAO-5 — Ressources (tables propres au poste `resources_rates`, `resources_assignments`, `resources_known_people`), début du bloc */
  'resources.setRate': station('taux des personnes de ce poste (`resources_rates`, `resources_known_people`), propres au poste tant que le partage en équipe est en pause : ni réplication ni événement répliqué ; jamais un montant versé'),
  'resources.assign': station('affectations de ce poste (`resources_assignments`, `resources_known_people`), propres au poste tant que le partage en équipe est en pause : ni réplication ni événement répliqué'),
  /* ------------------------------------------------------------ BAO-5 — fin du bloc */
  // --- Chantier BAO-17 (D-259) : priorités du portefeuille. Critère : changements par clé (nom, poids, sens) à l'événement.
  // Mise de côté : un choix, rien de saisi. Note : l'événement ne porte ni note ni critère (Q2), rien à verser. ---
  'portfolio.saveCriterion': update(trim('name'), 'weight', 'direction'),
  'portfolio.archiveCriterion': none(),
  'portfolio.setScore': none(),
  // --- Fin du bloc BAO-17. ---
  // CAL-b : jours de l'équipe, valeurs absolues d'une liste de dates (rythme, fermetures) : rien de simple à verser, comme une définition entière.
  'workcal.setTeam': none(),
  // CAL-c : jours d'une personne, valeurs absolues d'une liste de dates et de rythmes datés : rien de simple à verser, jamais un nom ni une date.
  'workcal.setPerson': none(),
  // --- BAO-27 (D-259) : demandes d'absence propres au poste (méthodes non captées, jamais envoyées au point) : rien à verser.
  'workcal.leaveRequest': none(),
  'workcal.leaveWithdraw': none(),
  'workcal.leaveDecide': none(),
  // --- Fin du bloc BAO-27. ---
  /* ------------------------------------------------------------ Imports (REP-IMP : `execute` journalisée sous `apply`) */
  'imports.execute': create('sourcePath'),
  'imports.apply': none(['rows']),
  'imports.revert': none(),
  'imports.recordDocuments': none(['results']),
  'imports.mappings.save': none(['entries']),
  'imports.mappings.delete': none(),
  /* ------------------------------------------------------------ Extensions (registre ni répliqué ni propre au poste) */
  'extensions.install': none(),
  'extensions.disable': none(),
  'extensions.enable': none(),
  'extensions.uninstall': none(),
  'extensions.create': none(),
  'extensions.grant': station('accords de l’extension sur ce poste (`extension_grants`), propres au poste'),
  'extensions.revoke': station('accords de l’extension sur ce poste (`extension_grants`), propres au poste'),
  'extensions.run': none(),
  'extensions.stop': station('exécution sur ce poste (`extension_runs`), propre au poste'),
  'extensions.setPolicy': none(),
  'extensions.panelAction': none(),
  /* ------------------------------------------------------------ Connecteurs (méthode par méthode selon ses tables) */
  'connectors.create': station(STATION_CONNECTION),
  'connectors.update': station(STATION_CONNECTION),
  'connectors.archive': station(STATION_CONNECTION),
  'connectors.testRemote': station(STATION_CONNECTION),
  'connectors.setPolicy': station(STATION_CONNECTION),
  'connectors.rekeyLinks': station(STATION_CONNECTION),
  // Relevé appliqué : objets créés ou modifiés (tables répliquées du noyau).
  'connectors.apply': none(),
  'connectors.run': none(),
  'connectors.setSecret': station(SECRET),
  'connectors.clearSecret': station(SECRET),
  // Messagerie : `connector_mail_*`, ni répliquées ni propres au poste (reprises de l'état servi au réalignement).
  'connectors.mailCreate': none(),
  'connectors.mailArchive': none(),
  'connectors.mailSetSecret': station(SECRET),
  'connectors.mailTest': none(),
  'connectors.mailMessages': none(),
  'connectors.mailPropose': none(),
  'connectors.mailPreviewSend': none(),
  'connectors.mailSend': none(),
  // CONN-M365 (2026-11-18) : comptes Microsoft 365 et traces d'envoi (`connector_m365_*`), propres au poste ; jetons au coffre.
  'connectors.m365Create': station(STATION_M365),
  'connectors.m365Archive': station(STATION_M365),
  'connectors.m365Connect': station(SECRET),
  'connectors.m365Disconnect': station(SECRET),
  'connectors.m365Test': station(STATION_M365),
  // Relevé d'agenda : fichier hors de l'espace et connexion d'agenda entrant de ce poste ; rien dans le projet avant `connectors.apply`.
  'connectors.m365Agenda': station(STATION_CONNECTION),
  'connectors.m365InvitePreview': station(READING),
  // Envois : trace propre au poste et événement d'historique du projet (résumé sans le texte) — rien de saisi à verser.
  'connectors.m365InviteSend': none(),
  'connectors.m365MailPreview': station(READING),
  'connectors.m365MailSend': none(),
  /* ------------------------------------------------------------ Accès */
  'access.enableTeam': none(),
  'access.disableTeam': none(),
  'access.selectAccount': station('choix du compte sur ce poste (`access_local_choices`), propre au poste'),
  'access.leaveAccount': station('choix du compte sur ce poste (`access_local_choices`), propre au poste'),
  'access.setAccountCode': station(SECRET),
  'access.clearAccountCode': station(SECRET),
  'access.setStationPolicy': station('réglage de ce poste (`access_station_settings`), propre au poste'),
  'access.issueInvitation': station(SECRET),
  'access.revokeInvitation': station('invitation de ce poste (`access_station_settings`, coffre), propre au poste'),
  'access.claimAccount': station(SECRET),
  'access.generateRecoveryKey': station(SECRET),
  'access.confirmRecoveryKey': station(SECRET),
  'access.recoverAdministrator': station(SECRET),
  'access.revokeRecoveryKey': station('clé de récupération de ce poste (`access_station_settings`), propre au poste'),
  'access.catalog': station(READING),
  'access.presets': station(READING),
  'access.accounts': station(READING),
  'access.roles': station(READING),
  'access.assignments': station(READING),
  'access.effective': station(READING),
  'access.createAccount': create('name', 'note'),
  'access.updateAccount': update('name', 'note', 'active', 'managerId'),
  'access.createRole': create('name', 'description'),
  'access.updateRole': update('name', 'description'),
  'access.deleteRole': none(),
  'access.assign': none(),
  'access.unassign': none(),
  // Partage simple d'un projet (P1a) : la liste des accès n'est pas un champ saisi ; le motif d'un transfert est gardé au journal.
  'access.projectShares': station(READING),
  'access.shareProject': none(),
  'access.transferProjectOwner': none(),
  'access.ownerlessProjects': station(READING),
  /* ------------------------------------------------------------ Fournisseurs et assistants */
  'providers.create': station(STATION_PROVIDER),
  'providers.update': station(STATION_PROVIDER),
  'providers.archive': station(STATION_PROVIDER),
  'providers.test': station(STATION_PROVIDER),
  'providers.enable': station(STATION_PROVIDER),
  'providers.disable': station(STATION_PROVIDER),
  'providers.setKey': station(SECRET),
  'providers.clearKey': station(SECRET),
  // Propositions créées dans le projet (table répliquée du noyau).
  'providers.run': none(),
  'providers.transcribe': station(STATION_RECORDING),
  'providers.ask': station(STATION_PROVIDER),
  'providers.deleteAnswer': station(STATION_PROVIDER),
  // AP-T15 : réglage des données envoyées à l'IA et accord par classe, propres au poste tant que le réglage n'est pas répliqué.
  'assistantSettings.setDataClasses': station('n’écrit que le réglage des données envoyées à l’IA de ce poste (`provider_data_settings`, `provider_data_consents`), propre au poste tant qu’il n’est pas répliqué'),
  'assistantSettings.acceptDataClasses': station('n’écrit que l’accord par classe d’une connexion de ce poste (`provider_data_consents`), propre au poste'),
  // IA-ANON : la marque « rempli par l'assistant » est propre au poste ; l'écriture du champ est un `items.update` imbriqué, classé à son nom.
  'assistantFill.fill': station('n’écrit elle-même que la marque et la trace de l’envoi de ce poste (`provider_fills`, sans valeur) ; le champ est écrit par l’appel imbriqué `items.update`'),
  'assistantFill.formulaPreview': station('n’écrit rien : aperçu d’une demande de formule'),
  'assistantFill.formula': station('n’écrit rien : rend une proposition de formule à l’écran, appliquée ensuite au brouillon par le Studio'),
  'assistantFill.formulaRuns': station('n’écrit rien : lecture des traces des demandes de formule de ce poste (`provider_formula_runs`), sans contenu'),
  'assistantFill.undo': station('n’écrit elle-même que la date d’annulation de la marque de ce poste (`provider_fills`) ; la valeur d’avant est remise par l’appel imbriqué `items.update`'),
  /* ------------------------------------------------------------ Enregistrements */
  'recordings.setNotice': station(STATION_RECORDING),
  'recordings.setRetention': station(STATION_RECORDING),
  'recordings.setAutoRetention': station(STATION_RECORDING),
  'recordings.applyRetention': station(STATION_RECORDING),
  'recordings.recordConsent': station(STATION_RECORDING),
  'recordings.importAudio': station(STATION_RECORDING),
  'recordings.importTranscript': station(STATION_RECORDING),
  'recordings.transcribe': station(STATION_RECORDING),
  'recordings.correctTranscript': station(STATION_RECORDING),
  'recordings.cancelTranscription': station(STATION_RECORDING),
  'recordings.setMeasure': station(STATION_RECORDING),
  'recordings.redeemSendConsent': station(STATION_RECORDING),
  'recordings.startCapture': station(STATION_RECORDING),
  'recordings.appendCapture': station(STATION_RECORDING),
  'recordings.pauseCapture': station(STATION_RECORDING),
  'recordings.resumeCapture': station(STATION_RECORDING),
  'recordings.stopCapture': station(STATION_RECORDING),
  'recordings.abortCapture': station(STATION_RECORDING),
  'recordings.recoverCapture': station(STATION_RECORDING),
  'recordings.testMicrophone': station('n’écrit rien : arme le micro du poste 30 s au plus pour un test (r3-micro), sans ligne, fichier ni événement'),
  // Propositions créées dans le projet (table répliquée du noyau).
  'recordings.extractActions': none(),
  'recordingShares.setAuthorization': none(),
  'recordingShares.requestGrant': none(),
  'recordingShares.decideGrant': none(),
  'recordingShares.publish': none(),
  'recordingShares.stop': none(),
  'recordingShares.stopAsManager': none(),
  'recordingShares.purge': none(),
  'recordingShares.purgeAsManager': none(),
  'recordingShares.setAutoRetention': none(),
  'recordingShares.publishProposals': none(['proposals']),
  'recordingShares.preview': station('copie reçue sur ce poste (`recording_share_contents`), propre au poste'),
  'recordingShares.retireNow': station('copie reçue sur ce poste (`recording_share_contents`), propre au poste'),
  /* ------------------------------------------------------------ Packs d'éléments (DOC-3 : `create` et `import` journalisées sous `record`) */
  // Le pack du perdant d'une même clé et version (refus du point) est gardé par son contenu entier (`content` : workflows,
  // formulaires, références de modèles) ; clé, version et nom restent au journal (`sync_ops.params`) : limite écrite.
  'packs.record': whole(['content'], 'content'),
  // Journalisées sous `packs.record` : seule une écriture `local` d'avant la mise à jour porte encore leur nom (rien à verser).
  'packs.create': none(),
  'packs.import': none(),
  /* ------------------------------------------------------------ Point lancé sur ce poste */
  'hosting.createLocal': station(STATION_HOSTING),
  'hosting.startLocal': station(STATION_HOSTING),
  'hosting.stopLocal': station(STATION_HOSTING),
  'hosting.renewBootstrapToken': station(STATION_HOSTING),
  'hosting.forgetLocal': station(STATION_HOSTING),
  'hosting.backupPoint': station(STATION_HOSTING),
  'hosting.restorePoint': station(STATION_HOSTING),
  /* ------------------------------------------------------------ Disposition de l'interface */
  // `ui_preferences` et `ui_team_templates` ne sont ni répliquées ni propres au poste : reprises de l'état servi.
  'ui.setPreferences': none(),
  'ui.resetPreferences': none(),
  'ui.adoptTemplate': none(),
  'ui.setStationPreferences': station('préférences de ce poste (`ui_station_preferences`), propres au poste'),
  'ui.publishTeamTemplate': none(),
  'ui.retireTeamTemplate': none(),
  /* ------------------------------------------------------------ Listes à cocher (P3b, table répliquée `checklist_items`) */
  'checklist.add': create('text'),
  // `checklists/service.ts` : `text` écrit `trim`, rien si égal au texte en place (événement sans changements par clé).
  'checklist.rename': whole(['text'], trim('text')),
  'checklist.toggle': none(),
  'checklist.remove': none(),
  'checklist.move': none(),
  // T7a : `addList` écrit le titre (`trim`) ; `renameList` le remplace en entier (rien si égal) ; les autres ne portent aucun champ.
  'checklist.addList': create('title'),
  'checklist.renameList': whole(['title'], trim('title')),
  'checklist.removeList': none(),
  'checklist.moveList': none(),
  // T7b : `setDetails` écrit toujours les deux valeurs (responsable et échéance, absolues) : aucun champ n'est versé seul (`none`, limite écrite) ; `markConverted` ne saisit rien.
  'checklist.setDetails': none(),
  'checklist.markConverted': none(),
  /* ------------------------------------------------------------ SONDAGES (D-258) — sondages d'un projet (`survey_defs`, `survey_responses` répliquées ; bulletins propres au poste) */
  // Rien du contenu d'une réponse n'est jamais versé : `survey.answer` est `none`. Le résultat figé d'une clôture n'est pas saisi.
  'survey.create': none(),
  'survey.update': none(),
  'survey.copy': none(),
  'survey.open': none(),
  'survey.close': none(),
  'survey.remove': none(),
  'survey.answer': none(),
  'survey.removeResponse': none(),
  'survey.recordClosing': none(),
  'survey.castBallot': station('bulletins anonymes de ce poste (`survey_ballot_answers`, `survey_ballot_counts`), propres au poste de l’urne : ni réplication, ni capture, ni événement'),
  'survey.responses': station('n’écrit rien : lecture des réponses nominatives, classée « écriture » pour suivre le droit de modifier le projet'),
  'survey.exportResponses': station('n’écrit rien dans l’espace : fichier exporté à un emplacement choisi, hors de l’espace'),
  'survey.exportForm': station('n’écrit rien dans l’espace : fichier de questionnaire écrit à un emplacement choisi'),
  // Journalisée sous `survey.answer` (rien du contenu d'une réponse n'est versé).
  'survey.importResponse': none(),
  'survey.checkUrn': station('n’écrit rien : vérification avant l’ouverture d’une urne'),
  /* ------------------------------------------------------------ BAO-21 (D-259) : marque « vu » de « Pour vous », table du poste `activity_seen` */
  'activity.markSeen': station('marque « vu » de « Pour vous » de ce poste et de ce compte (`activity_seen`), propre au poste : ni réplication ni événement'),
  // Étape 3 (D-274) : circuit de visa d'un document (tables répliquées `doc_review_circuits`, `doc_review_reviewers`). Ouvrir ne
  // saisit que des choix (version, relecteurs, date) ; un visa saisit son motif, la cause d'un changement, la source d'un visa reçu.
  'docReview.open': create('dueOn'),
  'docReview.giveVisa': create('reason'),
  'docReview.changeVisa': create('reason', 'cause', 'source', 'receivedOn'),
  'docReview.inscribeVisa': create('reason', 'source', 'receivedOn'),
  'docReview.close': none(),
  'docReview.withdraw': none(),
  /* ------------------------------------------------------------ Fin du bloc BAO-21 */
  /* ------------------------------------------------------------ BAO-22 (D-259) : analyses d'un projet (table répliquée `analyses`) */
  // `analyses/service.ts` : `create` écrit le titre (`trim`) et le contenu ; `update` porte ses changements par clé (`title`,
  // `data`, contenu entier) ; archiver et restaurer ne saisissent rien.
  'analysis.create': create(trim('title'), 'data'),
  'analysis.update': update(trim('title'), 'data'),
  'analysis.archive': none(),
  'analysis.restore': none(),
  /* ------------------------------------------------------------ Colonnes du tableau Kanban (D1B, tables répliquées `board_*`) */
  // `boards/service.ts` : `label` écrit `trim` ; ces événements n'ont pas de `changes` (résumé seul) : `create`, `whole` ou
  // `none`, jamais `update`. `board.updateColumn` et `board.setDisplay` porteraient un libellé saisi (`whole`), mais l'essai
  // `tests/unit/recovery-fields-ecrans.test.ts` fige la liste des méthodes `whole` à deux entrées (fichier d'un autre
  // responsable, « Demandes » 2 de D1B) : classées `none` en attendant ; le libellé refusé au rejeu n'est alors gardé qu'au
  // journal de synchronisation (`sync_ops.params`), pas dans le dossier de récupération (limite écrite).
  'board.createColumn': create('label'),
  'board.createColumns': none(['columns']),
  'board.updateColumn': none(),
  'board.setDisplay': none(),
  'board.removeColumn': none(),
  'board.placeCard': none(),
  'board.setDone': none(),
  // T4a : listes d'identifiants, aucune saisie de texte à verser au dossier de récupération.
  'board.archiveCards': none(),
  'board.restoreCards': none(),
  'board.archiveColumn': none(),
  'board.restoreColumn': none(),
  'board.archiveColumnCards': none(),
  'board.moveAllCards': none(),
  // T5a : identifiants et rangs seulement, aucune saisie de texte à verser au dossier de récupération.
  'board.moveCards': none(),
  'board.sortColumn': none(),
  // T6c : porte un nom saisi (le nom de la colonne copiée), comme `board.createColumn`.
  'board.copyColumn': create('label'),
  // T5b : le titre d'un modèle refusé au rejeu est gardé au dossier de récupération ; archiver et restaurer ne portent que des identifiants.
  'board.saveTemplate': create('title'),
  'board.archiveTemplate': none(),
  'board.restoreTemplate': none(),
  'board.setIntakeColumn': none(),
  'board.resetDisplay': none(),
  // D2a : valeur numérique bornée, aucune saisie de texte à verser au dossier de récupération.
  'board.setLimit': none(),
  // l3-6 (D-293) : un booléen, aucune saisie de texte à verser au dossier de récupération.
  'board.setStatusChoice': none(),
  /* ------------------------------------------------------------ Étiquettes d'un projet (D2a, tables répliquées `labels`, `label_assignments`) */
  // `labels/service.ts` : `name` écrit `trim` ; ces événements n'ont pas de `changes` (résumé seul) : `create`, `whole` ou `none`.
  // `label.update` porterait un nom saisi (`whole`), mais l'essai `tests/unit/recovery-fields-ecrans.test.ts` fige la liste des
  // méthodes `whole` à deux entrées (fichier d'un autre responsable, comme `board.updateColumn` de D1B) : classée `none` en
  // attendant ; le nom refusé au rejeu n'est alors gardé qu'au journal de synchronisation (`sync_ops.params`), pas dans le
  // dossier de récupération (limite écrite).
  'label.create': create('name'),
  'label.update': none(),
  'label.attach': none(),
  'label.detach': none(),
  'label.setOnCards': none(),
  'label.remove': none(),
  /* ------------------------------------------------------------ Commentaires d'une carte (D2B, table répliquée `card_comments`) */
  // `comments/service.ts` : `text` écrit `trim` (fins de ligne ramenées à `\n`), rien si égal au texte en place. Le texte tapé
  // et refusé au rejeu (commentaire supprimé entre-temps, droit retiré) est versé au dossier de récupération.
  'comment.add': create('text'),
  'comment.edit': whole(['text'], trim('text')),
  'comment.remove': none(),
  /* ------------------------------------------------------------ Pièces jointes d'une carte (D2B, table répliquée `card_files`) */
  // Comme `meetings.addAttachment` : le fichier est gardé par son contenu (`fileRef`), jamais un texte saisi.
  'cardfile.add': create('fileRef'),
  'cardfile.remove': none(),
  /* ------------------------------------------------------------ Modèles de tableau (T9b, table propre au poste `board_models`) */
  'boardmodel.save': station('modèle de tableau du poste et du compte (`board_models`), propre au poste : ni réplication ni fichier du projet'),
  'boardmodel.archive': station('modèle de tableau du poste et du compte (`board_models`), propre au poste : ni réplication ni fichier du projet'),
  'boardmodel.restore': station('modèle de tableau du poste et du compte (`board_models`), propre au poste : ni réplication ni fichier du projet'),

  /* ------------------------------------------------------------ Boutons du Kanban (T11a, tables répliquées `automation_*`) */
  // `saveButton` : le nom tapé est versé au dossier de récupération s'il est refusé au rejeu ; les gestes sont des choix de menu (aucun texte
  // libre hors le commentaire fixe, gardé dans la définition du bouton). Les autres méthodes ne portent que des identifiants et des valeurs absolues.
  'automation.saveButton': create('title'),
  'automation.archiveButton': none(),
  'automation.restoreButton': none(),
  'automation.setPaused': none(),
  'automation.beginRun': none(),
  'automation.finishRun': none(),
  'automation.markUndone': none(),
  'automation.setDueRepeat': none(),
  'automation.saveRepeat': none(),
  'automation.archiveRepeat': none(),
  'automation.restoreRepeat': none(),

  /* ------------------------------------------------------------ Règles automatiques du Kanban (T12a, tables répliquées `automation_rules`, `rule_runs`) */
  // Le nom tapé d'une règle est versé au dossier de récupération s'il est refusé au rejeu ; le reste est un choix de menu ou un identifiant.
  'rule.create': create('name'),
  'rule.update': create('name'),
  'rule.archive': none(),
  'rule.restore': none(),
  'rule.begin': none(),
  'rule.finish': none(),
  'rule.skip': none(),
  'rule.setCap': none(),
  'rule.claimFired': none(),
  // Fichier du projet (F1A) : n'écrit qu'un fichier hors de l'espace ; ne s'exécute jamais en équipe (aucun réalignement à alimenter).
  'projectfile.apply': station('refuse un espace d’équipe : n’écrit que dans un espace individuel, jamais répliqué ni réaligné'),
  'projectfile.inspect': station('lecture seule d’un fichier de ce poste : aucune écriture'),
  'projectfile.build': station('n’écrit qu’un fichier hors de l’espace, sur ce poste, et refuse un espace d’équipe : aucune écriture répliquée'),
  // F2 : la liste ne lit que des en-têtes de ce poste ; le dépôt n'écrit qu'un fichier dans le dossier partagé et un événement propre au poste.
  'projectfile.relays': station('lecture seule de la table du poste des relais de projets : aucune écriture'),
  'projectfile.take': station('refuse un espace d’équipe : n’écrit que dans un espace individuel (projet, ligne de la table du poste, événements d’historique), jamais répliqué ni réaligné'),
  'projectfile.handBack': station('n’écrit qu’un fichier dans le dossier partagé de ce poste, la table du poste des relais et un événement propre au poste ; refuse un espace d’équipe : aucune écriture répliquée'),
  'projectfile.reclaim': station('n’écrit que la table du poste des relais et un événement propre au poste ; refuse un espace d’équipe : aucune écriture répliquée'),
  'projectfile.confirmLentWrite': station('n’écrit qu’un événement propre au poste (trace de la confirmation) et un accord en mémoire de la session ; refuse un espace d’équipe : aucune écriture répliquée'),
  'projectfile.endNotices': station('lecture seule des en-têtes du dossier partagé de ce poste : aucune écriture, aucune ligne créée'),
  'projectfile.dismissEndNotice': station('n’écrit que les réglages du poste (message fermé) : aucune ligne de l’espace, aucune écriture répliquée'),
  'projectfile.extend': station('n’écrit que la table du poste des relais et un événement propre au poste ; refuse un espace d’équipe : aucune écriture répliquée'),
  'projectfile.givePreview': station('lecture seule : fabrique le fichier en mémoire sans rien écrire'),
  'projectfile.give': station('n’écrit qu’un fichier dans le dossier partagé de ce poste, une ligne de la table du poste des relais (et y ferme la ligne par laquelle ce poste tenait ce projet, reçu par un don définitif ou repris), un événement propre au poste et, pour un prêt, la copie des jours de travail portés par le prêt dans une table de l’espace jamais répliquée ni servie par le point, sans événement (un don définitif retire l’ancienne copie de ce projet ; un échec rétablit celle d’avant) ; refuse un espace d’équipe : aucune écriture répliquée'),
  'projectfile.signer': station('lecture seule du coffre et de la table du poste : ne crée jamais de clé, aucune écriture'),
  'projectfile.createSigner': station('n’écrit que le coffre de ce poste (sceau, jamais dans l’espace, une sauvegarde ni un export) ; refuse un espace d’équipe : aucune écriture répliquée'),
  'projectfile.signers': station('lecture seule de la table du poste des personnes reconnues : aucune écriture'),
  'projectfile.recognize': station('n’écrit que la table du poste des personnes reconnues et un événement propre au poste ; refuse un espace d’équipe : aucune écriture répliquée'),
  'projectfile.retire': station('n’écrit que la table du poste des personnes reconnues et un événement propre au poste ; refuse un espace d’équipe : aucune écriture répliquée'),
  'projectfile.refreshOwn': station('refait des fichiers du dossier partagé que ce poste a lui-même fabriqués (aucune écriture dans l’espace, hors le coffre de ce poste) ; refuse un espace d’équipe : aucune écriture répliquée'),
  'projectfile.list': station('lecture seule des en-têtes du dossier partagé de ce poste : aucune écriture'),
  'projectfile.deposit': station('n’écrit qu’un fichier dans le dossier partagé de ce poste et un événement propre au poste ; refuse un espace d’équipe : aucune écriture répliquée'),
  /* ------------------------------------------------------------ Communications (COM-1b ; copie : lecture, aucune entrée) */
  'communications.create': create('title', 'subject', 'body'),
  // Le contenu vient du standard de la bibliothèque, pas d'une saisie : rien à verser.
  'communications.copyStandard': none(),
  'communications.update': update('title', 'subject', 'body'),
  'communications.archive': none(),
  /* ------------------------------------------------------------ BAO-7 — Points d'avancement (`progress_reports`) ; ajouts seulement */
  // `report.create` se journalise sous `report.record` : seul le commentaire est saisi (la météo est un choix, le cliché est pris par le serveur).
  'report.create': create('weatherNote'),
  'report.record': create('weatherNote'),
  // L'événement porte ses changements par clé (`weather`, `weatherNote`).
  'report.update': update('weatherNote'),
  'report.remove': none(),
  /* ------------------------------------------------------------ BAO-9 — Phrase d'envoi du compte rendu (`mailsend_phrases`, relance D-264/D-265, R-2) ; ajouts seulement */
  // L'événement porte le changement de la clé `body` (texte saisi, enregistré tel quel ; `null` : réglage retiré).
  'mailsend.setProjectPhrase': update('body'),
  'mailsend.setWorkspacePhrase': update('body'),
  /* ------------------------------------------------------------ RES-PERS — Liste des personnes (tables propres au poste `people`, `people_aliases`) */
  'people.add': station('liste des personnes de ce poste (`people`, `people_aliases`), propre au poste tant que le partage en équipe est en pause : ni réplication ni événement'),
  'people.rename': station('liste des personnes de ce poste (`people`, `people_aliases`), propre au poste tant que le partage en équipe est en pause : ni réplication ni événement'),
  'people.setAccount': station('liste des personnes de ce poste (`people`, `people_aliases`), propre au poste tant que le partage en équipe est en pause : ni réplication ni événement'),
  'people.remove': station('liste des personnes de ce poste (`people`, `people_aliases`), propre au poste tant que le partage en équipe est en pause : ni réplication ni événement'),
  'people.merge': station('liste des personnes de ce poste (`people`, `people_aliases`), propre au poste tant que le partage en équipe est en pause : ni réplication ni événement'),
  'people.unmerge': station('liste des personnes de ce poste (`people`, `people_aliases`), propre au poste tant que le partage en équipe est en pause : ni réplication ni événement'),
  // RES-PERS2 — refus mémorisés (« deux personnes différentes »), table propre au poste `people_distinct`.
  'people.markDistinct': station('liste des personnes de ce poste (`people`, `people_aliases`, `people_distinct`), propre au poste tant que le partage en équipe est en pause : ni réplication ni événement'),
  'people.unmarkDistinct': station('liste des personnes de ce poste (`people`, `people_aliases`, `people_distinct`), propre au poste tant que le partage en équipe est en pause : ni réplication ni événement'),
};

/** Changement d'une opération (`sync_ops.changes`). */
export interface RecoveryChange {
  key: string;
  before: unknown;
  after: unknown;
}

const specOf = (f: string | RecoveryFieldSpec): RecoveryFieldSpec => (typeof f === 'string' ? { path: f } : f);

/** Valeur normalisée comme la méthode l'écrit (chaînes seulement). */
function normalized(v: unknown, how: RecoveryNormalize | undefined): unknown {
  if (typeof v !== 'string' || !how) return v ?? null;
  const t = v.trim();
  return how === 'trim-empty-null' && t === '' ? null : t;
}

const same = (a: unknown, b: unknown): boolean => sameValue(a ?? null, b ?? null);

/** Clé de changement d'un champ `update`, paramètres substitués ; `null` si un paramètre nommé manque. */
export function changeKeyOf(spec: RecoveryFieldSpec, params: Record<string, unknown>): string | null {
  const template = spec.key ?? spec.path;
  let missing = false;
  const key = template.replace(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_, name: string) => {
    const v = params[name];
    if (typeof v !== 'string' && typeof v !== 'number') {
      missing = true;
      return '';
    }
    return String(v);
  });
  return missing ? null : key;
}

/** Paramètres nommés dans une clé paramétrée (`roles.{roleKey}` → `roleKey`). */
export function keyParamsOf(spec: RecoveryFieldSpec): string[] {
  return [...(spec.key ?? '').matchAll(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g)].map((m) => m[1]!);
}

/** Champs déclarés d'une entrée (vide pour `none` et `no-replicated-effect`). */
export function declaredFieldsOf(entry: RecoveryFields): RecoveryFieldSpec[] {
  return entry.kind === 'create' || entry.kind === 'update' || entry.kind === 'whole' ? entry.fields.map(specOf) : [];
}

/**
 * Valeurs saisies d'une opération à verser au dossier de récupération : seuls les champs déclarés pour sa méthode, et
 * seulement ceux que l'opération a réellement écrits (règle en tête du fichier). Méthode non classée : rien (liste
 * blanche). `counts` : nombre d'éléments des tableaux déclarés.
 */
export function enteredValues(
  method: string,
  rawParams: unknown,
  facts: { created: boolean; changes: readonly RecoveryChange[] | null; transactions?: number },
): { values: Record<string, unknown>; counts: Record<string, number> } {
  const values: Record<string, unknown> = {};
  const counts: Record<string, number> = {};
  const entry = Object.prototype.hasOwnProperty.call(RECOVERY_FIELDS, method) ? RECOVERY_FIELDS[method]! : null;
  const params = rawParams !== null && typeof rawParams === 'object' && !Array.isArray(rawParams) ? (rawParams as Record<string, unknown>) : null;
  if (!entry || !params || entry.kind === 'no-replicated-effect') return { values, counts };
  for (const c of entry.counts ?? []) {
    const v = params[c];
    if (Array.isArray(v)) counts[c] = v.length;
  }
  if (entry.kind === 'none') return { values, counts };
  if (entry.kind === 'whole') {
    // Écrit au moins une fois, et seul paramètre écrit présent : c'est lui qui a changé ; valeur telle que la méthode l'écrit.
    if (!(Number(facts.transactions ?? 0) > 0)) return { values, counts };
    const present = entry.writes.filter((w) => params[w] !== undefined);
    if (present.length !== 1) return { values, counts };
    const spec = entry.fields.map(specOf).find((f) => f.path === present[0]);
    if (spec) values[spec.path] = normalized(params[spec.path], spec.normalize);
    return { values, counts };
  }
  const fieldsParam = params.fields !== null && typeof params.fields === 'object' && !Array.isArray(params.fields) ? (params.fields as Record<string, unknown>) : {};
  if (entry.kind === 'create') {
    if (!facts.created) return { values, counts };
    for (const spec of entry.fields.map(specOf)) {
      if (spec.path === 'fields.*') {
        for (const [k, v] of Object.entries(fieldsParam)) if (v !== undefined) values[`fields.${k}`] = v;
      } else if (params[spec.path] !== undefined) values[spec.path] = params[spec.path];
    }
    return { values, counts };
  }
  // `update` : la clé de changement doit porter une valeur réellement changée.
  if (!facts.changes) return { values, counts };
  const byKey = new Map(facts.changes.map((c) => [c.key, c]));
  const written = (key: string, how: RecoveryNormalize | undefined): RecoveryChange | null => {
    const c = byKey.get(key);
    return c && !same(normalized(c.before, how), c.after) ? c : null;
  };
  for (const spec of entry.fields.map(specOf)) {
    if (spec.path === 'fields.*') {
      for (const k of Object.keys(fieldsParam)) {
        const c = written(`fields.${k}`, spec.normalize);
        if (c) values[`fields.${k}`] = c.after ?? null;
      }
      continue;
    }
    if (params[spec.path] === undefined) continue;
    const key = changeKeyOf(spec, params);
    if (key === null) continue;
    const c = written(key, spec.normalize);
    if (c) values[key] = c.after ?? null;
  }
  return { values, counts };
}

/** Vrai si la méthode n'a aucun effet répliqué que le réalignement retirerait (aucune entrée `operation`). */
export function hasNoReplicatedEffect(method: string): boolean {
  return Object.prototype.hasOwnProperty.call(RECOVERY_FIELDS, method) && RECOVERY_FIELDS[method]!.kind === 'no-replicated-effect';
}
