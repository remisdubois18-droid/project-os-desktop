/**
 * Service du module « access » (chantier K, UC-36) : mode d'équipe, comptes, rôles, attributions, compte choisi sur le
 * poste, décision d'accès et audit. Toute écriture passe par `tx()` et `record()` (historique en ajout seul) ; chaque
 * refus est tracé (`access.denied`). Aucun secret ni empreinte d'authentification n'est stocké dans l'espace.
 *
 * CH-96 (SEC-B-15) : un compte peut être protégé par un **code local** — seule une empreinte scrypt est conservée
 * dans le coffre du poste (`SecretStore`, clé `access/pin.<id du compte>`), jamais dans l'espace ni dans une donnée
 * répliquée. Le choix d'un compte protégé exige le code ; la politique du poste `require_code` (table propre au
 * poste `access_station_settings`) invite à en définir un pour tout compte qui n'en a pas.
 * La présence d’une protection est marquée sans secret dans `access_station_settings`, indépendamment du
 * coffre actif : un coffre vide ne rend pas le compte libre. Un code oublié se
 * retire par un compte détenant « Modifier ou désactiver un compte » (tracé) ; aucun passe n'existe.
 *
 * Limite écrite : sans point de synchronisation (lot C3), le contrôle est local ; il ne protège pas contre une
 * personne qui accède directement aux fichiers de l'espace. Le code ne protège que l'usage dans l'application.
 */
import { join } from 'node:path';
import { acceptedAlertsSuffix, withoutAcceptedAlertsSuffix } from '../../../core/meetings/similarity';
import { API_MODULE_PARAMS } from '../../../core/contracts/api';
import type {
  AccessAccount,
  AccessAssignment,
  AccessPermission,
  AccessRole,
  AccessStatus,
  AssignmentScope,
  InvitationInfo,
  IssuedInvitation,
  GeneratedRecoveryKey,
  RecoveredAdministrator,
  RecoveryKeyInfo,
  EffectivePermissions,
  ProjectReach,
  ProjectReachEntry,
  OwnerlessProject,
  ProjectSharesView,
  AccessProfile,
  AccessProfileCellRight,
} from '../../../core/contracts/api/access';
import { ACCESS_PROFILE_FORMAT, ACCESS_PROFILE_VERSION, ACCESS_RUBRICS, accessProfileSchema, parseStoredAccessProfile } from '../../../core/contracts/api/access';
import type {
  Actor,
  Baseline,
  BaselineComparison,
  CheckResult,
  ClosureOverview,
  FieldValues,
  HistoryEvent,
  Item,
  Link,
  MilestoneDecision,
  PhaseOverview,
  MigrationPlan,
  ModuleColumnValues,
  ProjectSummary,
  Proposal,
} from '../../../core/contracts/entities';
import type { StationMount, StationMounts } from '../../../core/contracts/api/core';
import type { DependencyOverview, DependencyTarget, PortfolioItemRef, PortfolioOverview, PortfolioProjectRow, SharedCapacity, SharedWorkload } from '../../../core/contracts/api/portfolio';
import type { MeetingDetail, MeetingProposal, MeetingSummary, Preparation, ProposalAlert } from '../../../core/contracts/api/meetings';
import type { SearchHit as GlobalSearchHit, SearchRawResult, SearchRawRow, SearchResult as GlobalSearchResult } from '../../../core/contracts/api/search';
import { toIsoDate } from '../../../core/domain/dates';
import { cutPage, rankLines, SEARCH_PAGE_DEFAULT, SEARCH_PAGE_MAX, SEARCH_SORTS, type RankInput, type SearchField, type SearchSort } from '../../../core/domain/search-rank';
import type { Divergence, DivergenceReport, DocumentSummary, SearchHit, TemplatePreview } from '../../../core/contracts/api/documents';
import type { ConnectorAnalysis, ConnectorPolicyRun, ConnectorSummary, ConnectorSync, ConnectorSyncDetail, ConnectorSyncRow } from '../../../core/contracts/api/connectors';
import type { DocumentScan, ImportBatch, ImportBatchDetail, ImportPreview, ImportRowPreview } from '../../../core/contracts/api/imports';
import type { RecordingSummary, RetentionPreview } from '../../../core/contracts/api/recordings';
import type { AssistantRun } from '../../../core/contracts/api/providers';
import type { RiskRegister } from '../../../core/contracts/api/risks';
import type { BudgetSummary, WorkloadSummary } from '../../../core/contracts/api/finance';
import type { FieldDef, MethodDefinition } from '../../../core/contracts/method';
import { parseColumn, parseSource } from '../../../core/documents/sources';
import { isAccessLine, provideHistoryModuleRule, type HistoryAccessEvent, type HistoryModuleEvent } from '../../../core/access/history-module-rule';
import { provideHistoryLastKept } from '../../../core/access/history-last-kept';
import { computeWorkload, resolveFinanceConfig, withResourcesOutlook } from '../../../core/finance';
import { projectBudget } from '../../../core/finance/project-budget';
import { computeSharedWorkload } from '../../../core/portfolio';
import { NO_PEOPLE_SOURCE, PEOPLE_DIRECTORY_SERVICE, type PeopleDirectorySource } from '../../../core/people';
import { NO_ASSIGNMENTS_SOURCE, RESOURCE_ASSIGNMENTS_SERVICE, type ResourceAssignmentsSource } from '../../../core/resources';
import { NO_REMAINING_SOURCE, TIMESHEETS_REMAINING_SERVICE, type WorkloadRemainingSource } from '../../../core/timesheets';
import { reducePlanningDays } from '../../../core/domain/workday-spans';
import type { ProcurementSummary } from '../../../core/contracts/api/procurement';
import { procurementSummaryIds, reduceProcurementSummary } from '../../../core/procurement';
import type { PlanningDays } from '../../../core/contracts/api/planning';
import { readCalendars } from '../workcal/read';
import { normalizeLabel, plural } from '../../../core/domain/text';
import { countStatuses } from '../../../core/imports/plan';
import { findType, stateCategory, typesWithTrait } from '../../../core/domain/method-model';
import { checkCoverage, INCOMPLETE_CHECK, isItemCheckDetail, partialCheckDetail } from '../../../core/domain/phases';
import { PosError, type Issue } from '../../../core/contracts/errors';
import {
  ACCESS_GROUPS,
  LEVEL_LABELS,
  MANAGE_CAPABILITY,
  SHARING_ROLE_IDS,
  WORKSPACE_TARGET,
  buildRules,
  decide,
  decideServiceWrite,
  SERVICE_OPERATION_LABELS,
  effectiveCapability,
  findPreset,
  permissionText,
  resolveCallTarget,
  resolveTarget,
  paramAt,
  asGranted,
  canDelegate,
  heldPermissions,
  derivedReads,
  profileGrants,
  profileOfRole,
  wouldCreateCycle,
  scopeCovers,
  selectorCovers,
  ME,
  isLockedSystemRole,
  PROFILE_RIGHT_LABELS,
  PROFILE_RUBRIC_LABELS,
  maskDependencyOverview,
  grantsFor,
  type GrantedPermission,
  scopeText,
  type AccessState,
  type ProfileProject,
  type CallTarget,
  type TargetRule,
  type CapabilityRule,
  type ProjectNames,
  type TargetLookup,
} from '../../../core/access';
import type { WorkspaceSession } from '../../workspace/session';
import { HISTORY_DEFAULT_LIMIT, type HistoryListParams } from '../core/history';
import type { SecretStore } from '../../app/secrets';
import type { BackendModule, MeetingGuestPorts, ServiceWriteDecision, ServiceWriteInput, StationCopiesPorts } from '../types';
import { checksumOf } from '../../util/hash';
import { relativeWithin } from '../../util/paths';
import { documentsFolderOf } from '../../workspace/integrity';
import { MOUNT_LABEL_DOCUMENTS, MOUNT_LABEL_TEMPLATES } from '../../workspace/mount-port';
import { copyReadGranted, guestReadGranted, projectReach } from './reach';
import { levelOf, ownerAssignments, projectShareAssignments, readableProfileRoles, sharesView } from './sharing';
import { citedItemOf, creationRecordOf, meetingCreations, proposalFor, reducedCreations, type CreationEventRow, type CreationRecord } from './citations';
import { makePinVerifier, verifyPin } from './pin';
import {
  CLAIM_CODE_MIN,
  INVITATION_DEFAULT_HOURS,
  INVITATION_MAX_FAILURES,
  formatInvitationCode,
  generateInvitationCode,
  isWellFormedInvitationCode,
  normalizeInvitationCode,
  parseInvitationMarker,
  serializeInvitationMarker,
  type InvitationMarker,
} from './invitation';
import {
  RECOVERY_CONFIRM_GROUPS,
  RECOVERY_PENDING_MS,
  confirmationOf,
  formatRecoveryKey,
  generateRecoveryKey,
  hasValidChecksum,
  normalizeRecoveryKey,
  parseRecoveryFailures,
  parseRecoveryRecord,
  recoveryDelayMs,
  serializeRecoveryRecord,
  type RecoveryKeyRecord,
} from './recovery-key';

/** Règles de toutes les méthodes connues (catalogue déduit, RC-03), calculées une fois. */
export const ACCESS_RULES: Map<string, CapabilityRule> = buildRules(API_MODULE_PARAMS);

/** Les rôles de partage (Lecture, Modification, Propriétaire) sont des rôles système (P1a). */
const systemRoleLocked = () => new PosError('FORBIDDEN', 'Ce rôle est un rôle système du partage de projet : il ne se modifie ni ne se supprime.');

export const LIMIT_NOTICE =
  'Contrôle local : il guide chaque membre et trace les refus, mais il ne protège pas contre une personne qui accède directement aux fichiers de l’espace. Un compte peut être protégé par un code local, conservé comme empreinte dans le coffre du poste (jamais dans l’espace) : choisir ce compte exige alors le code. La protection reste marquée sur ce poste même si le coffre est remplacé ou vidé ; sur un poste d’équipe, un compte sans code ne se prend qu’avec une invitation (sauf exception justifiée du poste, tracée). Une clé de récupération, si elle a été créée, permet de reprendre un compte administrateur de ce poste ; elle n’est conservée que sous forme d’empreinte. Avec un point de synchronisation, chaque opération envoyée est revalidée par le point pour le compte de son jeton (jeton par compte) ; sans point, le contrôle reste local.';

/** Règles et limites à lire avec l'aperçu des permissions (relance 1 : élévation, K-4, K-5, fichiers). */
export const ACCESS_NOTICES: string[] = [
  'Pas d’élévation de privilèges : un compte n’accorde, ne modifie ou ne retire (rôles, attributions, activation d’un compte) que des permissions qu’il détient lui-même, sur la même portée ou une portée plus étroite ; « toutes les capacités », donc un rôle administrateur, ne s’accorde que par un compte qui les détient sur tout l’espace ; le retour au mode individuel aussi, ainsi que le renommage d’un compte qui détient une règle « @moi » ou vers un nom déjà utilisé comme valeur d’un objet. Au moins un compte actif garde toujours « toutes les capacités » sur tout l’espace.',
  'Limites de la délégation : une règle « @moi » accordée à un autre compte s’applique aux objets de ce compte ; un groupe ou une nature est contrôlé sur le catalogue du jour (une méthode précisée plus tard dans ce groupe sera accordée par le rôle).',
  'Écritures indirectes : pour un connecteur, un import, une extension ou un assistant, la permission de l’opération globale est exigée, puis chaque objet écrit par le noyau est contrôlé pour le compte qui a configuré ou lancé l’opération (écart EC-44, mission 3). Limite : un module qui écrit sans passer par ce contrôle y échappe (mécanisme coopératif) ; les définitions de l’espace (méthodes) n’y passent pas. Reporter un écart d’un document dans la fiche du projet ou dans un objet exige de pouvoir les lire et les modifier ; reprendre un objet dans l’ordre du jour d’une réunion exige de pouvoir le lire.',
  'Listes filtrées : projets (lisibles : nombres des seuls éléments lus ; ou, avec une lecture limitée à un type ou à un objet, s’ils contiennent au moins un élément lisible — le compte n’en reçoit alors qu’un résumé réduit : nom, méthode, statut et nombre des seuls éléments qu’il lit, sans description, fiche, code, auteurs ni dates), historique (événements des projets lisibles ; hors projet, lecture de tout l’espace), cibles de dépendance (projets lisibles), préparation, détail et alertes de doublons d’une réunion (objets lus seulement ; comptes rendus, notes et ordre du jour restent le contenu de la réunion), écarts d’un document (un emplacement de la fiche ou d’un objet non lu n’est ni comparé ni présenté, ce que le rapport dit), données des événements de l’historique, registre des risques, contrôles des étapes (objets cités, nombres des contrôles d’éléments recomptés sur les seuls éléments lus, avec la phrase « Vérification incomplète : votre compte ne lit pas tous les éléments concernés. » quand des éléments couverts ne le sont pas ; « Utilisée par » d’une méthode compté sur les seuls projets lus), charge et capacités, colonnes de modules des vues et des exports, aperçus d’import, cibles du portefeuille, traces des assistants et enregistrements (objets lus seulement ; un objet non lu n’est ni nommé ni compté), éléments d’un projet et export d’une vue (éléments lus seulement, corbeille comprise), liens d’un projet (un lien n’est rendu que si ses extrémités dans ce projet sont lues ; une dépendance vers ou depuis un autre projet est gardée, par ses identifiants), références (la demande de changement d’origine n’est nommée que si elle est lue). Limites écrites : fichiers écrits par un module (rapport d’import, document généré), totaux d’un module calculés sur tout le projet. Dépendances (onglet et graphe exporté) : un objet n’y est montré en entier que si le compte peut lire cet objet, ou a « Lire les dépendances » attribué sans condition sur ce projet précisément (lire le projet ne suffit pas : un élément supprimé non lu reste réduit ou masqué) ; sinon, relié à un objet ainsi montré d’un autre projet, il est montré par sa référence, son titre et son état seulement, avec la mention « non consultable ici », sans type, dates ni projet ; sinon il est présenté comme « élément d’un projet non accessible », dans l’onglet d’un projet comme dans le portefeuille entier (une permission sur tout l’espace ou sous condition ne suffit pas). Non filtrées : les définitions de l’espace (méthodes, modèles de documents, exemples de configuration des réunions, origine des contributions d’extension), visibles avec une lecture sur n’importe quelle portée.',
  'Fichiers (ouvrir, montrer dans le dossier, examiner, fichier source copié par une pièce jointe, un import, une nouvelle version ou un connecteur) : chemin réel dans le dossier de l’espace (règle commune) ; portée du projet de l’élément dont l’identifiant figure dans le chemin ; un modèle de document connu de l’historique est accordé par une lecture sur n’importe quelle portée ; un autre fichier de l’espace sans élément connu (base…) exige une lecture sur tout l’espace ; un fichier source copié doit être couvert par une lecture de l’élément dont il dépend ; un fichier hors de l’espace ne s’ouvre pas, mais peut être examiné ou copié. Un refus ne nomme pas un projet absent de la liste des projets du compte. Limite : un chemin réseau vers le poste lui-même (\\\\localhost\\C$\\…) ou un lecteur substitué est vu hors de l’espace ; sous macOS, la casse n’est pas ignorée.',
  'Liste des projets et refus : un compte voit un projet dans sa liste s’il peut « Lire un projet », ou lire au moins un élément de ce projet par une lecture limitée à un type ou à un objet (résumé réduit) ; un refus ne nomme que les projets de cette liste. Un compte en écriture seule, ou qui lit un projet sous une règle « @moi », peut donc lire ou écrire dans un projet absent de sa liste : ses refus y disent « (projet non visible) » (ou, pour une cible qu’il ne lit pas, un message neutre). Les conséquences pour le compte affiché sont indiquées au-dessus de l’aperçu.',
  'Enregistrements et extraction des actions : une permission limitée à une réunion (objet) ou au type « réunion » couvre ses enregistrements et transcriptions, et donc leur transcription ; préparer ou lancer l’extraction des actions par un assistant demande « Préparer » ou « Envoyer une demande à un assistant » sur le projet, parce qu’elle crée des propositions dans le projet.',
  LIMIT_NOTICE,
];

/** Délai pendant lequel un refus identique n'est pas réinscrit (le suivant indique le nombre de répétitions). */
const DENIAL_REPEAT_MS = 60_000;

/** Refus d'une lecture décidée à blanc (D-SEC-11) : texte fixe, jamais rendu au client, sans nom ni élément. */
const BLANK_READ_REFUSAL = 'Lecture refusée (décision à blanc).';

/** Refus de LIRE (« pour modifier, il faut voir ») : un seul texte, sans rien de l'élément. */
const readRequiredMessage = (account: AccessAccount | null) =>
  `le compte « ${account?.name ?? 'inconnu'} » ne peut pas lire cet élément ; pour modifier, il faut voir. Demandez la lecture à une personne qui gère les droits de l’espace.`;

/** Libellé d'un projet absent de la liste des projets du compte, dans un refus ou un aperçu (R3-K-4, M2R1-K-1). */
const MASKED_PROJECT = '(projet non visible)';

/**
 * Projet fantôme (COORD-FUITES-D268, fuite 2) : identifiant qu'aucune permission de projet ne peut couvrir (ce n'est pas un
 * identifiant du produit). Le refus sur un projet absent de la liste du compte et le refus sur un identifiant de projet introuvable
 * sont rédigés par `decide` sur cette même cible, sans type ni objet, sous le nom `MASKED_PROJECT` : les deux cas sont indiscernables.
 */
const PHANTOM_PROJECT_ID = '(projet fantôme)';
const PHANTOM_PROJECT: CallTarget = { projectId: PHANTOM_PROJECT_ID };

/** Règle de cible qui s'applique à ces paramètres : pour `firstOf`, la première dont le paramètre est présent (comme `resolveTarget`). */
function appliedTargetRule(rule: TargetRule, params: unknown): TargetRule {
  if (rule.kind !== 'firstOf') return rule;
  const present = (r: TargetRule): boolean =>
    r.kind === 'workspace' ? true : r.kind === 'firstOf' ? r.rules.some(present) : typeof paramAt(params, r.kind === 'newItem' ? r.project : r.param) === 'string';
  const first = rule.rules.find(present);
  return first ? appliedTargetRule(first, params) : { kind: 'workspace' };
}

/** Règles dont la cible est un élément ou une entité nommés par l'appel (COORD-FUITES-D268, fuite 4). */
const ELEMENT_TARGET_KINDS: ReadonlySet<TargetRule['kind']> = new Set(['item', 'entity', 'moduleEntity', 'proposal']);

/**
 * Lecture qui prouve qu'un compte lit une entité qui n'est pas un élément (COORD-FUITES-D268, fuite 4, table R3 de la fiche), par
 * préfixe de la méthode appelée : décidée à blanc sur la cible (`target` : l'entité, ou l'élément qui la porte) ou sur son projet
 * (`project`). Lignes de la fiche : connexion, sondage, import, lien, case à cocher, enregistrement et transcription, point
 * d'avancement, réunion et point d'ordre du jour, proposition de création. Complétées par la session (catalogue) : commentaire et
 * fichier joint d'une carte, lus par la liste de leur élément. Une entité dont le préfixe n'est pas ici est réputée non lue.
 */
const ENTITY_READS: Record<string, { method: string; on: 'target' | 'project' }> = {
  connectors: { method: 'connectors.get', on: 'target' },
  survey: { method: 'survey.get', on: 'target' },
  imports: { method: 'imports.get', on: 'target' },
  links: { method: 'links.list', on: 'project' },
  checklist: { method: 'checklist.list', on: 'target' },
  recordings: { method: 'recordings.list', on: 'project' },
  report: { method: 'report.get', on: 'target' },
  meetings: { method: 'meetings.get', on: 'target' },
  proposals: { method: 'proposals.list', on: 'project' },
  comment: { method: 'comment.list', on: 'target' },
  cardfile: { method: 'cardfile.list', on: 'target' },
};

/** Refus neutre d'une lecture (fuite 4) : un seul texte, que la cible existe sans être lue ou qu'elle n'existe pas. */
const neutralReadMessage = (rule: CapabilityRule, account: AccessAccount) =>
  `Opération refusée : « ${rule.label} » — élément introuvable, ou que le compte « ${account.name} » ne lit pas. Demandez la lecture à une personne qui gère les droits de l’espace.`;

/** Refus neutre d'un fichier source (relance 2, D7) : un seul texte, que l'élément du chemin existe sans être lu ou qu'il n'existe pas. */
const neutralSourceMessage = (_param: string, account: AccessAccount | null) =>
  `Opération refusée : le fichier source dépend d’un élément introuvable, ou que le compte${account ? ` « ${account.name} »` : ''} ne lit pas : aucune de ses lectures ne le couvre. Demandez la lecture à une personne qui gère les droits de l’espace.`;

/** Règles dont la cible est un projet nommé par l'appel (fuite 2). */
const PROJECT_TARGET_KINDS: ReadonlySet<TargetRule['kind']> = new Set(['project', 'optionalProject', 'newItem']);

/**
 * Noms non résolus (chantier `acces-resume-projet`, second tour — charge) : pour une décision dont seul le sens
 * (`allowed`) sert. `grantsFor` calcule le texte de la portée de chaque attribution, même quand l'appel est accordé ;
 * résoudre alors le nom masqué (`listsProject`) coûterait un examen du projet à chaque appel. Le message d'un accord
 * n'est jamais montré ; celui d'un refus est recalculé avec les noms masqués. Jamais un nom réel : un message
 * calculé ainsi ne révélerait rien s'il était un jour montré.
 */
const UNRESOLVED_NAMES: ProjectNames = () => MASKED_PROJECT;

/*
 * Écarts d'un document lus sans toutes les données de référence (chantier `fuites-preparation-divergences`, troisième
 * tour) : un emplacement que le compte ne peut pas comparer n'est **pas présenté du tout** — ni sa valeur, ni la nature
 * de l'écart, ni sa présence. Le module ne rend une ligne que si une valeur diffère : garder la nature ou l'absence de
 * ligne en masquant la valeur dirait encore la valeur actuelle (pas de ligne : elle égale celle du document ; un
 * rédacteur du document pourrait l'essayer). La comparaison est alors dite partielle, avec les emplacements non comparés
 * (l'écran n'affirme jamais « aucun écart ») ; la mention ne dépend que des permissions du compte, jamais des données.
 */
const partialComparison = (readsProject: boolean): string =>
  `Comparaison partielle : ce compte ne lit pas toutes les données de référence de ce document. Ne sont ni comparés ni présentés : ${
    readsProject ? '' : 'les emplacements liés à la fiche du projet (champs, nom, code, description, méthode), '
  }les lignes de liste des éléments qu’il ne lit pas, et les emplacements dont la valeur actuelle désigne un élément qu’il ne lit pas. L’absence d’écart ne peut donc pas être affirmée.`;

/*
 * Historique d'un objet lu sans tout le projet (chantier `fuites-historique-listes` ; constat M1-f des relectures v3).
 * Un événement rendu parce que le compte lit **son objet** (lecture limitée à un type, à un objet, à une règle) peut
 * citer, dans ses données, un autre objet ou la fiche du projet. Ce qu'il en cite suit la lecture de cet autre objet
 * (décision `items.get`, permissions dérivées comprises, `itemReader`), ou la même réduction que la lecture de l'objet
 * (`meetings.get`, `documents.divergences`). La décision ne porte que sur des identifiants et sur les permissions du
 * compte, jamais sur le texte (aucun oracle) ; un résumé neutre ne reprend ni titre ni valeur. Ce que chaque module
 * écrit, et ce qui en est retiré :
 * - noyau (`item:*` : création, modification, statut, suppression, rétablissement, migration) : données de l'objet
 *   lui-même (identifiants des champs « référence » et de l'origine compris, comme `items.get`) — rendues telles quelles ;
 * - réunions (`meeting:meetings.*`) : notes, participants, pièces jointes, propositions de la réunion, comptes rendus
 *   sont le contenu de la réunion (décision 10A du propriétaire, 2026-10-15 ; `filterMeetingDetail`) — rendus tels
 *   quels. Troisième tour, décisions du propriétaire du 18 octobre 2026 : le titre d'un élément repris à l'ordre du
 *   jour ou visé par une proposition reste visible au lecteur de la réunion (D-UC08-8 (b)), comme le titre des
 *   éléments que la réunion a créés ou modifiés (D-UC08-7 (1)) ; il n'ouvre pas l'élément (`items.get` en décide).
 *   Événements de l'ordre du jour (`agenda_*`, intitulé et `itemId` du point, comme `meetings.get`) et objet produit
 *   par une proposition acceptée (`proposal_accepted` : `itemId`, `itemRef`, `modified`, référence et titre dans le
 *   résumé) : rendus tels quels — le masquage du second tour (intitulé « élément du projet ») contredisait D-UC08-8.
 *   Seules les cibles d'une alerte de similarité (`alertsAtDecision`, `targetId`/`targetRef` : objets ou propositions
 *   du projet, pas des éléments de la réunion) que le compte ne lit pas sont retirées, et le nombre d'alertes du
 *   résumé ramené aux seules alertes rendues (comme `filterAlerts` dans `meetings.get`) ;
 * - documents (`document:documents.*`) : génération, versions, archivage — contenu du document, rendus tels quels.
 *   Report d'un écart (`divergence_applied`) : sans lecture de tout le projet (fiche et chaque objet, supprimés
 *   compris, sans condition ou par des portées plus étroites qui les couvrent tous), la provenance (titre d'un élément,
 *   champ et nom du projet), la valeur de référence (`from`), l'emplacement (`key`) et la valeur reportée (`to`, qui
 *   dit la valeur actuelle de la donnée) sont retirés : seuls le document, sa version et un résumé neutre restent.
 *   Limite écrite : un report vers un champ du document lui-même est aussi réduit — l'événement ne dit pas quelle donnée
 *   a été écrite (seul l'emplacement), et la liaison qui le dirait est une donnée du module des documents ;
 * - toute autre action sur un objet (module futur, extension) : si ses données ou ses changements désignent un objet
 *   ou une proposition connus que le compte ne lit pas, données et changements sont remplacés par un résumé neutre.
 *   Limite écrite : un texte qui cite un autre objet sans son identifiant n'y est pas reconnu.
 * Mode individuel, lecteur de l'historique du projet et lecteur de tout le projet : événements inchangés.
 */

/**
 * Résultats qui portent le nombre de projets d'une version de méthode (`projectCount`), recomptés sur les projets lus :
 * les méthodes, et les extensions qui rendent leurs méthodes (`InstalledContribution.method`).
 */
const METHOD_COUNT_VIEWS = new Set([
  'methods.list',
  'methods.get',
  'methods.createDraft',
  'methods.updateDraft',
  'methods.publish',
  'methods.deprecate',
  'methods.reinstate',
  'methods.importDefinition',
  // Intégration de SM-08 (D-157) : même contrat `{ record }` que l'import d'une définition ; détail d'un projet (`method`).
  'studio.importPack',
  'projects.get',
  'extensions.install',
  'extensions.get',
  'extensions.disable',
  'extensions.enable',
  'extensions.uninstall',
  'extensions.grant',
  'extensions.revoke',
]);

/**
 * Lecture de la liste d'un module sur un projet (COORD-FUITES-D268, fuite 1) : `moduleData[module]` du détail d'un projet n'est vrai
 * que si cette méthode est accordée au compte sur le projet. `stakeholders` n'a pas d'API : la matrice RACI est faite de liens du
 * noyau. `access` n'y figure pas (sa sonde ne dit que le mode équipe). Un module futur s'y inscrit ; absent, il est rendu faux.
 */
const MODULE_DATA_READS: Record<string, string> = {
  documents: 'documents.list',
  recordings: 'recordings.list',
  connectors: 'connectors.list',
  analyses: 'analysis.list',
  stakeholders: 'links.list',
  providers: 'providers.runs',
};

/** Taille des lots relus pour compléter une page de `history.list` après filtrage (relance 1 de COORD-FUITES-D268, B1). */
const HISTORY_COMPLETION_BATCH = 500;

/** Lectures qui montrent les enregistrements d'une réunion, décidées sur la réunion (règle Q1 des événements d'enregistrement, m6). */
const RECORDING_READS = ['recordings.meeting', 'recordings.list'] as const;

/**
 * Module de la table `MODULE_DATA_READS` qui écrit ce genre d'événement d'historique (COORD-FUITES-D268, fuite 5, bornée aux six
 * modules de la fuite 1), ou `null` : `analysis` ; `connector`, `connector_*` ; `recording`, `recording_*` ; `provider`, `provider_*` ;
 * `document`, `document_*`. La matrice RACI (`stakeholders`) n'écrit que des liens du noyau, qui suivent la règle des liens.
 */
function moduleOfEventKind(kind: unknown): string | null {
  if (typeof kind !== 'string') return null;
  if (kind === 'analysis') return 'analyses';
  for (const [prefix, module] of [['connector', 'connectors'], ['recording', 'recordings'], ['provider', 'providers'], ['document', 'documents']] as const) {
    if (kind === prefix || kind.startsWith(`${prefix}_`)) return module;
  }
  return null;
}

/** Vues de modules qui désignent des objets du projet ou de l'espace, filtrées par `filterModuleView`. */
const MODULE_VIEWS = new Set([
  'risks.register',
  'phases.overview',
  'phases.decide',
  'phases.plan',
  'phases.assignRole',
  'projects.closureOverview',
  'baselines.compare',
  'baselines.capture',
  'planning.workdays',
  'finance.budget',
  'finance.workload',
  'procurement.summary',
  'portfolio.overview',
  'portfolio.workload',
  'projects.columnValues',
  'projects.migrationPlan',
  'imports.get',
  'imports.execute',
  'imports.revert',
  'imports.recordDocuments',
  'imports.preview',
  'imports.scanDocuments',
  'documents.previewTemplate',
  'connectors.analyse',
  'connectors.apply',
  'connectors.getSync',
  'connectors.run',
]);

/** Mot neutre d'un élément illisible (ligne d'un import, jalon du portefeuille ; celui de l'intitulé neutre de l'invité, `neutralAgendaTitle`). */
const NEUTRAL_ELEMENT = 'élément du projet';

/**
 * Erreur neutre d'une ligne d'un aperçu d'import liée à un objet que le compte ne lit pas (`filterImportPreview`) : ni
 * l'objet, ni sa référence, ni son titre, ni ses valeurs ; la personne retire la ligne du fichier.
 */
const NEUTRAL_IMPORT_ROW =
  'Cette ligne désigne un élément du projet que ce compte ne lit pas (détail non présenté) : elle ne peut pas être importée par ce compte. Retirez-la du fichier.';

/** Message neutre qui remplace les messages d'un module citant un élément que le compte ne lit pas (`neutralMessages`). */
const NEUTRAL_DETAIL = 'Un élément que ce compte ne lit pas est concerné (détail non présenté).';

/**
 * Motif neutre d'un refus d'accès d'un autre compte dans l'historique (tranche `uc08-HIST`, N-H1) : même texte que le
 * Journal (`NEUTRAL_DENIAL_MESSAGE` de `backup/audit.ts`, SEC-2c, relecture C-1), recopié faute de port commun (D-SEC-4).
 */
const NEUTRAL_DENIAL_MESSAGE = 'Motif du refus non présenté : rédigé pour le compte refusé, il peut nommer ce que ce compte-ci ne lit pas.';

/** Intitulé neutre d'une réunion que le compte ne lit pas, cité par un enregistrement (`recordings.list`). */
const NEUTRAL_MEETING = 'Réunion (élément du projet non présenté)';

/** Motifs neutres d'une annulation impossible dans la liste des imports (`imports.list`) : le détail les rend réduits. */
const NEUTRAL_REVERT_REASONS =
  'L’annulation de cet import n’est pas possible ; ses motifs peuvent désigner un élément que ce compte ne lit pas : ouvrez le détail de l’import pour les lire.';

/** Cause neutre d'un échec de synchronisation dans une liste (`neutralSyncCause`) : le détail la rend réduite. */
const NEUTRAL_SYNC_CAUSE =
  'La synchronisation a échoué ; sa cause peut désigner un élément que ce compte ne lit pas : ouvrez le détail de la synchronisation pour la lire.';

/** Actions dont les données ne citent que leur objet, ou le contenu de cet objet : rendues telles quelles. */
const OBJECT_CONTENT_EVENTS = new Set([
  ...['created', 'updated', 'transitioned', 'deleted', 'restored', 'migrated', 'migration_reverted'].map((a) => `item:${a}`),
  ...[
    'scheduled',
    'type_changed',
    // Ordre du jour : contenu de la réunion, titre du point repris compris (D-UC08-8 (b), troisième tour).
    'agenda_added',
    'agenda_updated',
    'agenda_moved',
    'agenda_removed',
    'notes_updated',
    'participant_added',
    'participant_updated',
    'participant_removed',
    'attachment_added',
    'attachment_removed',
    'proposal_rejected',
    'minutes_generated',
    'minutes_edited',
    'minutes_published',
  ].map((a) => `meeting:meetings.${a}`),
  ...['generated', 'new_version_after_validation', 'imported', 'version_imported', 'external_change', 'archived', 'unarchived', 'version_displaced'].map((a) => `document:documents.${a}`),
]);

/** Données d'un événement d'historique, telles que le filtrage les lit (objet JSON, sinon vide). */
const eventData = (e: { data?: unknown }): Record<string, unknown> =>
  e.data && typeof e.data === 'object' && !Array.isArray(e.data) ? (e.data as Record<string, unknown>) : {};

/** Refus d'accès dont la réponse a été rendue neutre au compte refusé (marque posée par `recordDenial` ; fuites 2 et 4 de D-268). */
const isNeutralDenial = (e: { entityKind?: unknown; data?: unknown }): boolean => e.entityKind === 'access_denial' && eventData(e).neutral === true;

/** Chaînes d'une valeur JSON (profondeur bornée) : identifiants candidats d'une action inconnue. */
function stringsOf(value: unknown, out: Set<string>, depth = 0): Set<string> {
  if (depth > 8) return out;
  if (typeof value === 'string') out.add(value);
  else if (Array.isArray(value)) for (const v of value) stringsOf(v, out, depth + 1);
  else if (value && typeof value === 'object') for (const v of Object.values(value)) stringsOf(v, out, depth + 1);
  return out;
}

/** Projet demandé par l'appel d'une liste (`params.projectId`) ; `null` si l'appel ne le porte pas (côté prudent). */
function requestedProject(params: unknown): string | null {
  const projectId = params && typeof params === 'object' ? (params as { projectId?: unknown }).projectId : undefined;
  return typeof projectId === 'string' ? projectId : null;
}

/** Ligne d'objet relue par lots pour un filtrage (`itemReader`) : mêmes colonnes que `lookup.item`. */
interface ReaderItemRow {
  id: string;
  project_id: string;
  type_key: string;
  title: string;
  state: string | null;
  fields: string;
}

/** Ligne de proposition relue par lots pour un filtrage (`itemReader`) : mêmes colonnes que `lookup.proposal`. */
interface ReaderProposalRow {
  id: string;
  project_id: string;
  kind: string;
  target_item_id: string | null;
  target_type_key: string;
  payload: string;
}

/** Lecture d'un objet ou d'une proposition par le compte d'un filtrage (`itemReader`), décisions mémorisées. */
interface ItemReader {
  item: (id: string) => boolean;
  proposal: (id: string) => boolean;
  /** Objet si l'identifiant en désigne un, sinon proposition (cible d'une alerte de similarité). */
  either: (id: string) => boolean;
  /** L'identifiant désigne un objet ou une proposition présents dans les tables (action inconnue de l'historique). */
  known: (id: string) => boolean;
}

/** Portées d'une lecture `items.get` qui peuvent couvrir les objets d'un projet (`readableItemsOf`). */
interface ItemCover {
  /** Tout objet du projet (portée « espace », ou « projet » sur ce projet). */
  all: boolean;
  /** Objets de ces types (portée « type » dans ce projet). */
  types: Set<string>;
  /** Ces objets, s'ils sont dans ce projet (portée « objet »). */
  objects: Set<string>;
}

/** Condition SQL sur `items` couverte par ces portées ; `null` si elles ne couvrent rien. */
function coverSql(cover: ItemCover): { sql: string; args: string[] } | null {
  if (cover.all) return { sql: '1', args: [] };
  const parts: string[] = [];
  const args: string[] = [];
  if (cover.types.size) {
    parts.push(`type_key IN (${[...cover.types].map(() => '?').join(', ')})`);
    args.push(...cover.types);
  }
  if (cover.objects.size) {
    parts.push(`id IN (${[...cover.objects].map(() => '?').join(', ')})`);
    args.push(...cover.objects);
  }
  return parts.length ? { sql: parts.join(' OR '), args } : null;
}

/**
 * Temporisation progressive des essais de code (CH-96 ; philosophie CH-95 — le durcissement du coffre, lot
 * distinct, n'existe pas encore : borne progressive propre à ce module, en mémoire de session seulement).
 * Premier échec → 250 ms, puis doublement plafonné à 30 s ; succès : compteur remis à zéro. Compteurs par
 * compte, bornés (les plus anciens sont oubliés) — jamais persistés ni synchronisés.
 */
const PIN_FAIL_BASE_MS = 250;
const PIN_FAIL_MAX_MS = 30_000;
const PIN_FAIL_CAP = 100;
/** Préfixe des clés du coffre du poste : `access/pin.<id du compte>` (compte, jamais son nom — homonymes sûrs). */
const PIN_KEY_PREFIX = 'access/pin.';
/** Marqueur non secret, propre au poste : changer de coffre ne retire jamais une protection. */
const PIN_REQUIRED_PREFIX = 'pin_required.';
/** Dérogation du poste (UC-36, D-50) : JSON `{ accountId, accountName, at, reason }`, propre au poste, jamais un secret. */
const CODE_WAIVER_KEY = 'code_waiver';
/** Invitation (UC-36 / UC-42, D-52 O2) : empreinte salée au coffre du poste, repère non secret dans les réglages du poste. */
const INVITE_KEY_PREFIX = 'access/invite.';
const INVITE_MARKER_PREFIX = 'invite.';
/** Genre d'historique **propre au poste** (`stationEventKinds`) : l'invitation ne traverse ni la jonction ni le point. */
export const INVITATION_EVENT_KIND = 'access_invitation';
/** Idem pour la clé de récupération (UC-36, C6) : ses événements ne comptent pas dans la concordance avec le point. */
export const RECOVERY_EVENT_KIND = 'access_recovery';
/** Clé de récupération (UC-36, D-52 O5) : empreinte et compteur d'essais dans les réglages du poste, **jamais dans le coffre**. */
const RECOVERY_KEY_ROW = 'recovery_key';
const RECOVERY_FAILURES_ROW = 'recovery_failures';
const WAIVER_REASON_MAX = 500;

/** Exigence de code dérivée de l'équipe : `by-team` (défaut produit) ou `off` (harnais d'essai seulement). */
export type CodeRequirementMode = 'by-team' | 'off';

interface CodeWaiver {
  accountId: string;
  accountName: string;
  at: string;
  reason: string;
}

interface AccountRow {
  id: string;
  name: string;
  active: number;
  note: string;
  manager_id: string | null;
  created_at: string;
  created_by: string;
  rev: number;
}
interface RoleRow {
  id: string;
  name: string;
  description: string;
  permissions: string;
  /** Réglage d'un profil (texte JSON, `access.0005`) ; `NULL` : rôle d'avant les profils. */
  profile?: string | null;
  from_preset: string | null;
  created_at: string;
  rev: number;
}
interface AssignmentRow {
  id: string;
  account_id: string;
  role_id: string;
  scope_kind: 'workspace' | 'project';
  project_id: string;
  created_at: string;
  created_by: string;
}

const toAccount = (r: AccountRow): AccessAccount => ({
  id: r.id,
  name: r.name,
  active: r.active === 1,
  note: r.note,
  managerId: r.manager_id,
  createdAt: r.created_at,
  createdBy: r.created_by,
  rev: r.rev,
});
/**
 * Ligne d'un rôle telle que le service la sert (droits simples, S3a-1b ; contrat S1, trois états de `profile`) :
 * - `systeme-lecture`, `systeme-modification`, `systeme-suppression` : leur profil de base **du code** (`profileOfRole`),
 *   quoi que porte la ligne (colonne vide, illisible, permissions larges d'avant : étude S0-D6) ;
 * - « Partage : Propriétaire » et rôle d'avant (colonne vide) : `profile` absent, les permissions de la ligne font foi ;
 * - colonne remplie : le réglage, ou `null` s'il est illisible (le rôle n'accorde rien).
 * Dès qu'un rôle porte un profil, les permissions de sa ligne **ne sont pas servies** (liste vide) : aucun lecteur du
 * service ne peut les lire, même hors du calcul (`profileGrants`).
 */
const toRole = (r: RoleRow): AccessRole => {
  const profile = profileOfRole({ id: r.id, profile: r.profile === null || r.profile === undefined ? undefined : parseStoredAccessProfile(r.profile) });
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    permissions: profile === undefined ? (JSON.parse(r.permissions) as AccessPermission[]) : [],
    fromPreset: r.from_preset,
    ...(profile === undefined ? {} : { profile }),
    createdAt: r.created_at,
    rev: r.rev,
  };
};
const toAssignment = (r: AssignmentRow): AccessAssignment => ({
  id: r.id,
  accountId: r.account_id,
  roleId: r.role_id,
  scope: r.scope_kind === 'workspace' ? { kind: 'workspace' } : { kind: 'project', projectId: r.project_id },
  createdAt: r.created_at,
  createdBy: r.created_by,
});

const same = (a: string, b: string) => a.localeCompare(b, 'fr', { sensitivity: 'base' }) === 0;

/* ------------------------------------------------------------ Profils (droits simples, S3a-2a ; D-275, D-276, D-277) */

/** Réglage tel qu'il est enregistré : cases dans l'ordre des rubriques — mêmes octets sur tous les postes, quel que soit l'ordre reçu. */
function canonicalProfile(profile: AccessProfile): AccessProfile {
  const cells: AccessProfile['cells'] = {};
  for (const rubric of ACCESS_RUBRICS) {
    const right = profile.cells[rubric];
    if (right !== undefined) cells[rubric] = right;
  }
  return { format: ACCESS_PROFILE_FORMAT, version: ACCESS_PROFILE_VERSION, cells };
}

/**
 * Un réglage en mots, pour le Journal : « Lecture du projet entier ; Modification sur « Tâches », « Risques » ; Suppression sur
 * « Budget » ». Libellés des rubriques et des droits seulement (`profiles.ts`) : jamais une clé de rubrique ni de droit.
 * Profil illisible : dit tel quel (il ne donne aucun droit).
 */
function profileWords(profile: AccessProfile | null): string {
  if (profile === null) return 'profil illisible sur ce poste (il ne donne aucun droit)';
  const parts = [`${PROFILE_RIGHT_LABELS.read} du projet entier`];
  for (const right of ['edit', 'delete'] as const satisfies readonly AccessProfileCellRight[]) {
    const rubrics = ACCESS_RUBRICS.filter((r) => profile.cells[r] === right);
    if (rubrics.length === ACCESS_RUBRICS.length) parts.push(`${PROFILE_RIGHT_LABELS[right]} sur toutes les rubriques`);
    else if (rubrics.length > 0) parts.push(`${PROFILE_RIGHT_LABELS[right]} sur ${rubrics.map((r) => `« ${PROFILE_RUBRIC_LABELS[r].label} »`).join(', ')}`);
  }
  return parts.join(' ; ');
}

/** Profil ordinaire (ni rôle d'avant, ni rôle système) : le Journal en parle comme d'un profil, avec son réglage en mots. */
function isOrdinaryProfile(role: Pick<AccessRole, 'id' | 'profile'>): role is Pick<AccessRole, 'id'> & { profile: AccessProfile | null } {
  return role.profile !== undefined && !isLockedSystemRole(role.id);
}

/** Phrase du Journal d'une attribution donnée ou retirée : en mots de rubriques et de droits pour un profil ordinaire ; inchangée sinon. */
function assignmentSummary(given: boolean, role: AccessRole | undefined, accountName: string, where: string): string {
  if (role && isOrdinaryProfile(role)) {
    return given
      ? `Profil « ${role.name} » donné à « ${accountName} » sur ${where} : ${profileWords(role.profile)}`
      : `Profil « ${role.name} » retiré à « ${accountName} » sur ${where} ; il donnait : ${profileWords(role.profile)}`;
  }
  return given ? `Rôle « ${role?.name ?? '?'} » attribué à « ${accountName} » sur ${where}` : `Rôle « ${role?.name ?? '?'} » retiré à « ${accountName} » sur ${where}`;
}

/**
 * Écritures qui contrôlent ou photographient tout le projet (PIL-V, REV-PI-5 d) : refusées au compte qui ne voit pas tout le projet,
 * même avec le droit ; valeur = début du message de refus.
 */
const FULL_VIEW_WRITES: Readonly<Record<string, string>> = {
  'phases.decide': 'décider un jalon',
  'projects.close': 'clôturer le projet',
  'baselines.capture': 'prendre une référence',
  'projects.migrate': 'changer la méthode du projet',
  'projects.revertMigration': 'annuler le changement de méthode',
  'projects.resolveLeftBehind': 'repasser un élément resté derrière le projet en « À compléter »',
};

export class AccessService {
  private state: AccessState | null = null;
  /**
   * Avec quoi les droits calculés de `state` ont été faits (S3a-1b, « jamais périmé ») : la marque de la base au moment du
   * calcul et la signature des projets (identifiant, méthode, version, empreinte de la définition).
   */
  private computedWith: { stamp: string; signature: string } | null = null;
  private teamCache: { team: boolean; enabledAt: string | null; enabledBy: string | null } | null = null;
  private readonly denials = new Map<string, { at: number; repeated: number }>();
  /** Modules vus au dernier contrôle d'appel — relus par `filterResult` (port `stationCopies`, lot L5-3b). */
  private guardModules: readonly BackendModule[] = [];
  /**
   * Profil du poste vu au dernier contrôle d'appel — relu par `effective` pour reconnaître l'aperçu du compte choisi
   * sur ce poste (`access.myPermissions`, chantier `acces-resume-projet`, second tour). `null` : aucun contrôle encore.
   */
  private guardProfileId: string | null = null;
  /**
   * Compteurs d'échecs de code, par compte, en mémoire de session seulement (CH-96) : temporisation
   * progressive bornée, jamais persistée — redémarrer l'application la remet à zéro (limite écrite).
   */
  private readonly pinFailures = new Map<string, { count: number; notBefore: number }>();
  /**
   * Clé de récupération générée et pas encore confirmée : **mémoire seulement** (jamais écrite), une seule confirmation, dix
   * minutes. Fermer la session, redémarrer ou régénérer l'abandonne : aucune empreinte n'a été écrite.
   */
  private pendingRecovery: { key: string; accountId: string; createdBy: string; expiresAt: number; replacing: boolean; afterUse: { at: string; accountName: string } | null } | null = null;

  /**
   * `secrets` : **vue du coffre limitée au module** (`ctx.secrets`, clés `access/…`) — jamais le coffre
   * complet. Absente sur le point de synchronisation (`authority.ts`) : les codes n'y existent pas et le
   * choix du compte n'y est pas employé.
   */
  constructor(
    private readonly s: WorkspaceSession,
    private secrets?: SecretStore,
  ) {
    // Port de la règle des événements de module, lu par le Journal (relance 1 de COORD-FUITES-D268, D4 (b)).
    // Relance 3 (m3) : inscrit dans la case du port — un lecteur passé avant cette construction n'y laisse aucun repli.
    provideHistoryModuleRule(s, {
      readerFor: (accountId) => {
        if (!this.isTeam()) return () => true;
        return this.moduleEventReader(this.load().accounts.find((a) => a.id === accountId && a.active) ?? null);
      },
      // EQUIPE-DROITS 1a (fuite n° 13, CH-262) : règle des lignes d'accès, relue par le Journal — même implémentation que l'historique.
      accessLineReaderFor: (accountId) => {
        if (!this.isTeam()) return () => true;
        return this.accessLineReader(this.load().accounts.find((a) => a.id === accountId && a.active) ?? null);
      },
    });
    // Port du dernier événement gardé par l'historique, lu par le portefeuille (relance 3 de COORD-FUITES-D268, B1).
    provideHistoryLastKept(s, { lastOf: (accountId, projectIds) => this.lastKeptEvents(accountId, projectIds) });
  }

  private codeRequirementMode: CodeRequirementMode = 'by-team';

  /** Option de construction du backend (`BackendAppOptions.codeRequirement`) : jamais exposée à l'API. */
  setCodeRequirementMode(mode: CodeRequirementMode): void {
    this.codeRequirementMode = mode;
  }

  /**
   * La vue du coffre fournie après coup : `onSessionOpen` peut créer le service avant tout appel
   * contextué ; les appels du module (`ctx.secrets`) complètent alors. Idempotent.
   */
  attachSecrets(secrets: SecretStore): void {
    if (!this.secrets) {
      this.secrets = secrets;
      this.pinAccountIds();
    }
  }

  /* ------------------------------------------------------------ Lecture de l'état */

  readonly lookup: TargetLookup = {
    item: (id) => {
      const r = this.s.db.get<{ project_id: string; type_key: string; title: string; state: string | null; fields: string }>(
        'SELECT project_id, type_key, title, state, fields FROM items WHERE id = ?',
        id,
      );
      return r ? { projectId: r.project_id, typeKey: r.type_key, subject: { title: r.title, state: r.state, fields: JSON.parse(r.fields) as FieldValues } } : null;
    },
    isProject: (id) => !!this.s.db.get('SELECT 1 AS x FROM projects WHERE id = ?', id),
    projectOfEntity: (id) =>
      this.s.db.get<{ project_id: string }>('SELECT project_id FROM events WHERE entity_id = ? AND project_id IS NOT NULL ORDER BY seq LIMIT 1', id)?.project_id ?? null,
    knownEntity: (id) => !!this.s.db.get('SELECT 1 AS x FROM events WHERE entity_id = ? LIMIT 1', id),
    // Règle commune `TECH.chemin-dans-dossier` (coordination), lecture seule : aucune seconde règle (revue R2-K-1).
    // Dossier des documents réglé sur ce poste (P4B) : un fichier de ce dossier est vu comme `files/documents/…` de
    // l'espace — même élément, même projet, mêmes droits que s'il était rangé dans l'espace.
    relativeFile: (path) => {
      const inside = relativeWithin(this.s.info.directory, path);
      if (inside !== null) return inside;
      const folder = documentsFolderOf(this.s.db);
      const rel = folder === null ? null : relativeWithin(folder, path);
      return rel === null ? null : rel === '' ? 'files/documents' : `files/documents/${rel}`;
    },
    // Proposition (table du noyau, lecture seule ; P36-2) : objet visé ou objet à créer.
    proposal: (id) => {
      const r = this.s.db.get<{ project_id: string; kind: string; target_item_id: string | null; target_type_key: string; payload: string }>(
        'SELECT project_id, kind, target_item_id, target_type_key, payload FROM proposals WHERE id = ?',
        id,
      );
      if (!r) return null;
      const payload = (JSON.parse(r.payload) ?? {}) as { title?: unknown; fields?: unknown };
      return {
        projectId: r.project_id,
        kind: r.kind === 'update' || r.kind === 'transition' ? r.kind : 'create',
        targetItemId: r.target_item_id,
        targetTypeKey: r.target_type_key,
        title: typeof payload.title === 'string' ? payload.title : '',
        fields: payload.fields && typeof payload.fields === 'object' && !Array.isArray(payload.fields) ? (payload.fields as FieldValues) : {},
      };
    },
  };

  /** Recherches, plus la cible fournie par le module qui connaît l'identifiant (crochet `resolveAccessTarget`, K-3). */
  private lookupWith(modules: readonly BackendModule[]): TargetLookup {
    return {
      ...this.lookup,
      moduleTarget: (method, params) => {
        for (const m of modules) {
          const t = m.resolveAccessTarget?.({ method, params }, this.s);
          if (t !== undefined) return t;
        }
        return undefined;
      },
    };
  }

  readonly projectName = (id: string): string => this.s.db.get<{ name: string }>('SELECT name FROM projects WHERE id = ?', id)?.name ?? id;

  private labelOf = (method: string): string => ACCESS_RULES.get(method)?.label ?? method;

  private invalidate(): void {
    this.state = null;
    this.computedWith = null;
    this.teamCache = null;
  }

  /**
   * Écriture atomique : l'état en mémoire est toujours relu après, que la transaction soit validée ou annulée (un
   * contrôle anti-blocage lit l'état non validé ; il ne doit pas survivre à une annulation).
   */
  private write(fn: () => void): void {
    try {
      this.s.tx(fn);
    } finally {
      this.invalidate();
      // Un refus décidé pendant la transaction est tracé après son annulation (sinon la trace serait annulée avec elle).
      const denial = this.pendingDenial;
      this.pendingDenial = null;
      // Hors de l'opération (contrat P3-1) : la trace d'un refus ne fait jamais d'un appel refusé une opération
      // interrompue du journal de synchronisation.
      if (denial) {
        const record = () => this.recordDenial(denial.rule, denial.target, denial.account, denial.message);
        if (this.s.db.inTransaction) record();
        else this.s.outsideOperation(record);
      }
    }
  }

  private pendingDenial: { rule: CapabilityRule; target: CallTarget; account: AccessAccount | null; message: string } | null = null;

  /**
   * Pas d'élévation de privilèges (relance 1) : en mode équipe, le compte courant n'accorde, ne modifie ou ne retire
   * que des permissions qu'il détient lui-même, sur la même portée ou une portée plus étroite ; refus expliqué et tracé.
   */
  private assertDelegation(method: string, wanted: GrantedPermission[], verb: string, projectId: string | null): void {
    if (!this.isTeam() || wanted.length === 0) return;
    // Rejeu reçu « le point fait foi » (lot L3.3) : la délégation a été vérifiée au point pour l'auteur de
    // l'opération — un poste qui ne détient pas le projet ne la re-refuse pas.
    if (this.receivedReplayCovers(projectId ? { projectId } : WORKSPACE_TARGET)) return;
    const state = this.load();
    const grantor = state.accounts.find((a) => a.id === this.s.actor.id) ?? null;
    const held = grantor ? heldPermissions(state, grantor.id) : [];
    for (const w of wanted) {
      const c = canDelegate(held, w, ACCESS_RULES, this.lookup, this.projectName);
      if (c.ok) continue;
      const message = `Opération refusée : le compte « ${grantor?.name ?? 'inconnu'} » ne peut pas ${verb} — ${c.message}. Pas d’élévation de privilèges : on n’accorde, ne modifie ou ne retire que ce qu’on détient soi-même, sur la même portée ou une portée plus étroite.`;
      this.pendingDenial = { rule: ACCESS_RULES.get(method)!, target: projectId ? { projectId } : WORKSPACE_TARGET, account: grantor, message };
      throw new PosError('FORBIDDEN', message, { capability: method, reason: 'delegation', account: grantor ? { id: grantor.id, name: grantor.name } : null });
    }
  }

  /**
   * Ce qu'attribuer ce rôle sur cette portée donne au compte — et ce que la retirer lui retire (S3a-1b) : base de « pas
   * d'élévation » pour `access.assign` et `access.unassign`.
   * - Rôle d'avant et « Partage : Propriétaire » : les permissions de la ligne, à la portée de l'attribution (inchangé).
   * - Rôle qui porte un profil (les trois rôles système à profil compris) : **le calcul** (`profileGrants`, la seule
   *   implémentation), fait pour ce rôle seul sur cette portée, avec les types du moment — jamais les permissions de la
   *   ligne, vides. Attribution d'espace : hors des projets **et** chaque projet de l'espace. Profil illisible : rien.
   */
  private delegatedBy(role: AccessRole, scope: AssignmentScope, accountId: string): GrantedPermission[] {
    const granted = (perms: readonly AccessPermission[], held: AssignmentScope) => perms.map((x) => asGranted(x, held)).filter((x): x is GrantedPermission => x !== null);
    if (profileOfRole(role) === undefined) return granted(role.permissions, scope);
    const alone: AccessAssignment = { id: 'délégation', accountId, roleId: role.id, scope, createdAt: '', createdBy: '' };
    return profileGrants([{ id: accountId }], [role], [alone], this.profileProjects(this.projectMethods().rows)).flatMap((g) =>
      granted(g.permissions, g.projectId === null ? { kind: 'workspace' } : { kind: 'project', projectId: g.projectId }),
    );
  }

  private static granted(perms: AccessPermission[]): GrantedPermission[] {
    return perms.map((p) => ({ grant: p.grant, scope: p.scope, rule: p.rule ?? null }));
  }

  private team() {
    if (!this.teamCache) {
      const rows = this.s.db.all<{ key: string; value: string }>('SELECT key, value FROM access_settings');
      const v = new Map(rows.map((r) => [r.key, r.value]));
      this.teamCache = { team: v.get('team') === '1', enabledAt: v.get('enabled_at') ?? null, enabledBy: v.get('enabled_by') ?? null };
    }
    return this.teamCache;
  }

  isTeam(): boolean {
    return this.team().team;
  }

  /**
   * Marque de l'état de la base (même mesure que le portefeuille) : `total_changes()` compte toute ligne écrite par cette
   * connexion, `PRAGMA data_version` change dès qu'une autre connexion valide une écriture. Marque identique : rien n'a
   * été écrit depuis le calcul.
   */
  private dbStamp(): string {
    const changes = this.s.db.get<{ n: number }>('SELECT total_changes() AS n')?.n ?? -1;
    const version = this.s.db.get<{ data_version: number }>('PRAGMA data_version')?.data_version ?? -1;
    return `${changes}:${version}`;
  }

  /** Projets de l'espace et ce qui fixe les types de leur méthode : la signature change dès qu'un type peut avoir changé. */
  private projectMethods(): { rows: { id: string; method_key: string; method_version: string; checksum: string | null }[]; signature: string } {
    const rows = this.s.db.all<{ id: string; method_key: string; method_version: string; checksum: string | null }>(
      `SELECT p.id, p.method_key, p.method_version, m.checksum FROM projects p
       LEFT JOIN method_versions m ON m.method_key = p.method_key AND m.version = p.method_version ORDER BY p.id`,
    );
    return { rows, signature: JSON.stringify(rows.map((r) => [r.id, r.method_key, r.method_version, r.checksum])) };
  }

  /**
   * Les projets et les types de **leur** méthode, tels que `projects.methodOf` les lit (définition de la version du projet).
   * Méthode introuvable : aucun type (le calcul ne donne alors aucun geste sur un type, jamais plus).
   */
  private profileProjects(rows: readonly { id: string; method_key: string; method_version: string }[]): ProfileProject[] {
    const byMethod = new Map<string, ProfileProject['types']>();
    return rows.map((r) => {
      const key = `${r.method_key}\u0000${r.method_version}`;
      let types = byMethod.get(key);
      if (types === undefined) {
        try {
          types = this.s.methods.definition(r.method_key, r.method_version).objectTypes.map((t) => ({ key: t.key, traits: t.traits }));
        } catch {
          types = [];
        }
        byMethod.set(key, types);
      }
      return { id: r.id, types };
    });
  }

  /**
   * État de décision. Les droits des profils (`profileGrants`, droits simples, S3a-1b) et les lectures du responsable
   * (N+1) sont **calculés ici, jamais écrits**, et **jamais périmés** : ils sont refaits après toute écriture d'accès
   * (`invalidate`) et dès que la marque de la base a bougé **et** que la signature des projets a changé (projet créé,
   * méthode ou version changée par `projects.migrate`, définition d'une version réécrite) — sans qu'aucune écriture
   * d'accès soit nécessaire. Marque identique : rien n'a été écrit, l'état gardé est exact.
   */
  private load(): AccessState {
    const stamp = this.dbStamp();
    if (this.state && this.computedWith) {
      if (this.computedWith.stamp === stamp) return this.state;
      const { rows, signature } = this.projectMethods();
      if (signature === this.computedWith.signature) {
        this.computedWith = { stamp, signature };
        return this.state;
      }
      const { accounts, roles, assignments } = this.state;
      this.state = this.computed(accounts, roles, assignments, rows);
      this.computedWith = { stamp, signature };
      return this.state;
    }
    const accounts = this.s.db.all<AccountRow>('SELECT * FROM access_accounts ORDER BY name COLLATE NOCASE, id').map(toAccount);
    const assignments = this.s.db.all<AssignmentRow>('SELECT * FROM access_assignments ORDER BY created_at, id').map(toAssignment);
    const roles = this.s.db.all<RoleRow>('SELECT * FROM access_roles ORDER BY name COLLATE NOCASE, id').map(toRole);
    const { rows, signature } = this.projectMethods();
    this.state = this.computed(accounts, roles, assignments, rows);
    this.computedWith = { stamp, signature };
    return this.state;
  }

  private computed(accounts: AccessAccount[], roles: AccessRole[], assignments: AccessAssignment[], projects: readonly { id: string; method_key: string; method_version: string }[]): AccessState {
    // Droits des profils : le calcul du noyau (`profileGrants`, une seule implémentation), avec les types du moment.
    const grants = profileGrants(accounts, roles, assignments, this.profileProjects(projects));
    return {
      accounts,
      roles,
      assignments,
      profileGrants: grants,
      // Lectures du responsable (N+1) : calculées ici à chaque relecture de l'état, jamais écrites (fiche P1b) ; seulement
      // depuis une attribution dont le rôle couvre la lecture du N+1 (étape 1c, D-274) ou porte un profil lisible — elles
      // reçoivent les **mêmes** droits calculés que le champ (S3a-1b) : jamais plus que le subordonné.
      derivedReads: derivedReads(accounts, assignments, roles, ACCESS_RULES, grants),
    };
  }

  /**
   * Compte dont les droits décident d'un appel (revue P31-5) : pendant un rejeu (réservé au module `sync`), le **compte
   * auteur** de l'opération (`session.actor`) ; sinon le compte choisi sur ce poste. Un compte auteur inconnu de cet
   * espace : aucun compte (refus prudent).
   */
  callerAccount(profileId: string): AccessAccount | null {
    if (!this.isTeam()) return null;
    if (this.s.callInfo().replayed) return this.load().accounts.find((a) => a.id === this.s.actor.id) ?? null;
    const account = this.currentAccount(profileId);
    // Un choix mémorisé ne doit pas rendre les droits d'un compte dont le coffre a perdu le code.
    if (account && this.pinRequired(account.id) && this.readPinVerifier(account.id) === null && this.pinRequired(account.id)) throw this.pinMissingError();
    return account;
  }

  /**
   * Rejeu reçu « le point fait foi » (lot L3.3 ; arbitrage REP-20261009-0940 §1-3) : vrai si l'appel en cours est
   * le rejeu, sur ce poste, d'une opération reçue du point (`source` = `'received'`) dont la **portée transmise
   * par l'opération** (`scopes` de `pulledOperationV2Schema`, propagée au contexte de rejeu — jamais déduite du
   * nom de la méthode) couvre la cible : le point l'a déjà décidée pour le compte auteur, ce poste ne refait ni
   * décision, ni délégation, ni résolution d'existence.
   * Couverture : `workspace` couvre toute cible ; `project` la cible du même projet (une cible non résolue —
   * projet ou objet absent de la copie — n'est couverte que par `workspace`) ; `account` ne couvre rien (donnée
   * propre au compte du poste, jamais une cible d'accès). Rejeu local (`source` absente), rejeu au point ou
   * portée non transmise : faux — les contrôles restent entiers.
   */
  private receivedReplayCovers(target: CallTarget): boolean {
    const info = this.s.callInfo();
    if (!info.replayed || info.replaySource !== 'received' || !info.replayScopes) return false;
    return info.replayScopes.some((s) => s.kind === 'workspace' || (s.kind === 'project' && target.projectId === s.projectId));
  }

  /**
   * Décision des écritures de service (point 4 de la mission 3 ; D3-3, EC-44) : en mode individuel, tout est permis
   * (comportement actuel) ; en mode équipe, décision pour le compte de l'opération, sur la cible résolue par le noyau.
   * Lecture seule, sans trace (la transaction de l'écriture est annulée par le noyau ; l'analyse présente le refus).
   */
  authorizeServiceWrite(input: ServiceWriteInput): ServiceWriteDecision {
    if (!this.isTeam()) return { allowed: true };
    const state = this.load();
    const account = input.operation.accountId ? state.accounts.find((a) => a.id === input.operation.accountId) ?? null : null;
    const t = input.target;
    const target: CallTarget = t.projectId === null && !t.objectId ? WORKSPACE_TARGET : { projectId: t.projectId, typeKey: t.typeKey, objectId: t.objectId, subject: t.subject };
    // Lecture décidée à blanc par un module avant d'écrire (chantier `fuites-preparation-divergences`, troisième tour :
    // report d'un écart dans un élément listé, point d'ordre du jour repris d'un objet) : même décision que le contrôle
    // d'un appel direct de cette lecture (`check`) — rejeu reçu dont la portée transmise couvre la cible (« le point fait
    // foi »), décision ordinaire, puis permissions dérivées « invité » et « copie partielle » (`readGranted`). Objet
    // introuvable (projet `null`, objet donné) : cible non résolue, comme pour `items.get` (seule une lecture de tout
    // l'espace la couvre). Refus : verdict ordinaire ci-dessous (le module rend son propre message).
    // EQUIPE-DROITS étape 2 (Q-2-1) : « le compte lit-il chaque élément du projet ? » — réponse de l'aide unique (`readsWholeProject`,
    // sans la fiche, ligne illisible jamais lue), sans trace ; le rejeu reçu reste décidé d'abord (« le point fait foi »). Seulement
    // pour `items.get` avec un projet : toute autre forme est un cas de programmation, refusé.
    if (t.everyItem !== undefined) {
      if (input.method !== 'items.get' || !t.projectId) return { allowed: false, message: BLANK_READ_REFUSAL };
      if (this.receivedReplayCovers({ projectId: t.projectId })) return { allowed: true };
      return this.readsWholeProject(account, t.projectId, { card: false, strict: true, withDeleted: t.everyItem === 'withDeleted' }) ? { allowed: true } : { allowed: false, message: BLANK_READ_REFUSAL };
    }
    const readRule = ACCESS_RULES.get(input.method);
    if (readRule && readRule.nature === 'read' && readRule.status !== 'always') {
      const read: CallTarget = t.projectId === null && t.objectId && !this.lookup.item(t.objectId) ? { projectId: null, objectId: t.objectId, unresolved: t.objectId } : target;
      if (this.receivedReplayCovers(read) || this.readGranted(input.method, account)(read)) return { allowed: true };
    }
    const common = {
      rule: ACCESS_RULES.get(input.method),
      method: input.method,
      operationKind: input.operation.kind,
      operationAccountName: input.operation.accountName,
      account,
      target,
      state,
    };
    // Décision sans résoudre les noms (second tour d'`acces-resume-projet`, charge : `UNRESOLVED_NAMES`) ; un refus
    // est redécidé (logique pure, même sens) avec la règle de la liste des projets du compte (`listsProject`).
    // LIRE au point (2), décidée avant la capacité (relecture LHB, M1 : aucun oracle par la condition d'une permission).
    const unread = this.serviceReadRequired(input, account);
    if (unread) return unread;
    if (decideServiceWrite({ ...common, projectName: UNRESOLVED_NAMES }).allowed) return { allowed: true };
    // D-SEC-11 (tranche uc08-BLANC) : une lecture décidée à blanc et refusée n'a pas de message rendu (les modules n'en
    // gardent que le sens) — il n'est pas fabriqué (liste des projets du compte, noms) : même sens, sans son coût.
    if (readRule && readRule.nature === 'read' && readRule.status !== 'always') return { allowed: false, message: BLANK_READ_REFUSAL };
    const visible = this.listedMemo(account);
    const shownName: ProjectNames = (id) => (id === PHANTOM_PROJECT_ID || !visible(id) ? MASKED_PROJECT : this.projectName(id));
    // Fuite 2 de COORD-FUITES-D268 : écriture de cible « projet » (aucun objet) dans un projet que le compte de l'opération ne liste
    // pas, ou dont l'identifiant est introuvable — même texte, celui du projet fantôme (ni type, ni règle évaluée).
    const hiddenProject = !!t.projectId && !t.objectId && (this.lookup.isProject(t.projectId) ? !visible(t.projectId) : !this.listsEveryProject(account));
    const verdict = decideServiceWrite({ ...common, target: hiddenProject ? PHANTOM_PROJECT : target, projectName: shownName });
    return verdict.allowed ? verdict : { allowed: false, message: verdict.message, details: verdict.details };
  }

  /**
   * LIRE au point (2) (fiche `uc08-visibilite` §3.1) : écriture de service sur un élément enregistré que le compte
   * (actif) de l'opération ne lit pas → refus `readRequired`, décidé avant la capacité, sans rien de l'élément (ni
   * titre, ni valeur, ni projet ; `session.authorizeServiceWrite` ne joint la cible à aucun refus, M8 et M2). Mêmes cibles que l'appel direct de la méthode : ni
   * lien (l'objet de départ n'est pas la cible de `links.*`), ni source d'une proposition de création, ni écriture
   * dont l'appel direct vise le projet ou l'espace (`baselines.capture`). Jamais au rejeu reçu. `null` : accordée.
   */
  private serviceReadRequired(input: ServiceWriteInput, account: AccessAccount | null): ServiceWriteDecision | null {
    const rule = ACCESS_RULES.get(input.method);
    const t = input.target;
    if (!rule || rule.nature === 'read' || rule.status === 'always' || !t.objectId || !account?.active || this.receivedReplay()) return null;
    if (input.method.startsWith('links.') || t.proposalKind === 'create' || ['workspace', 'project', 'optionalProject', 'newItem'].includes(rule.target.kind)) return null;
    const element = this.elementOf({ projectId: t.projectId, objectId: t.objectId });
    if (element) {
      if (this.readsElement(account, element)) return null;
    } else {
      // Fuite 4 de COORD-FUITES-D268 (B5) : identifiant introuvable (ni élément, ni entité connue de l'historique) — même refus
      // qu'un élément existant non lu, sauf pour un compte qui lit tout élément de l'espace ou qui détient la cible en copie.
      const missing: CallTarget = { projectId: null, objectId: t.objectId, unresolved: t.objectId };
      const copies = this.copiesPort(this.guardModules);
      if (this.lookup.knownEntity!(t.objectId) || this.decideFor('items.get', missing, account).allowed) return null;
      if (copies && copyReadGranted({ account, method: 'items.get', rule: ACCESS_RULES.get('items.get')!, target: missing, held: this.copyHeld(copies) })) return null;
    }
    const what = SERVICE_OPERATION_LABELS[input.operation.kind] ?? `l’opération « ${input.operation.kind} »`;
    return {
      allowed: false,
      message: `Écriture refusée pendant ${what} : ${readRequiredMessage(account)}`,
      details: { capability: input.method, account: account ? { id: account.id, name: account.name } : null, operation: input.operation.kind, readRequired: true },
    };
  }

  /** Rejeu sur ce poste d'une opération reçue du point (déjà acceptée par lui) : LIRE n'y est jamais refaite. */
  private receivedReplay(): boolean {
    const info = this.s.callInfo();
    return info.replayed && info.replaySource === 'received';
  }

  /**
   * Élément enregistré visé (LIRE) : `target.objectId` s'il a une ligne dans la table `items` (suppression logique
   * comprise), reconnue **par sa ligne brute** — ses champs ne sont analysés qu'ensuite, sans lever (une ligne illisible
   * donne un élément sans valeurs : une lecture à règle ne le couvre pas) ; sinon, avec `entityParam`, l'élément que
   * rend le module qui connaît l'identifiant (réunion d'un point d'ordre du jour, d'un participant, d'une pièce jointe,
   * d'une proposition de réunion). `null` : aucun élément (création, cible de projet ou d'espace, lien, connexion…).
   */
  private elementOf(target: CallTarget, method?: string, entityParam?: string, modules: readonly BackendModule[] = []): (CallTarget & { projectId: string; typeKey: string; objectId: string }) | null {
    const id = target.objectId;
    if (!id) return null;
    const row = (x: string) => this.s.db.get<{ project_id: string; type_key: string }>('SELECT project_id, type_key FROM items WHERE id = ?', x);
    let objectId = id;
    let found = row(id);
    if (!found && method && entityParam) {
      const owner = this.lookupWith(modules).moduleTarget?.(method, { [entityParam]: id })?.objectId;
      if (owner) [objectId, found] = [owner, row(owner)];
    }
    if (!found) return null;
    let subject = objectId === id ? target.subject : undefined;
    if (!subject) {
      try {
        subject = this.lookup.item(objectId)?.subject;
      } catch {
        subject = undefined;
      }
    }
    return { projectId: found.project_id, typeKey: found.type_key, objectId, subject };
  }

  /**
   * « Pour modifier, il faut voir » (UC08-E1-LIRE, UC08-DESIGNE-LIT, REV-DR-8) : le compte lit-il cet élément par la
   * décision ordinaire de sa lecture — `items.get`, ou, pour un type au trait `meeting`, `meetings.get`, au trait
   * `document`, `documents.get` (la lecture qui rend l'élément dans son module) ? Aucune permission dérivée (invité,
   * copie) n'en tient lieu. Réemployée par `filterHistoryEvents` (un événement d'un élément suit sa lecture).
   */
  private readsElement(account: AccessAccount | null, element: CallTarget & { projectId: string; typeKey: string }): boolean {
    if (this.decideFor('items.get', element, account).allowed) return true;
    let traits: readonly string[] = [];
    try {
      traits = findType(this.s.projects.methodOf(this.s.projects.get(element.projectId)), element.typeKey)?.traits ?? [];
    } catch {
      return false;
    }
    if (traits.includes('meeting') && this.decideFor('meetings.get', element, account).allowed) return true;
    return traits.includes('document') && this.decideFor('documents.get', element, account).allowed;
  }

  /** Compte choisi sur ce poste (profil local), s'il existe encore. */
  currentAccount(profileId: string): AccessAccount | null {
    if (!this.isTeam()) return null;
    const choice = this.s.db.get<{ account_id: string }>('SELECT account_id FROM access_local_choices WHERE profile_id = ?', profileId);
    return choice ? this.load().accounts.find((a) => a.id === choice.account_id) ?? null : null;
  }

  /**
   * Auteur des écritures : en mode équipe, le compte choisi sur le poste (l'historique porte le compte) ; sinon le
   * profil du poste, comme avant.
   */
  syncActor(profile: Actor): void {
    const account = this.isTeam() ? this.currentAccount(profile.id) : null;
    const actor = account && account.active ? { id: account.id, name: account.name } : profile;
    if (this.s.actor.id !== actor.id || this.s.actor.name !== actor.name) this.s.actor = actor;
  }

  status(profile: Actor): AccessStatus {
    const t = this.team();
    const current = this.currentAccount(profile.id);
    const pinIds = t.team ? this.pinAccountIds() : new Set<string>();
    let currentUsable = !!current;
    if (current && this.pinRequired(current.id)) {
      try {
        currentUsable = this.readPinVerifier(current.id) !== null || !this.pinRequired(current.id);
      } catch {
        currentUsable = false;
      }
    }
    const canManage = !t.team || (currentUsable && !!current && this.decideFor(MANAGE_CAPABILITY, WORKSPACE_TARGET, current).allowed);
    return {
      team: t.team,
      enabledAt: t.enabledAt,
      enabledBy: t.enabledBy,
      currentAccount: current && current.active ? { id: current.id, name: current.name } : null,
      selectableAccounts: t.team
        ? this.load().accounts.filter((a) => a.active).map((a) => ({ id: a.id, name: a.name, hasCode: pinIds === null ? null : pinIds.has(a.id) }))
        : [],
      requireCode: this.stationPolicy(),
      codeRequirement: this.codeRequirement(),
      needsOwnCode: this.needsOwnCode(current),
      canManage,
      invitation: t.team ? this.invitationInfos(pinIds) : {},
      recoveryKey: this.recoveryInfo(),
      limitNotice: LIMIT_NOTICE,
    };
  }

  /**
   * Décision du point de synchronisation au moment d'une demande (C5, ADR-K8 (b3)) : le compte (actif) lit-il ce
   * projet ? Mêmes règles que l'API (`projects.get`), sans trace de refus.
   */
  accountReadsProject(accountId: string, projectId: string): boolean {
    const account = this.load().accounts.find((a) => a.id === accountId && a.active) ?? null;
    return !!account && this.decideFor('projects.get', { projectId }, account).allowed;
  }

  /**
   * Dépôt d'un contenu au point (`PUT /v1/contents`, tranche T3a de `sync-documents`) : vrai si le compte (actif) a,
   * par une attribution, une permission dont le sélecteur couvre au moins une méthode d'écriture du catalogue (nature
   * `write` ou `admin`, hors méthodes toujours permises) et dont la portée effective (`intersectScope`) **peut**
   * couvrir une cible du projet : tout l'espace ; ce projet ; un type ou un objet, sans projet ou de ce projet —
   * **avec ou sans règle, la règle n'étant pas évaluée**.
   *
   * Sur-approximation voulue : le dépôt ne connaît pas l'objet de l'opération qui désignera le contenu (la décision
   * de `meetings.addAttachment` porte sur la réunion) ; il ne refuse que le compte dont **aucune** opération ne
   * pourrait être acceptée dans ce projet. L'invariant « jamais une opération acceptée sans son contenu » ne dépend
   * pas de cette fonction : sur un refus de dépôt, le poste garde l'opération qui porte le contenu (`ManagedFiles`).
   * Règle écrite (§2.10 de la fiche) : toute tranche qui ajoute une décision d'écriture **hors des rôles** (par
   * exemple D-UC08-ACC) l'ajoute ici, avec un cas à l'essai (3) de `sync-depot-ecrivain-limite.test.ts`.
   */
  accountWritesInProject(accountId: string, projectId: string): boolean {
    const account = this.load().accounts.find((a) => a.id === accountId && a.active) ?? null;
    if (!account) return false;
    const writes = [...ACCESS_RULES.values()].filter((r) => r.status !== 'always' && r.nature !== 'read');
    return heldPermissions(this.load(), account.id).some((h) => {
      const reaches =
        h.scope.kind === 'workspace' ||
        (h.scope.kind === 'project' ? h.scope.projectId === projectId : !h.scope.projectId || h.scope.projectId === projectId);
      return reaches && writes.some((r) => selectorCovers(h.grant, r));
    });
  }

  /**
   * Le compte (actif) lit-il cet objet (`items.get`, mêmes règles que l'API — la règle d'un rôle est évaluée sur
   * les valeurs de l'objet) ? Décision par objet des copies partielles du point (lot L5-3b), sans trace de refus.
   */
  accountReadsItem(accountId: string, itemId: string): boolean {
    const account = this.load().accounts.find((a) => a.id === accountId && a.active) ?? null;
    if (!account) return false;
    const rule = ACCESS_RULES.get('items.get')!;
    return this.decideFor('items.get', resolveTarget(rule.target, { id: itemId }, this.lookup), account).allowed;
  }

  /** Le compte (actif) administre-t-il l'espace (gestion des membres et rôles) ? Nombre de remises d'un contenu (K-14). */
  accountManagesWorkspace(accountId: string): boolean {
    const account = this.load().accounts.find((a) => a.id === accountId && a.active) ?? null;
    return !!account && this.decideFor(MANAGE_CAPABILITY, WORKSPACE_TARGET, account).allowed;
  }

  /**
   * Décision dont seul le sens (`allowed`) sert à tous les appelants : les noms de projet n'y sont pas résolus
   * (`UNRESOLVED_NAMES`, second tour d'`acces-resume-projet` — la décision objet par objet d'une permission à règle
   * n'y paie plus une recherche de nom par attribution). Un message à montrer passe par `decide` avec ses noms.
   */
  private decideFor(method: string, target: CallTarget, account: AccessAccount | null) {
    const rule = ACCESS_RULES.get(method)!;
    return decide({ rule, target, account, state: this.load(), projectName: UNRESOLVED_NAMES });
  }

  /**
   * Règle des fichiers sources (R2-K-5, R3-K-3, M2-K-1), **une seule définition** (CH-12 ; extraite de `check` par la session 1c de
   * D233-DISQUE-SANS-LETTRE, avenant D-234, décision O-14 d'ORCH, sans changer son comportement) : le compte lit-il le fichier ou le
   * dossier `path` (chemin complet, dans l'espace ou dans le dossier des documents réglé) ? Oui si une lecture de l'élément dont il
   * dépend (`fileReaders`, selon son dossier : document, réunion, lot d'import, connexion) ou « Ouvrir un fichier de l'espace » lui
   * est accordée sur la cible du chemin (`target` : l'élément et son projet ; l'espace pour un élément connu hors projet ; sinon la
   * cible prudente). Aucune autre lecture n'en tient lieu. Appelée par `check` (fichiers sources d'une méthode : le cas d'un fichier
   * hors de l'espace et le message de refus y restent) et par `filterMounts` (titres de la rubrique des disques montés sans lettre).
   */
  private fileReading(account: AccessAccount | null, path: string): { readable: boolean; target: CallTarget } {
    const target = resolveTarget({ kind: 'path', param: 'path', outside: 'workspace' }, { path }, this.lookup);
    const readable = fileReaders(this.lookup.relativeFile!(path)).some((m) =>
      decide({ rule: ACCESS_RULES.get(m)!, target, account, state: this.load(), projectName: UNRESOLVED_NAMES }).allowed,
    );
    return { readable, target };
  }

  /* ------------------------------------------------------------ Contrôle d'un appel */

  /** Contrôle d'un appel d'API en mode équipe : lève `FORBIDDEN` avec une explication, et trace le refus. */
  check(method: string, params: unknown, profile: Actor, modules: readonly BackendModule[] = []): void {
    if (!this.isTeam()) return;
    // Migration paresseuse des codes existants avant une bascule de coffre, même sans visite de Membres.
    if (['vault.create', 'vault.declare', 'vault.forget', 'vault.revokeRisk'].includes(method)) this.pinAccountIds();
    this.guardModules = modules; // même liste que `ctx.app.modules` — relue par `filterResult` (copies, L5-3b).
    this.guardProfileId = profile.id; // relu par `effective` (aperçu du compte courant), même pour une méthode « toujours ».
    this.syncActor(profile);
    const rule = ACCESS_RULES.get(method);
    // Méthode inconnue du catalogue construit au lancement : impossible (le dispatcher la refuse avant), refus prudent.
    if (!rule) throw new PosError('FORBIDDEN', `Opération refusée : « ${method} » est absente du catalogue des capacités.`, { capability: method });
    if (rule.status === 'always') {
      // Demande 24 de CAL-c (D-158) : une méthode toujours permise qui décide pour le compte de l'appel résout ce compte, d'où le refus
      // d'un compte protégé dont le code a perdu son vérificateur (même phrase que les méthodes ordinaires, rien d'inscrit).
      if (rule.callerChecked) this.callerAccount(profile.id);
      return;
    }
    const target = resolveCallTarget(rule.target, method, params, this.lookupWith(modules));
    // Rejeu reçu « le point fait foi » (lot L3.3) : la portée transmise par l'opération couvre la cible — le point
    // l'a décidée ; ni la décision, ni la délégation ni l'existence ne sont refaites sur ce poste (le rejeu local
    // et une opération sans portée couvrante gardent tous leurs contrôles).
    if (this.receivedReplayCovers(target)) return;
    const account = this.callerAccount(profile.id);
    // Revue R3-K-4, K-10 (a), M2R1-K-1 (a) : un refus ne nomme un projet (ni ne donne son identifiant) que si ce projet
    // figure dans la liste des projets du compte (même règle que `filterResult` : `listsProject`) ; sinon message neutre.
    // La trace du refus garde le projet réel.
    const visible = this.listedMemo(account);
    const shownName = (id: string) => (visible(id) ? this.projectName(id) : MASKED_PROJECT);
    // LIRE (UC08-E1-LIRE, REV-DR-8 ; fiche `uc08-visibilite` §3.1) : une écriture ou une administration sur un élément
    // enregistré exige que le compte lise cet élément (`readsElement`). Décidée **avant** la capacité (relecture LHB, M1) :
    // un compte qui ne lit pas l'élément reçoit ce refus quelle que soit la valeur de ses champs — le refus ordinaire
    // d'une permission à règle dirait la condition non remplie (oracle). Refus avant le gestionnaire (rien n'est rendu),
    // tracé, détails habituels sans l'identifiant de l'élément, plus `readRequired`. Compte absent ou désactivé : refus ordinaire
    // (texte fixe). Jamais au rejeu reçu.
    // Fuite 4 de COORD-FUITES-D268 : pour une règle de cible d'élément, la cible est-elle lue de façon prouvée (`provenRead`) ?
    // Décidé une fois, à blanc, seulement quand un refus doit être rédigé.
    const applied = appliedTargetRule(rule.target, params);
    // Relance 1 (m10) : un chemin de fichier dont la cible n'est pas l'espace (élément ou projet du chemin, ou cible prudente d'un
    // identifiant inconnu) suit la même règle — le refus ne dit pas si l'élément du chemin existe.
    const pathRule = applied.kind === 'path' && typeof paramAt(params, applied.param) === 'string' && (target.projectId !== null || !!target.unresolved);
    // Relance 4 (B1) : chemin demandé, clé de dédoublonnage de la trace d'un refus neutre sur un chemin (voir `recordDenial`).
    const requestedPath = pathRule ? (paramAt(params, (applied as { param: string }).param) as string) : undefined;
    const elementRule = pathRule || (ELEMENT_TARGET_KINDS.has(applied.kind) && 'param' in applied && typeof paramAt(params, applied.param) === 'string');
    let provenMemo: boolean | null = null;
    const proven = () => (provenMemo ??= this.provenRead(method, applied, params, target, account, modules, visible));
    if (rule.nature !== 'read' && account?.active && !this.receivedReplay()) {
      const entityParam = rule.target.kind === 'entity' || rule.target.kind === 'moduleEntity' ? rule.target.param : undefined;
      const element = this.elementOf(target, method, entityParam, modules);
      // Fuite 4 (B3) : écriture sur un identifiant introuvable (ni élément, ni entité connue d'un module ou de l'historique) que le
      // compte ne lirait pas — refus « LIRE » rendu avant la décision, même si une permission d'espace l'accordait : il n'y a rien
      // à écrire, et la décision ordinaire puis « introuvable » diraient que l'identifiant n'existe pas. Jamais pour une cible
      // détenue en copie (`provenRead` : la garde « copie reçue, en lecture seule » du noyau répond), jamais au rejeu reçu.
      const missing = !element && elementRule && !!target.unresolved && !target.incoherent && !this.lookup.knownEntity!(target.unresolved);
      if (element ? !this.readsElement(account, element) : missing && !proven()) {
        const message = `Modification refusée : ${readRequiredMessage(account)}`;
        this.recordDenial(rule, target, account, message, true, pathRule ? requestedPath : undefined);
        throw new PosError('FORBIDDEN', message, {
          capability: method,
          label: rule.label,
          account: { id: account.id, name: account.name },
          // Fuite 4 : jamais le projet (un identifiant introuvable n'en a pas), ni l'identifiant — la cible peut être un élément
          // que l'appel ne nommait pas (objet visé par une proposition, réunion d'un point d'ordre du jour).
          projectId: null,
          readRequired: true,
        });
      }
    }
    // Second tour d'`acces-resume-projet` (charge) : la décision est prise sans résoudre les noms (`UNRESOLVED_NAMES`) ;
    // le nom masqué n'est résolu qu'au refus, où le message est recalculé (plus bas).
    let decision = decide({ rule, target, account, state: this.load(), projectName: UNRESOLVED_NAMES });
    let refusedTarget = target;
    let fileRefusal = false;
    let sourceParam = '';
    let sourcePath = '';
    let fullViewRefusal = false;
    // Permission dérivée « invité » (R-48, ADR-K11 (b) ; arbitrage REP-20261008-1700-K-L3, point 4) : portée « objet »,
    // lecture seule, ni rôle ni attribution enregistrés — accordée par le port `guestsOf` du module des réunions,
    // fourni au lot L4 seulement ; tant qu'aucun module ne le fournit, jamais accordée. `access` ne lit jamais les
    // tables `meeting_*` : le port décide (réunion, objet produit ou pièce jointe).
    if (!decision.allowed && target.objectId) {
      const guests = this.guestPort(modules);
      if (guests && guestReadGranted({ account, method, rule, target, guestsOf: (id) => guests.guestsOf(this.s, id) })) {
        decision = {
          allowed: true,
          outcome: 'granted',
          reasons: [],
          message: `« ${rule.label} » (${rule.method}) accordée à « ${account!.name} » en tant qu’invité de cet élément (permission dérivée, lecture seule).`,
        };
      }
    }
    // Permission dérivée « copie partielle » (lot L5-3b, REP-20261009-1330 §2 ; Q-10 (ii)) : la copie reçue par ce
    // poste est l'autorisation — lectures de la surface L5-3 dont la cible est absente des tables réelles
    // (`unresolved`) mais détenue en copie (`stationCopies`, port du module `sync` ; `access` ne lit jamais
    // `sync_copy_documents`). Le réel prime : une cible résolue n'y passe jamais ; jamais une écriture (le
    // `FORBIDDEN` « copie reçue, en lecture seule » de la garde du noyau est gardé ; une cible d'espace n'est
    // accordée que si le poste détient une copie — le filtrage borne ensuite le rendu).
    if (!decision.allowed) {
      const copies = this.copiesPort(modules);
      if (copies && copyReadGranted({ account, method, rule, target, held: this.copyHeld(copies) })) {
        decision = {
          allowed: true,
          outcome: 'granted',
          reasons: [],
          message: `« ${rule.label} » (${rule.method}) accordée à « ${account!.name} » : la copie partielle reçue par ce poste l’autorise (permission dérivée, lecture seule).`,
        };
      }
    }
    // Fichiers sources copiés par la méthode (R2-K-5, R3-K-3, M2-K-1) : le fichier doit être couvert par une lecture de
    // l'élément dont il dépend (selon son dossier : document, réunion, lot d'import, connexion) ou par « Ouvrir un fichier
    // de l'espace » ; aucune autre lecture n'en tient lieu. Un fichier hors de l'espace (boîte de dialogue) reste permis.
    for (const param of decision.allowed ? (rule.sources ?? []) : []) {
      const path = paramAt(params, param);
      if (typeof path !== 'string' || this.lookup.relativeFile!(path) === null) continue;
      const { readable, target: fileTarget } = this.fileReading(account, path);
      if (!readable) {
        const where = fileTarget.projectId ? `le projet « ${shownName(fileTarget.projectId)} »` : 'l’espace (fichier sans élément connu : seule une lecture de tout l’espace le couvre)';
        decision = {
          allowed: false,
          outcome: 'denied',
          reasons: [],
          message: `Opération refusée : le fichier source dépend d’un élément que le compte${account ? ` « ${account.name} »` : ''} ne peut pas lire (${where}) : aucune de ses lectures ne le couvre.`,
        };
        refusedTarget = fileTarget;
        fileRefusal = true;
        sourceParam = param;
        sourcePath = path;
        break;
      }
    }
    // Voir tout ce que cela reprend (tranche PIL-V, REV-PI-5 d, REV-DR-8) : décider un jalon, clôturer ou prendre une référence
    // contrôle ou photographie tout le projet ; un compte qui ne lit pas chaque élément vivant du projet (ou sa fiche) est refusé,
    // même avec le droit. Prédicat « lit chaque élément », jamais « portée `entire` » ; raccourci : lecteur sans condition du projet.
    // Le rejeu reçu est sorti plus haut (`receivedReplayCovers`) : la règle n'est jamais refaite pour une opération reçue.
    if (decision.allowed && target.projectId && Object.hasOwn(FULL_VIEW_WRITES, method) && !this.readsWholeProject(account, target.projectId)) {
      decision = {
        allowed: false,
        outcome: 'denied',
        reasons: [],
        message: `Opération refusée : ${FULL_VIEW_WRITES[method]} demande de voir tous les éléments du projet${account ? ` ; le compte « ${account.name} » ne les voit pas tous` : ''}.`,
      };
      fullViewRefusal = true;
    }
    if (decision.allowed) return;
    // Refus de la décision ordinaire (ni invité, ni copie ne l'ont changé) : même décision (logique pure, même sens),
    // message avec les noms masqués — un refus ne nomme que les projets de la liste du compte.
    if (!fileRefusal && !fullViewRefusal) decision = decide({ rule, target, account, state: this.load(), projectName: shownName });
    const target_ = refusedTarget;
    // Relance 2 de COORD-FUITES-D268 (D7) : refus « fichier source » — le compte ne lit pas le fichier (aucune lecture de l'élément
    // dont il dépend, `fileReading`) : une seule réponse, que l'élément du chemin existe ou non, comme pour m10 — ni projet, ni
    // identifiant, ni « fichier sans élément connu ». La trace garde la cible réelle et le vrai motif, avec la marque « refus neutre ».
    if (fileRefusal) {
      this.recordDenial(rule, target_, account, decision.message, true, sourcePath);
      throw new PosError('FORBIDDEN', neutralSourceMessage(sourceParam, account), {
        capability: method,
        label: rule.label,
        account: account ? { id: account.id, name: account.name } : null,
        projectId: null,
      });
    }
    // Fuite 4 de COORD-FUITES-D268 : règle de cible d'élément, cible non lue de façon prouvée (existante ou non) — une seule
    // réponse par nature : texte neutre pour une lecture, refus « LIRE » pour une écriture ; ni projet, ni identifiant, ni type.
    // La trace garde la cible réelle et le vrai message, avec la marque « refus neutre » (retirée à la lecture, `filterHistoryEvents`).
    if (elementRule && !fileRefusal && !fullViewRefusal && !proven()) {
      // Relance 3 de COORD-FUITES-D268 (m1) : historique d'une entité (`history.list({ entityId })`) que le compte ne lit pas de façon
      // prouvée, existante ou non — l'appel passe et le filtre de l'historique décide événement par événement (`completedHistoryPage`) :
      // la liste rendue est vide dans tous les cas. Avant, une entité d'un projet dont le compte lit l'historique rendait `[]`, un
      // identifiant inexistant ce refus. Aucune trace (aucun refus n'est rendu). Compte absent ou désactivé : refus ordinaire.
      if (method === 'history.list' && account?.active) return;
      this.recordDenial(rule, target_, account, decision.message, true, requestedPath);
      const active = account?.active ? account : null;
      const neutral = !active ? decision.message : rule.nature === 'read' ? neutralReadMessage(rule, active) : `Modification refusée : ${readRequiredMessage(active)}`;
      throw new PosError('FORBIDDEN', neutral, {
        capability: method,
        label: rule.label,
        account: account ? { id: account.id, name: account.name } : null,
        projectId: null,
        ...(active && rule.nature !== 'read' ? { readRequired: true } : {}),
      });
    }
    const shown = !target_.projectId || visible(target_.projectId);
    // Fuite 2 de COORD-FUITES-D268 : projet absent de la liste du compte, ou identifiant de projet introuvable (règle de cible
    // « projet ») — le message rendu est celui du projet fantôme, le même dans les deux cas. La décision et la trace restent réelles.
    // Relance 1 (m5, m6) : un compte qui liste tous les projets (« Lire un projet » sur tout l'espace) garde le message exact d'un
    // identifiant introuvable — aucun projet ne lui est caché, « (projet non visible) » serait faux pour lui (comme R5 pour les éléments).
    const hiddenProject =
      !fileRefusal &&
      !fullViewRefusal &&
      PROJECT_TARGET_KINDS.has(appliedTargetRule(rule.target, params).kind) &&
      (target.projectId ? !visible(target.projectId) : !!target.unresolved && !this.listsEveryProject(account));
    const message = hiddenProject ? this.phantomProjectMessage(rule, account, shownName, decision.message) : decision.message;
    this.recordDenial(rule, target_, account, decision.message, hiddenProject);
    throw new PosError('FORBIDDEN', message, {
      capability: method,
      label: rule.label,
      account: account ? { id: account.id, name: account.name } : null,
      projectId: shown ? target_.projectId : null,
      ...(shown && target_.objectId ? { objectId: target_.objectId } : {}),
    });
  }

  /**
   * Message d'un refus sur un projet que le compte ne liste pas ou qui n'existe pas (COORD-FUITES-D268, fuite 2) : celui que `decide`
   * rend pour le projet fantôme — ni type, ni objet, ni règle évaluée sur des valeurs ; les projets des portées du compte gardent
   * leur nom montré (`shownName`). `actual` : message réel, gardé si la cible fantôme était accordée (jamais : un refus réel n'a
   * aucune permission sans règle sur tout l'espace, seule à couvrir le fantôme).
   */
  private phantomProjectMessage(rule: CapabilityRule, account: AccessAccount | null, shownName: ProjectNames, actual: string): string {
    const phantom = decide({ rule, target: PHANTOM_PROJECT, account, state: this.load(), projectName: (id) => (id === PHANTOM_PROJECT_ID ? MASKED_PROJECT : shownName(id)) });
    return phantom.allowed ? actual : phantom.message;
  }

  /**
   * COORD-FUITES-D268, fuite 4 : le compte lit-il de façon prouvée la cible d'une règle d'élément (`item`, `entity`, `moduleEntity`,
   * `proposal`) ? Seul cas où un refus garde son message (projet nommé, type, identifiant) ; sinon la réponse est neutre.
   * - élément (ligne de la table `items`, ou élément qui porte l'entité selon son module) : `readsElement` ; pour une entité portée
   *   (case à cocher, point d'ordre du jour, enregistrement, commentaire…), il faut aussi la lecture de la table `ENTITY_READS` ;
   * - cible introuvable : jamais, sauf pour un compte qui lit tout élément de l'espace (`items.get`, et la lecture de la table s'il
   *   y en a une) — il garde « élément introuvable », vrai pour lui (R5) — ou qui détient la cible en copie partielle (R2) ;
   * - entité qui n'est pas un élément : projet dans la liste du compte et lecture de la table accordée ; une entité qui est le
   *   projet lui-même : « Lire un projet » ; préfixe absent de la table : réputée non lue.
   * - chemin de fichier (relance 1, m10 : `shell.openPath`, `shell.showItemInFolder`, `documents.inspectFile`) : une lecture de
   *   l'élément dont le fichier dépend, ou « Ouvrir un fichier de l'espace », accordée sur la cible du chemin (`fileReading`).
   * Décisions à blanc (`decideFor`) : aucune trace.
   */
  private provenRead(
    method: string,
    applied: TargetRule,
    params: unknown,
    target: CallTarget,
    account: AccessAccount | null,
    modules: readonly BackendModule[],
    visible: (projectId: string) => boolean,
  ): boolean {
    if (!account || !account.active || target.incoherent) return false;
    // Relance 1 (m10) : chemin de fichier — lu de façon prouvée si une lecture de l'élément dont il dépend, ou « Ouvrir un fichier
    // de l'espace », est accordée sur la cible du chemin (règle unique des fichiers, `fileReading`).
    if (applied.kind === 'path') {
      const path = paramAt(params, applied.param);
      return typeof path === 'string' && this.fileReading(account, path).readable;
    }
    const read = Object.hasOwn(ENTITY_READS, method.split('.')[0]!) ? ENTITY_READS[method.split('.')[0]!]! : null;
    const granted = (on: CallTarget) => !!read && this.decideFor(read.method, read.on === 'project' && on.projectId ? { projectId: on.projectId } : on, account).allowed;
    const entityParam = applied.kind === 'entity' || applied.kind === 'moduleEntity' ? applied.param : undefined;
    const element = this.elementOf(target, method, entityParam, modules);
    if (element) {
      const carried = entityParam !== undefined && paramAt(params, entityParam) !== element.objectId;
      // `items.get` vient d'être refusée sur cet élément même : il n'est pas lu de façon prouvée, sans autre décision (charge :
      // un refus ne redécide pas l'élément ; une lecture par le seul trait — réunion, document — reçoit alors le texte neutre).
      if (method === 'items.get' && !carried) return false;
      if (!this.readsElement(account, element)) return false;
      return !carried || granted(element);
    }
    if (target.unresolved) {
      const copies = this.copiesPort(modules);
      if (copies && copyReadGranted({ account, method: 'items.get', rule: ACCESS_RULES.get('items.get')!, target, held: this.copyHeld(copies) })) return true;
      return this.decideFor('items.get', target, account).allowed && (!read || granted(target));
    }
    if (target.projectId && !visible(target.projectId)) return false;
    if (target.projectId && target.objectId === target.projectId) return this.decideFor('projects.get', { projectId: target.projectId }, account).allowed;
    return granted(target);
  }

  /** `neutral` : refus rendu neutre au compte (fuites 2 et 4 de COORD-FUITES-D268) ; la trace reste entière, avec cette marque. */
  private recordDenial(rule: CapabilityRule, target: CallTarget, account: AccessAccount | null, message: string, neutral = false, requestedPath?: string): void {
    // Relance 1 (m1) : l'identifiant demandé fait partie de la clé même quand il est introuvable (`unresolved`) — sinon deux refus
    // sur deux identifiants de projet inexistants n'inscriraient qu'un événement, contre deux pour deux projets non listés, et le
    // numéro (`seq`) de l'événement suivant les distinguerait.
    // Relance 4 (B1) : pour un refus neutre sur un chemin de fichier (« fichier source », m10), la clé est le chemin demandé, jamais
    // la cible résolue — celle-ci est l'élément du dossier s'il existe (deux fichiers du même dossier : une seule clé) et le chemin
    // entier sinon (deux clés) : le nombre d'avis et d'événements disait si l'élément existe.
    const key =
      requestedPath !== undefined
        ? `${account?.id ?? '-'}|${rule.method}|chemin|${requestedPath}`
        : `${account?.id ?? '-'}|${rule.method}|${target.projectId ?? '-'}|${target.objectId ?? '-'}|${target.unresolved ?? '-'}`;
    const now = Date.now();
    const prev = this.denials.get(key);
    if (prev && now - prev.at < DENIAL_REPEAT_MS) {
      prev.repeated += 1;
      return;
    }
    const repeated = prev?.repeated ?? 0;
    this.denials.set(key, { at: now, repeated: 0 });
    try {
      this.s.tx(() =>
        this.s.record({
          projectId: target.projectId,
          entityKind: 'access_denial',
          entityId: rule.method,
          action: 'access.denied',
          // Relance 1 (m2) : l'avis de changement d'un refus rendu neutre ne porte pas le projet (la trace, elle, le garde).
          ...(neutral ? { noticeWithoutProject: true } : {}),
          data: {
            summary: `Refus : « ${rule.label} » (${rule.method}) pour ${account ? `le compte « ${account.name} »` : 'aucun compte choisi'}${repeated ? ` (${repeated} refus identiques non réinscrits depuis le précédent)` : ''}`,
            capability: rule.method,
            accountId: account?.id ?? null,
            objectId: target.objectId ?? null,
            message,
            repeatedSincePrevious: repeated,
            ...(neutral ? { neutral: true } : {}),
          },
        }),
      );
    } catch (e) {
      // Le refus s'applique même si sa trace échoue (base en lecture seule, espace en cours de fermeture).
      console.error('[access] trace du refus impossible', e);
    }
  }

  /**
   * Filtrage d'un résultat selon les droits (crochet `filterApiResult`, K-4) : en mode équipe, la liste des projets ne
   * garde que ceux que le compte peut lire (« Lire un projet »), en entier ; un projet qu'il ne lit qu'en partie n'y
   * figure que réduit à un résumé projeté (`partialSummary`, chantier `acces-resume-projet`). Les autres listes de
   * l'espace accordées à toute portée sont des définitions de l'espace (méthodes, modèles), non filtrées (limite écrite
   * dans l'aperçu).
   *
   * Chantier `fuites-preparation-divergences` (Q-11) : une méthode dont la cible est **un objet** (réunion, document) et
   * dont le module calcule la réponse sur tout le projet ne rend que ce que le compte lit — dossier de préparation,
   * détail d'une réunion (lu, ou rendu par une écriture de la réunion : notes, type, planification — second tour),
   * alertes de similarité, écarts d'un document (`filterPreparation`, `filterMeetingDetail`, `filterAlerts`,
   * `filterDivergences`). Lecteur de tout le projet : réponse inchangée, sans décision objet par objet (`readsEveryItem`,
   * projets relus par lots dans `itemReader`).
   *
   * Chantier `fuites-historique-listes` : une lecture d'un module accordée sur le projet (registre des risques, phases et
   * jalons, clôture, références, budget, charge, réunions, propositions) ou sur l'espace (portefeuille, charge partagée)
   * ne désigne plus un objet que le compte ne lit pas — **même décision que `items.get`**, permissions dérivées
   * « invité » et « copie partielle » comprises (`itemReader`, `readGranted`) ; une proposition suit son objet visé ou
   * l'objet à créer. Retirés : ligne, entrée, contribution, identifiant de case, alerte ou anomalie qui nomme cet objet
   * (`filterModuleView`) ; second tour : documents (liste, recherche), enregistrements (intitulé de réunion), plan de
   * migration (valeurs perdues), lignes d'un import ; troisième tour : charge du projet et charge partagée recalculées
   * sur les seuls objets lus (ressources, charges, alertes), colonnes calculées des modules, lignes d'une synchronisation
   * de tableur ; quatrième tour : aperçu d'un import, dossier de documents à importer, objets candidats d'une dépendance,
   * aperçu d'un modèle avec les données d'un projet ; cinquième tour (balayage complet du catalogue) : titre de réunion de
   * l'aperçu de la conservation, motifs d'annulation de la liste des imports, cause d'un échec de synchronisation dans
   * les listes de connexions, propositions des exécutions d'assistant, documents repris ; sixième tour : avertissements
   * des exécutions d'assistant qui citent le titre d'une action (`filterAssistantRun`). Limite écrite (en attente de D9 /
   * D-UC08-7) : les **agrégats** calculés par le module sur le projet entier (totaux, comptes, niveaux, « n sur m
   * conformes », capacités) restent ceux du projet entier, **sauf ceux du budget et de la charge**, recalculés sur les seuls
   * éléments lus (`budgetOfReadLines`, `workloadOfReadItems`, ligne du portefeuille) ou non rendus à qui ne lit pas chaque
   * élément (coût prévu d'une référence, cas `'baselines.compare'`) — COORD-FUITES-D268 ; le portefeuille garde ses lignes de
   * projet (nom, statut, indicateurs) — la règle de liste des projets ne s'y applique pas encore.
   * Autres limites écrites (sixième tour, relecture du cinquième) — hors de ce filtre ou choix à confirmer :
   * - erreurs : une erreur ne passe pas par ce filtre. `documents.syncExternal` sur un projet, quand un document est
   *   refusé (copie de travail verrouillée ou illisible, trop grande, copie OneNote), rend une erreur dont le message
   *   nomme la référence et le titre de chaque document refusé et la référence de chaque document repris, et dont les
   *   détails portent leurs identifiants — documents illisibles compris. Correction du module des documents (point
   *   ouvert) : construire l'erreur sur les documents que le compte lit, ou ne citer que le nombre ;
   * - textes saisis par une personne, gardés : nom de fichier de l'audio importé (`label` de `recordings.list` et des
   *   candidats de `recordings.previewRetention`, quel que soit le projet de la réunion — l'enregistrement est lu par le
   *   groupe du module, seul l'intitulé de sa réunion est neutralisé) ; noms des ressources saisis comme capacités
   *   (`finance.capacities`, `portfolio.capacities`, et `ignoredCapacities` des vues de charge), qui peuvent égaler le
   *   responsable d'un objet illisible — donnée du module, sans lien à un objet (point ouvert, D9).
   */
  filterResult(method: string, result: unknown, profile: Actor, params?: unknown): unknown {
    // Recherche globale (T10) : traitée **avant** le cas du mode individuel — le résultat brut du module ne sort jamais tel
    // quel ; en mode individuel, seuls le classement et la coupe s'appliquent.
    if (method === 'search.run') return this.filterSearch(result as SearchRawResult, profile, params);
    if (!this.isTeam()) return result;
    // Graphe des dépendances (MC19-K-8) : extrémités d'un projet illisible masquées.
    if (method === 'portfolio.dependencies' && result && typeof result === 'object') return this.maskDependencies(result as DependencyOverview, profile);
    // « Utilisée par » d'une méthode (SM-08, D-60 (14), ARB-I-17) : seuls les projets que le compte lit sont comptés.
    if (METHOD_COUNT_VIEWS.has(method) && result && typeof result === 'object') {
      const account = this.callerAccount(profile.id);
      const counted = this.withReadableProjectCounts(result, account);
      // Fuite 1 de COORD-FUITES-D268 (D-267, réponse 3) : les modules du détail d'un projet suivent la lecture de leur liste.
      return method === 'projects.get' ? this.withReadableModuleData(counted, account) : counted;
    }
    if (result && typeof result === 'object' && !Array.isArray(result)) {
      switch (method) {
        case 'meetings.preparation':
          return this.filterPreparation(result as Preparation, this.callerAccount(profile.id));
        case 'meetings.get':
        // Écritures de la réunion qui rendent son détail (`this.get` du module) : même réduction que sa lecture — un
        // compte qui écrit la réunion sans lire les objets produits ne les reçoit pas en réponse (second tour).
        case 'meetings.updateNotes':
        case 'meetings.setMeetingType':
        case 'meetings.schedule':
          return this.filterMeetingDetail(result as MeetingDetail, this.callerAccount(profile.id));
        case 'meetings.createProposal':
          return this.filterMeetingProposal(result as MeetingProposal, this.callerAccount(profile.id));
        case 'documents.divergences':
          return this.filterDivergences(result as DivergenceReport, this.callerAccount(profile.id));
        case 'documents.applyDivergence': {
          // Rapport relu après le report : même filtrage que `documents.divergences`.
          const applied = result as { divergences: DivergenceReport; issues: Issue[] };
          return { ...applied, divergences: this.filterDivergences(applied.divergences, this.callerAccount(profile.id)) };
        }
        case 'recordings.previewRetention':
          return this.filterRetentionPreview(result as RetentionPreview, this.callerAccount(profile.id));
        // Connexion rendue par une lecture ou une écriture (dernière synchronisation comprise) : `neutralSyncCause`.
        case 'connectors.get':
        case 'connectors.create':
        case 'connectors.update':
        case 'connectors.archive':
        case 'connectors.setSecret':
        case 'connectors.clearSecret':
        case 'connectors.setPolicy':
          return this.neutralSyncCause(result as ConnectorSummary, this.callerAccount(profile.id));
        // Disques montés sans lettre de ce poste (D233-DISQUE-SANS-LETTRE, session 1c, D-234) : les trois méthodes rendent les deux
        // listes ; le titre d'un document ou le nom d'un modèle n'y est rendu qu'au compte qui lit ce dossier (`filterMounts`).
        case 'workspace.mounts':
        case 'workspace.allowMount':
        case 'workspace.forgetMount':
          return this.filterMounts(result as StationMounts, this.callerAccount(profile.id));
        default:
          return MODULE_VIEWS.has(method) ? this.filterModuleView(method, result, this.callerAccount(profile.id)) : result;
      }
    }
    if (!Array.isArray(result)) return result;
    const account = this.callerAccount(profile.id);
    const readable = new Map<string, boolean>();
    const canRead = (method: string, projectId: string | null) => {
      const key = `${method}|${projectId}`;
      if (!readable.has(key)) readable.set(key, this.decideFor(method, projectId ? { projectId } : WORKSPACE_TARGET, account).allowed);
      return readable.get(key)!;
    };
    switch (method) {
      case 'projects.list': {
        // Projet lisible en entier (« Lire un projet ») : résumé entier ; ses nombres sont ceux des seuls éléments que le
        // compte lit (`ownCounts`, EQUIPE-DROITS 1b-suite, décision (j)) — inchangés pour qui lit tout sans condition.
        // Détenu en copie partielle par ce
        // poste (lot L5-3b — la copie reçue est l'autorisation) : résumé de la copie, déjà réduit à ce qu'elle porte.
        // Sinon, lecture de portée plus étroite (type, objet) (R1-K-8) : résumé projeté, et seulement si le projet
        // contient au moins un élément que le compte lit (chantier `acces-resume-projet`, R-21, R-48 Q-10, Q-11) ;
        // sinon le projet est absent. Borne d'éléments du point (`partialCopies` : pas de document `project` sans un
        // objet lisible), mais pas toute sa portée : au point, une lecture de portée « espace » ou « projet » **à
        // règle** (« @moi ») donne aussi `partial` (`projectReach`) et le projet paraît sur le poste distant ; ici,
        // sans portée type ou objet (`readsWithin`), ce compte ne le voit pas — moins listé, jamais une fuite.
        const entire: unknown[] = [];
        const projected: ProjectSummary[] = [];
        const copies: unknown[] = [];
        // Décision (j) : lecteur sans condition (`readsEveryItem`) — résumé rendu tel quel, sans décision ni lecture ; sinon nombres recomptés
        // sur ses éléments lus (aucun : zéro, le projet reste listé), le reste du résumé inchangé.
        const ownCounts = (p: ProjectSummary): ProjectSummary => (this.readsEveryItem(account, p.id) ? p : { ...p, counts: this.readCounts(p, this.readableItemsOf(account, p.id)) });
        for (const p of result as ProjectSummary[]) {
          // Projet supprimé (A5) : rendu seulement à qui lit le projet en entier et peut le restaurer ; sinon écarté
          // (ni nom, ni résumé projeté, ni copie).
          if (p.deletedAt) {
            if (canRead('projects.get', p.id) && canRead('projects.restore', p.id)) entire.push(ownCounts(p));
            continue;
          }
          if (canRead('projects.get', p.id)) entire.push(ownCounts(p));
          else if (this.copyProjectHeld(p.id)) copies.push(p);
          else {
            const summary = this.partialSummary(account, p);
            if (summary) projected.push(summary);
          }
        }
        // Résumés projetés après les projets lus en entier, par nom puis identifiant (comme les copies, `projectsList`
        // du noyau) : leur rang dans l'ordre « modifié en dernier » du noyau trahirait la date de modification retirée.
        projected.sort((a, b) => a.name.localeCompare(b.name, 'fr') || a.id.localeCompare(b.id));
        return [...entire, ...projected, ...copies];
      }
      case 'items.list': {
        // EQUIPE-DROITS, étape 1b (LST ; fiche UC08 § 3.5 ; inventaire n° 9, D23) : seulement les éléments que le compte lit — même
        // décision qu'`items.get` (`itemReader` : permissions à règle, invité, copie partielle), corbeille (`includeDeleted`) et
        // `ids` compris : un élément non lu et un identifiant inconnu donnent la même réponse. Une permission « Lister les objets »
        // plus large que « Lire un objet » ne rend plus rien de plus ; les appels imbriqués (export d'une vue, tableau de bord,
        // rapport, extensions, assistants) reçoivent cette liste. Raccourci : lecteur sans condition de tout l'espace ou du projet
        // **demandé** (`params.projectId`, jamais déduit de la réponse ; la liste ne rend que des éléments de ce projet), sans
        // décision une à une.
        const list = result as Item[];
        if (list.length === 0 || this.readsEveryItem(account, requestedProject(params))) return result;
        const reads = this.itemReader(account, list.map((i) => i.id));
        return list.filter((i) => reads.item(i.id));
      }
      case 'links.list':
        return this.filterLinks(result as Link[], account, requestedProject(params));
      case 'baselines.list':
        // Étape 1b (fiche UC08 § 3.5) et relance 1, décision (h) : voir `readBaselines`.
        return this.readBaselines(account, result as Baseline[]);
      case 'history.list':
        // Même règle événement par événement que `filterHistoryEvents` (factorisée pour `GET /v1/history` du point) ; la page est
        // complétée après filtrage (relance 1 de COORD-FUITES-D268, B1).
        return this.completedHistoryPage(account, result as HistoryEvent[], params);
      case 'portfolio.targets': {
        // Objets candidats des seuls projets lisibles (R1-K-6). Quatrième tour (balayage final) : et seulement ceux que
        // le compte lit (décision `items.get`, `itemReader`) — un lecteur du projet (« Lire un projet ») qui ne lit
        // pas chaque objet recevait la référence, le titre et l'état de tous.
        // Limite écrite (relecture du quatrième tour, sonde PD) : le module coupe la liste à `limit` (50 par défaut)
        // **avant** ce filtre, qui ne reçoit pas les paramètres de l'appel. En faisant varier `limit`, un lecteur partiel
        // apprend combien d'objets illisibles précèdent le premier qu'il lit (oracle de position et de compte, sans
        // identifiant, titre ni valeur) ; et si les 50 premiers lui sont illisibles, la liste est vide alors que des
        // cibles lisibles existent. Correction proposée au module du portefeuille : appliquer `limit` après la décision
        // d'accès (point ouvert).
        const list = (result as DependencyTarget[]).filter((t) => !t.projectId || canRead('projects.get', t.projectId));
        if (this.readsEveryItem(account, null)) return list;
        const reads = this.itemReader(account, list.map((t) => t.itemId));
        return list.filter((t) => reads.item(t.itemId));
      }
      case 'meetings.checkProposal':
        // Alertes de similarité : calculées sur tous les objets et propositions du projet (chantier
        // `fuites-preparation-divergences`) — seulement celles dont la cible est lisible (lecteur sans condition de tout
        // l'espace : sans décision une à une ; d'un projet entier : projet des cibles relu par lots, `itemReader`).
        return this.readsEveryItem(account, null) ? result : this.filterAlerts(result as ProposalAlert[], this.itemReader(account, (result as ProposalAlert[]).map((a) => a.targetId)));
      case 'meetings.list': {
        // Réunions du projet (sonde P9) : seules celles dont l'objet est lisible (invité de la réunion compris).
        const list = result as MeetingSummary[];
        if (this.readsEveryItem(account, null)) return result;
        const reads = this.itemReader(account, list.map((m) => m.item.id));
        return list.filter((m) => reads.item(m.item.id));
      }
      case 'proposals.list': {
        // Propositions du projet : seulement celles dont l'objet visé, ou l'objet à créer, est lisible (même décision que
        // la préparation d'une réunion).
        const list = result as Proposal[];
        if (this.readsEveryItem(account, null)) return result;
        const reads = this.itemReader(account, list.map((p) => p.id));
        return list.filter((p) => reads.proposal(p.id));
      }
      case 'documents.list': {
        // Documents du projet (second tour, relecture : titre d'un document que `items.get` refuse) : seuls ceux dont
        // l'objet est lisible — même règle que `meetings.list`.
        const list = result as DocumentSummary[];
        if (this.readsEveryItem(account, null)) return result;
        const reads = this.itemReader(account, list.map((d) => d.item.id));
        return list.filter((d) => reads.item(d.item.id));
      }
      case 'documents.search': {
        // Résultats de recherche : même règle, sur le document trouvé (titre, extrait).
        const list = result as SearchHit[];
        if (this.readsEveryItem(account, null)) return result;
        const reads = this.itemReader(account, list.map((h) => h.document.item.id));
        return list.filter((h) => reads.item(h.document.item.id));
      }
      case 'recordings.list': {
        // Enregistrements (accordés par le groupe du module) : l'intitulé d'une réunion que le compte ne lit pas
        // (`items.get`) est neutralisé ; l'enregistrement reste (son accès relève de sa propre permission).
        const list = result as RecordingSummary[];
        if (this.readsEveryItem(account, null)) return result;
        const reads = this.itemReader(account, list.map((r) => r.meetingId));
        return list.map((r) => (reads.item(r.meetingId) ? r : { ...r, meetingTitle: NEUTRAL_MEETING }));
      }
      case 'imports.list': {
        // Imports du projet (cinquième tour, balayage complet) : les motifs d'annulation impossible citent la référence
        // d'un objet de l'import (« <réf.> : <refus> », qui nomme aussi projet et type) ; la liste ne porte pas les lignes
        // (seules à permettre la décision de `imports.get`). Pour qui ne lit pas tout objet du projet, supprimés compris
        // (propriété de ses permissions), motifs remplacés par un renvoi neutre au détail de l'import (`ok` inchangé).
        const whole = new Map<string, boolean>();
        return (result as ImportBatch[]).map((b) => {
          if (b.revertible.reasons.length === 0) return b;
          if (!whole.has(b.projectId)) whole.set(b.projectId, this.readsEveryItem(account, b.projectId) || this.readsWholeProject(account, b.projectId, { card: false, derived: false, withDeleted: true }));
          return whole.get(b.projectId) ? b : { ...b, revertible: { ...b.revertible, reasons: [NEUTRAL_REVERT_REASONS] } };
        });
      }
      case 'providers.runs': {
        // Exécutions des assistants (cinquième et sixième tours) : identifiants des propositions créées et avertissements
        // qui citent le titre d'une action de la réponse — `filterAssistantRun`.
        const runs = result as AssistantRun[];
        if (this.readsEveryItem(account, null)) return result;
        const ids = runs.flatMap((r) => r.proposalIds);
        const reads = this.itemReader(account, ids);
        const titles = this.proposalTitles(ids);
        return runs.map((r) => this.filterAssistantRun(r, account, reads, titles));
      }
      case 'documents.syncExternal': {
        // Reprise des fichiers externes d'un projet (cinquième tour, balayage complet) : une entrée par document repris,
        // avec sa référence — seuls les documents que le compte lit (comme `documents.list`).
        const list = result as { documentId: string; ref: string; version: number }[];
        if (this.readsEveryItem(account, null)) return result;
        const reads = this.itemReader(account, list.map((d) => d.documentId));
        return list.filter((d) => reads.item(d.documentId));
      }
      case 'connectors.list':
        // Dernière synchronisation de chaque connexion : cause d'un échec réduite comme dans `connectors.get`.
        return (result as ConnectorSummary[]).map((c) => this.neutralSyncCause(c, account));
      case 'connectors.syncs':
        // Synchronisations d'une connexion (cinquième tour, remarque de la relecture) : même règle, ligne par ligne.
        return (result as ConnectorSync[]).map((s) => this.neutralSyncCause(s, account));
      default:
        return result;
    }
  }

  /**
   * Vue d'un module qui désigne des objets du projet (ou de l'espace) : chaque désignation d'un objet que le compte ne
   * lit pas est retirée (décision `items.get`, `itemReader`) ; agrégats gardés (limite écrite dans `filterResult`), **sauf** ceux
   * du budget et de la charge, recalculés sur les seuls éléments lus (`budgetOfReadLines`, `workloadOfReadItems`), et le coût prévu
   * d'une référence, rendu seulement à qui lit chaque élément du projet (`baselines.compare`, relance 4 de COORD-FUITES-D268, m2).
   * Lecteur sans condition de tout l'espace : réponse inchangée, sans décision une à une ; autres comptes : objets cités
   * relus par lots (un lecteur sans condition d'un projet est couvert par son attribution, sans décision une à une).
   * Par méthode :
   * - `risks.register` (sonde P7) : lignes du registre, identifiants des cases de la matrice et des risques sans
   *   cotation, anomalies `rows.<réf.>` des lignes retirées ;
   * - `phases.overview` et les écritures qui rendent la même vue (`phases.decide`, `phases.plan`, `phases.assignRole`),
   *   `projects.closureOverview` (sonde P8) : objets qui empêchent un prérequis (`checks[].failing`), aussi dans l'état
   *   des prérequis gardé avec chaque décision de jalon ;
   * - `baselines.compare` : éléments ajoutés, retirés ou modifiés depuis la référence ;
   * - `finance.budget` (COORD-FUITES-D268, relance 2, D12) : budget **recalculé** par la règle du noyau sur les seules
   *   lignes lues (`budgetOfReadLines`) — totaux, écarts, ventilations, alertes, explications et prévision ne viennent que d'elles ;
   * - `finance.workload`, `portfolio.workload` (troisième tour, sonde S-A) : charge **recalculée** par la règle du
   *   module sur les seuls objets lus (`workloadOfReadItems`, `sharedWorkloadOfReadItems`) — ressources, périodes,
   *   charges, totaux, surcharges, alertes et signalements de noms ne viennent que d'eux. CAL-g (D-170) : le recalcul
   *   compte avec **les mêmes jours de travail que le module** (lus par le serveur, jamais ceux de l'équipe à la place) ;
   *   le lecteur d'au moins un élément d'une personne voit sa capacité de période et l'origine de ses jours (D-136 Q2 (1)),
   *   mais une ressource sans aucun élément lu (capacité saisie seule) n'a ni l'un ni l'autre (D-60 (14), D-114) : le noyau
   *   ne les rend que pour une ressource d'au moins un élément, donc aussi dans les réponses gardées sans recalcul ; jamais une date ;
   * - `portfolio.overview` : objets en retard, bloqués, décisions en attente, risques les plus élevés, prochain jalon
   *   porté par un objet (libellé, objet, date et retard) ; sans lecture de tout le projet, alertes budgétaires (textes
   *   qui peuvent nommer une ligne, sans identifiant : retirées, le signal `overrun` reste) ; sans « Lire l'historique »
   *   sur le projet, résumé de la dernière activité neutre (date et auteur gardés) ;
   * - `projects.columnValues` (troisième tour, sonde S-B) : cases des colonnes de modules des seuls objets lus ;
   * - `projects.migrationPlan` (second tour) : valeurs perdues et contrôles non respectés d'un objet illisible ; valeur
   *   perdue de la fiche sans « Lire un projet » ;
   * - `imports.get`, `imports.execute`, `imports.revert` (second tour), `imports.recordDocuments` (cinquième tour) :
   *   objet, référence, titre et message d'une ligne liée à un objet illisible (rang, ligne du fichier et issue gardés) ;
   * - `connectors.analyse`, `connectors.apply`, `connectors.getSync`, `connectors.run` (troisième tour, balayage final) :
   *   lignes d'une synchronisation liées à un objet illisible retirées (`filterConnectorRows`) ;
   * - `imports.preview`, `imports.scanDocuments` (quatrième tour, sondes S1 et S2) : ligne rapprochée d'un objet
   *   illisible mise en erreur neutre, candidats et avertissements qui le nomment retirés (`filterImportPreview`) ;
   *   rapprochement des fichiers refait sur les seuls documents lus (`filterDocumentScan`) ;
   * - `documents.previewTemplate` (quatrième tour, balayage final) : aperçu avec les données d'un projet refusé à qui ne
   *   lit pas tout l'espace (texte rendu, projet absent de la réponse).
   * Hors de cette fonction (listes, `filterResult`) : `meetings.list`, `proposals.list`, `documents.list`,
   * `documents.search`, `portfolio.targets` (entrées d'un objet illisible retirées), `recordings.list` (intitulé de
   * la réunion neutralisé) ; cinquième tour : `recordings.previewRetention` (même intitulé neutre,
   * `filterRetentionPreview`), `imports.list` (motifs d'annulation), `providers.runs` (propositions créées ; sixième tour : avertissements qui citent une action, `filterAssistantRun`),
   * `documents.syncExternal` (documents repris) et
   * les connexions (`connectors.list`, `connectors.get`, `connectors.syncs` et les écritures qui rendent une connexion :
   * cause d'un échec, `neutralSyncCause`).
   */
  private filterModuleView(method: string, result: unknown, account: AccessAccount | null): unknown {
    // BAO-8-D28 (D-274) : `finance.budget` passe toujours par `budgetOfReadLines`, même pour qui lit tout l'espace, pour que
    // les pièces d'achat (part payée, décompte, écart) restent refusées sans « Lire les marchés et achats ».
    if (method !== 'finance.budget' && this.readsEveryItem(account, null)) return result;
    const keep = <E>(list: readonly E[], id: (e: E) => string, reads: ItemReader) => list.filter((e) => reads.item(id(e)));
    switch (method) {
      case 'risks.register': {
        const reg = result as RiskRegister;
        const reads = this.itemReader(account, [...reg.rows.map((r) => r.id), ...(reg.matrix ? [...reg.matrix.cells.flatMap((c) => c.itemIds), ...reg.matrix.unratedIds] : [])]);
        const rows = keep(reg.rows, (r) => r.id, reads);
        const removed = new Set(reg.rows.filter((r) => !rows.includes(r)).map((r) => `rows.${r.ref}`));
        return {
          ...reg,
          issues: reg.issues.filter((i) => !removed.has(i.path ?? '')),
          rows,
          matrix: reg.matrix && {
            ...reg.matrix,
            cells: reg.matrix.cells.map((c) => ({ ...c, itemIds: c.itemIds.filter((id) => reads.item(id)) })),
            unratedIds: reg.matrix.unratedIds.filter((id) => reads.item(id)),
          },
        };
      }
      case 'phases.overview':
      case 'phases.decide':
      case 'phases.plan':
      case 'phases.assignRole':
      case 'projects.closureOverview': {
        const view = result as PhaseOverview | ClosureOverview;
        // Points de validation (SM-14) : leurs prérequis sont filtrés comme ceux de la sortie, sinon un compte à lecture partielle y lirait
        // des titres et des nombres d'éléments qu'il ne lit pas (D-60 (14)).
        const points = 'points' in view ? view.points : undefined;
        const reads = this.itemReader(
          account,
          [...view.checks, ...view.decisions.flatMap((d) => d.checks), ...(points ?? []).flatMap((p) => p.checks)].flatMap((c) => [...c.failing.map((f) => f.id), ...(checkCoverage(c)?.ids ?? [])]),
        );
        // Texte d'un contrôle d'éléments (SM-08, D-60 (14), ARB-I-17) : recompté sur les seuls éléments lus, avec la phrase
        // « Vérification incomplète… » quand des éléments couverts ne le sont pas ; aucun nombre ni nom d'un élément non
        // lu. Le drapeau `ok` reste calculé sur tout. Texte gardé avec une décision de jalon (sans liste couverte) : aucun
        // nombre n'est sûr, la phrase seule remplace un texte d'éléments.
        const detail = (c: CheckResult, live: boolean): string => {
          const cov = live ? checkCoverage(c) : undefined;
          if (cov) {
            if (cov.ids.every((id) => reads.item(id))) return c.detail;
            return partialCheckDetail(cov, new Set(cov.ids.filter((id) => reads.item(id))));
          }
          return !live && isItemCheckDetail(c.detail) ? INCOMPLETE_CHECK : c.detail;
        };
        const checks = (list: CheckResult[], live: boolean) => list.map((c) => ({ ...c, detail: detail(c, live), failing: keep(c.failing, (f) => f.id, reads) }));
        // Un compte qui lit tout le projet de la décision (propriété de ses permissions, jamais des données) garde le texte
        // enregistré (critère (4) de SM-08 ; intégration, D-157) ; seuls les éléments en échec non lus sont retirés.
        const whole = new Map<string, boolean>();
        const readsWhole = (projectId: string) => {
          if (!whole.has(projectId)) whole.set(projectId, this.readsEveryItem(account, projectId) || this.readsWholeProject(account, projectId, { card: false, derived: false, withDeleted: true }));
          return whole.get(projectId)!;
        };
        return {
          ...view,
          checks: checks(view.checks, true),
          ...(points ? { points: points.map((p) => ({ ...p, checks: checks(p.checks, true) })) } : {}),
          decisions: view.decisions.map(
            (d): MilestoneDecision => ({ ...d, checks: readsWhole(d.projectId) ? d.checks.map((c) => ({ ...c, failing: keep(c.failing, (f) => f.id, reads) })) : checks(d.checks, false) }),
          ),
        };
      }
      case 'baselines.compare': {
        const cmp = result as BaselineComparison;
        const reads = this.itemReader(account, [...cmp.added, ...cmp.removed, ...cmp.changed].map((x) => x.id));
        // Relance 4 de COORD-FUITES-D268 (m2 b) : le coût prévu compare deux clichés des totaux du budget du projet entier (celui de la
        // référence, gardé, et celui du jour) ; un cliché ne se recalcule pas sur les lignes lues — il n'est rendu qu'à un compte qui
        // lit chaque élément du projet ; sinon `budget: null`, `budgetCaptured` inchangé, comme pour un compte sans « Lire le budget »
        // (`core/handlers.ts`). Mode individuel : inchangé (aucun compte).
        // Relance 5 (Bq1) : éléments **supprimés compris** (`readsWholeProject`, `withDeleted`, comme les données d'historique) — le cliché de la
        // référence compte les lignes vivantes du jour de la référence ; décidé sur les seuls éléments vivants du jour, une ligne jamais
        // lue puis supprimée se lisait par l'écart entre le cliché et le jour, alors que la liste `removed` rendue ne la porte pas.
        const wholeBudget = cmp.budget === null || !account || this.readsEveryItem(account, cmp.baseline.projectId) || this.readsWholeProject(account, cmp.baseline.projectId, { card: false, derived: false, withDeleted: true });
        return {
          ...cmp,
          // Relance 1 de 1b, décision (h) : la référence comparée est rendue comme dans la liste (nombre des éléments lus, `changeId`).
          baseline: this.readBaselines(account, [cmp.baseline])[0]!,
          ...(wholeBudget ? {} : { budget: null }),
          added: keep(cmp.added, (x) => x.id, reads),
          removed: keep(cmp.removed, (x) => x.id, reads),
          changed: keep(cmp.changed, (x) => x.id, reads),
        };
      }
      case 'baselines.capture':
        // Relance 1 de 1b, décision (h) : même règle sur la référence rendue à qui la prend (aujourd'hui sans effet : prendre une
        // référence demande déjà de lire tous les éléments du projet).
        return this.readBaselines(account, [result as Baseline])[0]!;
      case 'planning.workdays': {
        // CAL-h (D-175) : seules les lignes des éléments que le compte lit ; un calendrier sans ligne gardée disparaît et chaque calendrier est ramené à la réunion des
        // périodes des lignes gardées — la réponse est celle que le module rendrait si les éléments illisibles n'existaient pas (aucun nom, aucune date d'une personne
        // dont le compte ne lit aucun élément). Lecteur sans condition du projet : inchangée.
        const planning = result as PlanningDays;
        if (this.readsEveryItem(account, planning.projectId)) return planning;
        const reads = this.itemReader(account, planning.rows.map((r) => r.itemId));
        return reducePlanningDays(planning, (id) => reads.item(id));
      }
      case 'finance.budget':
        return this.budgetOfReadLines(result as BudgetSummary, account);
      case 'finance.workload':
        return this.workloadOfReadItems(result as WorkloadSummary, account);
      case 'procurement.summary': {
        // BAO-10 : marchés, avenants, pièces, fournisseurs et alertes d'objets illisibles retirés ; liens vers eux remis à vide.
        const summary = result as ProcurementSummary;
        const reads = this.itemReader(account, procurementSummaryIds(summary));
        return reduceProcurementSummary(summary, (id) => reads.item(id));
      }
      case 'portfolio.overview':
        return this.filterPortfolioOverview(result as PortfolioOverview, account);
      case 'portfolio.workload':
        return this.sharedWorkloadOfReadItems(result as SharedWorkload, account);
      case 'projects.columnValues': {
        // Colonnes calculées par les modules (troisième tour, sonde S-B : `risks.level`, `documents.review`, servies aussi
        // à `documents.exportView`) : chaque fournisseur rend une case par objet, rangée sous son identifiant — seules
        // les cases des objets lus restent (le contenu d'une case ne dépend que de son objet).
        const values = result as ModuleColumnValues;
        const reads = this.itemReader(account, Object.values(values).flatMap((cells) => Object.keys(cells)));
        return Object.fromEntries(Object.entries(values).map(([column, cells]) => [column, Object.fromEntries(Object.entries(cells).filter(([id]) => reads.item(id)))]));
      }
      case 'projects.migrationPlan': {
        // Valeurs perdues et contrôles non respectés : entrées d'un objet illisible retirées ; valeur de la fiche
        // (`itemId` nul) gardée seulement si le compte lit le projet (« Lire un projet »). Comptes et motifs de blocage
        // (types, nombres) : agrégats du projet entier (limite écrite).
        const plan = result as MigrationPlan;
        const reads = this.itemReader(account, [...plan.dataLoss.flatMap((d) => (d.itemId ? [d.itemId] : [])), ...plan.ruleViolations.map((v) => v.itemId)]);
        const sheet = plan.dataLoss.some((d) => d.itemId === null) && this.decideFor('projects.get', { projectId: plan.projectId }, account).allowed;
        return {
          ...plan,
          dataLoss: plan.dataLoss.filter((d) => (d.itemId === null ? sheet : reads.item(d.itemId))),
          ruleViolations: keep(plan.ruleViolations, (v) => v.itemId, reads),
        };
      }
      case 'imports.get':
      case 'imports.execute':
      case 'imports.revert':
      case 'imports.recordDocuments': {
        // Lignes d'un import : une ligne liée à un objet que le compte ne lit pas garde son rang, sa ligne de fichier
        // et son issue (comptes du lot inchangés), mais ni l'objet, ni sa référence, ni son titre, ni le message.
        // Ligne sans objet (ignorée, en erreur) : contenu du fichier importé, rendue telle quelle.
        // Motifs d'annulation impossible : le module les écrit avec la référence de l'objet en tête ou dans le texte
        // (`imports` : « <réf.> a été modifié… », « <réf.> : <refus> » qui nomme projet et type) — un motif qui cite la
        // référence d'un objet retiré est remplacé par un seul motif neutre (`ok` inchangé). La décision ne porte que sur
        // les références des lignes retirées (rendues par le module, jamais devinées), lues comme des mots entiers.
        const batch = result as ImportBatchDetail;
        const reads = this.itemReader(account, batch.rows.flatMap((r) => (r.itemId ? [r.itemId] : [])));
        const hidden = batch.rows.filter((r) => r.itemId !== null && !reads.item(r.itemId));
        if (hidden.length === 0) return result;
        const refs = hidden.flatMap((r) => (r.ref ? [r.ref.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')] : []));
        const cites = refs.length === 0 ? null : new RegExp(`(^|[^\\p{L}\\p{N}_-])(${refs.join('|')})(?![\\p{L}\\p{N}_-])`, 'u');
        const reasons = batch.revertible.reasons.filter((m) => !cites?.test(m));
        return {
          ...batch,
          revertible: {
            ...batch.revertible,
            reasons: reasons.length === batch.revertible.reasons.length ? reasons : [...reasons, `Un élément de l’import que ce compte ne lit pas empêche l’annulation (détail non présenté).`],
          },
          rows: batch.rows.map((r) => (hidden.includes(r) ? { ...r, itemId: null, ref: null, title: NEUTRAL_ELEMENT, message: null } : r)),
        };
      }
      case 'imports.preview':
        return this.filterImportPreview(result as ImportPreview, account);
      case 'imports.scanDocuments':
        return this.filterDocumentScan(result as DocumentScan, account);
      case 'documents.previewTemplate': {
        // Aperçu d'un modèle « avec les données d'un projet » (quatrième tour, balayage final) : le module le rend avec
        // tous les objets du projet (listes, références, champs) — texte rendu, sans identifiant à retirer. La réponse
        // ne dit pas le projet (paramètre de l'appel, absent du filtre) : seul un lecteur sans condition de tout
        // l'espace le reçoit ; les autres sont refusés avec une explication, l'aperçu avec des exemples reste ouvert.
        // Limite écrite : refus plus large que nécessaire pour le lecteur de tout un projet (point ouvert).
        const preview = result as TemplatePreview;
        if (preview.mode !== 'project') return result;
        throw new PosError(
          'FORBIDDEN',
          'L’aperçu avec les données d’un projet reprend des éléments que ce compte peut ne pas lire : il est réservé aux comptes qui lisent tout l’espace. L’aperçu avec des valeurs d’exemple reste disponible.',
        );
      }
      case 'connectors.analyse':
        return this.filterConnectorRows(result as ConnectorAnalysis, account);
      case 'connectors.apply':
      case 'connectors.getSync':
        return this.filterConnectorRows(result as ConnectorSyncDetail, account);
      case 'connectors.run': {
        const run = result as ConnectorPolicyRun;
        const analysis = this.filterConnectorRows(run.analysis, account);
        const hidden = run.analysis.rows.filter((r) => !analysis.rows.includes(r));
        return { ...run, reasons: this.neutralMessages(run.reasons, hidden), analysis, sync: run.sync && this.filterConnectorRows(run.sync, account) };
      }
      default:
        return result;
    }
  }

  /**
   * Lignes d'une synchronisation de tableur (analyse, application, synchronisation enregistrée) pour un compte qui ne
   * lit pas chaque objet (troisième tour, balayage final) : une ligne liée à un objet illisible (décision `items.get`,
   * `itemReader`) porte sa référence, son titre, les valeurs du projet et du dernier état synchronisé — elle est
   * **retirée**, comme une entrée de `documents.list` (son identifiant `item:<id>` désigne l'objet). Ligne sans objet
   * (nouvelle dans le fichier, événement) : contenu du fichier, gardée. Avertissements et problèmes qui citent une ligne
   * retirée (sa référence comme mot entier, ou son titre), et cause d'un échec qui en cite une : remplacés par un seul
   * message neutre (`neutralMessages`).
   * Gardés (limite écrite, D9) : comptes de la synchronisation, valeurs lues dans le fichier (`valueChoices`), en-têtes
   * et taille du fichier ; l'empreinte de l'analyse reste celle du module (une application porte sur toutes les lignes ;
   * les écritures restent décidées ligne par ligne au nom du compte, D3-3).
   */
  private filterConnectorRows<T extends { rows: ConnectorSyncRow[]; warnings: string[]; problems?: string[]; error?: string | null }>(view: T, account: AccessAccount | null): T {
    const reads = this.itemReader(account, view.rows.flatMap((r) => (r.itemId ? [r.itemId] : [])));
    const hidden = view.rows.filter((r) => r.itemId !== null && !reads.item(r.itemId));
    if (hidden.length === 0) return view;
    return {
      ...view,
      rows: view.rows.filter((r) => !hidden.includes(r)),
      warnings: this.neutralMessages(view.warnings, hidden),
      ...(Array.isArray(view.problems) ? { problems: this.neutralMessages(view.problems, hidden) } : {}),
      // Cause d'un échec enregistré (synchronisation) : même règle que les avertissements.
      ...(typeof view.error === 'string' ? { error: this.neutralMessages([view.error], hidden)[0]! } : {}),
    };
  }

  /**
   * Cause d'un échec de synchronisation dans une **liste** (`connectors.list`, `connectors.get` : dernière synchronisation ;
   * `connectors.syncs` : chaque synchronisation ; cinquième tour, remarque de la relecture). Le module y écrit la cause de
   * l'échec d'une écriture (« Ligne 3 (A-3) : <refus du noyau> »), qui peut citer la référence, le titre ou une valeur
   * d'un objet ; la liste ne porte pas les lignes de la synchronisation, seules à permettre la décision de
   * `filterConnectorRows` (sur les références et titres que le module a rendus pour ces lignes). Pour un compte qui ne lit
   * pas tout objet du projet de la connexion, supprimés compris (`readsEveryItem`, ou portées plus étroites qui les
   * couvrent tous, `readsWholeProject` sans la fiche — propriété de ses permissions, jamais du texte), la cause est donc remplacée par un renvoi neutre au détail de la synchronisation (`connectors.getSync`), où
   * elle est rendue réduite aux lignes lues. Échec sans cause, réussite, lecteur sans condition du projet : inchangé.
   */
  private neutralSyncCause<T extends ConnectorSummary | ConnectorSync>(row: T, account: AccessAccount | null): T {
    const summary = 'lastSync' in row ? (row as ConnectorSummary) : null;
    const cause = summary ? summary.lastSync?.error : (row as ConnectorSync).error;
    if (!cause || this.readsEveryItem(account, row.projectId) || this.readsWholeProject(account, row.projectId, { card: false, derived: false, withDeleted: true })) return row;
    if (summary) return { ...summary, lastSync: { ...summary.lastSync!, error: NEUTRAL_SYNC_CAUSE } } as T;
    return { ...row, error: NEUTRAL_SYNC_CAUSE };
  }

  /**
   * Disques montés sans lettre de ce poste (`workspace.mounts`, `workspace.allowMount`, `workspace.forgetMount` ; D233-DISQUE-SANS-LETTRE,
   * session 1c, avenant D-234, choix A2 d'ORCH) : ces méthodes sont permises à tout compte actif (`anyAccount`), mais le libellé d'un
   * dossier porte le titre d'un document ou le nom d'un modèle. Il n'est gardé que si la **règle des fichiers sources** (`fileReading`,
   * jamais une seconde règle) laisse le compte lire ce dossier, jugé sur son chemin complet (dossier de l'espace suivi de `path`, comme
   * le paramètre que lit `check`) ; sinon « Un dossier des documents », ou « Un dossier des modèles » sous `files/documents/modeles/`.
   * Libellé sans titre aussi si le chemin ne se place pas dans l'espace (hypothèse : jamais, par construction). Les deux listes sont
   * filtrées ; le dossier du partage garde son libellé (aucune donnée de projet). Le chemin (`path`) reste rendu : il sert à autoriser
   * et à retirer, jamais à l'affichage (limite écrite : il porte l'identifiant aléatoire du dossier, sans titre ni contenu). Les
   * réglages du poste et la trace gardent le libellé complet (trace sans projet : rendue à un administrateur de l'espace seulement).
   */
  private filterMounts(mounts: StationMounts, account: AccessAccount | null): StationMounts {
    const shown = (mount: StationMount): StationMount => {
      if (mount.place !== 'documents') return mount;
      const parts = mount.path.split('/');
      const path = join(this.s.info.directory, ...parts);
      if (this.lookup.relativeFile!(path) !== null && this.fileReading(account, path).readable) return mount;
      return { ...mount, label: parts[2] === 'modeles' ? MOUNT_LABEL_TEMPLATES : MOUNT_LABEL_DOCUMENTS };
    };
    return { ...mounts, refused: mounts.refused.map(shown), allowed: mounts.allowed.map(shown) };
  }

  /**
   * Aperçu de la conservation (`recordings.previewRetention`, cinquième tour, défaut majeur de la relecture) : le module
   * liste **tous** les enregistrements (ou transcriptions) de l'espace que la règle supprimerait, chacun avec le titre de
   * sa réunion — y compris d'une réunion que le compte ne lit pas, ou d'un projet absent de sa liste. Le candidat ne
   * porte que l'identifiant de l'enregistrement ou de la transcription : sa réunion est retrouvée par la cible que le
   * module des enregistrements fournit lui-même pour cet identifiant (crochet `resolveAccessTarget` : `recordingId` →
   * réunion de l'enregistrement, `id` d'une transcription → sa réunion), sans lire ses tables ni changer le module.
   * Titre gardé seulement si le compte lit la réunion (décision `items.get`, `itemReader`) ; sinon intitulé neutre
   * (`NEUTRAL_MEETING`, comme `recordings.list`) ; réunion non retrouvée : neutre (refus prudent). Candidats, libellés,
   * dates et empreinte : ceux du module (la conservation est une décision de l'espace, l'empreinte ne porte que des
   * identifiants). Lecteur sans condition de tout l'espace : inchangé.
   */
  private filterRetentionPreview(preview: RetentionPreview, account: AccessAccount | null): RetentionPreview {
    if (preview.candidates.length === 0 || this.readsEveryItem(account, null)) return preview;
    const lookup = this.lookupWith(this.guardModules);
    const meetingOf = (id: string): string | null => {
      const t = preview.kind === 'audio' ? lookup.moduleTarget?.('recordings.audioData', { recordingId: id }) : lookup.moduleTarget?.('recordings.transcript', { id });
      return typeof t?.objectId === 'string' && t.objectId !== '' ? t.objectId : null;
    };
    const meetings = preview.candidates.map((c) => meetingOf(c.id));
    const reads = this.itemReader(account, meetings.filter((m): m is string => m !== null));
    return { ...preview, candidates: preview.candidates.map((c, i) => (meetings[i] && reads.item(meetings[i]!) ? c : { ...c, meetingTitle: NEUTRAL_MEETING })) };
  }

  /**
   * Exécution d'un assistant (`providers.runs`, sixième tour, défaut majeur de la relecture, sonde P-RUNS). La trace
   * garde les avertissements de lecture de la réponse (`parsed.warnings` du module des fournisseurs), qui commencent par
   * le titre de l'action entre guillemets (« <titre> » : échéance « <valeur> » non reprise, citation absente, ignorée…)
   * et citent parfois une valeur proposée ; une exécution « drafted » (mode équipe) les garde aussi, sans proposition
   * enregistrée. Pour qui ne lit pas sans condition tout le projet de l'exécution (`readsEveryItem`) :
   * - identifiants des propositions : seules celles que le compte lit (objet visé ou à créer, `itemReader`) ;
   * - avertissement qui commence par un titre cité (« … ») : gardé seulement s'il est celui d'une proposition de
   *   l'exécution que le compte lit (titre relu dans la table, `proposalTitles`) ; sinon — proposition illisible,
   *   brouillon non publié, action refusée ou ignorée, proposition disparue — retiré (refus prudent : le titre n'est
   *   jamais deviné du texte) ;
   * - avertissement qui contient le titre d'une proposition illisible de l'exécution, où que ce soit : retiré — dont
   *   celui d'un titre qu'une proposition lue partage avec une proposition illisible (la valeur citée peut être la
   *   sienne) ;
   * - avertissements retirés remplacés par un seul message neutre (leur nombre n'est pas rendu).
   * Les autres avertissements sont des textes fixes de Project OS (nombre de parties, élément sans titre, rang d'une
   * action refusée, aucune action) : gardés. Erreur, compteurs, destination, modèle : trace de l'exécution, inchangés.
   */
  private filterAssistantRun(run: AssistantRun, account: AccessAccount | null, reads: ItemReader, titles: ReadonlyMap<string, string>): AssistantRun {
    if (this.readsEveryItem(account, run.projectId)) return run;
    const readable = run.proposalIds.filter((id) => reads.proposal(id));
    const hiddenTitles = run.proposalIds.filter((id) => !reads.proposal(id)).flatMap((id) => (titles.get(id)?.trim() ? [titles.get(id)!.trim()] : []));
    const shown = readable.flatMap((id) => (titles.has(id) ? [titles.get(id)!] : []));
    const keep = (m: string) => (!m.startsWith('« ') || shown.some((t) => m.startsWith(`« ${t} »`))) && !hiddenTitles.some((t) => m.includes(t));
    const kept = run.warnings.filter(keep);
    const warnings = kept.length === run.warnings.length ? run.warnings : [...kept, NEUTRAL_DETAIL];
    return readable.length === run.proposalIds.length && warnings === run.warnings ? run : { ...run, proposalIds: readable, warnings };
  }

  /** Titres des propositions (charge utile), relus par lots : `filterAssistantRun`. Identifiant sans ligne : absent. */
  private proposalTitles(ids: readonly string[]): Map<string, string> {
    const out = new Map<string, string>();
    const wanted = [...new Set(ids)];
    for (let i = 0; i < wanted.length; i += 400) {
      const chunk = wanted.slice(i, i + 400);
      for (const r of this.s.db.all<{ id: string; payload: string }>(`SELECT id, payload FROM proposals WHERE id IN (${chunk.map(() => '?').join(', ')})`, ...chunk)) {
        const payload = (JSON.parse(r.payload) ?? {}) as { title?: unknown };
        if (typeof payload.title === 'string') out.set(r.id, payload.title);
      }
    }
    return out;
  }

  /**
   * Messages d'un module qui citent une ligne retirée — sa référence comme mot entier, ou son titre (textes rendus par le
   * module pour ces lignes, jamais devinés) : retirés, et remplacés par un seul message neutre ; les autres gardés.
   */
  private neutralMessages(messages: string[], hidden: readonly { ref: string | null; title: string }[]): string[] {
    const escape = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
    const refs = hidden.flatMap((r) => (r.ref ? [escape(r.ref)] : []));
    const titles = hidden.flatMap((r) => (r.title.trim() ? [r.title.trim()] : []));
    const byRef = refs.length === 0 ? null : new RegExp(`(^|[^\\p{L}\\p{N}_-])(${refs.join('|')})(?![\\p{L}\\p{N}_-])`, 'u');
    const cites = (m: string) => !!byRef?.test(m) || titles.some((t) => m.includes(t));
    const kept = messages.filter((m) => !cites(m));
    return kept.length === messages.length ? messages : [...kept, NEUTRAL_DETAIL];
  }

  /**
   * Aperçu d'un import (`imports.preview`, quatrième tour, sonde S1 de la relecture) pour un compte qui ne lit pas tout
   * le projet visé. Le module rapproche chaque ligne des objets **existants** du projet (par référence, puis par titre),
   * tous types compris pour les références : une ligne pouvait rendre l'objet, la référence, le titre et les valeurs
   * actuelles (`changes[].before`, étapes du statut) d'un objet que `items.get` refuse, et les candidats d'un titre
   * ambigu ; les références étant séquentielles, tout un type se lisait. Décision `items.get` (`itemReader`) sur les
   * seuls identifiants et références rendus par le module, jamais sur le texte :
   * - ligne rapprochée d'un objet illisible : **en erreur** (erreur neutre `NEUTRAL_IMPORT_ROW`), sans objet, ni
   *   candidats illisibles, ni statut visé, ni changements, ni avertissements (ceux du module peuvent citer l'objet),
   *   titre lu dans le fichier ; ce qu'elle aurait écrit n'est pas montré, donc ne doit pas s'exécuter : si le module
   *   l'aurait écrite (création ou mise à jour), l'empreinte rendue est changée et `imports.execute` refuse
   *   l'exécution (CONFLICT) tant que la ligne reste dans le fichier ;
   * - candidats d'un titre ambigu illisibles : retirés ; s'il n'en reste aucun, l'avertissement est retiré (la ligne
   *   est alors exactement celle qu'aurait rendue le module sans ces objets : création) ; sinon il ne cite que les
   *   références lues ;
   * - avertissement « référence d'un autre type » (`other_type_ref`, qui nomme l'objet) sur un objet illisible : retiré
   *   (le module y ajoute déjà « référence absente du projet », celui qu'il rendrait sans cet objet).
   * Comptes et nombre de décisions prises recalculés sur les lignes rendues. Gardés : contenu du fichier (colonnes,
   * cellules, valeurs à faire correspondre), cibles de la méthode, problèmes, et l'empreinte quand aucune ligne masquée
   * n'aurait été écrite. Limite écrite (point ouvert) : l'erreur neutre dit qu'un objet de cette référence ou de ce titre
   * existe (oracle d'existence, pas de valeur) ; une cellule d'un champ « référence » dit si la référence existe et son
   * type attendu. Correction proposée au module : rapprocher sur les seuls objets lus par le compte.
   * Nouveau projet (`project.id` nul) ou lecteur sans condition du projet : inchangé.
   */
  private filterImportPreview(preview: ImportPreview, account: AccessAccount | null): ImportPreview {
    const projectId = preview.project.id;
    if (!projectId || this.readsEveryItem(account, projectId)) return preview;
    const cited = preview.rows.flatMap((r) => [...(r.match ? [r.match.itemId] : []), ...r.ambiguous.map((a) => a.itemId)]);
    // Objet désigné par la référence d'une ligne dans un autre type (`other_type_ref`) : relu comme le module
    // (`byRef` : objets non supprimés du projet, référence en majuscules), seulement si un tel avertissement existe.
    const otherTypeRef = (r: ImportRowPreview) => r.warningDetails.some((w) => w.code === 'other_type_ref');
    const byRef = preview.rows.some(otherTypeRef) ? new Map(this.s.items.list({ projectId }).map((i) => [i.ref.toUpperCase(), i.id])) : new Map<string, string>();
    const otherOf = (r: ImportRowPreview): string | null =>
      otherTypeRef(r) ? (byRef.get((r.cells.find((c) => c.target === 'ref')?.display ?? '').trim().toUpperCase()) ?? null) : null;
    const reads = this.itemReader(account, [...cited, ...preview.rows.flatMap((r) => otherOf(r) ?? [])]);
    let written = false;
    let changed = false;
    const rows = preview.rows.map((r): ImportRowPreview => {
      if (r.match && !reads.item(r.match.itemId)) {
        changed = true;
        if (r.status === 'create' || r.status === 'update') written = true;
        return {
          ...r,
          title: r.cells.find((c) => c.target === 'title')?.display ?? '',
          status: 'error',
          proposed: null,
          decision: null,
          allowed: [],
          match: null,
          // Rapprochement et candidats s'excluent (module) : aucun candidat à garder.
          ambiguous: [],
          state: null,
          changes: [],
          errors: [{ column: null, message: NEUTRAL_IMPORT_ROW }],
          warnings: [],
          warningDetails: [],
          decisionTaken: false,
        };
      }
      const ambiguous = r.ambiguous.filter((a) => reads.item(a.itemId));
      const other = otherOf(r);
      const hideOther = other !== null && !reads.item(other);
      if (ambiguous.length === r.ambiguous.length && !hideOther) return r;
      changed = true;
      const warningDetails = r.warningDetails.flatMap((w) => {
        if (w.code === 'other_type_ref' && hideOther) return [];
        if (w.code === 'ambiguous_title' && ambiguous.length !== r.ambiguous.length) {
          return ambiguous.length === 0 ? [] : [{ code: w.code, message: `Des objets portent déjà ce titre (${ambiguous.map((a) => a.ref).join(', ')}) : aucun rapprochement proposé.` }];
        }
        return [w];
      });
      return { ...r, ambiguous, warningDetails, warnings: warningDetails.map((w) => w.message) };
    });
    if (!changed) return preview;
    return {
      ...preview,
      rows,
      counts: countStatuses(rows),
      decisionsTaken: rows.filter((r) => r.decisionTaken).length,
      // Empreinte changée : l'exécution rejoue l'analyse du module, qui écrirait une ligne non montrée — refusée.
      // Valeur non réversible (relecture du quatrième tour, sonde PC : le préfixe retiré rendait l'empreinte du module) ;
      // l'empreinte du module n'est pas calculable sans les objets masqués.
      fingerprint: written ? checksumOf({ reducedImportPreview: preview.fingerprint }) : preview.fingerprint,
    };
  }

  /**
   * Documents d'un dossier à importer (`imports.scanDocuments`, quatrième tour, sonde S2) : le module rapproche chaque
   * fichier d'un document existant du même titre (normalisé) — objet, référence et titre d'un document illisible
   * (oracle de titre). Rapprochement **refait par la règle du module** (`normalizeLabel`, dernier document de même titre
   * retenu, titre tiré du nom du fichier comme le module) sur les seuls documents lus : la réponse est celle que le
   * module rendrait sans les documents illisibles. Aucun fichier rapproché, ou lecteur sans condition du projet :
   * inchangée. Document cité introuvable (refus prudent) : rapprochements retirés.
   */
  private filterDocumentScan(scan: DocumentScan, account: AccessAccount | null): DocumentScan {
    const first = scan.files.find((f) => f.match)?.match;
    if (!first || !scan.typeKey) return scan;
    const projectId = this.lookup.item(first.itemId)?.projectId;
    if (projectId && this.readsEveryItem(account, projectId)) return scan;
    const existing = projectId ? this.s.items.list({ projectId, typeKeys: [scan.typeKey] }) : [];
    const reads = this.itemReader(account, existing.map((i) => i.id));
    const byTitle = new Map(existing.filter((i) => reads.item(i.id)).map((i) => [normalizeLabel(i.title), i]));
    return {
      ...scan,
      files: scan.files.map((f) => {
        const stem = (f.extension ? f.fileName.slice(0, -f.extension.length) : f.fileName).trim() || f.fileName;
        const same = byTitle.get(normalizeLabel(stem));
        return { ...f, match: same ? { itemId: same.id, ref: same.ref, title: same.title } : null };
      }),
    };
  }

  /**
   * Budget du projet (`finance.budget`) pour un compte qui ne lit pas toutes les lignes (COORD-FUITES-D268, relance 2, D12 ;
   * règle des fuites de D-267) : retirer les lignes ne suffit pas — totaux, écarts, ventilations par catégorie, par état, par
   * année et par nature, alertes du projet, explications (« de 2 lignes non annulées ») et prévision comptaient la ligne
   * cachée. Le budget est donc **recalculé par la règle du noyau** (`computeBudget`, aucune règle nouvelle, CH-12) sur les
   * seules lignes lues (décision `items.get`, `itemReader`) : la réponse est celle que le module rendrait si les lignes
   * illisibles n'existaient pas. L'enveloppe (champ de la fiche du projet) est gardée. Coût des ressources (BAO-8, déjà
   * calculé sur les éléments lus) : gardé ; seul le budget complet est refait par la fonction du noyau
   * (`withResourcesOutlook`) avec la somme des coûts finaux estimés des lignes lues et le coût prévu des ressources. Compte
   * qui lit toutes les lignes, budget non configuré ou sans ligne : réponse du module, inchangée. Projet introuvable (refus prudent) : aucun montant.
   *
   * Pièces d'achat liées (BAO-8, sous-étape 4c-3, D-274 ; CH-179 b) : les pièces de `linked.sources` sont des éléments du
   * projet. Une pièce n'est gardée que si le compte la lit (`items.get`, même `itemReader`) **et** si « Lire les marchés et
   * achats » (`procurement.summary`) lui est permis sur le projet (décision à blanc, sans trace). La réponse du module n'est
   * gardée telle quelle que si toutes les lignes et toutes les pièces sont gardées ; sinon le budget est recalculé sur les
   * lignes lues et les pièces gardées : montant, date, identifiant, décompte, explication et écart d'une pièce non gardée
   * n'existent pas dans la réponse. Aucun refus inscrit ; aucun droit ni rôle changé.
   */
  private budgetOfReadLines(budget: BudgetSummary, account: AccessAccount | null): BudgetSummary {
    if (!budget.configured || budget.lines.length === 0) return budget;
    const pieceIds = [...new Set(budget.lines.flatMap((l) => (l.linked?.sources ?? []).map((x) => x.itemId)))];
    const reads = this.itemReader(account, [...budget.lines.map((l) => l.id), ...pieceIds]);
    const read = new Set(budget.lines.filter((l) => reads.item(l.id)).map((l) => l.id));
    const projectId = this.lookup.item(budget.lines[0]!.id)?.projectId;
    // Sans pièce dans la réponse, rien à décider. Projet introuvable : aucune pièce gardée (refus prudent, plus bas).
    const piecesAllowed = pieceIds.length > 0 && !!projectId && this.decideFor('procurement.summary', { projectId }, account).allowed;
    const pieces = new Set(piecesAllowed ? pieceIds.filter((id) => reads.item(id)) : []);
    if (read.size === budget.lines.length && pieces.size === pieceIds.length) return budget;
    if (!projectId) {
      const { outlook: _outlook, ...rest } = budget;
      return { ...rest, totals: { planned: 0, committed: 0, actual: 0 }, variances: { committed: 0, actual: 0 }, lines: [], byCategory: [], byState: [], alerts: [], explanations: [] };
    }
    const project = this.s.projects.get(projectId);
    const def = this.s.projects.methodOf(project);
    // Relance 4 (m5) : même fonction que le module Finance (`projectBudget`), seule la liste des éléments diffère.
    const recomputed = projectBudget(def, this.s.items.list({ projectId }).filter((i) => read.has(i.id) || pieces.has(i.id)), project.fields);
    const resources = budget.outlook?.resources;
    if (!resources || !recomputed.outlook) return recomputed;
    // État « montré » : mêmes totaux (déjà ceux des éléments lus), budget complet refait avec la somme des coûts finaux estimés des lignes lues et le coût prévu des ressources ; tout autre état ne porte aucun montant.
    if (resources.status === 'shown' && resources.total && resources.remaining && resources.unit !== null) {
      return withResourcesOutlook(recomputed, { configured: true, unit: resources.unit, total: resources.total, remaining: resources.remaining });
    }
    return { ...recomputed, outlook: { ...recomputed.outlook, resources } };
  }

  /**
   * Charge du projet (`finance.workload`) pour un compte qui ne lit pas tout le projet (troisième tour, sonde S-A de la
   * relecture) : filtrer les contributions ne suffit pas — le nom d'une ressource est la valeur d'un champ de l'objet,
   * et la charge d'une case, le total, la surcharge, l'alerte, les périodes (de la première à la dernière chargée) et le
   * nombre d'objets terminés ignorés trahissent un objet caché (oracle). La charge est donc **recalculée par la règle
   * du module** (`computeWorkload`, aucune règle nouvelle) sur les seuls objets lus (décision `items.get`,
   * `itemReader`) : la réponse est celle que le module rendrait si les objets illisibles n'existaient pas. Données du
   * module gardées telles quelles : capacités saisies (relues dans la réponse : chacune y est une ressource) et
   * capacités non appliquées. Projet relu par le premier objet cité ; réponse sans aucun objet cité (charge non
   * configurée, ou seulement des capacités) : rien d'un objet, inchangée. Lecteur sans condition du projet : inchangée.
   * Objet cité introuvable (refus prudent) : ressources des seules capacités, sans charge. Lecteur de chaque objet vivant
   * par des portées plus étroites (chaque type, par exemple) : inchangée, sans recalcul.
   */
  private workloadOfReadItems(load: WorkloadSummary, account: AccessAccount | null): WorkloadSummary {
    if (!load.configured) return load;
    const cited = [...load.resources.flatMap((r) => r.cells.flatMap((c) => c.contributions)), ...load.unscheduled].map((c) => c.itemId);
    if (cited.length === 0) return load;
    const projectId = this.lookup.item(cited[0]!)?.projectId;
    if (!projectId) {
      return {
        ...load,
        periods: [],
        resources: load.resources.filter((r) => r.capacity !== null).map((r) => ({ ...r, cells: [], total: 0, unscheduled: 0, overloadedPeriods: 0 })),
        unscheduled: [],
        alerts: [],
      };
    }
    // Lecteur de chaque objet vivant du projet (sans condition, ou par des portées plus étroites qui les couvrent tous,
    // `readsWholeProject` sans la fiche) : le recalcul rendrait exactement la réponse du module (mêmes objets) — gardée sans recalcul
    // (quatrième tour, charge mesurée par la relecture).
    if (this.readsEveryItem(account, projectId) || this.readsWholeProject(account, projectId, { card: false, derived: false })) return load;
    const def = this.s.projects.methodOf(this.s.projects.get(projectId));
    const items = this.s.items.list({ projectId });
    const reads = this.itemReader(account, items.map((i) => i.id));
    const capacities = Object.fromEntries(load.resources.flatMap((r) => (r.resource !== null && r.capacity !== null ? [[r.resource, r.capacity] as const] : [])));
    // BAO-5 : mêmes affectations que le module (clé du module `resources`), **filtrées aux éléments lus** — même répartition que pour un lecteur complet.
    // COORD-FUITES-D268, fuite 3 : seulement si le compte lit « Budget et charge » des ressources (`resources.project`, à blanc) ; sinon aucune, comme `sharedWorkloadOfReadItems`.
    const assignmentsOf = this.s.service<ResourceAssignmentsSource>(RESOURCE_ASSIGNMENTS_SERVICE, () => NO_ASSIGNMENTS_SOURCE);
    const assigned = this.decideFor('resources.project', { projectId }, account).allowed ? assignmentsOf.forProject(projectId) : NO_ASSIGNMENTS_SOURCE.forProject(projectId);
    const assignments = new Map([...assigned].filter(([itemId]) => reads.item(itemId)));
    return {
      ...computeWorkload(
        def,
        resolveFinanceConfig(def),
        items.filter((i) => reads.item(i.id)),
        capacities,
        this.workDays(),
        this.s.service<PeopleDirectorySource>(PEOPLE_DIRECTORY_SERVICE, () => NO_PEOPLE_SOURCE).directory(),
        assignments,
        // BAO-4 : mêmes restes à faire que le module (clé du module `timesheets`), **lus pour les seuls éléments lus** — même règle que pour un lecteur complet.
        this.s.service<WorkloadRemainingSource>(TIMESHEETS_REMAINING_SERVICE, () => NO_REMAINING_SOURCE).forProject(projectId, (itemId) => reads.item(itemId)),
      ),
      ignoredCapacities: load.ignoredCapacities,
    };
  }

  /**
   * Jours de travail du recalcul de la charge (CAL-g, D-170) : **les mêmes calendriers que le module** (lus par le serveur, `workcal/read.ts`), jamais ceux de
   * l'équipe à la place ; illisibles : jours du calendrier (`null`), comme le module. Lire n'écrit rien.
   */
  private workDays() {
    try {
      return { calendars: readCalendars(this.s.db), asOf: this.s.now().slice(0, 10) };
    } catch {
      return null;
    }
  }

  /**
   * Charge partagée (`portfolio.workload`) : même principe que `workloadOfReadItems` — recalculée par la règle du
   * module (`computeSharedWorkload`) sur les projets retenus par le module (liste de la réponse, même ordre) et, dans
   * chacun, sur les seuls objets lus ; capacités partagées relues dans la réponse (chacune y est une ressource de son
   * unité). Les lignes de projet (nom, configuration) restent celles du module (limite écrite de `filterResult`).
   * Lecteur de chaque objet vivant de chaque projet retenu configuré (sans condition, ou par des portées plus étroites
   * qui les couvrent tous) : inchangée, sans recalcul ; sinon recalcul, où un projet ainsi lu en entier garde tous ses
   * objets (sans décision une à une). Il suffit d'**un** projet configuré lu en partie pour recalculer (`every`).
   */
  private sharedWorkloadOfReadItems(shared: SharedWorkload, account: AccessAccount | null): SharedWorkload {
    const cited = shared.groups.flatMap((g) => [...g.resources.flatMap((r) => r.cells.flatMap((c) => c.contributions)), ...g.unscheduled]);
    if (cited.length === 0) return shared;
    const configured = shared.projects.filter((row) => row.configured);
    const whole = new Map<string, boolean>();
    const readsWhole = (projectId: string) => {
      if (!whole.has(projectId)) whole.set(projectId, this.readsEveryItem(account, projectId) || this.readsWholeProject(account, projectId, { card: false, derived: false }));
      return whole.get(projectId)!;
    };
    if (configured.every((row) => readsWhole(row.projectId))) return shared;
    const assignmentsOf = this.s.service<ResourceAssignmentsSource>(RESOURCE_ASSIGNMENTS_SERVICE, () => NO_ASSIGNMENTS_SOURCE);
    const remainingOf = this.s.service<WorkloadRemainingSource>(TIMESHEETS_REMAINING_SERVICE, () => NO_REMAINING_SOURCE);
    const inputs = shared.projects.map((row) => {
      const project = this.s.projects.get(row.projectId);
      const def = this.s.projects.methodOf(project);
      if (!row.configured) return { project, def, items: [] };
      const items = this.s.items.list({ projectId: row.projectId });
      // BAO-5 étape 2 : mêmes affectations (clé du module `resources`) et mêmes restes à faire (clé du module `timesheets`, D15 de BAO-4) que le module.
      // Relance 1 (D-267, question 6) : comme le module, les affectations d'un projet n'entrent que si le compte lit « Budget et charge » de ce projet
      // (`resources.project`, décision de ce compte) ; sinon aucune — ni nom ni part. Les restes à faire restent lus.
      const assigned = this.decideFor('resources.project', { projectId: row.projectId }, account).allowed ? assignmentsOf.forProject(row.projectId) : NO_ASSIGNMENTS_SOURCE.forProject(row.projectId);
      // Projet lu en entier : tous, sans filtre (sinon il perdrait ses parts dès qu'un autre projet n'est lu qu'en partie).
      if (readsWhole(row.projectId)) return { project, def, items, assignments: assigned, remaining: remainingOf.forProject(row.projectId)?.byItem ?? null };
      // Projet lu en partie : **filtrés aux éléments lus** — ni part, ni personne affectée, ni reste d'un élément non lu n'entre dans le calcul.
      const reads = this.itemReader(account, items.map((i) => i.id));
      return {
        project,
        def,
        items: items.filter((i) => reads.item(i.id)),
        assignments: new Map([...assigned].filter(([itemId]) => reads.item(itemId))),
        remaining: remainingOf.forProject(row.projectId, (itemId) => reads.item(itemId))?.byItem ?? null,
      };
    });
    const capacities = shared.groups.flatMap((g) =>
      g.resources.flatMap((r): SharedCapacity[] =>
        r.resource !== null && r.capacity !== null ? [{ resource: r.resource, unit: g.unit, period: shared.period, capacity: r.capacity, updatedAt: '', updatedBy: '' }] : [],
      ),
    );
    // BAO-4 (relance 6, R5-D1 b) : même jour du poste que le module (règle du retard) ; transmission du jour seulement.
    return computeSharedWorkload(inputs, shared.period, capacities, shared.includeClosed, this.workDays(), this.s.service<PeopleDirectorySource>(PEOPLE_DIRECTORY_SERVICE, () => NO_PEOPLE_SOURCE).directory(), toIsoDate(new Date(this.s.now())));
  }

  /**
   * Le compte lit-il chaque élément du projet ? Fonction unique de la recette « lit chaque élément » (PIL-V, D-PIL-2 ; EQUIPE-DROITS
   * étape 2) : `readsAllItems` et `readsAllLiveItems` sont retirées, les modules l'atteignent par `ServiceWriteTarget.everyItem`
   * (`authorizeServiceWrite`), sans port de plus. Sans option : la règle « voir tout ce que cela reprend » de PIL (D-PIL-16) —
   * fiche du projet (`projects.get`) et chaque élément vivant. Chaque option garde à son appel sa réponse d'avant l'étape
   * (matrice `equipe-droits-2-parite` ; les écarts sont écrits à la fiche EQUIPE-DROITS, aucun n'est aligné sans décision) :
   * - `withDeleted` : éléments supprimés compris (données d'historique) ;
   * - `card: false` : fiche non exigée (l'appelant la décide lui-même, ou n'en rend rien) ;
   * - `derived: false` : permissions ordinaires seules, comptées en SQL (`readableItemsOf`, charge) — ni lecture dérivée « invité »,
   *   ni raccourci (l'appelant a le sien), une ligne illisible (fiche corrompue) n'est jamais lue ; propriété des permissions sur
   *   les éléments présents, pour garder des textes du module qui nomment des éléments sans leur identifiant ;
   * - `strict` : avec les lectures dérivées, une ligne illisible n'est jamais lue (côté prudent des décisions à blanc).
   * Hors équipe : vrai (le propriétaire voit tout). Raccourci sans lecture des éléments : lecteur sans condition de tout le projet
   * (`readsEveryItem`) ; sinon décision `items.get` de chaque élément, permissions dérivées « invité » comprises (`itemReader`,
   * comme le prédicat de REGEN). Le port « invité » relit les modules du dernier contrôle (`guardModules`) : un appelant hors
   * `check` doit l'avoir posé.
   */
  readsWholeProject(account: AccessAccount | null, projectId: string, options: { withDeleted?: boolean; card?: boolean; derived?: boolean; strict?: boolean } = {}): boolean {
    const { withDeleted = false, card = true, derived = true, strict = false } = options;
    if (derived) {
      if (!this.isTeam()) return true;
      if (!account || !account.active) return false;
    }
    if (card && !this.decideFor('projects.get', { projectId }, account).allowed) return false;
    if (derived && this.readsEveryItem(account, projectId)) return true;
    const rows = this.s.db.all<{ id: string; valid: number }>(`SELECT id, json_valid(fields) AS valid FROM items WHERE project_id = ?${withDeleted ? '' : ' AND deleted_at IS NULL'}`, projectId);
    if (!derived) return this.readableItemsOf(account, projectId, Number.POSITIVE_INFINITY, withDeleted).length === rows.length;
    if (strict && rows.some((r) => !r.valid)) return false;
    const reads = this.itemReader(account, rows.map((r) => r.id));
    return rows.every((r) => reads.item(r.id));
  }

  /** Portefeuille (`portfolio.overview`) : voir `filterModuleView`. Ligne d'un projet lu en entier : inchangée. */
  private filterPortfolioOverview(overview: PortfolioOverview, account: AccessAccount | null): PortfolioOverview {
    type Refs = PortfolioItemRef[];
    const refsOf = (row: PortfolioProjectRow): Refs => [
      ...(row.overdue.applicable ? row.overdue.value : []),
      ...(row.blocked.applicable ? row.blocked.value : []),
      ...(row.pendingDecisions.applicable ? row.pendingDecisions.value : []),
      ...(row.risks.applicable ? row.risks.value.items : []),
      ...(row.nextMilestone.applicable && row.nextMilestone.value?.item ? [row.nextMilestone.value.item] : []),
    ];
    const reads = this.itemReader(account, overview.rows.flatMap((r) => refsOf(r).map((x) => x.id)));
    const only = (list: Refs) => list.filter((x) => reads.item(x.id));
    // Lecteurs sans condition des objets, par projet : attributions calculées une fois (pas une par ligne).
    const entire = new Set<string>();
    if (account && account.active) {
      for (const g of grantsFor(this.load(), account.id, ACCESS_RULES.get('items.get')!, UNRESOLVED_NAMES)) if (!g.rule && g.scope.kind === 'project') entire.add(g.scope.projectId);
    }
    const rows = overview.rows.map((row): PortfolioProjectRow => {
      // Lecteur de chaque objet vivant du projet (portée « projet », ou portées plus étroites qui les couvrent tous) et
      // de son historique : ligne inchangée. Sinon, désignations d'objets illisibles retirées ; alertes budgétaires
      // retirées si un objet du projet est illisible (textes sans identifiant), budget dit « lignes que vous lisez ». La dernière activité n'est plus retouchée ici
      // (relance 3 de COORD-FUITES-D268, B1) : le module la calcule sur le dernier événement que le filtre de l'historique garde
      // au compte (`lastKeptEvents`, par le port) — sans « Lire l'historique », aucun événement n'est gardé, donc aucune activité.
      const allItems = entire.has(row.projectId) || this.readsWholeProject(account, row.projectId, { card: false, derived: false });
      if (allItems) return row;
      const milestone = row.nextMilestone.applicable ? row.nextMilestone.value : null;
      return {
        ...row,
        overdue: row.overdue.applicable ? { ...row.overdue, value: only(row.overdue.value) } : row.overdue,
        blocked: row.blocked.applicable ? { ...row.blocked, value: only(row.blocked.value) } : row.blocked,
        pendingDecisions: row.pendingDecisions.applicable ? { ...row.pendingDecisions, value: only(row.pendingDecisions.value) } : row.pendingDecisions,
        risks: row.risks.applicable ? { ...row.risks, value: { ...row.risks.value, items: only(row.risks.value.items) } } : row.risks,
        // Prochain jalon porté par un objet illisible : son libellé est le titre de l'objet, sa date une valeur d'un champ
        // de l'objet (et « dépassé » s'en déduit) — ni libellé, ni objet, ni date, ni retard rendus (second tour). Reste
        // seulement qu'un jalon porté par un objet existe (limite écrite : présence d'un objet, comme les comptes).
        nextMilestone:
          row.nextMilestone.applicable && milestone?.item && !reads.item(milestone.item.id)
            ? { ...row.nextMilestone, value: { ...milestone, label: `Jalon porté par un ${NEUTRAL_ELEMENT}`, date: null, late: false, item: null } }
            : row.nextMilestone,
        // EQUIPE-DROITS étape 2 (n° 24, Q-2-3) : `paidOverrunKind` gardé — le module l'a calculé sur les seules lignes lues — et dit
        // partiel (`partialRead`) ; les alertes restent retirées. Limite écrite : `partialRead` dit qu'un élément vivant n'est pas lu.
        budget: row.budget.applicable && !allItems ? { ...row.budget, value: { ...row.budget.value, alerts: [], partialRead: true } } : row.budget,
      };
    });
    return { ...overview, rows };
  }

  /**
   * Lecture d'un objet ou d'une proposition par le compte (chantier `fuites-preparation-divergences`) : **même décision
   * que le contrôle d'un appel `items.get`** (`check` ; `readGranted`) — décision ordinaire (la règle d'un rôle est
   * évaluée sur les valeurs de l'objet ; identifiant inconnu : seule une lecture de tout l'espace le couvre), puis
   * permissions dérivées « invité » (R-48, ADR-K11 (b) : réunion, objet qu'elle a produit, pièce jointe) et « copie
   * partielle » (cible absente des tables réelles, détenue en copie). Troisième tour : sans la permission dérivée
   * « invité », un participant relié à un compte perdait les objets produits par sa réunion (détail, préparation,
   * alertes). Proposition : objet visé (modification, transition) ou objet à créer (création), résolu comme pour
   * `proposals.accept` (`kind: 'proposal'`). Décisions mémorisées pour un filtrage ; aucun refus tracé (lecture de la
   * réponse, pas un appel).
   * Charge (second et troisième tours) : les lignes des identifiants annoncés (`ids`, objets et propositions) sont relues
   * par lots, une fois (mêmes colonnes et même forme que `lookup`), et les attributions du compte une fois
   * (`readGranted`) ; la cible est résolue par `resolveTarget`, à l'identique. Un lecteur sans condition de tout un projet
   * est couvert, pour tout objet et toute proposition de ce projet, par son attribution (la cible porte le projet de sa
   * ligne) : aucune décision une à une.
   */
  private itemReader(account: AccessAccount | null, ids: readonly string[] = []): ItemReader {
    const memo = new Map<string, boolean>();
    const items = new Map<string, ReturnType<TargetLookup['item']>>();
    const proposals = new Map<string, ReturnType<NonNullable<TargetLookup['proposal']>>>();
    const wanted = [...new Set(ids)];
    for (let i = 0; i < wanted.length; i += 400) {
      const chunk = wanted.slice(i, i + 400);
      const marks = chunk.map(() => '?').join(', ');
      for (const r of this.s.db.all<ReaderItemRow>(`SELECT id, project_id, type_key, title, state, fields FROM items WHERE id IN (${marks})`, ...chunk)) {
        // Valeurs relues à la première lecture seulement (évaluation d'une règle) : mêmes valeurs, sans coût pour une
        // cible décidée par la seule portée.
        let fields: FieldValues | undefined;
        const raw = r.fields;
        items.set(r.id, {
          projectId: r.project_id,
          typeKey: r.type_key,
          subject: {
            title: r.title,
            state: r.state,
            get fields() {
              return (fields ??= JSON.parse(raw) as FieldValues);
            },
          },
        });
      }
      for (const r of this.s.db.all<ReaderProposalRow>(`SELECT id, project_id, kind, target_item_id, target_type_key, payload FROM proposals WHERE id IN (${marks})`, ...chunk)) {
        const payload = (JSON.parse(r.payload) ?? {}) as { title?: unknown; fields?: unknown };
        proposals.set(r.id, {
          projectId: r.project_id,
          kind: r.kind === 'update' || r.kind === 'transition' ? r.kind : 'create',
          targetItemId: r.target_item_id,
          targetTypeKey: r.target_type_key,
          title: typeof payload.title === 'string' ? payload.title : '',
          fields: payload.fields && typeof payload.fields === 'object' && !Array.isArray(payload.fields) ? (payload.fields as FieldValues) : {},
        });
      }
      // Identifiant annoncé sans ligne : introuvable dans cette table (la réponse de `lookup`, sans la redemander).
      for (const id of chunk) {
        if (!items.has(id)) items.set(id, null);
        if (!proposals.has(id)) proposals.set(id, null);
      }
    }
    // Recherches de la résolution : lignes relues par lots, sinon `lookup` (identifiant non annoncé), mémorisées.
    const lookup: TargetLookup = {
      ...this.lookup,
      item: (id) => {
        if (!items.has(id)) items.set(id, this.lookup.item(id));
        return items.get(id)!;
      },
      proposal: (id) => {
        if (!proposals.has(id)) proposals.set(id, this.lookup.proposal!(id));
        return proposals.get(id)!;
      },
    };
    const reads = this.readGranted('items.get', account);
    const decided = (key: string, target: () => CallTarget) => {
      if (!memo.has(key)) memo.set(key, reads(target()));
      return memo.get(key)!;
    };
    // Lecteur sans condition de tout un projet (portée « projet », sans règle) : tout objet et toute proposition de ce
    // projet lui sont accordés par cette attribution — la cible résolue porte le projet de sa ligne (objet ; proposition,
    // dans chacune de ses formes) —, sans résolution une à une.
    const entire = new Set<string>();
    if (account && account.active) {
      for (const g of grantsFor(this.load(), account.id, ACCESS_RULES.get('items.get')!, UNRESOLVED_NAMES)) if (!g.rule && g.scope.kind === 'project') entire.add(g.scope.projectId);
    }
    const inEntireProject = (row: { projectId: string } | null) => row !== null && entire.has(row.projectId);
    const itemRule = ACCESS_RULES.get('items.get')!.target;
    const proposalRule = ACCESS_RULES.get('proposals.accept')!.target;
    const item = (id: string) => inEntireProject(lookup.item(id)) || decided(`item|${id}`, () => resolveTarget(itemRule, { id }, lookup));
    const proposal = (id: string) => inEntireProject(lookup.proposal!(id)) || decided(`proposal|${id}`, () => resolveTarget(proposalRule, { id }, lookup));
    return { item, proposal, either: (id) => (lookup.item(id) ? item(id) : proposal(id)), known: (id) => lookup.item(id) !== null || lookup.proposal!(id) !== null };
  }

  /**
   * Décision d'une lecture (`method`) pour le compte, sur une cible déjà résolue : **celle du contrôle d'un appel**
   * (`check`) — décision ordinaire, puis permission dérivée « invité » (cible objet, port des réunions), puis « copie
   * partielle » (port des copies) ; ports relus des modules vus au contrôle de l'appel (`guardModules`). Sans trace ni
   * message : seul le sens sert. Charge (troisième tour) : les attributions du compte pour cette capacité sont calculées
   * une fois par décideur ; une cible couverte par une attribution sans règle est accordée, une cible qu'aucune
   * attribution ne couvre est refusée par la décision ordinaire — c'est la réponse de `decide`, qui n'accorde que par une
   * attribution couvrante sans règle ou à règle remplie ; seule une cible couverte par des attributions à règle passe par
   * `decide` (évaluation de la règle sur l'objet). Une capacité « toujours » ou de portée quelconque (`anyScope`) passe
   * toujours par `decide`.
   */
  private readGranted(method: string, account: AccessAccount | null): (target: CallTarget) => boolean {
    const rule = ACCESS_RULES.get(method)!;
    const active = !!account && account.active;
    const grants = active ? grantsFor(this.load(), account!.id, rule, UNRESOLVED_NAMES) : [];
    const guests = this.guestPort(this.guardModules);
    const copies = this.copiesPort(this.guardModules);
    const held = copies ? this.copyHeld(copies) : null;
    return (target) => {
      let allowed: boolean;
      if (!active) allowed = false;
      else if (rule.status === 'always' || rule.anyScope) allowed = this.decideFor(method, target, account).allowed;
      else {
        const covering = grants.filter((g) => scopeCovers(g.scope, target));
        allowed = covering.some((g) => !g.rule) || (covering.length > 0 && this.decideFor(method, target, account).allowed);
      }
      // Permissions dérivées, dans l'ordre de `check` : « invité » (cible objet), puis « copie partielle ».
      if (!allowed && target.objectId && guests) allowed = guestReadGranted({ account, method, rule, target, guestsOf: (id) => guests.guestsOf(this.s, id) });
      if (!allowed && held) allowed = copyReadGranted({ account, method, rule, target, held });
      return allowed;
    };
  }

  /**
   * Dossier de préparation (`meetings.preparation`, cible : la réunion) réduit à ce que le compte lit (chantier
   * `fuites-preparation-divergences` ; Q-11) : le module le calcule sur tout le projet (actions, décisions, propositions
   * en attente, suites de la réunion précédente). Une entrée n'est gardée que si son objet est lisible (proposition :
   * objet visé ou objet à créer) ; une entrée sans objet ni proposition n'est jamais gardée (refus prudent). Réunion
   * précédente illisible : ni elle, ni ses deux sections ne sont rendues (leurs titres portent sa référence et sa date ;
   * ses suites lisibles restent dans les autres sections quand elles y figurent). Lecteur de tout le projet : chaque
   * décision est un accord, réponse inchangée. Limite écrite : l'écran ne dit pas que le dossier est réduit aux éléments
   * lisibles (« Aucun élément » d'une section vaut pour ces seuls éléments).
   * Charge (second et troisième tours) : un lecteur sans condition de tout l'espace reçoit le dossier sans aucune
   * décision une à une (même réponse : chaque décision serait un accord) ; pour les autres, lignes des entrées relues par
   * lots et attributions calculées une fois (`itemReader`) — le projet n'est jamais déduit de la seule forme de la réponse.
   */
  private filterPreparation(prep: Preparation, account: AccessAccount | null): Preparation {
    if (this.readsEveryItem(account, null)) return prep;
    const ids = prep.sections.flatMap((s) => s.entries.flatMap((e) => [e.itemId, e.proposalId])).filter((x): x is string => !!x);
    const reads = this.itemReader(account, prep.previousMeeting ? [prep.previousMeeting.id, ...ids] : ids);
    const previousReadable = !prep.previousMeeting || reads.item(prep.previousMeeting.id);
    const sections = prep.sections
      .filter((s) => previousReadable || (s.key !== 'previous_outputs' && s.key !== 'since_previous'))
      .map((s) => ({ ...s, entries: s.entries.filter((e) => (e.itemId ? reads.item(e.itemId) : e.proposalId ? reads.proposal(e.proposalId) : false)) }));
    return { ...prep, previousMeeting: previousReadable ? prep.previousMeeting : null, sections };
  }

  /**
   * Détail d'une réunion (`meetings.get`, et les écritures qui le rendent : `updateNotes`, `setMeetingType`, `schedule`)
   * pour un compte qui ne lit pas tout (tranche FRR, UC-08 M1-d ; fiche `uc08-visibilite` v17 §2.3 ; décisions du
   * propriétaire du 18 octobre 2026, D-UC08-7 (1) et D-UC08-8 (b)). **La réunion montre ce qu'elle a écrit ; elle ne lit
   * pas l'élément** — une seule fonction par information (`access/citations.ts`) :
   * - objets produits (liens `produced_by`) et objet issu d'une proposition : rendus s'ils sont lisibles ; sinon, pour le
   *   seul objet créé par l'acceptation d'une proposition **de création listée dans la réunion** (i1 restreint), entrée
   *   réduite au titre consigné par son événement `created`, **au seul lecteur de la réunion** (D-UC08-7 (1) : « une
   *   personne qui lit les réunions » ; un compte qui écrit la réunion sans la lire garde le retrait d'avant FRR) ; tout
   *   autre objet illisible reste retiré — un lien `produced_by` posé par un tiers ne fait pas de la réunion un oracle
   *   de titres — et l'objet issu d'une modification ou d'une transition illisible vaut `null` (son identifiant
   *   `resultItemId` reste). **Une seule règle** pour `produced[]` et `resultItem` (`reducedCreations`), tirée des
   *   propositions de la réunion et non de la liste des objets produits : l'entrée réduite est rendue que l'objet soit
   *   supprimé ou non, en fin de `produced[]` (ordre des propositions) — la suppression d'un objet illisible, puis son
   *   rétablissement, ne changent rien à la réponse (relecture hostile de FRR, majeur 1) ;
   * - propositions (`proposalFor`) : création en attente ou rejetée entière (i3) ; création acceptée d'un objet
   *   illisible sans ses champs (i2) ; modification ou transition d'un élément illisible sans champs, valeurs avant, état
   *   visé, révision lue ni « périmée » (i6) ;
   * - alertes de similarité réduites aux cibles lisibles (`filterAlerts`).
   * Ordre du jour, notes, participants, pièces jointes et comptes rendus : contenu de la réunion, rendus tels quels (i5,
   * i7 ; limite écrite : un point repris ou le compte rendu peut citer un objet illisible, décidé D-UC08-7 (1), D-UC08-8).
   * Charge : lecteur sans condition de tout l'espace — détail rendu sans décision une à une ; autres comptes — objets,
   * cibles d'alerte et événements `created` relus par lots (`itemReader`, `creationRecords`).
   */
  private filterMeetingDetail(detail: MeetingDetail, account: AccessAccount | null): MeetingDetail {
    if (this.readsEveryItem(account, null)) return detail;
    const reads = this.itemReader(account, [detail.meeting.id, ...detail.produced.map((i) => i.id), ...detail.proposals.flatMap((mp) => this.meetingProposalIds(mp))]);
    const reduced = this.meetingReductions(detail.proposals, reads, detail.meeting.id);
    return {
      ...detail,
      proposals: detail.proposals.map((mp) => this.reduceMeetingProposal(mp, reads, reduced)),
      produced: [...detail.produced.filter((i) => reads.item(i.id)), ...reduced.values()],
    };
  }

  /**
   * Proposition rendue par `meetings.createProposal` : même réduction que dans le détail de la réunion (réunion : la
   * source de la proposition).
   */
  private filterMeetingProposal(mp: MeetingProposal, account: AccessAccount | null): MeetingProposal {
    if (this.readsEveryItem(account, null)) return mp;
    const meetingId = mp.proposal.sourceKind === 'meeting' ? mp.proposal.sourceId : null;
    const reads = this.itemReader(account, [...(meetingId ? [meetingId] : []), ...this.meetingProposalIds(mp)]);
    return this.reduceMeetingProposal(mp, reads, this.meetingReductions([mp], reads, meetingId));
  }

  /**
   * i1 : entrées réduites des objets illisibles créés par la réunion (`reducedCreations`), pour le seul lecteur de la
   * réunion (D-UC08-7 (1)) ; vide pour un compte qui ne lit pas la réunion (rédacteur seul : retrait d'avant FRR).
   * Titres consignés relus par lot (`creationRecords`).
   */
  private meetingReductions(proposals: readonly MeetingProposal[], reads: ItemReader, meetingId: string | null): Map<string, Item> {
    if (!meetingId || !reads.item(meetingId)) return new Map();
    const unread = [...meetingCreations(proposals).keys()].filter((id) => !reads.item(id));
    return unread.length ? reducedCreations(proposals, (id) => reads.item(id), this.creationRecords(unread)) : new Map();
  }

  /** Objets et propositions qu'une proposition de réunion rend (élément cité, objet issu, cibles de ses alertes). */
  private meetingProposalIds(mp: MeetingProposal): string[] {
    const cited = citedItemOf(mp.proposal);
    return [...(cited ? [cited] : []), ...(mp.resultItem ? [mp.resultItem.id] : []), ...mp.alerts.map((a) => a.targetId)];
  }

  /**
   * Une proposition de la réunion pour ce compte : texte réduit selon la lecture de l'élément cité (`proposalFor`) ;
   * objet issu rendu s'il est lisible ; pour une création acceptée d'un objet illisible, la même entrée que dans
   * `produced[]` (`reduced`, `reducedCreations` : présente ou absente quel que soit l'état de l'objet, suppression
   * comprise) ; `null` sinon ; alertes réduites.
   */
  private reduceMeetingProposal(mp: MeetingProposal, reads: ItemReader, reduced: ReadonlyMap<string, Item>): MeetingProposal {
    const p = mp.proposal;
    const cited = citedItemOf(p);
    const createdUnread = p.kind === 'create' && p.status === 'accepted' && p.resultItemId !== null && !reads.item(p.resultItemId);
    const resultItem = createdUnread ? (reduced.get(p.resultItemId!) ?? null) : !mp.resultItem || reads.item(mp.resultItem.id) ? mp.resultItem : null;
    return { ...mp, proposal: proposalFor(p, cited !== null && reads.item(cited)), alerts: this.filterAlerts(mp.alerts, reads), resultItem };
  }

  /**
   * Titres consignés (C-15) : événement `created` de chaque objet (`ItemService.create` ; historique en ajout seul, donc
   * immuable), relu par lots (index `events_entity`). Le premier événement `created` d'un objet fait foi ; un objet sans
   * événement lisible est absent du résultat — son entrée n'est pas rendue (refus prudent ; limite écrite : un poste
   * dont l'historique ne porte pas la création ne rend pas le titre).
   */
  private creationRecords(ids: readonly string[]): Map<string, CreationRecord> {
    const out = new Map<string, CreationRecord>();
    const seen = new Set<string>();
    const wanted = [...new Set(ids)];
    for (let i = 0; i < wanted.length; i += 400) {
      const chunk = wanted.slice(i, i + 400);
      const marks = chunk.map(() => '?').join(', ');
      for (const r of this.s.db.all<CreationEventRow>(`SELECT entity_id, project_id, data FROM events WHERE entity_kind = 'item' AND action = 'created' AND entity_id IN (${marks}) ORDER BY seq`, ...chunk)) {
        if (seen.has(r.entity_id)) continue;
        seen.add(r.entity_id);
        const record = creationRecordOf(r);
        if (record) out.set(r.entity_id, record);
      }
    }
    return out;
  }

  /** Alertes de similarité (doublon, décision déjà prise) dont la cible — objet ou proposition — est lisible. */
  private filterAlerts(alerts: ProposalAlert[], reads: ItemReader): ProposalAlert[] {
    return alerts.filter((a) => reads.either(a.targetId));
  }

  /**
   * Nombre de projets d'une version de méthode que le compte lit (« Utilisée par », SM-08) : le nombre du noyau moins les
   * projets qu'il ne lit pas (décision `projects.get`) ; la corbeille reste celle du noyau (SM-07). Jamais un nom ni un
   * identifiant de projet non lu dans la réponse.
   */
  private readableProjectCount(key: string, version: string, count: number, account: AccessAccount | null): number {
    const ids = this.s.db.all<{ id: string }>('SELECT id FROM projects WHERE method_key = ? AND method_version = ? AND deleted_at IS NULL', key, version);
    const unread = ids.filter((p) => !this.decideFor('projects.get', { projectId: p.id }, account).allowed).length;
    // Idempotent (intégration de SM-08, D-157) : un nombre déjà recompté par un appel imbriqué (`extensions.get` lit
    // `methods.list`) n'est jamais réduit une seconde fois.
    return Math.max(0, Math.min(count, ids.length - unread));
  }

  /** Réponse de méthode(s) ou d'extension : chaque `projectCount` recompté sur les projets lus (parcours borné aux contrats). */
  private withReadableProjectCounts(value: unknown, account: AccessAccount | null): unknown {
    if (Array.isArray(value)) return value.map((v) => this.withReadableProjectCounts(v, account));
    if (!value || typeof value !== 'object') return value;
    const o = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(o)) out[k] = this.withReadableProjectCounts(v, account);
    if (typeof o.key === 'string' && typeof o.version === 'string' && typeof o.projectCount === 'number') {
      out.projectCount = this.readableProjectCount(o.key, o.version, o.projectCount, account);
    }
    return out;
  }

  /**
   * Détail d'un projet (`projects.get` ; COORD-FUITES-D268, fuite 1 ; D-267, réponse 3 « ne rien révéler ») : `moduleData[m]` ne reste
   * vrai que si le compte lit la liste de ce module sur ce projet (`MODULE_DATA_READS`), décidé à blanc (`decideFor` : aucun refus
   * inscrit) — sinon la seule présence de données ferait apparaître l'onglet du module. `access` est laissé tel quel : sa sonde ne dit
   * que le mode équipe, que tout compte de l'équipe connaît. Tout autre module absent de la table : faux (choix prudent).
   */
  private withReadableModuleData(detail: unknown, account: AccessAccount | null): unknown {
    const d = detail as { project?: { id?: unknown }; moduleData?: unknown };
    const projectId = d.project?.id;
    if (typeof projectId !== 'string' || !d.moduleData || typeof d.moduleData !== 'object') return detail;
    const moduleData = Object.fromEntries(
      Object.entries(d.moduleData as Record<string, unknown>).map(([m, has]) => {
        if (m === 'access' || has !== true) return [m, has];
        return [m, Object.hasOwn(MODULE_DATA_READS, m) && this.decideFor(MODULE_DATA_READS[m]!, { projectId }, account).allowed];
      }),
    );
    return { ...d, moduleData };
  }

  /**
   * Liens d'un projet (`links.list`) pour le compte (EQUIPE-DROITS, étape 1b ; fiche UC08 § 3.5, règles (1) à (4) ; R-48 Q-12,
   * Q-13). Chaque lien rendu a une extrémité dans le projet demandé (l'objet source d'un lien du projet, la cible d'un lien
   * entrant, `includeIncoming`) ; l'autre est dans ce projet ou, pour une dépendance seulement, dans un autre. Un lien est
   * **retiré** si une de ses extrémités **du projet demandé** n'est pas lue (décision `items.get`, `itemReader`) : (1) celle par
   * laquelle il est listé, (2) l'autre si elle est aussi dans ce projet. (3) Une extrémité d'un **autre projet** ne décide rien :
   * la dépendance est gardée, lue ou non — identifiants seuls sur le poste qui détient la cible, charge D8 (`toEnd`) sur une copie
   * qui ne la détient pas, telle que le noyau la rend ; son titre et son état sont montrés par la vue des dépendances
   * (`maskDependencies`). (4) Une extrémité de remplacement (cible absente d'`items`) compte comme lue.
   * Projet demandé : celui de l'appel (`params.projectId`, reçu par `filterResult`), jamais déduit de la réponse. Absent (appel
   * hors contrat) : côté prudent, toute extrémité détenue doit être lue.
   * Raccourci : lecteur sans condition de tout l'espace ou du projet demandé (`readsEveryItem`) — liste entière, sans décision ;
   * juste, puisque (3) garde tout lien vers ou depuis un autre projet.
   * Limite écrite (n5) : la liste d'un élément (`itemId`, avertissement avant suppression) compte les dépendants d'autres projets,
   * pas les dépendants non lus du même projet (leur nombre serait un oracle). `createdBy` d'un lien gardé reste celui du noyau.
   */
  private filterLinks(list: Link[], account: AccessAccount | null, projectId: string | null): Link[] {
    if (list.length === 0 || this.readsEveryItem(account, projectId)) return list;
    const held = this.itemProjects(list.flatMap((l) => [l.fromId, l.toId]));
    const deciding = (l: Link): string[] => [l.fromId, l.toId].filter((id) => held.has(id) && (projectId === null || held.get(id) === projectId));
    const reads = this.itemReader(account, list.flatMap(deciding));
    return list.filter((l) => deciding(l).every((id) => reads.item(id)));
  }

  /** Projet de chaque objet détenu (`items`, supprimés compris), relu par lots ; un identifiant absent n'y figure pas. */
  private itemProjects(ids: readonly string[]): Map<string, string> {
    const out = new Map<string, string>();
    const wanted = [...new Set(ids)];
    for (let i = 0; i < wanted.length; i += 400) {
      const chunk = wanted.slice(i, i + 400);
      for (const r of this.s.db.all<{ id: string; project_id: string }>(`SELECT id, project_id FROM items WHERE id IN (${chunk.map(() => '?').join(', ')})`, ...chunk)) out.set(r.id, r.project_id);
    }
    return out;
  }

  /**
   * Le compte lit-il tout objet de ce projet sans condition (`items.get` sans règle, portée effective « espace » ou ce
   * projet) ? Propriété de ses seules permissions, jamais des données : sert à dire une comparaison partielle sans rien
   * révéler de ce qui est masqué, et à dispenser un lecteur de tout le projet des décisions une à une (même réponse :
   * `decide` accorde alors tout objet de ce projet, et une portée « espace » tout objet, même introuvable). Projet
   * `null` (réponse qui ne nomme pas son projet) : seule la portée « espace » compte. Une permission à règle
   * (« @moi ») n'en est jamais une : elle dépend de chaque objet.
   */
  private readsEveryItem(account: AccessAccount | null, projectId: string | null): boolean {
    if (!account || !account.active) return false;
    return grantsFor(this.load(), account.id, ACCESS_RULES.get('items.get')!, UNRESOLVED_NAMES).some(
      (g) => !g.rule && (g.scope.kind === 'workspace' || (g.scope.kind === 'project' && g.scope.projectId === projectId)),
    );
  }

  /**
   * Écarts d'un document (`documents.divergences`, cible : le document ; rapport rendu par `documents.applyDivergence`)
   * pour le compte (chantier `fuites-preparation-divergences`) : le module compare le document aux données **actuelles**
   * du projet, et ne rend une ligne que si une valeur diffère. Troisième tour : un emplacement que le compte ne peut pas
   * comparer est **retiré**, jamais masqué — garder la nature de l'écart (« la donnée a évolué », « modifiée des deux
   * côtés »…) ou l'absence de ligne dirait la valeur actuelle : sans ligne, elle égale celle du document, et un rédacteur
   * du document pourrait essayer des valeurs (écrire une valeur devinée, relire le fichier, puis lire les écarts).
   * Retirés :
   * - sans « Lire un projet » : toute ligne d'une liaison de portée projet (`project.*` — fiche, nom, code, description,
   *   méthode), quelle qu'en soit la nature ;
   * - ligne ou cellule de liste d'un élément illisible (`items.get`), ou d'un élément disparu (refus prudent) ;
   * - emplacement dont la valeur actuelle — brute : l'identifiant désigné par un champ « référence » du document, du
   *   projet lu ou d'un élément listé lisible — désigne un élément illisible ; la décision ne dépend que de cet
   *   identifiant (que le compte lit déjà) et de ses permissions, jamais du texte rendu ni de la nature de l'écart.
   * Valeurs du document et de la génération : contenu du document, rendues avec les autres lignes. Si le compte ne lit
   * pas tout (projet et chaque objet, sans condition), la comparaison est dite partielle (`unavailable`), avec les
   * emplacements non comparés, qu'une ligne ait été retirée ou non (la mention ne dépend que de ses permissions).
   * Lecteur de tout le projet : rapport inchangé.
   */
  private filterDivergences(report: DivergenceReport, account: AccessAccount | null): DivergenceReport {
    const doc = this.lookup.item(report.documentId);
    const projectId = doc?.projectId ?? null;
    const readsProject = !!projectId && this.decideFor('projects.get', { projectId }, account).allowed;
    if (readsProject && this.readsEveryItem(account, projectId)) return report;
    const reads = this.itemReader(account, report.divergences.flatMap((d) => (d.itemId ? [d.itemId] : [])));
    // Projet et méthode relus une fois, seulement si un champ doit être examiné.
    let loaded: { def: MethodDefinition; fields: FieldValues } | null | undefined;
    const project = () => {
      if (loaded === undefined) {
        try {
          const p = projectId ? this.s.projects.get(projectId) : null;
          loaded = p ? { def: this.s.projects.methodOf(p), fields: p.fields } : null;
        } catch {
          loaded = null;
        }
      }
      return loaded;
    };
    // Valeur actuelle d'un champ « référence » vers un élément illisible, décidée sur l'identifiant brut seulement ;
    // retirée aussi, par prudence, si la méthode ou la valeur ne peut pas être relue.
    const designatesUnreadable = (d: Divergence): boolean => {
      if (!d.source) return false;
      let field: FieldDef | undefined;
      let raw: unknown;
      if (d.rowKey === null) {
        const p = parseSource(d.source);
        if (!p || !('field' in p)) return false;
        const pr = project();
        if (!pr) return true;
        if (p.scope === 'project') {
          field = pr.def.projectFields.find((f) => f.key === p.field);
          raw = pr.fields[p.field];
        } else {
          field = doc ? findType(pr.def, doc.typeKey)?.fields.find((f) => f.key === p.field) : undefined;
          raw = doc?.subject.fields[p.field];
        }
      } else {
        const p = parseColumn(d.source);
        if (!p || !('field' in p)) return false;
        const row = d.itemId ? this.lookup.item(d.itemId) : null;
        const pr = project();
        if (!row || !pr) return true;
        field = findType(pr.def, row.typeKey)?.fields.find((f) => f.key === p.field);
        raw = row.subject.fields[p.field];
      }
      return field?.type === 'reference' && typeof raw === 'string' && !reads.item(raw);
    };
    const divergences = report.divergences.filter((d) => {
      // Ligne (ajoutée, retirée) ou cellule de liste : seulement pour un élément lisible.
      if (d.rowKey !== null && (!d.itemId || !reads.item(d.itemId))) return false;
      // Liaison de portée projet sans « Lire un projet » : retirée, quelle qu'en soit la nature.
      if (d.rowKey === null && d.source?.startsWith('project.') && !readsProject) return false;
      return !designatesUnreadable(d);
    });
    return { ...report, divergences, unavailable: report.unavailable ?? partialComparison(readsProject) };
  }

  /**
   * Filtrage `history.list` événement par événement pour un compte (factorisé de `filterResult`, revue R2-K-2) :
   * événements des projets dont l'historique est lisible ; hors projet, seulement avec une lecture de tout
   * l'espace (R1-K-5) ; un événement d'un objet reste visible si l'historique de cet objet est lisible (lecture
   * limitée à un type, à un objet, à une règle « @moi ») ; les autres événements des projets non lisibles restent
   * masqués (dont les refus d'autres projets). Lot L5-3b : projet détenu en copie partielle — ses événements
   * reçus (quand il était lu) restent rendus ; objet absent des tables réelles — détenu en copie seulement.
   * Le point s'en sert pour `GET /v1/history` (REP-20261009-2230 §2) : mêmes décisions que le filtre du poste,
   * jamais un événement que le compte ne verrait pas ici.
   * Chantier `fuites-historique-listes` : un événement gardé par la seule lecture de son objet (réel, ou détenu en
   * copie) est rendu **réduit** — ce que ses données citent d'un objet ou de la fiche que le compte ne lit pas en est
   * retiré (`reduceObjectEvents`, règles par module en tête de fichier). Un événement gardé par la lecture de
   * l'historique du projet (ou d'un projet détenu en copie) reste tel quel.
   * Tranche `uc08-HIST` (D-SEC-5, B2 de la relecture v18, REV-IA-3 ; reprise de la relecture LHB, M1 et M2) : dans tous
   * les cas, un événement n'est rendu que si le compte lit ce dont il parle (`elementEvents`, mêmes règles que le Journal,
   * SEC-2c) — la lecture de l'historique du projet ne suffit plus ; et, sans lecture de tout le projet, tout événement
   * gardé, voie « projet » comprise, est réduit (`reduceObjectEvents`). Raccourci (charge) : un lecteur sans condition de
   * tous les objets et de toutes les fiches de l'espace reçoit les événements tels quels (chaque décision serait un accord),
   * sauf les événements d'un module qu'il ne lit pas (relance 1 de COORD-FUITES-D268, D4 (a) : `moduleEventReader`).
   * EQUIPE-DROITS 1a (fuite n° 13) : une ligne d'accès (attribution, retrait, changement de propriétaire et son motif, refus) n'est
   * rendue qu'à qui lit la liste des accès du projet, ou au compte dont elle parle (`accessLineReader`), toutes voies comprises.
   * Second tour (N-H1, règle 6 de la fiche « même règle que le Journal ») : pour un compte qui n'administre pas l'espace,
   * événements hors projet retirés (SEC-5), motif d'un refus d'un autre compte neutre, événement qui nomme un projet que
   * le compte ne lit pas rendu neutre (`neutralForReader`, règles du Journal recopiées : pas de port commun, D-SEC-4).
   */
  private filterHistoryEvents<T extends { projectId: string | null; entityId: string }>(account: AccessAccount | null, events: readonly T[]): T[] {
    const readable = new Map<string, boolean>();
    const canRead = (projectId: string | null) => {
      const key = projectId ?? '';
      if (!readable.has(key)) readable.set(key, this.decideFor('history.list', projectId ? { projectId } : WORKSPACE_TARGET, account).allowed);
      return readable.get(key)!;
    };
    const everything = this.readsEveryItem(account, null) && this.decideFor('projects.get', WORKSPACE_TARGET, account).allowed;
    // Relance 1 (D4 (a)) : le raccourci ne décide plus rien pour un élément ni pour la fiche, mais un événement d'un module (hors
    // élément) passe toujours par la règle des événements de module — lire tout élément n'est pas lire la liste d'un module.
    const moduleReads = this.moduleEventReader(account);
    const readsOwn = everything
      ? (e: T) => moduleOfEventKind((e as HistoryModuleEvent).entityKind) === null || this.elementOf({ projectId: e.projectId, objectId: e.entityId }) !== null || moduleReads(e)
      : this.elementEvents(account, moduleReads);
    const entire = this.entireProjectReader(account);
    const admin = this.administersWorkspace(account);
    const accessLine = this.accessLineReader(account);
    const byObject = new Set<T>();
    const kept = events.filter((e) => {
      // SEC-5 (Journal) : événement sans projet (comptes, rôles, attributions, réglages, méthodes, espace) —
      // administrateur seul.
      if (!e.projectId && !admin) return false;
      // Fuite 4 de COORD-FUITES-D268 (R1) : un refus rendu neutre au compte refusé est retiré pour qui n'administre pas l'espace —
      // sa ligne dans l'historique du projet dirait que la cible existe (un refus sur un identifiant introuvable n'a pas de projet).
      if (!admin && isNeutralDenial(e as { entityKind?: unknown; data?: unknown })) return false;
      // EQUIPE-DROITS 1a (fuite n° 13, CH-262) : une ligne d'accès n'est rendue qu'à qui lit la liste des accès du projet, ou au
      // compte dont elle parle — avant toutes les voies (raccourci « lit tout », lecture du projet, copie détenue, élément). La
      // garde ne fait que retirer : la ligne gardée suit ensuite la règle d'avant.
      if (!accessLine(e as HistoryAccessEvent)) return false;
      if (canRead(e.projectId)) {
        if (!readsOwn(e)) return false;
        if (!everything && e.projectId && !entire(e.projectId)) byObject.add(e);
        return true;
      }
      if (!e.projectId) return false;
      if (this.copyProjectHeld(e.projectId)) return true;
      const item = this.lookup.item(e.entityId);
      if (!item) {
        if (!this.copyItemHeld(e.entityId)) return false;
        byObject.add(e);
        return true;
      }
      if (item.projectId !== e.projectId) return false;
      const target: CallTarget = { projectId: item.projectId, typeKey: item.typeKey, objectId: e.entityId, subject: item.subject };
      if (!this.decideFor('history.list', target, account).allowed || !readsOwn(e)) return false;
      byObject.add(e);
      return true;
    });
    const reduced = byObject.size === 0 ? kept : this.reduceObjectEvents(account, kept, byObject);
    return admin ? reduced : this.neutralForReader(account, reduced);
  }

  /**
   * Page de `history.list` rendue au compte (COORD-FUITES-D268, relance 1, B1) : la même que si les événements retirés par
   * `filterHistoryEvents` n'avaient jamais existé. Le gestionnaire coupe à `limit` **avant** le filtre ; une page raccourcie (ou
   * vide) dirait qu'un événement retiré existe — un refus rendu neutre, un événement d'un module non lu. Tant que la page filtrée
   * n'est pas pleine et que la lecture brute n'est pas épuisée, la suite est relue par lots (`beforeSeq` : dernier numéro brut
   * balayé, mêmes filtres de projet, d'élément et de genres), filtrée par la même règle, puis la page est coupée à `limit` — comme
   * `GET /v1/history` du point (`sync-server/authority.ts`). Le curseur de l'écran (`beforeSeq` : dernier événement rendu) reprend
   * donc sans trou ni doublon : les événements retirés entre deux pages sont relus et retirés de nouveau.
   */
  private completedHistoryPage(account: AccessAccount | null, first: HistoryEvent[], params: unknown): HistoryEvent[] {
    const p = (params && typeof params === 'object' ? params : {}) as HistoryListParams;
    const limit = p.limit ?? HISTORY_DEFAULT_LIMIT;
    const kept = this.filterHistoryEvents(account, first);
    let batch = first;
    let size = limit;
    while (kept.length < limit && batch.length >= size) {
      size = HISTORY_COMPLETION_BATCH;
      batch = this.s.history.list({ ...p, limit: size, beforeSeq: batch[batch.length - 1]!.seq });
      kept.push(...this.filterHistoryEvents(account, batch));
    }
    return kept.length > limit ? kept.slice(0, limit) : kept;
  }

  /**
   * Dernier événement de chaque projet que l'historique garde au compte (COORD-FUITES-D268, relance 3, B1 ; port
   * `HISTORY_LAST_KEPT_SERVICE`, lu par la « Dernière activité » du portefeuille) : exactement le premier événement de
   * `history.list({ projectId, limit: 1 })` tel que `completedHistoryPage` le rend — même filtre, même réduction, aucune seconde
   * règle. Hors équipe : `null` (rien n'est filtré). Projet sans événement gardé : absent de la table.
   */
  private lastKeptEvents(accountId: string | null, projectIds: readonly string[]): Map<string, HistoryEvent> | null {
    if (!this.isTeam()) return null;
    const account = this.load().accounts.find((a) => a.id === accountId && a.active) ?? null;
    const out = new Map<string, HistoryEvent>();
    for (const projectId of projectIds) {
      // Relance 5 (m2 de la relecture r3 ; CH-209) : rien ne peut être gardé — aucune lecture, donc aucun lot de complément.
      if (this.keepsNoHistoryOf(account, projectId)) continue;
      const params: HistoryListParams = { projectId, limit: 1 };
      const [last] = this.completedHistoryPage(account, this.s.history.list(params), params);
      if (last) out.set(projectId, last);
    }
    return out;
  }

  /**
   * Raccourci de charge de `lastKeptEvents` (COORD-FUITES-D268, relance 5, m2 de la relecture r3) : `filterHistoryEvents` ne peut
   * garder **aucun** événement de ce projet au compte. Il n'en garde un que par l'une de ses trois voies — la décision ordinaire de
   * `history.list` sur le projet ou sur l'élément de l'événement, le projet détenu en copie partielle, l'élément détenu en copie —
   * et la décision ordinaire n'accorde une cible de projet ou d'élément que par une permission du compte actif dont la portée la
   * couvre (`decide`, `scopeCovers`). Donc : aucune permission de `history.list` dont la portée peut toucher le projet (espace, ce
   * projet, type ou élément sans projet ou de ce projet) et aucune copie du projet ni d'un de ses éléments sur ce poste — sans ce
   * raccourci, tout l'historique du projet était relu par lots pour n'en rien garder, à chaque recalcul du portefeuille. Condition
   * plus large que le filtre (une permission à règle, une copie d'un projet réel) : alors la lecture a lieu, comme avant. Ne lit
   * aucun événement et ne change aucun résultat ; ne dépend que des permissions du compte et des copies du poste.
   */
  private keepsNoHistoryOf(account: AccessAccount | null, projectId: string): boolean {
    if (account && account.active) {
      for (const g of grantsFor(this.load(), account.id, ACCESS_RULES.get('history.list')!, UNRESOLVED_NAMES)) {
        // Portée sans projet (espace, type ou élément de tout projet) : elle peut toucher ce projet ; sinon, son projet seulement.
        const within = 'projectId' in g.scope ? g.scope.projectId : undefined;
        if (!within || within === projectId) return false;
      }
    }
    const copies = this.copiesPort(this.guardModules);
    return !copies || (copies.projectCopy(this.s, projectId) === null && copies.itemCopies(this.s, projectId).length === 0);
  }

  /**
   * Administrateur de l'espace, au sens du Journal (SEC-2c, `administers` de `backup/audit.ts`) : chaque capacité
   * d'administration du catalogue lui est accordée sur tout l'espace (décision ordinaire). Mode individuel : sans objet.
   */
  private administersWorkspace(account: AccessAccount | null): boolean {
    if (!account || !account.active) return false;
    return [...ACCESS_RULES.values()].filter((r) => r.status !== 'always' && r.nature === 'admin').every((r) => this.decideFor(r.method, WORKSPACE_TARGET, account).allowed);
  }

  /**
   * Règles du Journal pour un compte qui n'administre pas l'espace (N-H1 ; SEC-2c, relectures C-1 et M2-1), appliquées
   * aux événements gardés et réduits :
   * - refus d'accès (`access_*` portant un motif) : motif remplacé par `NEUTRAL_DENIAL_MESSAGE` (rédigé pour le compte
   *   refusé, il nomme ce que lui voyait alors) — refus du compte lui-même compris, comme le Journal (finition HIST-f,
   *   sonde R3 de la relecture) ;
   * - hors contenu d'objet (`OBJECT_CONTENT_EVENTS`), événement dont les données ou les changements nomment un autre
   *   projet que le compte ne lit pas (`projects.get`), par son nom actuel ou passé : rendu neutre. Comparaison par
   *   inclusion du nom (un faux positif rend neutre un événement lisible, jamais l'inverse).
   */
  private neutralForReader<T extends { projectId: string | null; entityId: string }>(account: AccessAccount | null, events: T[]): T[] {
    let unread: { id: string; names: string[] }[] | null = null;
    const unreadProjects = () =>
      (unread ??= this.s.db
        .all<{ id: string; name: string }>('SELECT id, name FROM projects')
        .filter((p) => !this.decideFor('projects.get', { projectId: p.id }, account).allowed)
        .map((p) => ({ id: p.id, names: this.projectNamesOf(p.id, p.name) }))
        .filter((p) => p.names.length > 0));
    return events.map((e) => {
      const x = e as unknown as { entityKind?: unknown; action?: unknown; changes?: unknown; data?: unknown };
      const kind = typeof x.entityKind === 'string' ? x.entityKind : '';
      const action = typeof x.action === 'string' ? x.action : '';
      let out = e;
      const data = eventData(x);
      if (kind.startsWith('access_') && 'message' in data) out = { ...out, data: { ...data, message: NEUTRAL_DENIAL_MESSAGE } };
      if (OBJECT_CONTENT_EVENTS.has(`${kind}:${action}`)) return out;
      const others = unreadProjects().filter((p) => p.id !== e.projectId);
      if (others.length === 0) return out;
      const o = out as unknown as { changes?: unknown; data?: unknown };
      const strings = [...stringsOf(o.changes, stringsOf(o.data, new Set()))];
      if (!others.some((p) => p.names.some((name) => strings.some((v) => v.includes(name))))) return out;
      return { ...out, changes: [], data: { summary: `Événement « ${action} » : détail non présenté (il nomme un projet que ce compte ne lit pas)` } };
    });
  }

  /** Noms non vides d'un projet : l'actuel, celui de sa création et ceux d'avant et d'après chaque renommage (Journal, M2-1). */
  private projectNamesOf(projectId: string, current: string): string[] {
    const names = new Set<string>([current]);
    const rows = this.s.db.all<{ action: string; changes: string | null; data: string | null }>(
      `SELECT action, changes, data FROM events WHERE entity_id = ? AND entity_kind = 'project' AND action IN ('created', 'updated')`,
      projectId,
    );
    const json = (raw: string | null): unknown => {
      try {
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    };
    for (const r of rows) {
      const data = json(r.data) as { name?: unknown } | null;
      if (r.action === 'created' && typeof data?.name === 'string') names.add(data.name);
      const changes = json(r.changes);
      for (const c of Array.isArray(changes) ? changes : []) {
        const ch = c as { field?: unknown; before?: unknown; after?: unknown } | null;
        if (ch?.field !== 'name') continue;
        for (const v of [ch.before, ch.after]) if (typeof v === 'string') names.add(v);
      }
    }
    return [...names].map((n) => n.trim()).filter((n) => n !== '');
  }

  /** Lecture de tout le projet : sa fiche et chaque objet, supprimés compris (sans condition, ou par des portées qui les couvrent tous). */
  private entireProjectReader(account: AccessAccount | null): (projectId: string) => boolean {
    const entire = new Map<string, boolean>();
    return (projectId) => {
      if (!entire.has(projectId)) {
        entire.set(projectId, this.decideFor('projects.get', { projectId }, account).allowed && (this.readsEveryItem(account, projectId) || this.readsWholeProject(account, projectId, { card: false, derived: false, withDeleted: true })));
      }
      return entire.get(projectId)!;
    };
  }

  /**
   * Tranche `uc08-HIST` : le compte lit-il ce dont parle l'événement ? Mêmes règles que le Journal (SEC-2c,
   * `backup/audit.ts`), par la décision **ordinaire** de la lecture de l'élément (`readsElement`, celle de LIRE :
   * `items.get`, ou `meetings.get` / `documents.get` selon le trait) — jamais par la seule invitation (le Journal ne la
   * compte pas ; `reach.ts` exclut `history.list` des lectures d'invité).
   * - élément (ligne de la table `items`, suppression logique comprise ; réunion, document compris) : sa lecture ; ligne
   *   d'un autre projet que l'événement : non ;
   * - proposition : objet visé (sa lecture) ou objet à créer (`items.get` sur ses valeurs) ; inconnue : tout le projet ;
   * - fiche du projet (`entityKind: 'project'` sur le projet lui-même : création, modification, phases, jalons,
   *   références, clôture, réouverture) : `projects.get` ;
   * - lien : ses deux extrémités lues (extrémité absente des tables : cible non résolue, couverte par une lecture de
   *   tout l'espace seulement ; lien sans extrémités dites : tout le projet) ;
   * - événement rattaché à une réunion par ses données (`meetingId` : enregistrement, accord, capture) : la réunion, et — relance 1
   *   de COORD-FUITES-D268, Q1 — « Lire les enregistrements d'une réunion » sur elle (`moduleEventReader`) ;
   * - objet disparu des tables (`item:*` sans ligne) : détenu en copie, ou lecture de tout le projet ;
   * - tout autre genre (transcription, refus, import, connecteur, module futur) : lecture de tout le projet, et du module pour un
   *   événement d'un des six modules de la table de la fuite 1 (`moduleEventReader`) ;
   * - événement hors projet : règle de FHL (lecture de l'historique de l'espace).
   * Un événement refusé est retiré, comme les événements d'un objet illisible dans la voie « objet » de FHL.
   */
  private elementEvents(account: AccessAccount | null, moduleReads = this.moduleEventReader(account)): (e: { projectId: string | null; entityId: string }) => boolean {
    const entire = this.entireProjectReader(account);
    const reads = new Map<string, boolean | null>();
    /** Lecture de l'élément de cet identifiant (du projet `projectId` s'il est dit) ; `null` : absent de la table `items`. */
    const readsId = (id: string, projectId: string | null): boolean | null => {
      const key = `${projectId ?? '*'}|${id}`;
      if (!reads.has(key)) {
        const element = this.elementOf({ projectId, objectId: id });
        reads.set(key, element === null ? null : (projectId === null || element.projectId === projectId) && this.readsElement(account, element));
      }
      return reads.get(key)!;
    };
    return (event) => {
      if (!event.projectId) return true;
      const e = event as { projectId: string; entityId: string; entityKind?: unknown; data?: unknown };
      const own = readsId(e.entityId, e.projectId);
      if (own !== null) return own;
      const data = eventData(e);
      switch (e.entityKind) {
        case 'project':
          return e.entityId === e.projectId && this.decideFor('projects.get', { projectId: e.projectId }, account).allowed;
        case 'proposal': {
          if (!this.lookup.proposal!(e.entityId)) return entire(e.projectId);
          const target = resolveTarget(ACCESS_RULES.get('proposals.accept')!.target, { id: e.entityId }, this.lookup);
          if (!target.objectId) return this.decideFor('items.get', target, account).allowed;
          return readsId(target.objectId, null) === true;
        }
        case 'link': {
          if (typeof data.fromId !== 'string' || typeof data.toId !== 'string') return entire(e.projectId);
          const end = (id: string) => readsId(id, null) ?? this.decideFor('items.get', { projectId: null, objectId: id, unresolved: id }, account).allowed;
          return end(data.fromId) && end(data.toId);
        }
        case 'item':
          return this.copyItemHeld(e.entityId) || entire(e.projectId);
        default: {
          // Fuite 5 de COORD-FUITES-D268 (R4) et relance 1 (Q1) : un événement d'un des six modules de la table de la fuite 1 n'est
          // rendu que si le compte lit ce module (`moduleEventReader`) ; sinon il est retiré — la lecture de tout le projet, ou de
          // la réunion, ne suffit plus. Les autres événements ne changent pas.
          if (!moduleReads(e)) return false;
          // Rattaché à une réunion par ses données : suit la lecture de la réunion (règle de `uc08-HIST`).
          if (typeof data.meetingId === 'string') return readsId(data.meetingId, e.projectId) === true;
          return entire(e.projectId);
        }
      }
    };
  }

  /**
   * Règle des lignes d'accès — **seule implémentation** (EQUIPE-DROITS, étape 1a, fuite n° 13 ; CH-262), réemployée par l'historique
   * (`filterHistoryEvents`, donc `history.list`, `lastKeptEvents` et `filterHistoryForAccount`) et, par le port
   * `HISTORY_MODULE_RULE_SERVICE`, par le Journal. Cet événement peut-il être rendu au compte au regard de cette règle ?
   * - événement qui n'est pas une ligne d'accès (`isAccessLine` : reconnu par l'action) : oui (la règle ne dit rien) ;
   * - ligne d'accès : oui si le compte lit la liste des accès du projet de l'événement (`managesAccessList`, le contrôle de
   *   `assertSharingCaller` : propriétaire actif du projet, ou gestion des droits accordée sur l'espace — jamais la seule capacité
   *   du catalogue `access.projectShares`) ; sinon, seulement si la ligne parle de lui : `data.accountId` (attribution, retrait,
   *   refus), `data.from` ou `data.to` (changement de propriétaire).
   * La règle ne fait que retirer : un « oui » laisse l'événement aux règles d'avant (lecture du projet, motif neutre d'un refus…).
   * Sans trace ni refus inscrit (`decideFor`) ; décision mémorisée par projet le temps d'un appel.
   */
  private accessLineReader(account: AccessAccount | null): (event: HistoryAccessEvent) => boolean {
    const state = this.load();
    const memo = new Map<string, boolean>();
    const lists = (projectId: string | null): boolean => {
      const key = projectId ?? '';
      let v = memo.get(key);
      if (v === undefined) memo.set(key, (v = this.managesAccessList(state, account, projectId)));
      return v;
    };
    return (e) => {
      if (!isAccessLine(e)) return true;
      if (lists(e.projectId)) return true;
      if (!account?.active) return false;
      const data = eventData(e);
      if (e.action === 'access.owner_changed') return data.to === account.id || (Array.isArray(data.from) && data.from.includes(account.id));
      return data.accountId === account.id;
    };
  }

  /**
   * Règle des événements de module — **seule implémentation** (COORD-FUITES-D268, fuite 5 et relance 1 : D4 (a), D4 (b), Q1, m9),
   * réemployée par l'historique (`elementEvents`, raccourci de `filterHistoryEvents`) et, par le port `HISTORY_MODULE_RULE_SERVICE`,
   * par le Journal. Le compte lit-il le module dont parle cet événement d'un projet ?
   * - genre d'un autre module que les six de la table de la fuite 1 (`moduleOfEventKind`), ou événement hors projet : oui (la règle
   *   ne dit rien) ;
   * - événement d'enregistrement rattaché à une réunion (`data.meetingId`) : seulement si le compte lit les enregistrements de
   *   cette réunion — « Lire les enregistrements d'une réunion » (`recordings.meeting`) accordée sur la réunion (Q1 : une
   *   permission du groupe limitée à la réunion garde ses événements ; la lecture de la réunion seule ne suffit pas), ou
   *   « Lister les enregistrements » (`recordings.list`) accordée sur la réunion (relance 3, m6) ;
   * - sinon : lecture de la liste du module sur le projet (`MODULE_DATA_READS`).
   * Décisions à blanc (`decideFor`, aucune trace), mémorisées par réunion et par module et projet le temps d'un appel (m9).
   */
  private moduleEventReader(account: AccessAccount | null): (event: HistoryModuleEvent) => boolean {
    const memo = new Map<string, boolean>();
    const once = (key: string, decided: () => boolean): boolean => {
      let v = memo.get(key);
      if (v === undefined) memo.set(key, (v = decided()));
      return v;
    };
    return (e) => {
      const module = moduleOfEventKind(e.entityKind);
      if (!module || !e.projectId) return true;
      const projectId = e.projectId;
      const meetingId = eventData(e).meetingId;
      if (module === 'recordings' && typeof meetingId === 'string') {
        // Relance 3 (m6) : le compte lit les enregistrements de cette réunion par l'une **ou** l'autre méthode — « Lire les
        // enregistrements d'une réunion » ou « Lister les enregistrements », décidées sur la réunion (une permission sur le
        // projet ou sur l'espace la couvre : `recordings.list` les lui montre alors) ; jamais au-delà de ce qu'il lit.
        return once(`r|${meetingId}`, () =>
          RECORDING_READS.some((method) => this.decideFor(method, resolveTarget(ACCESS_RULES.get(method)!.target, { meetingId }, this.lookup), account).allowed),
        );
      }
      return once(`${module}|${projectId}`, () => this.decideFor(MODULE_DATA_READS[module]!, { projectId }, account).allowed);
    };
  }

  /**
   * Réduction des événements gardés par la seule lecture de leur objet (`filterHistoryEvents`) : règles par module en
   * tête de fichier (« Historique d'un objet lu sans tout le projet »). Charge : les identifiants cités sont décidés en
   * une fois (`itemReader`, lignes relues par lots) ; la lecture de tout le projet n'est décidée qu'une fois par projet.
   */
  private reduceObjectEvents<T extends { projectId: string | null; entityId: string }>(account: AccessAccount | null, events: T[], byObject: ReadonlySet<T>): T[] {
    const keyOf = (e: T) => {
      const x = e as unknown as { entityKind?: unknown; action?: unknown };
      return { kind: typeof x.entityKind === 'string' ? x.entityKind : '', action: typeof x.action === 'string' ? x.action : '' };
    };
    const cited = (e: T): string[] => {
      const { kind, action } = keyOf(e);
      const data = eventData(e as { data?: unknown });
      if (OBJECT_CONTENT_EVENTS.has(`${kind}:${action}`)) return [];
      if (kind === 'meeting' && action === 'meetings.proposal_accepted') {
        const alerts = Array.isArray(data.alertsAtDecision) ? (data.alertsAtDecision as { targetId?: unknown }[]) : [];
        return alerts.flatMap((a) => (typeof a?.targetId === 'string' ? [a.targetId] : []));
      }
      if (kind === 'document' && action === 'documents.divergence_applied') return [];
      // Action inconnue : toute chaîne de ses données ou de ses changements, sauf son propre objet.
      const strings = stringsOf((e as { changes?: unknown }).changes, stringsOf(data, new Set()));
      strings.delete(e.entityId);
      return [...strings];
    };
    const reads = this.itemReader(account, [...byObject].flatMap(cited));
    const entire = new Map<string, boolean>();
    const readsEntireProject = (projectId: string) => {
      // Lecture de la fiche et de chaque objet du projet, supprimés compris (sans condition, ou par des portées plus
      // étroites qui les couvrent tous — second tour : un lecteur de chaque type n'est plus réduit).
      if (!entire.has(projectId)) {
        entire.set(projectId, this.decideFor('projects.get', { projectId }, account).allowed && (this.readsEveryItem(account, projectId) || this.readsWholeProject(account, projectId, { card: false, derived: false, withDeleted: true })));
      }
      return entire.get(projectId)!;
    };
    return events.map((e) => {
      if (!byObject.has(e)) return e;
      const { kind, action } = keyOf(e);
      if (OBJECT_CONTENT_EVENTS.has(`${kind}:${action}`)) return e;
      const data = eventData(e as { data?: unknown });
      const withData = (next: Record<string, unknown>) => ({ ...e, data: next });
      if (kind === 'meeting' && action === 'meetings.proposal_accepted') {
        const reduced = this.reduceAcceptedProposal(data, reads);
        return reduced === data ? e : withData(reduced);
      }
      if (kind === 'document' && action === 'documents.divergence_applied') {
        if (e.projectId && readsEntireProject(e.projectId)) return e;
        return withData({
          ref: data.ref,
          version: data.version,
          summary: `Valeur du document v${String(data.version ?? '?')} reportée dans la donnée de référence (détail non présenté : ce compte ne lit pas tout le projet)`,
        });
      }
      // Action inconnue : neutre dès qu'un objet ou une proposition connus, illisibles, y sont désignés.
      if (!cited(e).some((id) => reads.known(id) && !reads.either(id))) return e;
      return { ...e, changes: [], data: { summary: `Événement « ${action} » : détail non présenté (il désigne un élément que ce compte ne lit pas)` } };
    });
  }

  /**
   * `meetings.proposal_accepted` réduit : alertes dont la cible (objet ou proposition) est lisible — sinon retirée, et
   * le nombre d'alertes final du résumé (vocabulaire fixe du module, « malgré n alertes à vérifier », `acceptedAlertsSuffix`) ramené aux
   * alertes rendues. Objet produit : rendu tel quel, référence et titre compris (D-UC08-7 (1), troisième tour). Résumé
   * d'une autre forme (sans ce nombre final) : résumé neutre réduit à la référence de l'objet produit.
   */
  private reduceAcceptedProposal(data: Record<string, unknown>, reads: ItemReader): Record<string, unknown> {
    const all = Array.isArray(data.alertsAtDecision) ? (data.alertsAtDecision as { targetId?: unknown }[]) : [];
    const alerts = all.filter((a) => typeof a?.targetId === 'string' && reads.either(a.targetId));
    if (alerts.length === all.length) return data;
    const summary = typeof data.summary === 'string' ? data.summary : '';
    const base = withoutAcceptedAlertsSuffix(summary, all.length) ?? `Proposition acceptée : ${String(data.itemRef ?? '')}`;
    return { ...data, alertsAtDecision: alerts, summary: `${base}${acceptedAlertsSuffix(alerts.length)}` };
  }

  /**
   * Historique rendu au point pour le compte d'un jeton (`GET /v1/history`, REP-20261009-2230 §2) : le filtre
   * événement par événement de `filterResult`, pour le compte **actif** désigné (compte du jeton, jamais le compte
   * choisi sur le poste du point — le point sert sous l'identité du demandeur). Compte inconnu ou inactif : la
   * décision sans compte — jamais d'événement rendu par une règle « accordée à tout compte » qui viserait en
   * réalité le choix d'un autre poste.
   */
  filterHistoryForAccount<T extends { projectId: string | null; entityId: string }>(accountId: string, events: readonly T[]): T[] {
    if (!this.isTeam()) return [...events];
    const account = this.load().accounts.find((a) => a.id === accountId && a.active) ?? null;
    return this.filterHistoryEvents(account, events);
  }

  /**
   * Graphe des dépendances masqué pour le compte de l'appel (MC19-K-8). Employé par le filtre de `portfolio.dependencies` ;
   * l'export `.vsdx` lit les dépendances par cet appel (appel imbriqué de la coordination, K-17 close), il est donc
   * masqué de même. Sans effet hors du mode équipe.
   * Règle de la coordination, forme définitive (MC24-K-1, LIV-20261001-2130-K, choix réversible) : une extrémité est
   * en clair **seulement** si (a) le compte peut lire **cet objet** (décision de `items.get`), ou (c) le compte a « Lire les
   * dépendances » attribué **sans condition** et **sur ce projet précisément** (portée de projet). La clause (b) « le compte
   * lit le projet de l'objet » est **retirée** (relance 1 de l'étape 1b d'EQUIPE-DROITS, décision (e) de la coordination,
   * D-274, réponse à 1b-Q1) : resserrée à « chaque élément vivant » par la décision 1, elle ne changeait plus rien pour un
   * élément vivant (déjà en clair par (a)) et rendait en clair une extrémité **supprimée** que le compte ne lit pas. La règle
   * ne dépend pas du projet demandé : le portefeuille entier et l'onglet d'un projet décident de même pour un objet.
   * Étape 1b (fiche UC08 § 3.5 ; R-48 Q-12, Q-13) : une extrémité qui n'est pas en clair, d'un **autre projet** que l'extrémité en
   * clair de la même arête, est **réduite** (référence, titre, état, « non consultable ici ») et non plus masquée ; conflits
   * recalculés, arêtes retriées, `conflictCount` recompté (`maskDependencyOverview`). Reste masquée une arête sans extrémité en
   * clair, ou dont l'extrémité non lue est du même projet que l'autre. Rien n'est retiré.
   * Exception (lot L5-5, arbitrage REP-20261009-0940 §4-5) : une **extrémité de remplacement** (charge D8 livrée par le
   * lien — marque structurelle `link_ends`) n'est **jamais** re-masquée : son contenu est déjà la version autorisée
   * minimale (Q-12/Q-13), livrée au poste précisément parce qu'il ne peut pas lire la cible.
   */
  maskDependencies(overview: DependencyOverview, profile: Actor): DependencyOverview {
    if (!this.isTeam()) return overview;
    const account = this.callerAccount(profile.id);
    const itemsGet = ACCESS_RULES.get('items.get')!;
    const projects = new Map<string, boolean>();
    const readsProject = (projectId: string) => {
      if (!projects.has(projectId)) projects.set(projectId, this.readsProjectDependencies(account, projectId));
      return projects.get(projectId)!;
    };
    return maskDependencyOverview(
      overview,
      (end) =>
        this.isReplacementEnd(end.itemId) ||
        this.decideFor('items.get', resolveTarget(itemsGet.target, { id: end.itemId }, this.lookup), account).allowed ||
        readsProject(end.projectId),
    );
  }

  /**
   * Références d'un projet telles que le compte les reçoit (`baselines.list`, `cmp.baseline` de `baselines.compare`, résultat de
   * `baselines.capture`) — étape 1b d'EQUIPE-DROITS (fiche UC08 § 3.5) et relance 1, décision (h) de la coordination (D-274) :
   * - `changeId` : l'identifiant de la demande de changement d'origine n'est rendu qu'au compte qui lit cette demande (`items.get`) ;
   *   sinon `null` (comme une référence initiale) ;
   * - `itemCount` : le nombre des éléments **du cliché** que le compte lit (identifiants lus dans `project_baselines.snapshot`, même
   *   décision qu'`items.get`) — jamais le nombre du cliché entier, qui compterait des éléments non lus ; contrat `number`, jamais `null`.
   * Numéro, libellé, date et auteur sont la donnée de la référence, lue par « Lister les références ». Lecteur sans condition du projet :
   * réponse inchangée, sans décision ni lecture du cliché.
   */
  private readBaselines(account: AccessAccount | null, list: Baseline[]): Baseline[] {
    const projectId = list[0]?.projectId;
    if (projectId === undefined || this.readsEveryItem(account, projectId)) return list;
    const snapshotIds = new Map<string, string[]>();
    for (const b of list) {
      const row = this.s.db.get<{ snapshot: string }>('SELECT snapshot FROM project_baselines WHERE id = ?', b.id);
      let ids: string[] = [];
      try {
        const snap: unknown = row ? JSON.parse(row.snapshot) : null;
        const items = snap && typeof snap === 'object' && Array.isArray((snap as { items?: unknown }).items) ? (snap as { items: unknown[] }).items : [];
        ids = items.flatMap((i) => (i && typeof i === 'object' && typeof (i as { id?: unknown }).id === 'string' ? [(i as { id: string }).id] : []));
      } catch {
        ids = [];
      }
      snapshotIds.set(b.id, ids);
    }
    const reads = this.itemReader(account, [...new Set([...snapshotIds.values()].flat().concat(list.flatMap((b) => (b.changeId ? [b.changeId] : []))))]);
    return list.map((b) => ({
      ...b,
      changeId: b.changeId && !reads.item(b.changeId) ? null : b.changeId,
      itemCount: snapshotIds.get(b.id)!.filter((id) => reads.item(id)).length,
    }));
  }

  /**
   * Extrémité de remplacement reconnue par sa structure (lot L5-5) : une ligne `link_ends` désigne cet objet cible
   * **et** `items` ne le détient pas — le vrai objet primerait dès qu'il est présent (§D4 ; même condition que
   * `links.list`, `replacementEnds`). Son contenu (référence, titre, état — jamais de nom ni de statut de projet)
   * est la charge minimale autorisée D8, servie par le lien : la masquer retirerait ce que le lien livre déjà.
   */
  private isReplacementEnd(itemId: string): boolean {
    return !!this.s.db.get(
      'SELECT 1 AS x FROM link_ends e WHERE e.item_id = ? AND NOT EXISTS (SELECT 1 FROM items i WHERE i.id = e.item_id) LIMIT 1',
      itemId,
    );
  }

  /**
   * Clause (c) du masquage des dépendances (MC23-K-1, MC24-K-1) : « Lire les dépendances » est accordé au compte sur ce projet
   * (décision) **et** il le détient par une permission **sans condition** de portée « projet » sur ce projet même. Ni une
   * permission sur l'espace entier, ni une permission sous condition (règle « @moi » ou autre), ne suffit. La clause (b)
   * « projet lu » n'existe plus (décision (e), relance 1 de 1b) : lire le projet, même chaque élément vivant, ne met en clair
   * que les éléments lus un à un (clause (a)). Décidé une fois par projet et par appel (mémo de `maskDependencies`).
   */
  private readsProjectDependencies(account: AccessAccount | null, projectId: string): boolean {
    if (!account || !this.decideFor('portfolio.dependencies', { projectId }, account).allowed) return false;
    const rule = ACCESS_RULES.get('portfolio.dependencies')!;
    return heldPermissions(this.load(), account.id).some(
      (h) => h.rule === null && h.scope.kind === 'project' && h.scope.projectId === projectId && selectorCovers(h.grant, rule),
    );
  }

  /**
   * Nombre de comptes actifs qui lisent un projet (lot K-14, §9.3) : même décision que `projects.get`, calcul local sur
   * l'état d'accès du poste (répliqué) ; nombre seulement. Espace individuel : aucun lecteur d'équipe (0).
   */
  projectReaderCount(projectId: string): { count: number } {
    if (!this.s.db.get('SELECT 1 AS x FROM projects WHERE id = ?', projectId)) throw new PosError('NOT_FOUND', 'Projet introuvable.');
    if (!this.isTeam()) return { count: 0 };
    const count = this.load().accounts.filter((acc) => acc.active && this.decideFor('projects.get', { projectId }, acc).allowed).length;
    return { count };
  }

  /** Vrai si un nom figure exactement comme valeur (texte ou liste) d'un champ d'objet (valeurs de « @moi »). */
  private nameUsedInItems(name: string): boolean {
    // Titre d'objet compris : une règle peut porter sur `title` (revue R3-K-5).
    if (this.s.db.get('SELECT 1 AS x FROM items WHERE title = ? LIMIT 1', name)) return true;
    const quoted = JSON.stringify(name);
    const rows = this.s.db.all<{ fields: string }>('SELECT fields FROM items WHERE instr(fields, ?) > 0', quoted);
    return rows.some((r) => Object.values(JSON.parse(r.fields) as Record<string, unknown>).some((v) => v === name || (Array.isArray(v) && v.includes(name))));
  }

  /** Vrai si le compte détient une lecture dont la portée effective se trouve dans ce projet (type, objet). */
  private readsWithin(account: AccessAccount | null, projectId: string): boolean {
    if (!account || !account.active) return false;
    const reads = [...ACCESS_RULES.values()].filter((r) => r.status !== 'always' && r.nature === 'read');
    return heldPermissions(this.load(), account.id).some((h) => {
      const inProject =
        (h.scope.kind === 'type' && (!h.scope.projectId || h.scope.projectId === projectId)) ||
        (h.scope.kind === 'object' && (h.scope.projectId ?? this.lookup.item(h.scope.objectId)?.projectId) === projectId);
      return inProject && reads.some((r) => selectorCovers(h.grant, r));
    });
  }

  /**
   * Éléments non supprimés du projet que le compte lit (chantier `acces-resume-projet`) : ceux dont la décision de
   * `items.get` est un accord — même décision et même cible que `accountReadsItem`, dont le point se sert pour ses
   * copies partielles (`authority.ts`, `partialCopies` : objets `deleted_at IS NULL`, jamais un refusé). Une ligne
   * illisible (fiche JSON corrompue) n'est jamais comptée lisible (refus prudent). `limit` arrête l'examen dès ce
   * nombre atteint (appartenance à la liste : un seul suffit).
   *
   * Second tour (charge) : la décision est un accord si et seulement si une permission de `items.get` du compte couvre
   * l'objet (`scopeCovers`) et que sa règle, s'il en a une, est remplie. D'où deux examens, au résultat identique :
   * (1) permissions **sans règle** — appartenance directe en SQL (type ou identifiant de l'objet, `json_valid` pour la
   * ligne illisible), sans décision objet par objet ; (2) permissions **à règle** — décision objet par objet gardée
   * (la règle porte sur les valeurs de l'objet), sur les seuls objets que leur portée vise et que (1) n'a pas comptés.
   */
  private readableItemsOf(account: AccessAccount | null, projectId: string, limit = Number.POSITIVE_INFINITY, withDeleted = false): { typeKey: string; state: string | null }[] {
    // Objets supprimés compris sur demande (`readsAllItems` : une donnée d'historique peut citer un objet supprimé).
    const live = withDeleted ? '' : ' AND deleted_at IS NULL';
    const out: { typeKey: string; state: string | null }[] = [];
    if (!account || !account.active) return out;
    // Portées effectives (intersection attribution × permission, `grantsFor`) qui peuvent couvrir un objet de ce projet.
    const free: ItemCover = { all: false, types: new Set(), objects: new Set() };
    const ruled: ItemCover = { all: false, types: new Set(), objects: new Set() };
    for (const g of grantsFor(this.load(), account.id, ACCESS_RULES.get('items.get')!, UNRESOLVED_NAMES)) {
      const cover = g.rule ? ruled : free;
      const scope = g.scope;
      if (scope.kind === 'workspace' || (scope.kind === 'project' && scope.projectId === projectId)) cover.all = true;
      else if (scope.kind === 'type' && (!scope.projectId || scope.projectId === projectId)) cover.types.add(scope.typeKey);
      else if (scope.kind === 'object' && (!scope.projectId || scope.projectId === projectId)) cover.objects.add(scope.objectId);
    }
    const bounded = Number.isFinite(limit);
    // (1) Sans règle : l'objet est lisible dès que sa portée le couvre (aucune valeur examinée).
    const freeSql = coverSql(free);
    if (freeSql) {
      const rows = this.s.db.all<{ type_key: string; state: string | null }>(
        `SELECT type_key, state FROM items WHERE project_id = ?${live} AND json_valid(fields) AND (${freeSql.sql})${bounded ? ' LIMIT ?' : ''}`,
        projectId,
        ...freeSql.args,
        ...(bounded ? [limit] : []),
      );
      for (const r of rows) out.push({ typeKey: r.type_key, state: r.state });
      if (out.length >= limit || free.all) return out;
    }
    // (2) À règle : décision objet par objet, hors des objets déjà couverts par (1).
    const ruledSql = coverSql(ruled);
    if (!ruledSql) return out;
    const rows = this.s.db.all<{ id: string; type_key: string; title: string; state: string | null; fields: string }>(
      `SELECT id, type_key, title, state, fields FROM items WHERE project_id = ?${live} AND (${ruledSql.sql})${freeSql ? ` AND NOT (${freeSql.sql})` : ''} ORDER BY id`,
      projectId,
      ...ruledSql.args,
      ...(freeSql?.args ?? []),
    );
    for (const r of rows) {
      let fields: FieldValues;
      try {
        fields = JSON.parse(r.fields) as FieldValues;
      } catch {
        continue;
      }
      // Cible de `items.get` telle que `resolveTarget` la construit pour un objet du noyau (`kind: 'item'`).
      const target: CallTarget = { projectId, typeKey: r.type_key, objectId: r.id, subject: { title: r.title, state: r.state, fields } };
      if (!this.decideFor('items.get', target, account).allowed) continue;
      out.push({ typeKey: r.type_key, state: r.state });
      if (out.length >= limit) break;
    }
    return out;
  }

  /**
   * Projet réel figurant dans la liste des projets du compte (`projects.list`) — même règle pour le nom d'un projet
   * dans un refus (R3-K-4, M2R1-K-1), pour la réception affichée et pour les conséquences de l'aperçu : « Lire un
   * projet » accordé, ou une lecture de portée plus étroite (type, objet) dans ce projet (R1-K-8) **qui couvre au
   * moins un élément non supprimé** — un projet dont le compte ne lit aucun objet n'est ni listé, ni nommé (borne
   * d'éléments du point, chantier `acces-resume-projet` ; une lecture « espace » ou « projet » à règle, `partial` au
   * point, n'en fait pas partie ici — voir `filterResult`). Le sens de `projects.get` (« lit le projet entier ») n'est
   * pas changé.
   */
  private listsProject(account: AccessAccount | null, projectId: string): boolean {
    if (this.decideFor('projects.get', { projectId }, account).allowed) return true;
    return this.readsWithin(account, projectId) && this.readableItemsOf(account, projectId, 1).length > 0;
  }

  /**
   * Le compte liste tous les projets, présents et à venir (COORD-FUITES-D268, relance 1, m5 et m6) : « Lire un projet » lui est
   * accordée sur tout l'espace. Pour lui, un identifiant de projet introuvable n'est jamais un projet caché : il garde le message
   * exact (« Projet introuvable. », « élément introuvable »), au lieu de la réponse du projet fantôme.
   */
  private listsEveryProject(account: AccessAccount | null): boolean {
    return !!account?.active && this.decideFor('projects.get', WORKSPACE_TARGET, account).allowed;
  }

  /**
   * `listsProject` mémorisée pour un appel (un refus nomme le projet de chaque portée de ses rôles, et le projet visé) :
   * une seule décision par projet et par appel, l'examen des éléments compris.
   */
  private listedMemo(account: AccessAccount | null): (projectId: string) => boolean {
    const memo = new Map<string, boolean>();
    return (projectId) => {
      if (!memo.has(projectId)) memo.set(projectId, this.listsProject(account, projectId));
      return memo.get(projectId)!;
    };
  }

  /**
   * Recherche globale (T10, `search.run`) : le module rend des lignes **brutes, non coupées** ; ce filtre est le cœur du lot. Dans
   * cet ordre : (i) retire chaque ligne que le compte ne lit pas, **avec les mêmes décisions que les listes** — projet : lu en
   * entier, ou résumé projeté (`listsProject`, **nom seulement**), supprimé (A5) seulement s'il lit le projet et peut le
   * restaurer ; carte et réunion : `items.get` (`itemReader`, invité et copie partielle compris) ; commentaire : `items.get` et
   * `comment.list` ; (ii) retire de chaque ligne conservée les **champs que le compte ne lit pas** ; (iii) ne garde la ligne que si
   * les mots trouvés dans les seuls champs lisibles couvrent **tous** les mots (un compte n'apprend jamais qu'un mot figure
   * dans un champ qu'il ne lit pas) ; (iv) recalcule score, extrait et ordre sur ces seuls champs (`rankLines`) **avant** toute
   * coupe ; la date d'un projet lu en résumé est neutralisée ; (v) `total` compte les lignes conservées, puis coupe à `limit`
   * à partir de `offset`. Archivée : seulement pour qui lit le tableau (`board.get`), sinon la carte est ordinaire ; corbeille :
   * seulement pour qui peut restaurer. Le nom du projet n'est rendu que s'il figure dans `projects.list` du compte. Rien n'est
   * mémorisé entre deux appels : un droit retiré joue à la recherche suivante.
   * Limite écrite : au plafond de lignes brutes, `capped` n'est rendu qu'à un compte qui voit au moins un résultat (un seuil, jamais
   * un nombre) ; il dit seulement que la recherche est incomplète.
   */
  private filterSearch(raw: SearchRawResult, profile: Actor, params: unknown): GlobalSearchResult {
    const p = (params && typeof params === 'object' ? params : {}) as { includeArchived?: unknown; sort?: unknown; offset?: unknown; limit?: unknown };
    const includeArchived = p.includeArchived === true;
    const sort: SearchSort = SEARCH_SORTS.includes(p.sort as SearchSort) ? (p.sort as SearchSort) : 'relevance';
    const offset = typeof p.offset === 'number' && Number.isInteger(p.offset) && p.offset >= 0 ? p.offset : 0;
    const limit = typeof p.limit === 'number' && Number.isInteger(p.limit) && p.limit >= 1 ? Math.min(p.limit, SEARCH_PAGE_MAX) : SEARCH_PAGE_DEFAULT;
    const empty: GlobalSearchResult = { hits: [], total: 0, more: false, capped: false };
    // Un résultat qui n'a pas la forme brute n'est jamais rendu tel quel.
    if (!raw || !Array.isArray(raw.rows) || typeof raw.wordCount !== 'number') return empty;
    const team = this.isTeam();
    const account = team ? this.callerAccount(profile.id) : null;
    const canRead = new Map<string, boolean>();
    const decide = (method: string, projectId: string): boolean => {
      const key = `${method}|${projectId}`;
      if (!canRead.has(key)) canRead.set(key, this.decideFor(method, { projectId }, account).allowed);
      return canRead.get(key)!;
    };
    const listed = team ? this.listedMemo(account) : () => true;
    const everyItem = team && this.readsEveryItem(account, null);
    const reads = team && !everyItem ? this.itemReader(account, [...new Set(raw.rows.flatMap((r) => (r.itemId ? [r.itemId] : [])))]) : null;
    const itemRead = (id: string): boolean => !team || everyItem || reads!.item(id);
    const lookup = this.lookup;
    const readOn = new Map<string, (target: CallTarget) => boolean>();
    const readItemMethod = (method: string, param: string, id: string): boolean => {
      if (!readOn.has(method)) readOn.set(method, this.readGranted(method, account));
      return readOn.get(method)!(resolveTarget(ACCESS_RULES.get(method)!.target, { [param]: id }, lookup));
    };

    const lines: (RankInput & { row: SearchRawRow; state: SearchRawRow['state']; shownProject: string | null; summary: boolean })[] = [];
    for (const row of raw.rows) {
      let allowed: ReadonlySet<SearchField> | null = null;
      let state = row.state;
      let summary = false;
      if (!team) {
        allowed = new Set(row.fields.map((f) => f.field));
        if (state === 'archived' && !includeArchived) continue;
      } else if (row.kind === 'project') {
        const full = decide('projects.get', row.projectId);
        if (row.projectDeleted) {
          if (!(full && decide('projects.restore', row.projectId))) continue;
          allowed = new Set<SearchField>(['name', 'code', 'description']);
        } else if (full) allowed = new Set<SearchField>(['name', 'code', 'description']);
        else if (listed(row.projectId)) {
          // Résumé projeté : nom seulement (`partialSummary`) ; code, description et date de modification ne sont pas lus.
          allowed = new Set<SearchField>(['name']);
          summary = true;
        } else continue;
      } else {
        if (!row.itemId || !itemRead(row.itemId)) continue;
        if (row.kind === 'comment' && !readItemMethod('comment.list', 'itemId', row.itemId)) continue;
        // Case d'une liste à cocher (T10c) : avec le droit de lire la liste à cocher de sa carte, en plus de la carte.
        if (row.kind === 'case' && !readItemMethod('checklist.list', 'itemId', row.itemId)) continue;
        if (state === 'trash') {
          // Corbeille : seulement pour qui peut restaurer (le projet supprimé, ou l'élément).
          const may = row.projectDeleted ? decide('projects.get', row.projectId) && decide('projects.restore', row.projectId) : readItemMethod('items.restore', 'id', row.itemId);
          if (!may) continue;
        } else if (state === 'archived') {
          // Archivée : l'état ne se montre qu'à qui lit le tableau ; sinon la carte est une carte ordinaire.
          if (decide('board.get', row.projectId)) {
            if (!includeArchived) continue;
          } else state = null;
        }
        const fieldsOf: SearchField[] = row.kind === 'comment' ? ['comment'] : row.kind === 'case' ? ['case'] : row.kind === 'meeting' ? ['title', 'ref', 'type'] : ['title', 'ref', 'description', 'assignee'];
        // Notes et ordre du jour d'une réunion : avec le droit **ordinaire** « Lire une réunion » sur elle (celui de `meetings.get`,
        // dont le détail rend ces textes tels quels) ; jamais par la seule permission dérivée d'invité, qui ne reçoit que sa copie.
        if (row.kind === 'meeting' && (!team || this.decideFor('meetings.get', resolveTarget(ACCESS_RULES.get('meetings.get')!.target, { meetingId: row.itemId }, lookup), account).allowed)) fieldsOf.push('note');
        allowed = new Set<SearchField>(fieldsOf);
      }
      const shown = allowed;
      lines.push({
        id: `${row.kind}:${row.id}`,
        updatedAt: summary ? '' : row.updatedAt,
        projectName: !team || listed(row.projectId) ? row.projectName : '',
        title: row.title,
        fields: row.fields.filter((f) => shown.has(f.field)),
        row,
        state,
        shownProject: !team || listed(row.projectId) ? row.projectName : null,
        summary,
      });
    }
    const ranked = rankLines(lines, raw.wordCount, sort);
    const { page, total, more } = cutPage(ranked, offset, limit);
    const hits: GlobalSearchHit[] = page.map(({ line, snippet, snippetField }) => ({
      kind: line.row.kind,
      id: line.row.id,
      projectId: line.row.projectId,
      itemId: line.row.itemId,
      projectName: line.shownProject,
      title: line.row.title,
      ref: line.summary ? '' : line.row.ref,
      typeLabel: line.row.typeLabel,
      state: line.state,
      snippet: snippetField === 'title' || snippetField === 'name' ? '' : snippet,
      snippetField,
    }));
    return { hits, total, more, capped: raw.capped === true && total > 0 };
  }

  /**
   * Résumé projeté d'un projet que le compte ne lit qu'en partie (chantier `acces-resume-projet` ; R-21, R-48 Q-10
   * « accès partiel en lecture seule », Q-11 « éléments cachés par une règle non copiés ») ; `null` s'il ne figure pas
   * dans sa liste (`listsProject`). Servi : ce que le point sert dans le document `project` d'une copie partielle
   * (identifiant, nom, référence de méthode `{key, version}` — `authority.ts`, `partialCopies`) ; le nom de la
   * méthode (catalogue de l'espace, lisible à toute portée) ; le statut (le filtre `status` du noyau, appliqué avant
   * ce filtrage, le révèle déjà par l'appartenance — le neutraliser ferait mentir l'écran sans rien cacher ; point
   * ouvert) ; des comptes calculés sur les **seuls éléments que le compte lit** (catégorie d'état de la méthode du
   * projet, comme le noyau). Neutre, comme une copie (`projectFromCopy`) : code, description, fiche du projet, phase,
   * auteurs, dates (chaînes vides, jamais une date inventée) et révision. Jamais la marque `copy` : la donnée est
   * réelle (contrat `Project.copy`, réservé aux copies reçues).
   */
  private partialSummary(account: AccessAccount | null, full: ProjectSummary): ProjectSummary | null {
    if (!this.readsWithin(account, full.id)) return null;
    const readable = this.readableItemsOf(account, full.id);
    if (readable.length === 0) return null;
    const counts = this.readCounts(full, readable);
    return {
      id: full.id,
      code: null,
      name: full.name,
      description: '',
      methodKey: full.methodKey,
      methodVersion: full.methodVersion,
      status: full.status,
      fields: {},
      currentPhase: null,
      createdAt: '',
      createdBy: '',
      updatedAt: '',
      updatedBy: '',
      rev: 1,
      methodName: full.methodName,
      counts,
    };
  }

  /**
   * Nombres des éléments lus d'un projet (EQUIPE-DROITS 1b-suite, décision (j) ; aide unique, CH-12) : comptés par catégorie d'état de la
   * méthode du projet, comme le noyau (`projects.list`), sur les seuls éléments de `readable` (`readableItemsOf`). Employée par le résumé
   * réduit (`partialSummary`) et par le résumé entier d'un compte qui lit la fiche sans lire chaque élément (cas `projects.list`).
   */
  private readCounts(project: ProjectSummary, readable: readonly { typeKey: string; state: string | null }[]): ProjectSummary['counts'] {
    const def = this.s.projects.methodOf(project);
    const counts = { total: 0, todo: 0, active: 0, done: 0, cancelled: 0, none: 0 };
    for (const i of readable) {
      counts.total += 1;
      counts[stateCategory(def, i.typeKey, i.state) ?? 'none'] += 1;
    }
    return counts;
  }

  /* ------------------------------------------------------------ Réception par le poste (R-48, lot L3) */

  /**
   * Port des invités, fourni par le seul module des réunions (lot L4) ; `null` tant qu'aucun module ne le déclare.
   * C'est le seul chemin d'`access` vers les invitations : jamais de lecture directe des tables `meeting_*`.
   */
  private guestPort(modules: readonly BackendModule[] | undefined): MeetingGuestPorts | null {
    for (const m of modules ?? []) if (m.meetingGuests) return m.meetingGuests;
    return null;
  }

  /**
   * Port des copies partielles détenues par ce poste (`stationCopies`, lot L5-3b) ; `null` tant qu'aucun module ne
   * le déclare (avant L5-3, ou module `sync` absent : jamais accordée — comportement antérieur). Seul chemin
   * d'`access` vers les copies : jamais de lecture directe de `sync_copy_documents` — le port décide, session
   * reliée ici (ses lectures sont fail-closed : une ligne corrompue lève `INTERNAL` plutôt qu'un accord).
   */
  private copiesPort(modules: readonly BackendModule[] | undefined): StationCopiesPorts | null {
    for (const m of modules ?? []) if (m.stationCopies) return m.stationCopies;
    return null;
  }

  /** Présences en copie partielle, reliées à la session — entrée `held` de `copyReadGranted` (lot L5-3b). */
  private copyHeld(copies: StationCopiesPorts) {
    return {
      project: (projectId: string) => copies.projectCopy(this.s, projectId) !== null,
      item: (itemId: string) => copies.itemCopy(this.s, itemId) !== null,
      itemsOf: (projectId: string) => copies.itemCopies(this.s, projectId).length,
      projects: () => copies.projectCopies(this.s).length,
    };
  }

  /**
   * Projet/objet détenu en copie partielle par ce poste (lot L5-3b) — lectures du filtrage des listes, qui n'a pas
   * de paramètre `modules` : le port est relu des modules vus au contrôle de l'appel (`guardModules`, même liste
   * que `ctx.app.modules` ; absent sans `check` préalable — comportement antérieur).
   */
  private copyProjectHeld(projectId: string): boolean {
    // Le réel prime : une copie du même identifiant qu'une ligne réelle n'ouvre rien (§D4) — comme
    // `copyReadGranted` (cible résolue jamais dérivée), la présence réelle garde seule la décision ordinaire.
    return !this.lookup.isProject(projectId) && this.copiesPort(this.guardModules)?.projectCopy(this.s, projectId) != null;
  }

  private copyItemHeld(itemId: string): boolean {
    return !this.lookup.item(itemId) && this.copiesPort(this.guardModules)?.itemCopy(this.s, itemId) != null;
  }

  /** Objets du projet qui sont des réunions (types à trait « réunion » de sa méthode) — sondés par `guestsOf`. */
  private meetingIdsOf(projectId: string): string[] {
    const def = this.s.projects.methodOf(this.s.projects.get(projectId));
    const typeKeys = typesWithTrait(def, 'meeting').map((t) => t.key);
    return typeKeys.length === 0 ? [] : this.s.items.list({ projectId, typeKeys }).map((i) => i.id);
  }

  /**
   * Ce que le poste de ce compte recevrait du projet (R-48 ; arbitrage REP-20261008-1700-K-L3) : `projectReach`, même
   * calcul qu'au point. Compte inconnu ou inactif : `none`. `guest` seulement si le port des invités est fourni (L4).
   */
  accountReach(accountId: string, projectId: string, modules?: readonly BackendModule[]): ProjectReach {
    if (!this.lookup.isProject(projectId)) throw new PosError('NOT_FOUND', 'Projet introuvable.');
    const account = this.load().accounts.find((a) => a.id === accountId) ?? null;
    return this.reachFor(account, projectId, this.guestPort(modules));
  }

  private reachFor(account: AccessAccount | null, projectId: string, guests: MeetingGuestPorts | null): ProjectReach {
    return projectReach({
      state: this.load(),
      account,
      projectId,
      rules: ACCESS_RULES,
      itemProject: (id) => this.lookup.item(id)?.projectId,
      // Les réunions ne sont énumérées que si le port existe : avant L4, `guest` est inatteignable, sans coût.
      meetingIds: guests ? this.meetingIdsOf(projectId) : [],
      guestsOf: guests ? (objectId) => guests.guestsOf(this.s, objectId) : null,
    });
  }

  /**
   * Réception par projet, pour l'aperçu d'un compte (arbitrage point 5) : nom réel si le projet figure dans la liste
   * du compte (même règle que `projects.list` et que le masquage d'un refus) ; projet masqué — « (projet non
   * visible) », jamais d'identifiant — seulement s'il y recevrait quelque chose (partie, invitation) ; un projet
   * masqué qui ne serait pas reçu n'est pas listé. Projets nommés d'abord, masqués ensuite.
   */
  private projectReaches(account: AccessAccount, guests: MeetingGuestPorts | null, lists: (projectId: string) => boolean): ProjectReachEntry[] {
    const rows = this.s.db.all<{ id: string; name: string }>('SELECT id, name FROM projects WHERE deleted_at IS NULL ORDER BY name COLLATE NOCASE, id');
    const visible: ProjectReachEntry[] = [];
    const masked: ProjectReachEntry[] = [];
    for (const p of rows) {
      const listed = lists(p.id);
      const reach = this.reachFor(account, p.id, guests);
      if (listed) visible.push({ projectId: p.id, projectName: p.name, reach });
      else if (reach !== 'none') masked.push({ projectId: null, projectName: '(projet non visible)', reach });
    }
    return [...visible, ...masked];
  }

  /**
   * Conséquences visibles pour un compte (M2R2-K-6) : règle de la liste des projets (même expression que le filtre de
   * `projects.list` et que le masquage d'un refus) et limite de l'extraction des actions (M2R3-K-1). Nombres seulement.
   */
  private consequences(account: AccessAccount, reach: ProjectReachEntry[], lists: (projectId: string) => boolean): string[] {
    const out: string[] = [];
    if (!account.active) return ['Compte désactivé : toutes ses opérations sont refusées, sa liste des projets est vide.'];
    // Réception par le poste (R-48, lot L3 ; arbitrage point 5) : « partie en lecture seule » et « invité » sont dits.
    const partial = reach.filter((e) => e.reach === 'partial').length;
    const guest = reach.filter((e) => e.reach === 'guest').length;
    if (partial > 0) {
      out.push(
        `${partial} projet${partial > 1 ? 's' : ''} reçu${partial > 1 ? 's' : ''} en partie, en lecture seule : le poste ne recevra que les éléments que ce compte peut lire ; les écritures qu’il y détient ne serviront pas d’un poste à l’autre.`,
      );
    }
    if (guest > 0) {
      out.push(
        `${guest} projet${guest > 1 ? 's' : ''} reçu${guest > 1 ? 's' : ''} en invité : le poste ne recevra que les réunions où ce compte est invité, en lecture seule (invitations listées dans « reçu par le poste » ci-dessous).`,
      );
    }
    const state = this.load();
    const held = heldPermissions(state, account.id);
    const projects = this.s.db.all<{ id: string }>('SELECT id FROM projects').map((p) => p.id);
    const listed = new Set(projects.filter((id) => lists(id)));
    const projectOf = (h: (typeof held)[number]): string | null | undefined =>
      h.scope.kind === 'workspace' ? undefined : h.scope.kind === 'project' ? h.scope.projectId : h.scope.projectId ?? (h.scope.kind === 'object' ? this.lookup.item(h.scope.objectId)?.projectId ?? null : null);
    const touched = new Set<string>();
    for (const h of held) {
      const p = projectOf(h);
      if (p === undefined) projects.forEach((id) => touched.add(id));
      else if (p) touched.add(p);
    }
    const hidden = [...touched].filter((id) => !listed.has(id)).length;
    if (projects.length && listed.size === 0) {
      out.push(`Aucun projet dans la liste de ce compte (il lui faut « Lire un projet », ou une lecture d’un type ou d’un objet qui couvre au moins un élément du projet) : ses refus disent « (projet non visible) » (ou, pour une cible qu’il ne lit pas, un message neutre)${touched.size ? `, y compris pour ${touched.size === 1 ? 'le projet' : `les ${touched.size} projets`} où il a des droits (écriture seule, règle « @moi »…)` : ''}.`);
    } else if (hidden) {
      out.push(`${hidden} projet${hidden > 1 ? 's' : ''} où ce compte a des droits sans ${hidden > 1 ? 'les' : 'le'} voir dans sa liste (écriture seule, règle « @moi » sur le projet…) : ses refus y disent « (projet non visible) » (ou, pour une cible qu’il ne lit pas, un message neutre).`);
    }
    const recordings = [...ACCESS_RULES.values()].filter((r) => r.group === 'recordings' && r.status === 'precise');
    const narrow = held.some((h) => (h.scope.kind === 'object' || h.scope.kind === 'type') && recordings.some((r) => selectorCovers(h.grant, r)));
    if (narrow) {
      out.push('Permissions limitées à un objet ou à un type (une réunion, par exemple) : ce compte peut transcrire un enregistrement de cette réunion, mais préparer ou lancer l’extraction des actions demande « Préparer » ou « Envoyer une demande à un assistant » sur le projet (l’extraction crée des propositions dans le projet).');
    }
    return out;
  }

  /* ------------------------------------------------------------ Mode d'équipe */

  enableTeam(profile: Actor, accountName?: string): AccessStatus {
    if (this.isTeam()) throw new PosError('CONFLICT', 'Cet espace est déjà un espace d’équipe.');
    const name = (accountName ?? profile.name).trim() || profile.name;
    this.write(() => {
      const now = this.s.now();
      const state = this.load();
      const clash = state.accounts.find((a) => a.id !== profile.id && same(a.name, name));
      if (clash) throw new PosError('CONFLICT', `Un autre compte porte déjà le nom « ${name} ». Choisissez un autre nom pour votre compte.`);
      const existing = state.accounts.find((a) => a.id === profile.id);
      if (existing) {
        this.s.db.run('UPDATE access_accounts SET active = 1, name = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', name, now, this.s.actor.name, profile.id);
      } else {
        this.s.db.run(
          'INSERT INTO access_accounts (id, name, active, note, created_at, created_by, updated_at, updated_by) VALUES (?, ?, 1, ?, ?, ?, ?, ?)',
          profile.id,
          name,
          'Premier compte administrateur (passage en équipe).',
          now,
          this.s.actor.name,
          now,
          this.s.actor.name,
        );
        this.s.record({ projectId: null, entityKind: 'access_account', entityId: profile.id, action: 'access.account_created', changes: [{ field: 'name', before: null, after: name }], data: { summary: `Compte « ${name} » créé (premier compte administrateur)` } });
      }
      // Le propriétaire reçoit un rôle qui accorde toutes les capacités sur l'espace (copie du préréglage, modifiable).
      this.state = null;
      const account = this.load().accounts.find((a) => a.id === profile.id)!;
      const full = this.load().assignments.some((asg) => {
        if (asg.accountId !== profile.id || asg.scope.kind !== 'workspace') return false;
        const role = this.load().roles.find((r) => r.id === asg.roleId);
        return !!role?.permissions.some((p) => p.grant.kind === 'all' && p.scope.kind === 'workspace' && !p.rule);
      });
      if (!full) {
        const preset = findPreset('administrateur')!;
        const role = this.insertRole({ name: this.freeRoleName(preset.name), description: preset.description, permissions: preset.permissions, fromPreset: preset.key });
        this.insertAssignment(account, role, { kind: 'workspace' });
      }
      // Projets déjà présents (créés avant le passage en équipe, P1a) : le compte administrateur en est le propriétaire.
      this.adoptOrphanProjects(account);
      for (const [key, value] of [
        ['team', '1'],
        ['enabled_at', now],
        ['enabled_by', name],
      ] as const) {
        this.s.db.run('INSERT INTO access_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, value);
      }
      this.s.db.run(
        'INSERT INTO access_local_choices (profile_id, account_id, chosen_at) VALUES (?, ?, ?) ON CONFLICT (profile_id) DO UPDATE SET account_id = excluded.account_id, chosen_at = excluded.chosen_at',
        profile.id,
        profile.id,
        now,
      );
      this.s.record({
        projectId: null,
        entityKind: 'workspace',
        entityId: this.s.info.id,
        action: 'access.team_enabled',
        changes: [{ field: 'team', before: false, after: true }],
        data: { summary: `Espace passé en équipe : refus par défaut appliqué ; « ${name} » est le premier compte administrateur` },
      });
      // Une dérogation d'un passage précédent en équipe ne se perpétue pas en silence : l'exigence se relit à neuf.
      this.s.db.run('DELETE FROM access_station_settings WHERE key = ?', CODE_WAIVER_KEY);
      this.invalidate();
    });
    // O4 (D-52) : un poste sans coffre ne peut garder aucun code ; le passage en équipe y reste possible, tracé comme dérogation.
    if (!this.vaultUsable()) {
      this.writeWaiver(this.load().accounts.find((a) => a.id === profile.id) ?? null, name, 'Aucun coffre de secrets utilisable sur ce poste : aucun code ne peut y être conservé', true);
    }
    this.syncActor(profile);
    return this.status(profile);
  }

  disableTeam(profile: Actor, reason: string): AccessStatus {
    if (!this.isTeam()) throw new PosError('CONFLICT', 'Cet espace n’est pas un espace d’équipe.');
    this.write(() => {
      // Le mode individuel rend toutes les capacités au poste : réservé à qui les détient déjà sur tout l'espace.
      this.assertDelegation('access.disableTeam', [{ grant: { kind: 'all' }, scope: { kind: 'workspace' }, rule: null }], 'revenir au mode individuel (qui donne toutes les capacités au poste)', null);
      this.s.db.run(`INSERT INTO access_settings (key, value) VALUES ('team', '0') ON CONFLICT (key) DO UPDATE SET value = excluded.value`);
      this.s.record({
        projectId: null,
        entityKind: 'workspace',
        entityId: this.s.info.id,
        action: 'access.team_disabled',
        changes: [{ field: 'team', before: true, after: false }],
        data: { summary: `Retour au mode individuel : « ${reason} » (comptes, rôles, attributions et historique conservés)`, reason },
      });
      this.invalidate();
    });
    this.syncActor(profile);
    return this.status(profile);
  }

  /**
   * `internal` : chemin interne du point de synchronisation (préparation de son espace, `authority.ts`), jamais
   * atteignable par l'API — l'exigence **dérivée** de l'équipe n'y est pas appliquée ; un code déjà posé l'est toujours.
   */
  selectAccount(profile: Actor, accountId: string, secret?: string, options: { internal?: boolean } = {}): AccessStatus {
    if (!this.isTeam()) throw new PosError('VALIDATION', 'Cet espace n’est pas un espace d’équipe : il n’y a pas de compte à choisir.');
    const account = this.load().accounts.find((a) => a.id === accountId);
    if (!account) throw new PosError('NOT_FOUND', 'Compte introuvable.');
    if (!account.active) throw new PosError('VALIDATION', `Le compte « ${account.name} » est désactivé : il ne peut pas être choisi.`);
    const before = this.currentAccount(profile.id);
    if (before?.id === account.id && this.pinRequired(account.id) && this.readPinVerifier(account.id) === null) throw this.pinMissingError();
    if (before?.id !== account.id) {
      // CH-96 : l'épreuve locale (code du compte sur ce poste, ou invitation à en poser un sous politique
      // « code exigé ») précède tout changement de compte — jamais d'écriture avant une preuve acceptée.
      this.assertCodeForSelect(profile, account, secret, options.internal === true);
      this.write(() => {
        this.s.db.run(
          'INSERT INTO access_local_choices (profile_id, account_id, chosen_at) VALUES (?, ?, ?) ON CONFLICT (profile_id) DO UPDATE SET account_id = excluded.account_id, chosen_at = excluded.chosen_at',
          profile.id,
          account.id,
          this.s.now(),
        );
        this.s.actor = { id: account.id, name: account.name };
        this.s.record({
          projectId: null,
          entityKind: 'access_account',
          entityId: account.id,
          action: 'access.account_selected',
          changes: [{ field: 'currentAccount', before: before?.name ?? null, after: account.name }],
          data: { summary: `Compte « ${account.name} » choisi sur ce poste (profil du poste « ${profile.name} »)` },
        });
      });
    }
    this.syncActor(profile);
    return this.status(profile);
  }

  leaveAccount(profile: Actor): AccessStatus {
    const before = this.currentAccount(profile.id);
    if (before) {
      this.write(() => {
        this.s.db.run('DELETE FROM access_local_choices WHERE profile_id = ?', profile.id);
        this.s.record({
          projectId: null,
          entityKind: 'access_account',
          entityId: before.id,
          action: 'access.account_left',
          data: { summary: `Compte « ${before.name} » quitté sur ce poste` },
        });
      });
    }
    this.syncActor(profile);
    return this.status(profile);
  }

  /* ------------------------------------------------------------ Code local d'un compte (CH-96, SEC-B-15)
   *
   * Un code local ne vit que dans le coffre du poste (`access/pin.<id du compte>` — identifiant, jamais le nom :
   * deux homonymes gardent des codes distincts) sous la forme d'une empreinte scrypt (`pin.ts`). Ni le code ni
   * l'empreinte n'entrent jamais dans l'espace, l'historique, un export ou une opération synchronisée (les
   * paramètres `secret` ne sont jamais transmis à la capture — `SECRET_PARAM`).
   *
   * Vérités et limites écrites : la première pose sur un poste est libre (le compte s'y déclare lui-même — sur
   * un poste partagé, un autre utilisateur peut poser le premier code ; la politique « code exigé » invite
   * chacun à le faire à sa première sélection). Un code oublié se retire par un compte qui détient « Modifier
   * ou désactiver un compte » — aucune porte dérobée : il faut soit le code, soit cette capacité ; le retrait
   * est tracé. Les tentatives sont temporisées progressivement en mémoire de session (philosophie CH-95,
   * bornée, jamais persistée).
   */

  /** Marqueur indépendant du coffre, sans code ni empreinte, non répliqué. */
  private pinRequired(accountId: string): boolean {
    return this.s.db.get(`SELECT 1 FROM access_station_settings WHERE key = ?`, `${PIN_REQUIRED_PREFIX}${accountId}`) !== undefined;
  }

  private rememberPin(accountId: string): void {
    this.s.db.run('INSERT OR IGNORE INTO access_station_settings (key, value) VALUES (?, ?)', `${PIN_REQUIRED_PREFIX}${accountId}`, '1');
  }

  private pinMissingError(): PosError {
    return new PosError('VALIDATION', 'Ce compte reste protégé, mais son code est absent du coffre actif. Rétablissez et déverrouillez le coffre qui contient ce code, ou faites réinitialiser le code par un autre compte autorisé à gérer les comptes. Créer un coffre vide ne retire pas cette protection.', { accountCode: 'missing-verifier' });
  }

  /** Empreinte du code ; les codes antérieurs sont marqués dès leur première lecture réussie. */
  private readPinVerifier(accountId: string): string | null {
    if (!this.secrets) return null;
    // Verrouillé/illisible : propager l'erreur, jamais assimiler à un compte sans code.
    let verifier: string | null;
    try {
      verifier = this.secrets.get(`${PIN_KEY_PREFIX}${accountId}`);
    } catch (e) {
      if (e instanceof PosError && (e.details as { accountCode?: string } | undefined)?.accountCode === 'missing-verifier') {
        this.rememberPin(accountId);
        return null;
      }
      throw e;
    }
    if (verifier !== null) this.rememberPin(accountId);
    else if (this.secrets.get(`access/pin-cleared.${accountId}`) === '1') {
      this.s.db.run('DELETE FROM access_station_settings WHERE key = ?', `${PIN_REQUIRED_PREFIX}${accountId}`);
    }
    return verifier;
  }

  /** Relu à chaque statut : le coffre actif peut changer sans rouvrir l'espace. */
  private pinAccountIds(): Set<string> | null {
    let keys: string[];
    try {
      keys = this.secrets ? [...this.secrets.keys('pin.'), ...this.secrets.keys(PIN_KEY_PREFIX)] : [];
    } catch {
      return null; // Coffre verrouillé/illisible : état indéterminé, jamais « sans code ».
    }
    const out = new Set(this.s.db.all<{ key: string }>('SELECT key FROM access_station_settings WHERE key GLOB ?', `${PIN_REQUIRED_PREFIX}*`).map((r) => r.key.slice(PIN_REQUIRED_PREFIX.length)));
    for (const id of out) {
      if (this.secrets?.get(`access/pin-cleared.${id}`) === '1') {
        this.s.db.run('DELETE FROM access_station_settings WHERE key = ?', `${PIN_REQUIRED_PREFIX}${id}`);
        out.delete(id);
      }
    }
    for (const k of keys) {
      if (!k.startsWith(PIN_KEY_PREFIX)) continue;
      const id = k.slice(PIN_KEY_PREFIX.length);
      // Le coffre contient aussi les codes d'autres espaces : ne marquer que les comptes d'ici.
      if (this.load().accounts.some((a) => a.id === id)) {
        this.rememberPin(id);
        out.add(id);
      }
    }
    return out;
  }

  /** Vrai si le compte choisi sur ce poste peut modifier les comptes (chemin de récupération d'un code oublié). */
  private callerCanManageAccounts(profileId: string): boolean {
    const caller = this.callerAccount(profileId);
    return !!caller && this.decideFor('access.updateAccount', WORKSPACE_TARGET, caller).allowed;
  }

  /** Refuse l'essai tant que la temporisation court (`accountCode: 'throttled'`, `retryAfterMs`). */
  private pinGate(accountId: string): void {
    const f = this.pinFailures.get(accountId);
    if (!f) return;
    const wait = f.notBefore - Date.now();
    if (wait > 0) {
      throw new PosError('VALIDATION', `Trop de tentatives : patientez encore ${Math.ceil(wait / 1000)} s avant de réessayer.`, {
        accountCode: 'throttled',
        retryAfterMs: wait,
      });
    }
  }

  /** Enregistre un échec et rend le délai à attendre avant l'essai suivant (progressif, borné à 30 s). */
  private pinFail(accountId: string): number {
    if (!this.pinFailures.has(accountId) && this.pinFailures.size >= PIN_FAIL_CAP) {
      const oldest = this.pinFailures.keys().next().value;
      if (oldest !== undefined) this.pinFailures.delete(oldest);
    }
    const f = this.pinFailures.get(accountId) ?? { count: 0, notBefore: 0 };
    f.count += 1;
    const delay = Math.min(PIN_FAIL_BASE_MS * 2 ** (f.count - 1), PIN_FAIL_MAX_MS);
    f.notBefore = Date.now() + delay;
    this.pinFailures.delete(accountId);
    this.pinFailures.set(accountId, f);
    return delay;
  }

  /**
   * Épreuve exigée avant le choix d'un compte (CH-96) : code vérifié si le compte en a un, invitation à en
   * poser un sous la politique `require_code` sinon. Aucune écriture n'a lieu tant que l'épreuve n'est pas
   * passée. Un code **fourni** (même inutile) n'est jamais ignoré en silence : faux → refus tracé.
   */
  private assertCodeForSelect(profile: Actor, account: AccessAccount, secret: string | undefined, internal = false): void {
    const verifier = this.readPinVerifier(account.id);
    if (verifier === null) {
      if (this.pinRequired(account.id)) throw this.pinMissingError();
      if (secret !== undefined) throw this.pinRefusedError(account, profile);
      if (!internal && this.codeRequirement().effective) {
        if (!this.vaultUsable()) {
          throw new PosError(
            'UNSUPPORTED',
            `Ce poste exige un code par compte, mais il ne peut pas en conserver : « ${account.name} » ne peut pas être choisi tant qu’aucun coffre de secrets n’est utilisable (Paramètres, Coffre) ou que l’exigence n’est pas retirée sur ce poste.`,
            { accountCode: 'no-vault' },
          );
        }
        throw new PosError(
          'VALIDATION',
          `Ce poste exige un code par compte : « ${account.name} » n’en a pas encore ici. Pour prendre ce compte, utilisez le code d’invitation remis par un administrateur (« J’ai une invitation ») ; sans invitation, demandez-en une à un administrateur. Elle ne vaut que sur cet ordinateur.`,
          { accountCode: 'setup-required' },
        );
      }
      return;
    }
    if (secret === undefined) {
      throw new PosError('VALIDATION', `Le compte « ${account.name} » est protégé par un code sur ce poste : indiquez-le pour le choisir.`, { accountCode: 'required' });
    }
    this.pinGate(account.id);
    if (verifyPin(secret, verifier)) {
      this.pinFailures.delete(account.id);
      return;
    }
    const retryAfterMs = this.pinFail(account.id);
    this.recordDenial(ACCESS_RULES.get('access.selectAccount')!, WORKSPACE_TARGET, this.currentAccount(profile.id), `Code local refusé pour le choix du compte « ${account.name} ».`);
    throw new PosError('VALIDATION', 'Code incorrect.', { accountCode: 'invalid', retryAfterMs });
  }

  /** Un code fourni pour un compte qui n'en a pas : refus honnête, jamais ignoré (pas de « vrai de toute façon »). */
  private pinRefusedError(account: AccessAccount, profile: Actor): PosError {
    this.recordDenial(ACCESS_RULES.get('access.selectAccount')!, WORKSPACE_TARGET, this.currentAccount(profile.id), `Code fourni au choix du compte « ${account.name} », qui n’en a pas sur ce poste.`);
    return new PosError('VALIDATION', `Le compte « ${account.name} » n’a pas de code sur ce poste.`, { accountCode: 'unexpected' });
  }

  /**
   * Définit ou change le code local d'un compte (`access.setAccountCode`) : pose libre quand aucun code
   * n'existe ; changement sous preuve du code actuel (`currentSecret`) ou par un compte qui peut modifier
   * les comptes (réinitialisation d'un code oublié — tracée, jamais de passe).
   */
  setAccountCode(profile: Actor, p: { accountId: string; secret: string; currentSecret?: string }): null {
    if (!this.isTeam()) throw new PosError('VALIDATION', 'Cet espace n’est pas un espace d’équipe : il n’y a pas de compte à protéger.');
    const account = this.load().accounts.find((a) => a.id === p.accountId);
    if (!account) throw new PosError('NOT_FOUND', 'Compte introuvable.');
    if (!this.secrets) {
      throw new PosError('UNSUPPORTED', 'Aucun coffre de secrets n’est disponible sur ce poste : le code ne peut pas être conservé (jamais en clair dans l’espace).');
    }
    const verifier = this.readPinVerifier(account.id);
    // D-A (D-53) : un gestionnaire ne fixe plus le code d'un autre compte — seule la reprise de son propre compte garde ce
    // chemin ; pour une autre personne : retrait du code (tracé) puis invitation, elle choisit elle-même son code.
    const current = this.currentAccount(profile.id);
    const byManager = this.callerCanManageAccounts(profile.id) && current?.id === account.id;
    const previous = verifier !== null || this.pinRequired(account.id);
    // Fin du « premier arrivé » : l'exigence du poste interdit la première pose du code d'un autre compte, qui se prend par invitation.
    if (!previous && current?.id !== account.id && this.codeRequirement().effective) {
      throw new PosError(
        'VALIDATION',
        `Ce poste exige une invitation pour prendre le compte « ${account.name} » : demandez-en une à un administrateur (elle ne vaut que sur cet ordinateur), puis choisissez ce compte avec « J’ai une invitation ». Le code se pose ensuite, par vous seul.`,
        { accountCode: 'invitation-required' },
      );
    }
    // D-D (D-53) : la première pose compte 6 caractères au moins ; un code déjà posé garde ses règles et reste valable.
    if (!previous && p.secret.length < CLAIM_CODE_MIN) {
      throw new PosError('VALIDATION', `Choisissez un code d’au moins ${CLAIM_CODE_MIN} caractères.`, { accountCode: 'code-too-short' });
    }
    if (previous) {
      if (verifier === null && !byManager) throw this.pinMissingError();
      let proven = false;
      if (p.currentSecret !== undefined && verifier !== null) {
        this.pinGate(account.id);
        if (verifyPin(p.currentSecret, verifier)) {
          proven = true;
          this.pinFailures.delete(account.id);
        } else {
          const retryAfterMs = this.pinFail(account.id);
          if (!byManager) {
            this.recordDenial(ACCESS_RULES.get('access.setAccountCode')!, WORKSPACE_TARGET, this.currentAccount(profile.id), `Code actuel refusé au changement de code du compte « ${account.name} ».`);
            throw new PosError('VALIDATION', 'Code actuel incorrect.', { accountCode: 'invalid', retryAfterMs });
          }
        }
      }
      if (!proven && !byManager) {
        throw new PosError(
          'FORBIDDEN',
          `Changer le code du compte « ${account.name} » demande son code actuel (« code actuel »). Code oublié : un administrateur retire d’abord votre code, puis vous remet une nouvelle invitation.`,
          { accountCode: 'current-required' },
        );
      }
    }
    // L'empreinte d'abord : une trace « code défini » sans code posé serait un mensonge ; l'inverse (code posé,
    // trace annulée) reste un fait réel — le code est bien là.
    this.secrets.set(`${PIN_KEY_PREFIX}${account.id}`, makePinVerifier(p.secret));
    this.pinFailures.delete(account.id);
    this.write(() => {
      this.rememberPin(account.id);
      this.s.record({
        projectId: null,
        entityKind: 'access_account',
        entityId: account.id,
        action: 'access.account_code_set',
        changes: [{ field: 'accountCode', before: previous ? 'défini' : null, after: 'défini' }],
        data: { summary: previous ? `Code local du compte « ${account.name} » changé sur ce poste` : `Code local défini pour le compte « ${account.name} » sur ce poste` },
      });
    });
    return null;
  }

  /**
   * Retire le code local d'un compte (`access.clearAccountCode`) : sous preuve du code (`secret`) ou par un
   * compte qui peut modifier les comptes — chemin de récupération d'un code oublié, tracé et sans passe.
   */
  clearAccountCode(profile: Actor, p: { accountId: string; secret?: string }): null {
    if (!this.isTeam()) throw new PosError('VALIDATION', 'Cet espace n’est pas un espace d’équipe : il n’y a pas de compte à protéger.');
    const account = this.load().accounts.find((a) => a.id === p.accountId);
    if (!account) throw new PosError('NOT_FOUND', 'Compte introuvable.');
    const verifier = this.readPinVerifier(account.id);
    if (verifier === null && !this.pinRequired(account.id)) throw new PosError('VALIDATION', `Le compte « ${account.name} » n’a pas de code sur ce poste.`);
    const byManager = this.callerCanManageAccounts(profile.id);
    if (verifier === null && !byManager) throw this.pinMissingError();
    let proven = false;
    if (p.secret !== undefined && verifier !== null) {
      this.pinGate(account.id);
      if (verifyPin(p.secret, verifier)) {
        proven = true;
      } else {
        const retryAfterMs = this.pinFail(account.id);
        this.recordDenial(ACCESS_RULES.get('access.clearAccountCode')!, WORKSPACE_TARGET, this.currentAccount(profile.id), `Code refusé au retrait du code du compte « ${account.name} ».`);
        if (!byManager) throw new PosError('VALIDATION', 'Code incorrect.', { accountCode: 'invalid', retryAfterMs });
      }
    }
    if (!proven && !byManager) {
      throw new PosError(
        'FORBIDDEN',
        `Retirer le code du compte « ${account.name} » demande ce code ou la capacité de gérer les comptes — chemin prévu pour un code oublié, tracé ; aucun autre retrait.`,
        { accountCode: 'current-required' },
      );
    }
    this.secrets!.delete(`${PIN_KEY_PREFIX}${account.id}`);
    this.pinFailures.delete(account.id);
    this.write(() => {
      this.s.db.run('DELETE FROM access_station_settings WHERE key = ?', `${PIN_REQUIRED_PREFIX}${account.id}`);
      this.s.record({
        projectId: null,
        entityKind: 'access_account',
        entityId: account.id,
        action: 'access.account_code_cleared',
        changes: [{ field: 'accountCode', before: 'défini', after: null }],
        data: { summary: `Code local du compte « ${account.name} » retiré sur ce poste${proven ? '' : ' par un compte qui peut modifier les comptes (code oublié ou départ)'}` },
      });
    });
    return null;
  }

  /* ------------------------------------------------------------ Invitation à usage unique (UC-36 / UC-42, D-52 O2)
   *
   * Un compte sans code se prend avec une invitation émise **sur ce poste** par un compte qui gère les comptes : 12 signes,
   * usage unique, 72 h par défaut. L'empreinte salée est dans le coffre du poste (`access/invite.<id>`), le repère non
   * secret (dates, émetteur, état, échecs) dans `access_station_settings` (`invite.<id>`) : jamais la valeur, ni dans
   * l'espace, ni dans le Journal, ni dans une sauvegarde. Le compteur d'échecs est persistant : redémarrer ne le remet pas à
   * zéro. Une invitation ne traverse ni la jonction ni une restauration (l'empreinte n'est pas dans l'archive).
   */

  private readInvitation(accountId: string): { present: boolean; marker: InvitationMarker | null } {
    const row = this.s.db.get<{ value: string }>('SELECT value FROM access_station_settings WHERE key = ?', `${INVITE_MARKER_PREFIX}${accountId}`);
    if (!row) return { present: false, marker: null };
    return { present: true, marker: parseInvitationMarker(row.value) };
  }

  private writeInvitationMarker(accountId: string, marker: InvitationMarker): void {
    this.s.db.run(
      'INSERT INTO access_station_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
      `${INVITE_MARKER_PREFIX}${accountId}`,
      serializeInvitationMarker(marker),
    );
  }

  /** Échéance dépassée à l'instant du poste (horloge du poste, `this.s.now()`). */
  private invitationExpired(marker: InvitationMarker): boolean {
    return Date.parse(this.s.now()) >= Date.parse(marker.expiresAt);
  }

  /** États d'invitation par compte, **sans valeur** (`AccessStatus.invitation`). `pinIds` : comptes avec code (`null` : indéterminé). */
  private invitationInfos(pinIds: Set<string> | null): Record<string, InvitationInfo> {
    const rows = this.s.db.all<{ key: string; value: string }>('SELECT key, value FROM access_station_settings WHERE key GLOB ?', `${INVITE_MARKER_PREFIX}*`);
    if (rows.length === 0) return {};
    let fingerprints: Set<string> | null = null;
    try {
      if (this.secrets) fingerprints = new Set(this.secrets.keys('invite.').map((k) => k.slice(INVITE_KEY_PREFIX.length)));
    } catch {
      fingerprints = null; // coffre verrouillé : indéterminé, jamais « inutilisable » à tort
    }
    const out: Record<string, InvitationInfo> = {};
    for (const r of rows) {
      const accountId = r.key.slice(INVITE_MARKER_PREFIX.length);
      const marker = parseInvitationMarker(r.value);
      if (!marker) {
        out[accountId] = { state: 'unusable', issuedAt: '', expiresAt: '', issuedBy: '', failures: 0, remainingAttempts: 0 };
        continue;
      }
      let state: InvitationInfo['state'] = marker.state;
      if (marker.state === 'pending') {
        if (pinIds !== null && pinIds.has(accountId)) state = 'consumed'; // code posé, arrêt avant la transaction : sans objet
        else if (this.invitationExpired(marker)) state = 'expired';
        else if (fingerprints !== null && !fingerprints.has(accountId)) state = 'unusable';
      }
      out[accountId] = {
        state,
        issuedAt: marker.issuedAt,
        expiresAt: marker.expiresAt,
        issuedBy: marker.issuedBy,
        failures: marker.failures,
        remainingAttempts: Math.max(0, INVITATION_MAX_FAILURES - marker.failures),
      };
    }
    return out;
  }

  /** Supprime l'empreinte au coffre ; un coffre verrouillé ne bloque jamais un état déjà acquis (le repère fait foi). */
  private dropInvitationFingerprint(accountId: string): void {
    try {
      this.secrets?.delete(`${INVITE_KEY_PREFIX}${accountId}`);
    } catch {
      /* l'état du repère interdit déjà tout usage ; une empreinte restante est écrasée à la réémission */
    }
  }

  private assertCanInvite(profile: Actor, rule: CapabilityRule): AccessAccount {
    const caller = this.callerAccount(profile.id);
    if (!(caller && caller.active && this.callerCanManageAccounts(profile.id))) {
      const message = 'Inviter une personne demande la capacité « Modifier ou désactiver un compte ».';
      this.recordDenial(rule, WORKSPACE_TARGET, caller, message);
      throw new PosError('FORBIDDEN', message, { accountCode: 'invitation-forbidden' });
    }
    return caller;
  }

  /**
   * Émet (ou réémet) l'invitation d'un compte sans code (`access.issueInvitation`). La valeur n'est rendue que dans cette
   * réponse. Droit de gérer les comptes et preuve du code de l'émetteur ; le coffre d'abord (l'empreinte), la trace ensuite.
   */
  issueInvitation(profile: Actor, p: { accountId: string; validityHours?: number | undefined; secret?: string | undefined }): IssuedInvitation {
    if (!this.isTeam()) throw new PosError('VALIDATION', 'Cet espace n’est pas un espace d’équipe : il n’y a pas de compte à inviter.');
    const rule = ACCESS_RULES.get('access.issueInvitation')!;
    const account = this.load().accounts.find((a) => a.id === p.accountId);
    if (!account) throw new PosError('NOT_FOUND', 'Compte introuvable.');
    const caller = this.assertCanInvite(profile, rule);
    if (!account.active) throw new PosError('VALIDATION', `Le compte « ${account.name} » est désactivé : réactivez-le avant de l’inviter.`);
    if (!this.vaultUsable()) {
      throw new PosError('UNSUPPORTED', 'Ce poste ne peut pas garder de code : choisissez un coffre dans Paramètres › Coffre, puis émettez l’invitation.', { accountCode: 'no-vault' });
    }
    if (this.readPinVerifier(account.id) !== null || this.pinRequired(account.id)) {
      throw new PosError('VALIDATION', `Le compte « ${account.name} » a déjà un code sur ce poste : retirez d’abord son code (« Code… », puis « Retirer sans connaître le code »), puis invitez la personne.`, {
        accountCode: 'has-code',
      });
    }
    this.assertOwnProof(rule, caller, p.secret, {
      setup: 'Définissez d’abord le code de votre compte : il sert à prouver que c’est bien vous qui invitez une personne.',
      required: 'Indiquez votre code pour inviter une personne.',
      denial: 'Code refusé à l’émission d’une invitation.',
    });
    const previous = this.readInvitation(account.id).marker;
    const reissued = !!previous && (previous.state === 'pending' || previous.state === 'locked');
    const code = generateInvitationCode();
    const issuedAt = this.s.now();
    const expiresAt = new Date(Date.parse(issuedAt) + (p.validityHours ?? INVITATION_DEFAULT_HOURS) * 3_600_000).toISOString();
    // L'empreinte d'abord : une trace « invitation émise » sans empreinte au coffre serait un mensonge.
    this.secrets!.set(`${INVITE_KEY_PREFIX}${account.id}`, makePinVerifier(code));
    this.write(() => {
      this.writeInvitationMarker(account.id, { issuedAt, expiresAt, issuedBy: caller.name, state: 'pending', failures: 0 });
      this.s.record({
        projectId: null,
        entityKind: INVITATION_EVENT_KIND,
        entityId: account.id,
        action: 'access.invitation_issued',
        changes: [{ field: 'invitation', before: reissued ? 'en attente' : null, after: 'émise' }],
        data: {
          summary: `${reissued ? 'Invitation réémise' : 'Invitation émise'} pour le compte « ${account.name} » par « ${caller.name} », valable jusqu’au ${expiresAt}`,
          expiresAt,
          reissued,
        },
      });
    });
    return { accountId: account.id, accountName: account.name, invitation: formatInvitationCode(code), expiresAt, reissued };
  }

  /** Annule l'invitation en cours d'un compte (`access.revokeInvitation`), même droit que l'émission. */
  revokeInvitation(profile: Actor, p: { accountId: string }): null {
    if (!this.isTeam()) throw new PosError('VALIDATION', 'Cet espace n’est pas un espace d’équipe : il n’y a pas de compte à inviter.');
    const rule = ACCESS_RULES.get('access.revokeInvitation')!;
    const caller = this.assertCanInvite(profile, rule);
    const account = this.load().accounts.find((a) => a.id === p.accountId);
    const { marker } = this.readInvitation(p.accountId);
    if (!marker || (marker.state !== 'pending' && marker.state !== 'locked')) {
      throw new PosError('VALIDATION', `Aucune invitation en cours pour ${account ? `le compte « ${account.name} »` : 'ce compte'}.`);
    }
    this.dropInvitationFingerprint(p.accountId);
    this.write(() => {
      this.writeInvitationMarker(p.accountId, { ...marker, state: 'revoked' });
      this.s.record({
        projectId: null,
        entityKind: INVITATION_EVENT_KIND,
        entityId: p.accountId,
        action: 'access.invitation_revoked',
        changes: [{ field: 'invitation', before: 'en attente', after: 'annulée' }],
        data: { summary: `Invitation annulée pour le compte « ${account?.name ?? p.accountId} » par « ${caller.name} »` },
      });
    });
    return null;
  }

  /**
   * Prend un compte sans code (`access.claimAccount`, toujours permise : l'appelant n'a aucun compte utilisable).
   * `confirmedHolder` : titulaire du jeton du point confirmé, lu par l'appelant (`sync.node`, jamais d'un paramètre
   * d'API) — D-G : il suffit à prendre son propre compte sans invitation ; sinon la valeur d'invitation est exigée.
   * Tout se décide de façon synchrone (aucune attente entre la lecture du repère et son écriture) : deux appels
   * simultanés sont sérialisés, le second voit le compte déjà pris.
   */
  claimAccount(profile: Actor, p: { accountId: string; invitationSecret?: string | undefined; secret: string }, confirmedHolder: string | null = null): AccessStatus {
    if (!this.isTeam()) throw new PosError('VALIDATION', 'Cet espace n’est pas un espace d’équipe : il n’y a pas de compte à prendre.');
    const rule = ACCESS_RULES.get('access.claimAccount')!;
    const account = this.load().accounts.find((a) => a.id === p.accountId);
    if (!account) throw new PosError('NOT_FOUND', 'Compte introuvable.');
    if (!account.active) throw new PosError('VALIDATION', `Le compte « ${account.name} » est désactivé : il ne peut pas être pris.`);
    const verifier = this.readPinVerifier(account.id);
    if (verifier === null && this.pinRequired(account.id)) throw this.pinMissingError();
    if (verifier !== null) {
      throw new PosError('VALIDATION', `Le compte « ${account.name} » a déjà un code sur ce poste : choisissez-le avec son code. Code oublié : demandez une nouvelle invitation à un administrateur.`, { accountCode: 'has-code' });
    }
    if (p.secret.length < CLAIM_CODE_MIN) {
      throw new PosError('VALIDATION', `Choisissez un code d’au moins ${CLAIM_CODE_MIN} caractères.`, { accountCode: 'code-too-short' });
    }
    if (!this.vaultUsable()) {
      throw new PosError('UNSUPPORTED', 'Ce poste ne peut pas garder de code : choisissez un coffre dans Paramètres › Coffre, puis reprenez la prise du compte.', { accountCode: 'no-vault' });
    }
    const now = this.s.now();
    const { present, marker } = this.readInvitation(account.id);
    const byToken = confirmedHolder !== null && confirmedHolder === account.id;
    if (!byToken) {
      if (p.invitationSecret === undefined) {
        throw new PosError('VALIDATION', `Pour prendre le compte « ${account.name} », indiquez le code d’invitation remis par un administrateur.`, { accountCode: 'invitation-required' });
      }
      if (!marker) {
        if (present) throw this.invitationError('unusable', account.name);
        throw this.invitationError('none', account.name);
      }
      if (marker.state === 'consumed') throw this.invitationError('none', account.name);
      if (marker.state === 'revoked') throw this.invitationError('revoked', account.name);
      if (marker.state === 'locked' || marker.failures >= INVITATION_MAX_FAILURES) throw this.invitationError('locked', account.name);
      if (this.invitationExpired(marker)) throw this.invitationError('expired', account.name);
      // Lecture de l'empreinte : coffre verrouillé → invite de déverrouillage, aucun échec compté ; absente → inutilisable.
      const fingerprint = this.secrets!.get(`${INVITE_KEY_PREFIX}${account.id}`);
      if (fingerprint === null) throw this.invitationError('unusable', account.name);
      const normalized = normalizeInvitationCode(p.invitationSecret);
      let ok = false;
      if (isWellFormedInvitationCode(normalized)) {
        try {
          ok = verifyPin(normalized, fingerprint);
        } catch (e) {
          if (e instanceof PosError) throw this.invitationError('unusable', account.name);
          throw e;
        }
      }
      if (!ok) {
        const failures = marker.failures + 1;
        const locked = failures >= INVITATION_MAX_FAILURES;
        this.write(() => {
          this.writeInvitationMarker(account.id, { ...marker, failures, state: locked ? 'locked' : 'pending' });
          if (locked) {
            this.s.record({
              projectId: null,
              entityKind: INVITATION_EVENT_KIND,
              entityId: account.id,
              action: 'access.invitation_locked',
              changes: [{ field: 'invitation', before: 'en attente', after: 'caduque' }],
              data: { summary: `Invitation du compte « ${account.name} » caduque après ${INVITATION_MAX_FAILURES} essais refusés`, failures },
            });
          }
        });
        if (locked) this.dropInvitationFingerprint(account.id);
        this.recordDenial(rule, WORKSPACE_TARGET, this.currentAccount(profile.id), `Valeur d’invitation refusée pour la prise du compte « ${account.name} » (${failures} essai${failures > 1 ? 's' : ''} sur ${INVITATION_MAX_FAILURES}).`);
        if (locked) throw this.invitationError('locked', account.name);
        throw new PosError(
          'VALIDATION',
          `Ce code d’invitation n’est pas valable. Il reste ${INVITATION_MAX_FAILURES - failures} essai${INVITATION_MAX_FAILURES - failures > 1 ? 's' : ''}.`,
          { accountCode: 'invitation-invalid', remainingAttempts: INVITATION_MAX_FAILURES - failures },
        );
      }
    }
    // Le code personnel d'abord (coffre), la transaction ensuite : une trace « compte pris » sans code posé serait un mensonge.
    this.secrets!.set(`${PIN_KEY_PREFIX}${account.id}`, makePinVerifier(p.secret));
    const before = this.currentAccount(profile.id);
    this.write(() => {
      this.rememberPin(account.id);
      if (marker && marker.state === 'pending') this.writeInvitationMarker(account.id, { ...marker, state: 'consumed' });
      this.s.db.run(
        'INSERT INTO access_local_choices (profile_id, account_id, chosen_at) VALUES (?, ?, ?) ON CONFLICT (profile_id) DO UPDATE SET account_id = excluded.account_id, chosen_at = excluded.chosen_at',
        profile.id,
        account.id,
        now,
      );
      this.s.actor = { id: account.id, name: account.name };
      this.s.record({
        projectId: null,
        entityKind: INVITATION_EVENT_KIND,
        entityId: account.id,
        action: 'access.account_claimed',
        changes: [
          { field: 'accountCode', before: null, after: 'défini' },
          { field: 'currentAccount', before: before?.name ?? null, after: account.name },
        ],
        data: {
          summary: byToken
            ? `Compte « ${account.name} » pris avec le jeton du point confirmé (sans invitation) ; code personnel défini sur ce poste`
            : `Compte « ${account.name} » pris avec une invitation ; code personnel défini sur ce poste`,
          via: byToken ? 'token' : 'invitation',
        },
      });
    });
    this.dropInvitationFingerprint(account.id);
    this.pinFailures.delete(account.id);
    this.syncActor(profile);
    return this.status(profile);
  }

  private invitationError(kind: 'none' | 'revoked' | 'locked' | 'expired' | 'unusable', name: string): PosError {
    switch (kind) {
      case 'none':
        return new PosError('VALIDATION', `Aucune invitation en cours pour le compte « ${name} » sur cet ordinateur. Demandez-en une à un administrateur : elle ne vaut que sur l’ordinateur où elle a été créée.`, { accountCode: 'invitation-none' });
      case 'revoked':
        return new PosError('VALIDATION', 'Cette invitation a été annulée. Demandez-en une nouvelle à un administrateur.', { accountCode: 'invitation-revoked' });
      case 'locked':
        return new PosError('VALIDATION', 'Cette invitation est annulée après trop d’essais. Demandez-en une nouvelle à un administrateur.', { accountCode: 'invitation-locked' });
      case 'expired':
        return new PosError('VALIDATION', 'Cette invitation est expirée. Demandez-en une nouvelle à un administrateur.', { accountCode: 'invitation-expired' });
      case 'unusable':
        return new PosError('VALIDATION', 'Cette invitation n’est plus utilisable sur cet ordinateur (coffre ou sauvegarde remplacés). Demandez-en une nouvelle à un administrateur.', { accountCode: 'invitation-unusable' });
    }
  }

  /* ------------------------------------------------------------ Clé de récupération (UC-36, D-52 O5, D-53)
   *
   * Reprendre un compte administrateur de ce poste quand plus aucun administrateur n'en connaît le code. Ce n'est pas une
   * porte dérobée : créée à la demande, affichée une seule fois, détenue par l'administrateur (le produit n'en garde que
   * l'empreinte salée), à usage unique avec rotation forcée, tracée au Journal, révocable. L'empreinte vit dans les réglages
   * du poste (`recovery_key`), **pas dans le coffre** : la panne qu'elle rattrape est un coffre perdu ou remplacé. Elle est
   * donc dans une sauvegarde ordinaire (poste restauré) et absente d'un poste qui rejoint (réglages du poste retirés).
   */

  private readRecoveryRow(): string | null {
    return this.s.db.get<{ value: string }>('SELECT value FROM access_station_settings WHERE key = ?', RECOVERY_KEY_ROW)?.value ?? null;
  }

  /** État de la clé, sans valeur ; une ligne illisible se montre « présente, non confirmée » (jamais « valable »). */
  private recoveryInfo(): RecoveryKeyInfo {
    const raw = this.readRecoveryRow();
    if (raw === null) return { present: false, confirmed: false, createdAt: null, createdBy: null };
    const rec = parseRecoveryRecord(raw);
    if (!rec) return { present: true, confirmed: false, createdAt: null, createdBy: null };
    return { present: true, confirmed: rec.confirmedAt !== null, createdAt: rec.createdAt, createdBy: rec.createdBy, ...(rec.afterUse ? { afterUse: rec.afterUse } : {}) };
  }

  private writeRecoveryRecord(rec: RecoveryKeyRecord): void {
    this.s.db.run(
      'INSERT INTO access_station_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
      RECOVERY_KEY_ROW,
      serializeRecoveryRecord(rec),
    );
  }

  /** Vrai si le compte détient « toutes les capacités » sur tout l'espace, sans règle (même définition qu'`assertManageable`). */
  private holdsAllCapabilities(account: AccessAccount): boolean {
    return heldPermissions(this.load(), account.id).some((h) => h.grant.kind === 'all' && h.scope.kind === 'workspace' && h.rule === null);
  }

  /** Appelant d'une génération, confirmation ou révocation : compte actif qui détient « toutes les capacités » (refus tracé). */
  private assertRecoveryManager(profile: Actor, rule: CapabilityRule): AccessAccount {
    const caller = this.callerAccount(profile.id);
    if (!(caller && caller.active && this.holdsAllCapabilities(caller))) {
      const message = 'La clé de récupération se gère avec un compte qui détient « toutes les capacités » sur tout l’espace (rôle Administrateur).';
      this.recordDenial(rule, WORKSPACE_TARGET, caller, message);
      throw new PosError('FORBIDDEN', message, { accountCode: 'recovery-forbidden' });
    }
    return caller;
  }

  private assertRecoveryAvailable(): void {
    if (!this.isTeam()) throw new PosError('VALIDATION', 'Cet espace n’est pas un espace d’équipe : il n’y a pas de compte à reprendre, donc pas de clé de récupération.');
    if (!this.vaultUsable()) {
      throw new PosError('UNSUPPORTED', 'Ce poste ne peut garder aucun code (pas de coffre utilisable) : il n’y a donc rien à récupérer ici. Une clé de récupération n’a de sens que sur un poste où les comptes ont un code.', {
        accountCode: 'no-vault',
      });
    }
  }

  private unreadableRecoveryError(): PosError {
    return new PosError('VALIDATION', 'La clé de récupération de ce poste est illisible : elle ne peut pas servir. Un autre administrateur peut vous inviter, ou vous pouvez rejoindre ou restaurer l’espace.', { accountCode: 'recovery-unreadable' });
  }

  private pendingKeyOf(key: string, owner: { accountId: string; createdBy: string; replacing: boolean; afterUse: { at: string; accountName: string } | null }): GeneratedRecoveryKey {
    const expiresAt = Date.parse(this.s.now()) + RECOVERY_PENDING_MS;
    this.pendingRecovery = { key, ...owner, expiresAt };
    return { recoveryKey: formatRecoveryKey(key), confirmGroups: [...RECOVERY_CONFIRM_GROUPS], expiresAt: new Date(expiresAt).toISOString(), replacing: owner.replacing };
  }

  /**
   * Première moitié (`access.generateRecoveryKey`) : la clé est tirée, gardée en mémoire seulement et rendue **une seule
   * fois** ; rien n'est écrit (ni base, ni coffre, ni Journal). Une génération neuve abandonne la précédente. Droit « toutes
   * les capacités » et preuve du code de l'appelant.
   */
  generateRecoveryKey(profile: Actor, p: { secret?: string | undefined }): GeneratedRecoveryKey {
    this.assertRecoveryAvailable();
    const rule = ACCESS_RULES.get('access.generateRecoveryKey')!;
    const caller = this.assertRecoveryManager(profile, rule);
    this.assertOwnProof(rule, caller, p.secret, {
      setup: 'Définissez d’abord le code de votre compte : il sert à prouver que c’est bien vous qui créez la clé de récupération.',
      required: 'Indiquez votre code pour créer la clé de récupération.',
      denial: 'Code refusé à la création de la clé de récupération.',
    });
    const raw = this.readRecoveryRow();
    const previous = raw === null ? null : parseRecoveryRecord(raw);
    return this.pendingKeyOf(generateRecoveryKey(), { accountId: caller.id, createdBy: caller.name, replacing: !!previous?.confirmedAt, afterUse: null });
  }

  /**
   * Seconde moitié (`access.confirmRecoveryKey`) : le 2ᵉ et le 4ᵉ groupe de la clé affichée. **Un seul appel** : la génération
   * en attente est consommée dès cet appel, juste ou faux (une saisie fausse n'active rien). Réussite : l'empreinte seule est
   * écrite (jamais dans le coffre) ; l'éventuelle clé précédente est remplacée à cet instant.
   */
  confirmRecoveryKey(profile: Actor, p: { confirmSecret: string }): AccessStatus {
    const pending = this.pendingRecovery;
    this.pendingRecovery = null;
    const caller = this.callerAccount(profile.id);
    const nowMs = Date.parse(this.s.now());
    if (!pending || nowMs >= pending.expiresAt || !caller || caller.id !== pending.accountId) {
      throw new PosError('VALIDATION', 'Aucune clé n’attend sa confirmation (elle n’est gardée que dix minutes, et seulement pour le compte qui l’a créée). Créez-en une autre : aucune clé n’a été activée.', { accountCode: 'recovery-nothing-pending' });
    }
    if (normalizeRecoveryKey(p.confirmSecret) !== confirmationOf(pending.key)) {
      throw new PosError('VALIDATION', 'Les groupes saisis ne correspondent pas à la clé affichée : aucune clé n’a été activée. Créez-en une autre et recopiez-la avec soin.', { accountCode: 'recovery-confirm-mismatch' });
    }
    const raw = this.readRecoveryRow();
    const previous = raw === null ? null : parseRecoveryRecord(raw);
    const replaced = !!previous?.confirmedAt;
    const at = this.s.now();
    const record = makePinVerifier(pending.key);
    this.write(() => {
      this.writeRecoveryRecord({ record, createdAt: at, createdBy: pending.createdBy, confirmedAt: at, afterUse: pending.afterUse });
      this.s.db.run('DELETE FROM access_station_settings WHERE key = ?', RECOVERY_FAILURES_ROW);
      this.s.record({
        projectId: null,
        entityKind: RECOVERY_EVENT_KIND,
        entityId: pending.accountId,
        action: replaced ? 'access.recovery_key_replaced' : 'access.recovery_key_created',
        changes: [{ field: 'Clé de récupération', before: replaced ? 'ancienne clé' : null, after: 'nouvelle clé' }],
        data: { summary: `${replaced ? 'Clé de récupération remplacée' : 'Clé de récupération créée'} pour ce poste par « ${pending.createdBy} » (affichée une seule fois ; l’empreinte seule est gardée)` },
      });
    });
    return this.status(profile);
  }

  /** Supprime la clé de récupération (`access.revokeRecoveryKey`) : mêmes conditions que la génération ; tracée. */
  revokeRecoveryKey(profile: Actor, p: { secret?: string | undefined }): AccessStatus {
    if (!this.isTeam()) throw new PosError('VALIDATION', 'Cet espace n’est pas un espace d’équipe : il n’y a pas de clé de récupération.');
    const rule = ACCESS_RULES.get('access.revokeRecoveryKey')!;
    const caller = this.assertRecoveryManager(profile, rule);
    if (this.readRecoveryRow() === null) throw new PosError('VALIDATION', 'Ce poste n’a pas de clé de récupération.', { accountCode: 'recovery-none' });
    this.assertOwnProof(rule, caller, p.secret, {
      setup: 'Définissez d’abord le code de votre compte : il sert à prouver que c’est bien vous qui révoquez la clé de récupération.',
      required: 'Indiquez votre code pour révoquer la clé de récupération.',
      denial: 'Code refusé à la révocation de la clé de récupération.',
    });
    this.pendingRecovery = null;
    this.write(() => {
      this.s.db.run('DELETE FROM access_station_settings WHERE key IN (?, ?)', RECOVERY_KEY_ROW, RECOVERY_FAILURES_ROW);
      this.s.record({
        projectId: null,
        entityKind: RECOVERY_EVENT_KIND,
        entityId: caller.id,
        action: 'access.recovery_key_revoked',
        changes: [{ field: 'Clé de récupération', before: 'valable', after: 'révoquée' }],
        data: { summary: `Clé de récupération de ce poste révoquée par « ${caller.name} »` },
      });
    });
    return this.status(profile);
  }

  /**
   * Reprend un compte administrateur avec la clé (`access.recoverAdministrator`, toujours permise : l'appelant n'a aucun
   * compte utilisable). Ordre : compte visé (actif, administrateur complet), nouveau code, clé présente et confirmée, **somme
   * de contrôle avant tout comptage**, temporisation persistante, vérification. Réussite : code posé au coffre d'abord, puis
   * **une seule transaction** (code marqué, compte choisi, clé consommée, nouvelle clé inscrite non confirmée, Journal sans
   * valeur). Rien n'attend entre la vérification et la transaction : deux appels simultanés sont sérialisés.
   */
  recoverAdministrator(profile: Actor, p: { accountId: string; recoverySecret: string; secret: string }): RecoveredAdministrator {
    if (!this.isTeam()) throw new PosError('VALIDATION', 'Cet espace n’est pas un espace d’équipe : il n’y a pas de compte à reprendre.');
    const rule = ACCESS_RULES.get('access.recoverAdministrator')!;
    const account = this.load().accounts.find((a) => a.id === p.accountId);
    if (!account) throw new PosError('NOT_FOUND', 'Compte introuvable.');
    if (!account.active) {
      throw new PosError('VALIDATION', `Le compte « ${account.name} » est désactivé : la clé ne le reprend pas. Un autre administrateur doit d’abord le réactiver.`, { accountCode: 'recovery-disabled' });
    }
    if (!this.holdsAllCapabilities(account)) {
      throw new PosError('VALIDATION', `Le compte « ${account.name} » n’est pas un compte administrateur : la clé de récupération ne sert qu’à reprendre un administrateur. Demandez une invitation à un administrateur.`, { accountCode: 'recovery-not-admin' });
    }
    if (p.secret.length < CLAIM_CODE_MIN) {
      throw new PosError('VALIDATION', `Choisissez un code d’au moins ${CLAIM_CODE_MIN} caractères.`, { accountCode: 'code-too-short' });
    }
    if (!this.vaultUsable()) {
      throw new PosError('UNSUPPORTED', 'Ce poste ne peut pas garder de code : choisissez un coffre dans Paramètres › Coffre, puis reprenez le compte.', { accountCode: 'no-vault' });
    }
    const raw = this.readRecoveryRow();
    if (raw === null) {
      throw new PosError('VALIDATION', 'Ce poste n’a pas de clé de récupération. Voies restantes : un autre administrateur vous invite, ou vous rejoignez ou restaurez l’espace.', { accountCode: 'recovery-none' });
    }
    const stored = parseRecoveryRecord(raw);
    if (!stored) throw this.unreadableRecoveryError();
    if (stored.confirmedAt === null) {
      throw new PosError('VALIDATION', 'La clé de récupération de ce poste n’a pas encore été confirmée : elle ne sert pas encore. Un autre administrateur peut en créer une, ou vous invite.', { accountCode: 'recovery-none' });
    }
    const normalized = normalizeRecoveryKey(p.recoverySecret);
    // Faute de frappe : reconnue avant tout essai, jamais comptée (une personne honnête ne se temporise pas pour une coquille).
    if (!hasValidChecksum(normalized)) {
      throw new PosError('VALIDATION', 'Cette clé n’est pas valable : une faute de frappe s’est glissée dans la saisie (25 signes, dont le dernier est un signe de contrôle). Vérifiez votre copie et recopiez-la ; cet essai n’est pas compté.', {
        accountCode: 'recovery-typo',
      });
    }
    const failures = parseRecoveryFailures(this.s.db.get<{ value: string }>('SELECT value FROM access_station_settings WHERE key = ?', RECOVERY_FAILURES_ROW)?.value ?? null);
    const nowMs = Date.parse(this.s.now());
    if (nowMs < failures.notBefore) {
      const wait = failures.notBefore - nowMs;
      const text = wait >= 90_000 ? `${Math.ceil(wait / 60_000)} minutes` : `${Math.ceil(wait / 1000)} s`;
      throw new PosError('VALIDATION', `Trop de tentatives : patientez encore ${text} avant de réessayer (le délai grandit à chaque échec, sans jamais bloquer définitivement).`, { accountCode: 'throttled', retryAfterMs: wait });
    }
    let ok: boolean;
    try {
      ok = verifyPin(normalized, stored.record);
    } catch (e) {
      if (e instanceof PosError) throw this.unreadableRecoveryError();
      throw e;
    }
    if (!ok) {
      const count = failures.count + 1;
      const delay = recoveryDelayMs(count);
      this.write(() => {
        this.s.db.run(
          'INSERT INTO access_station_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
          RECOVERY_FAILURES_ROW,
          JSON.stringify({ count, notBefore: nowMs + delay }),
        );
      });
      this.recordDenial(rule, WORKSPACE_TARGET, this.currentAccount(profile.id), `Clé de récupération refusée pour la reprise du compte « ${account.name} » (essai ${count}).`);
      throw new PosError('VALIDATION', 'Cette clé de récupération n’est pas la bonne. Patientez un instant avant de réessayer ; le délai grandit à chaque échec.', { accountCode: 'recovery-invalid', retryAfterMs: delay });
    }
    // Réussite. Tout est préparé avant d'écrire : la nouvelle clé et son empreinte, l'empreinte du nouveau code.
    const at = this.s.now();
    const newKey = generateRecoveryKey();
    const afterUse = { at, accountName: account.name };
    const next: RecoveryKeyRecord = { record: makePinVerifier(newKey), createdAt: at, createdBy: account.name, confirmedAt: null, afterUse };
    // Le code d'abord (coffre) : une trace « clé utilisée » sans code posé serait un mensonge ; la clé n'est consommée qu'à la transaction.
    this.secrets!.set(`${PIN_KEY_PREFIX}${account.id}`, makePinVerifier(p.secret));
    const before = this.currentAccount(profile.id);
    this.write(() => {
      this.rememberPin(account.id);
      this.writeRecoveryRecord(next);
      this.s.db.run('DELETE FROM access_station_settings WHERE key = ?', RECOVERY_FAILURES_ROW);
      this.s.db.run(
        'INSERT INTO access_local_choices (profile_id, account_id, chosen_at) VALUES (?, ?, ?) ON CONFLICT (profile_id) DO UPDATE SET account_id = excluded.account_id, chosen_at = excluded.chosen_at',
        profile.id,
        account.id,
        at,
      );
      this.s.actor = { id: account.id, name: account.name };
      this.s.record({
        projectId: null,
        entityKind: RECOVERY_EVENT_KIND,
        entityId: account.id,
        action: 'access.recovery_key_used',
        changes: [
          { field: 'Clé de récupération', before: 'valable', after: 'utilisée, remplacée par une nouvelle clé' },
          { field: 'Code du compte', before: 'ancien code', after: 'nouveau code choisi par le porteur' },
        ],
        data: { summary: `Clé de récupération utilisée pour reprendre le compte « ${account.name} » sur ce poste (profil du poste « ${profile.name} ») ; un nouveau code a été choisi et une nouvelle clé émise` },
      });
      this.s.record({
        projectId: null,
        entityKind: 'access_account',
        entityId: account.id,
        action: 'access.account_selected',
        changes: [{ field: 'currentAccount', before: before?.name ?? null, after: account.name }],
        data: { summary: `Compte « ${account.name} » choisi sur ce poste (profil du poste « ${profile.name} »)` },
      });
    });
    this.pinFailures.delete(account.id);
    const generated = this.pendingKeyOf(newKey, { accountId: account.id, createdBy: account.name, replacing: false, afterUse });
    this.syncActor(profile);
    return { ...this.status(profile), newRecoveryKey: generated };
  }

  /** Politique explicite du poste : `require_code = '1'`. Une ancienne ligne `'0'` est lue comme absente (O7, D-52). */
  private stationPolicy(): boolean {
    return this.s.db.get<{ value: string }>(`SELECT value FROM access_station_settings WHERE key = 'require_code'`)?.value === '1';
  }

  private readWaiver(): CodeWaiver | null {
    const raw = this.s.db.get<{ value: string }>('SELECT value FROM access_station_settings WHERE key = ?', CODE_WAIVER_KEY)?.value;
    if (raw === undefined) return null;
    try {
      const w = JSON.parse(raw) as Partial<CodeWaiver>;
      if (typeof w.accountId === 'string' && typeof w.at === 'string') {
        return { accountId: w.accountId, accountName: typeof w.accountName === 'string' ? w.accountName : '', at: w.at, reason: typeof w.reason === 'string' ? w.reason : '' };
      }
    } catch {
      /* ligne illisible : traitée comme absente, l'exigence s'applique (jamais une dérogation par défaut) */
    }
    return null;
  }

  /** Un coffre peut-il garder un code sur ce poste ? (Sans coffre, aucun code ne peut être posé : O4.) */
  private vaultUsable(): boolean {
    return !!this.secrets && this.secrets.available();
  }

  /**
   * Exigence de code effective (UC-36, D-50), **calculée** : équipe (`team = 1`) sauf dérogation du poste (`code_waiver`),
   * ou exigence posée explicitement (`require_code = '1'`). Aucune écriture : un espace d'équipe d'avant la règle se lit
   * autrement, sans migration. Hors équipe, il n'y a aucun compte à protéger.
   */
  private codeRequirement(): AccessStatus['codeRequirement'] {
    if (!this.isTeam()) return { effective: false, source: 'station' };
    const waiver = this.readWaiver();
    if (waiver) return { effective: false, source: 'waived', waivedBy: waiver.accountName, waivedAt: waiver.at, reason: waiver.reason };
    if (this.stationPolicy()) return { effective: true, source: 'station' };
    // Option « off » : harnais d'essai seulement (jamais fournie par le processus principal).
    if (this.codeRequirementMode === 'off') return { effective: false, source: 'station' };
    return { effective: true, source: 'team-default' };
  }

  /** Vrai si l'exigence s'applique et que le compte courant n'a pas encore de code (état indéterminé : faux). */
  private needsOwnCode(current: AccessAccount | null): boolean {
    if (!current || !current.active || !this.codeRequirement().effective) return false;
    try {
      return this.readPinVerifier(current.id) === null && !this.pinRequired(current.id);
    } catch {
      return false;
    }
  }

  /**
   * Règle l'exigence de code du poste (`access.setStationPolicy`) : donnée propre au poste, tracée, jamais répliquée.
   * Renforcer (`requireCode: true`) est libre pour tout compte et lève la dérogation. Retirer (`false`) est une
   * dérogation en connaissance de cause : avertissement acquitté, raison, compte qui peut modifier les comptes et preuve
   * de son propre code (sauf poste sans aucun code défini). Aucun secret n'entre jamais dans le journal.
   */
  setStationPolicy(profile: Actor, p: { requireCode: boolean; acknowledged?: boolean | undefined; reason?: string | undefined; secret?: string | undefined }): AccessStatus {
    if (!this.isTeam()) throw new PosError('VALIDATION', 'Cet espace n’est pas un espace d’équipe : il n’y a pas de compte à choisir.');
    const waiver = this.readWaiver();
    const caller = this.currentAccount(profile.id);
    const who = caller?.name ?? profile.name;
    if (p.requireCode) {
      const before = this.stationPolicy();
      const changes: { field: string; before: unknown; after: unknown }[] = [];
      if (waiver) changes.push({ field: 'codeRequirement', before: 'retiré', after: 'exigé' });
      if (!before) changes.push({ field: 'requireCode', before, after: true });
      if (changes.length === 0) changes.push({ field: 'requireCode', before, after: true });
      this.write(() => {
        this.s.db.run(`INSERT INTO access_station_settings (key, value) VALUES ('require_code', '1') ON CONFLICT (key) DO UPDATE SET value = '1'`);
        this.s.db.run('DELETE FROM access_station_settings WHERE key = ?', CODE_WAIVER_KEY);
        this.s.record({
          projectId: null,
          entityKind: 'workspace',
          entityId: this.s.info.id,
          action: 'access.station_policy_set',
          changes,
          data: {
            summary: waiver
              ? `Exigence de code remise sur ce poste par « ${who} » (les codes définis restent exigés)`
              : 'Exigence d’un code local à la sélection d’un compte activée sur ce poste (réglage propre au poste ; les codes définis restent exigés)',
          },
        });
      });
      return this.status(profile);
    }
    this.assertWaiverAllowed(profile, caller, p);
    if (waiver) return this.status(profile);
    const reason = (p.reason ?? '').trim();
    this.writeWaiver(caller, who, reason, false);
    return this.status(profile);
  }

  /** Contrôles du retrait : avertissement, raison, capacité de gestion et preuve du code propre (refus tracés). */
  private assertWaiverAllowed(profile: Actor, caller: AccessAccount | null, p: { acknowledged?: boolean | undefined; reason?: string | undefined; secret?: string | undefined }): void {
    const rule = ACCESS_RULES.get('access.setStationPolicy')!;
    if (!(caller && caller.active && this.callerCanManageAccounts(profile.id))) {
      const message = 'Retirer l’exigence de code demande la capacité « Modifier ou désactiver un compte ».';
      this.recordDenial(rule, WORKSPACE_TARGET, caller, message);
      throw new PosError('FORBIDDEN', message, { accountCode: 'waiver-forbidden' });
    }
    if (p.acknowledged !== true) {
      throw new PosError('VALIDATION', 'Retirer l’exigence de code demande de reconnaître l’avertissement : toute personne qui utilise ce poste pourra ouvrir un compte sans code.', { accountCode: 'acknowledgement-required' });
    }
    const reason = (p.reason ?? '').trim();
    if (reason.length === 0) throw new PosError('VALIDATION', 'Indiquez la raison du retrait de l’exigence de code (elle sera inscrite au Journal).', { accountCode: 'reason-required' });
    if (reason.length > WAIVER_REASON_MAX) throw new PosError('VALIDATION', `La raison du retrait est trop longue (${WAIVER_REASON_MAX} caractères au plus).`, { accountCode: 'reason-required' });
    this.assertOwnProof(rule, caller, p.secret, {
      setup: 'Définissez d’abord le code de votre compte : il sert à prouver que c’est bien vous qui retirez l’exigence.',
      required: 'Indiquez votre code pour retirer l’exigence de code.',
      denial: 'Code refusé au retrait de l’exigence de code du poste.',
    });
  }

  /**
   * Preuve du code **propre** de l'appelant (retrait de l'exigence, émission d'une invitation). Poste sans aucun code défini :
   * même avertissement, sans preuve (jamais bloquer un poste dépourvu de coffre). Échec : temporisation et refus tracé.
   */
  private assertOwnProof(rule: CapabilityRule, caller: AccessAccount, secret: string | undefined, text: { setup: string; required: string; denial: string }): void {
    const defined = this.pinAccountIds();
    if (defined !== null && defined.size === 0) return;
    const verifier = this.readPinVerifier(caller.id);
    if (verifier === null) throw new PosError('VALIDATION', text.setup, { accountCode: 'setup-required' });
    if (secret === undefined) throw new PosError('VALIDATION', text.required, { accountCode: 'required' });
    this.pinGate(caller.id);
    if (!verifyPin(secret, verifier)) {
      const retryAfterMs = this.pinFail(caller.id);
      this.recordDenial(rule, WORKSPACE_TARGET, caller, text.denial);
      throw new PosError('VALIDATION', 'Code incorrect.', { accountCode: 'invalid', retryAfterMs });
    }
    this.pinFailures.delete(caller.id);
  }

  /** Inscrit la dérogation (`code_waiver`) et la trace au Journal : qui, quand, raison — jamais un secret. */
  private writeWaiver(caller: AccessAccount | null, who: string, reason: string, automatic: boolean): void {
    const at = this.s.now();
    this.write(() => {
      this.s.db.run(
        `INSERT INTO access_station_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
        CODE_WAIVER_KEY,
        JSON.stringify({ accountId: caller?.id ?? '', accountName: who, at, reason } satisfies CodeWaiver),
      );
      this.s.db.run(`DELETE FROM access_station_settings WHERE key = 'require_code'`);
      this.s.record({
        projectId: null,
        entityKind: 'workspace',
        entityId: this.s.info.id,
        action: 'access.station_policy_set',
        changes: [{ field: 'codeRequirement', before: 'exigé', after: 'retiré' }],
        data: { summary: `Exigence de code retirée sur ce poste par « ${who} » : « ${reason} »`, reason, acknowledged: true, ...(automatic ? { automatic: true } : {}) },
      });
    });
  }

  /* ------------------------------------------------------------ Comptes */

  accounts(): AccessAccount[] {
    return this.load().accounts;
  }

  createAccount(name: string, note?: string): AccessAccount {
    // Entités des tables répliquées : identifiant par `newEntityId()` (imposé au rejeu, P3-1).
    const id = this.s.newEntityId();
    this.write(() => {
      if (this.load().accounts.some((a) => same(a.name, name))) throw new PosError('CONFLICT', `Un compte porte déjà le nom « ${name} ».`);
      const now = this.s.now();
      this.s.db.run(
        'INSERT INTO access_accounts (id, name, active, note, created_at, created_by, updated_at, updated_by) VALUES (?, ?, 1, ?, ?, ?, ?, ?)',
        id,
        name,
        note ?? '',
        now,
        this.s.actor.name,
        now,
        this.s.actor.name,
      );
      this.s.record({ projectId: null, entityKind: 'access_account', entityId: id, action: 'access.account_created', changes: [{ field: 'name', before: null, after: name }], data: { summary: `Compte « ${name} » créé` } });
      this.invalidate();
    });
    return this.accounts().find((a) => a.id === id)!;
  }

  updateAccount(p: { id: string; rev: number; name?: string | undefined; note?: string | undefined; active?: boolean | undefined; managerId?: string | null | undefined }): AccessAccount {
    this.write(() => {
      const current = this.load().accounts.find((a) => a.id === p.id);
      if (!current) throw new PosError('NOT_FOUND', 'Compte introuvable.');
      if (current.rev !== p.rev) throw new PosError('CONFLICT', 'Ce compte a été modifié entre-temps. Rechargez puis recommencez.');
      if (p.name !== undefined && this.load().accounts.some((a) => a.id !== p.id && same(a.name, p.name!))) {
        throw new PosError('CONFLICT', `Un compte porte déjà le nom « ${p.name} ».`);
      }
      const next = { name: p.name ?? current.name, note: p.note ?? current.note, active: p.active ?? current.active, managerId: p.managerId === undefined ? current.managerId ?? null : p.managerId };
      const managerName = (id: string | null) => (id ? this.load().accounts.find((a) => a.id === id)?.name ?? id : null);
      const changes = [
        ...(next.name !== current.name ? [{ field: 'name', before: current.name, after: next.name }] : []),
        ...(next.note !== current.note ? [{ field: 'note', before: current.note, after: next.note }] : []),
        ...(next.active !== current.active ? [{ field: 'active', before: current.active, after: next.active }] : []),
        ...((current.managerId ?? null) !== next.managerId ? [{ field: 'managerId', before: managerName(current.managerId ?? null), after: managerName(next.managerId) }] : []),
      ];
      if (changes.length === 0) return;
      if ((current.managerId ?? null) !== next.managerId) this.assertManagerChange(current, next.managerId);
      if (next.name !== current.name) {
        // Le nom du compte donne son sens à « @moi » (revues R1-K-2, R2-K-4, décision (a)) : renommer un compte qui détient
        // une règle « @moi », ou lui donner un nom déjà présent comme valeur d'un objet, exige « toutes les capacités ».
        const hasMe = heldPermissions(this.load(), p.id).some((h) => h.rule !== null && JSON.stringify(h.rule).includes(`"${ME}"`));
        const usedName = this.nameUsedInItems(next.name);
        if (hasMe || usedName) {
          this.assertDelegation(
            'access.updateAccount',
            [{ grant: { kind: 'all' }, scope: { kind: 'workspace' }, rule: null }],
            hasMe ? 'renommer un compte qui détient une règle « @moi » (son nom désigne ses objets)' : `donner à ce compte le nom « ${next.name} », déjà utilisé comme valeur d’un objet (règles « @moi »)`,
            null,
          );
        }
      }
      if (next.active !== current.active) {
        // Désactiver retire toutes les permissions du compte, le réactiver les rend : seulement si on les détient soi-même.
        this.assertDelegation('access.updateAccount', heldPermissions(this.load(), p.id), next.active ? 'réactiver ce compte (ses permissions lui seraient rendues)' : 'désactiver ce compte (ses permissions lui seraient retirées)', null);
      }
      this.s.db.run(
        'UPDATE access_accounts SET name = ?, note = ?, active = ?, manager_id = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?',
        next.name,
        next.note,
        next.active ? 1 : 0,
        next.managerId,
        this.s.now(),
        this.s.actor.name,
        p.id,
      );
      this.invalidate();
      if (!next.active) this.assertManageable();
      const what = next.active !== current.active ? (next.active ? 'réactivé' : 'désactivé') : (current.managerId ?? null) !== next.managerId && next.name === current.name && next.note === current.note ? 'rattaché à un autre responsable' : 'modifié';
      this.s.record({
        projectId: null,
        entityKind: 'access_account',
        entityId: p.id,
        action: 'access.account_updated',
        changes,
        data: {
          summary: `Compte « ${next.name} » ${what}${next.name !== current.name ? ` (ancien nom « ${current.name} »)` : ''}${(current.managerId ?? null) !== next.managerId ? ` — responsable (N+1) : ${managerName(next.managerId) ?? 'aucun'}` : ''}`,
        },
      });
    });
    return this.accounts().find((a) => a.id === p.id)!;
  }

  /**
   * Responsable (N+1) d'un compte (P1b) : le compte existe et est actif, aucun cycle (jamais son propre supérieur,
   * directement ou par la chaîne), et pas d'élévation de privilèges — le responsable lira les projets de toute l'équipe,
   * donc l'appelant doit lui-même lire tout l'espace (administrateur). Le N+1 ne donne que la lecture ; les écritures
   * restent données projet par projet par le propriétaire.
   */
  private assertManagerChange(account: AccessAccount, managerId: string | null): void {
    if (managerId === null) {
      this.assertManagerGrant();
      return;
    }
    const manager = this.load().accounts.find((a) => a.id === managerId);
    if (!manager) throw new PosError('NOT_FOUND', 'Responsable introuvable.');
    if (managerId === account.id) throw new PosError('VALIDATION', `« ${account.name} » ne peut pas être son propre responsable.`);
    if (!manager.active) throw new PosError('VALIDATION', `Le compte « ${manager.name} » est désactivé : il ne peut pas être responsable (N+1).`);
    if (wouldCreateCycle(this.load().accounts, account.id, managerId)) {
      throw new PosError('VALIDATION', `Changement refusé : « ${manager.name} » est déjà placé sous « ${account.name} » dans la hiérarchie ; « ${account.name} » deviendrait son propre supérieur.`);
    }
    this.assertManagerGrant();
  }

  private assertManagerGrant(): void {
    this.assertDelegation('access.updateAccount', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' }, rule: null }], 'changer le responsable (N+1) d’un compte (il lirait les projets de son équipe)', null);
  }

  /* ------------------------------------------------------------ Rôles */

  roles(): AccessRole[] {
    return this.load().roles;
  }

  private freeRoleName(base: string): string {
    const names = this.load().roles.map((r) => r.name);
    if (!names.some((n) => same(n, base))) return base;
    for (let i = 2; ; i++) if (!names.some((n) => same(n, `${base} (${i})`))) return `${base} (${i})`;
  }

  /** Contrôle des permissions d'un rôle : capacités, groupes, projets et objets existants. */
  validatePermissions(perms: AccessPermission[]): Issue[] {
    const issues: Issue[] = [];
    const groups = new Set(ACCESS_GROUPS.map((g) => g.key));
    perms.forEach((p, i) => {
      const path = `permissions[${i}]`;
      if (p.grant.kind === 'capability' && !ACCESS_RULES.has(p.grant.method)) issues.push({ path, message: `Capacité inconnue : « ${p.grant.method} ».` });
      if (p.grant.kind === 'group' && !groups.has(p.grant.group)) issues.push({ path, message: `Groupe de capacités inconnu : « ${p.grant.group} ».` });
      const projectId = p.scope.kind === 'project' ? p.scope.projectId : p.scope.kind === 'type' ? p.scope.projectId : undefined;
      if (projectId && !this.lookup.isProject(projectId) && !this.receivedReplayCovers({ projectId })) issues.push({ path, message: `Projet introuvable : ${projectId}.` });
      if (
        p.scope.kind === 'object' &&
        !this.lookup.item(p.scope.objectId) &&
        !this.lookup.isProject(p.scope.objectId) &&
        !this.lookup.projectOfEntity(p.scope.objectId) &&
        !this.receivedReplayCovers(WORKSPACE_TARGET)
      ) {
        issues.push({ path, message: `Objet introuvable : ${p.scope.objectId}.` });
      }
    });
    return issues;
  }

  /**
   * Écrit un rôle. `profile` (S3a-2a) : un **profil** — réglage enregistré dans la colonne `profile`, permissions **vides**
   * (obligation 1 de S3a : ses droits sont calculés, jamais écrits) ; la trace au Journal le dit en mots.
   */
  private insertRole(p: { name: string; description: string; permissions: AccessPermission[]; fromPreset: string | null; profile?: AccessProfile | undefined; copiedFrom?: string | undefined }): AccessRole {
    const id = this.s.newEntityId();
    const now = this.s.now();
    const profile = p.profile === undefined ? undefined : canonicalProfile(p.profile);
    // Rôle d'avant : l'écriture d'avant, à l'identique (la colonne `profile` reste vide). Profil : permissions vides, réglage écrit.
    const columns = 'id, name, description, permissions, from_preset, created_at, created_by, updated_at, updated_by';
    const values = [id, p.name, p.description, JSON.stringify(profile === undefined ? p.permissions : []), p.fromPreset, now, this.s.actor.name, now, this.s.actor.name];
    if (profile === undefined) this.s.db.run(`INSERT INTO access_roles (${columns}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, ...values);
    else this.s.db.run(`INSERT INTO access_roles (${columns}, profile) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, ...values, JSON.stringify(profile));
    this.s.record({
      projectId: null,
      entityKind: 'access_role',
      entityId: id,
      action: 'access.role_created',
      changes: [{ field: 'name', before: null, after: p.name }, profile === undefined ? { field: 'permissions', before: null, after: this.permissionTexts(p.permissions) } : { field: 'profile', before: null, after: profileWords(profile) }],
      data: {
        summary:
          profile === undefined
            ? `Rôle « ${p.name} » créé${p.fromPreset ? ` (copie du préréglage « ${findPreset(p.fromPreset)?.name ?? p.fromPreset} »)` : ''} : ${plural(p.permissions.length, 'permission', 'permissions')}`
            : `Profil « ${p.name} » créé${p.copiedFrom ? ` (copie du profil « ${p.copiedFrom} »)` : ''} : ${profileWords(profile)}`,
      },
    });
    this.invalidate();
    return this.roles().find((r) => r.id === id)!;
  }

  /**
   * Pas d'élévation pour un profil (décision de la coordination pour S3a, réversible) : créer, changer ou donner un profil
   * demande de détenir soi-même, sur la portée (tout l'espace pour créer et changer ; le projet pour donner), **les lectures**
   * et, dès qu'une case n'est pas en Lecture, **les écritures** — borne : tout profil ⊆ « Partage : Modification » d'avant.
   * Même refus, même trace que `assertDelegation`.
   */
  private profileDelegation(profiles: readonly (AccessProfile | null)[], projectId: string | null): GrantedPermission[] {
    const scope = projectId === null ? ({ kind: 'workspace' } as const) : ({ kind: 'project', projectId } as const);
    // Un profil illisible : ce poste ne sait pas ce qu'il donnera une fois compris — les écritures sont exigées (au plus prudent).
    const writes = profiles.some((profile) => profile === null || Object.keys(profile.cells).length > 0);
    return [
      { grant: { kind: 'nature', nature: 'read' }, scope, rule: null },
      ...(writes ? [{ grant: { kind: 'nature', nature: 'write' } as const, scope, rule: null }] : []),
    ];
  }

  private permissionTexts(perms: AccessPermission[]): string[] {
    return perms.map((p) => permissionText(p, this.labelOf, this.projectName));
  }

  createRole(p: {
    name: string;
    description?: string | undefined;
    permissions?: AccessPermission[] | undefined;
    fromPreset?: string | undefined;
    fromRole?: string | undefined;
    profile?: AccessProfile | undefined;
  }): AccessRole {
    let role!: AccessRole;
    this.write(() => {
      if (this.load().roles.some((r) => same(r.name, p.name))) throw new PosError('CONFLICT', `Un rôle porte déjà le nom « ${p.name} ».`);
      // Profil (S3a-2a) : son réglage seul — refus croisé du contrat, redit ici pour un appel qui ne passe pas par le schéma.
      if (p.profile !== undefined) {
        if (p.permissions !== undefined || p.fromPreset !== undefined || p.fromRole !== undefined) throw new PosError('VALIDATION', 'Un profil se crée avec son réglage seul, sans permissions ni copie.');
        role = this.createProfile(p.name, p.description ?? '', p.profile);
        return;
      }
      let permissions = p.permissions ?? [];
      let description = p.description ?? '';
      let fromPreset: string | null = null;
      if (p.fromPreset) {
        const preset = findPreset(p.fromPreset);
        if (!preset) throw new PosError('NOT_FOUND', `Préréglage introuvable : « ${p.fromPreset} ».`);
        permissions = p.permissions ?? preset.permissions.map((x) => structuredClone(x));
        description = p.description ?? preset.description;
        fromPreset = preset.key;
      } else if (p.fromRole) {
        const source = this.load().roles.find((r) => r.id === p.fromRole);
        if (!source) throw new PosError('NOT_FOUND', 'Rôle à copier introuvable.');
        // Copier un profil (S3a-2a) copie son **réglage** — jamais des permissions, vides sur sa ligne. Un profil de base
        // (rôle système) donne un profil ordinaire ; un profil illisible ne se copie pas (ce poste ne sait pas ce qu'il vaut).
        const copied = profileOfRole(source);
        if (copied !== undefined) {
          if (p.permissions !== undefined) throw new PosError('VALIDATION', 'Un profil se copie avec son réglage seul, sans permissions ni préréglage.');
          if (copied === null) throw new PosError('VALIDATION', 'Ce profil est illisible sur ce poste : il ne se copie pas.');
          role = this.createProfile(p.name, p.description ?? source.description, copied, source.name);
          return;
        }
        permissions = p.permissions ?? structuredClone(source.permissions);
        description = p.description ?? source.description;
      }
      const issues = this.validatePermissions(permissions);
      if (issues.length) throw new PosError('VALIDATION', 'Permissions invalides.', issues);
      this.assertDelegation('access.createRole', AccessService.granted(permissions), 'créer un rôle qui accorde une permission qu’il ne détient pas', null);
      role = this.insertRole({ name: p.name, description, permissions, fromPreset });
    });
    return role;
  }

  /** Crée un profil (dans la transaction de l'appelant) : réglage relu par le schéma du contrat, « pas d'élévation », écriture. */
  private createProfile(name: string, description: string, setting: AccessProfile, copiedFrom?: string): AccessRole {
    const parsed = accessProfileSchema.safeParse(setting);
    if (!parsed.success) throw new PosError('VALIDATION', 'Réglage du profil invalide.');
    this.assertDelegation('access.createRole', this.profileDelegation([parsed.data], null), 'créer un profil qui donne un droit qu’il ne détient pas sur tout l’espace', null);
    return this.insertRole({ name, description, permissions: [], fromPreset: null, profile: parsed.data, copiedFrom });
  }

  updateRole(p: { id: string; rev: number; name?: string | undefined; description?: string | undefined; permissions?: AccessPermission[] | undefined; profile?: AccessProfile | undefined }): AccessRole {
    this.write(() => {
      const current = this.load().roles.find((r) => r.id === p.id);
      if (!current) throw new PosError('NOT_FOUND', 'Rôle introuvable.');
      if (isLockedSystemRole(current.id)) throw systemRoleLocked();
      // Refus croisés du contrat (S3a-2a) : un réglage ne se pose pas sur un rôle d'avant ; un profil ne reçoit jamais de permissions.
      if (p.profile !== undefined && p.permissions !== undefined) throw new PosError('VALIDATION', 'Un profil porte un réglage, jamais des permissions.');
      if (p.profile !== undefined && current.profile === undefined) throw new PosError('VALIDATION', 'Ce rôle n’est pas un profil : il porte des permissions, pas un réglage par rubrique.');
      if (p.permissions !== undefined && current.profile !== undefined) throw new PosError('VALIDATION', 'Ce rôle est un profil : il porte un réglage par rubrique, jamais des permissions.');
      if (current.rev !== p.rev) throw new PosError('CONFLICT', 'Ce rôle a été modifié entre-temps. Rechargez puis recommencez.');
      if (p.name !== undefined && this.load().roles.some((r) => r.id !== p.id && same(r.name, p.name!))) throw new PosError('CONFLICT', `Un rôle porte déjà le nom « ${p.name} ».`);
      if (current.profile !== undefined) {
        this.updateProfile(current as AccessRole & { profile: AccessProfile | null }, p);
        return;
      }
      if (p.permissions) {
        const issues = this.validatePermissions(p.permissions);
        if (issues.length) throw new PosError('VALIDATION', 'Permissions invalides.', issues);
      }
      const next = { name: p.name ?? current.name, description: p.description ?? current.description, permissions: p.permissions ?? current.permissions };
      const beforeTexts = this.permissionTexts(current.permissions);
      const afterTexts = this.permissionTexts(next.permissions);
      const permsChanged = JSON.stringify(current.permissions) !== JSON.stringify(next.permissions);
      const changes = [
        ...(next.name !== current.name ? [{ field: 'name', before: current.name, after: next.name }] : []),
        ...(next.description !== current.description ? [{ field: 'description', before: current.description, after: next.description }] : []),
        ...(permsChanged ? [{ field: 'permissions', before: beforeTexts, after: afterTexts }] : []),
      ];
      if (changes.length === 0) return;
      if (permsChanged) {
        const key = (x: AccessPermission) => JSON.stringify(x);
        const before = new Set(current.permissions.map(key));
        const after = new Set(next.permissions.map(key));
        const touched = [...next.permissions.filter((x) => !before.has(key(x))), ...current.permissions.filter((x) => !after.has(key(x)))];
        this.assertDelegation('access.updateRole', AccessService.granted(touched), 'ajouter ou retirer dans ce rôle une permission qu’il ne détient pas', null);
      }
      this.s.db.run(
        'UPDATE access_roles SET name = ?, description = ?, permissions = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?',
        next.name,
        next.description,
        JSON.stringify(next.permissions),
        this.s.now(),
        this.s.actor.name,
        p.id,
      );
      this.invalidate();
      if (permsChanged) this.assertManageable();
      const added = afterTexts.filter((t) => !beforeTexts.includes(t));
      const removed = beforeTexts.filter((t) => !afterTexts.includes(t));
      this.s.record({
        projectId: null,
        entityKind: 'access_role',
        entityId: p.id,
        action: 'access.role_updated',
        changes,
        data: {
          summary: `Rôle « ${next.name} » modifié${added.length ? ` ; ajout : ${added.join(' ; ')}` : ''}${removed.length ? ` ; retrait : ${removed.join(' ; ')}` : ''}`,
        },
      });
    });
    return this.roles().find((r) => r.id === p.id)!;
  }

  /** Change un profil (dans la transaction de `updateRole`, contrôles communs faits) : nom, description, réglage. */
  private updateProfile(current: AccessRole & { profile: AccessProfile | null }, p: { id: string; name?: string | undefined; description?: string | undefined; profile?: AccessProfile | undefined }): void {
    let setting = current.profile;
    if (p.profile !== undefined) {
      // Profil illisible (écrit par une version plus récente) : ce poste ne le remplace pas par un réglage qu'il comprend.
      if (current.profile === null) throw new PosError('VALIDATION', 'Ce profil est illisible sur ce poste : son réglage ne se change pas ici.');
      const parsed = accessProfileSchema.safeParse(p.profile);
      if (!parsed.success) throw new PosError('VALIDATION', 'Réglage du profil invalide.');
      setting = canonicalProfile(parsed.data);
    }
    const next = { name: p.name ?? current.name, description: p.description ?? current.description };
    const settingChanged = setting !== null && current.profile !== null && JSON.stringify(canonicalProfile(current.profile)) !== JSON.stringify(setting);
    const changes = [
      ...(next.name !== current.name ? [{ field: 'name', before: current.name, after: next.name }] : []),
      ...(next.description !== current.description ? [{ field: 'description', before: current.description, after: next.description }] : []),
      ...(settingChanged ? [{ field: 'profile', before: profileWords(current.profile), after: profileWords(setting) }] : []),
    ];
    if (changes.length === 0) return;
    // Pas d'élévation : le réglage d'avant et celui d'après (changer un profil change les droits de tous ceux qui l'ont).
    if (settingChanged) this.assertDelegation('access.updateRole', this.profileDelegation([current.profile, setting], null), 'changer un profil qui donne ou donnait un droit qu’il ne détient pas sur tout l’espace', null);
    if (settingChanged) {
      this.s.db.run('UPDATE access_roles SET name = ?, description = ?, profile = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', next.name, next.description, JSON.stringify(setting), this.s.now(), this.s.actor.name, p.id);
    } else {
      // Nom ou description seuls : la colonne `profile` n'est pas réécrite (un profil illisible garde ses octets).
      this.s.db.run('UPDATE access_roles SET name = ?, description = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', next.name, next.description, this.s.now(), this.s.actor.name, p.id);
    }
    this.invalidate();
    this.s.record({
      projectId: null,
      entityKind: 'access_role',
      entityId: p.id,
      action: 'access.role_updated',
      changes,
      data: { summary: `Profil « ${next.name} » modifié${settingChanged ? ` ; avant : ${profileWords(current.profile)} ; après : ${profileWords(setting)}` : ''}` },
    });
  }

  deleteRole(id: string, rev: number): null {
    this.write(() => {
      const current = this.load().roles.find((r) => r.id === id);
      if (!current) throw new PosError('NOT_FOUND', 'Rôle introuvable.');
      if (isLockedSystemRole(current.id)) throw systemRoleLocked();
      if (current.rev !== rev) throw new PosError('CONFLICT', 'Ce rôle a été modifié entre-temps. Rechargez puis recommencez.');
      const used = this.load().assignments.filter((a) => a.roleId === id).length;
      if (used > 0) {
        throw new PosError(
          'CONFLICT',
          isOrdinaryProfile(current)
            ? `Le profil « ${current.name} » est donné ${used} fois : retirez-le d’abord aux comptes qui l’ont, ou donnez-leur un autre profil.`
            : `Le rôle « ${current.name} » est attribué ${used} fois : retirez d’abord ses attributions.`,
        );
      }
      this.s.db.run('DELETE FROM access_roles WHERE id = ?', id);
      const asProfile = isOrdinaryProfile(current) ? profileWords(current.profile) : null;
      this.s.record({
        projectId: null,
        entityKind: 'access_role',
        entityId: id,
        action: 'access.role_deleted',
        changes: [{ field: 'name', before: current.name, after: null }, asProfile === null ? { field: 'permissions', before: this.permissionTexts(current.permissions), after: null } : { field: 'profile', before: asProfile, after: null }],
        data: { summary: asProfile === null ? `Rôle « ${current.name} » supprimé` : `Profil « ${current.name} » supprimé ; il donnait : ${asProfile}` },
      });
      this.invalidate();
    });
    return null;
  }

  /* ------------------------------------------------------------ Attributions */

  assignments(): AccessAssignment[] {
    return this.load().assignments;
  }

  private insertAssignment(account: AccessAccount, role: AccessRole, scope: AssignmentScope, inProjectJournal = true): AccessAssignment {
    const id = this.s.newEntityId();
    this.s.db.run(
      'INSERT INTO access_assignments (id, account_id, role_id, scope_kind, project_id, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
      id,
      account.id,
      role.id,
      scope.kind,
      scope.kind === 'project' ? scope.projectId : '',
      this.s.now(),
      this.s.actor.name,
    );
    const where = scopeText(scope, this.projectName);
    this.s.record({
      projectId: scope.kind === 'project' && inProjectJournal ? scope.projectId : null,
      entityKind: 'access_assignment',
      entityId: id,
      action: 'access.assigned',
      changes: [{ field: 'assignment', before: null, after: `${account.name} — ${role.name} — ${where}` }],
      data: { summary: assignmentSummary(true, role, account.name, where), accountId: account.id, roleId: role.id },
    });
    this.invalidate();
    return this.assignments().find((a) => a.id === id)!;
  }

  assign(accountId: string, roleId: string, scope: AssignmentScope): AccessAssignment {
    let out!: AccessAssignment;
    this.write(() => {
      const state = this.load();
      const account = state.accounts.find((a) => a.id === accountId);
      if (!account) throw new PosError('NOT_FOUND', 'Compte introuvable.');
      const role = state.roles.find((r) => r.id === roleId);
      if (!role) throw new PosError('NOT_FOUND', 'Rôle introuvable.');
      if (role.id === SHARING_ROLE_IDS.owner) {
        throw new PosError('FORBIDDEN', 'Le rôle « Propriétaire » ne s’attribue pas ici : il est donné à la création du projet, puis changé par « Changer le propriétaire » dans l’onglet Partage du projet.');
      }
      // Existence du projet cible : pas re-vérifiée pour un rejeu reçu couvrant la cible (lot L3.3, « le point
      // fait foi » — un poste qui ne détient pas le projet applique quand même l'attribution décidée au point).
      if (scope.kind === 'project' && !this.lookup.isProject(scope.projectId) && !this.receivedReplayCovers({ projectId: scope.projectId })) throw new PosError('NOT_FOUND', 'Projet introuvable.');
      const dup = state.assignments.some(
        (a) => a.accountId === accountId && a.roleId === roleId && a.scope.kind === scope.kind && (scope.kind === 'workspace' || (a.scope.kind === 'project' && a.scope.projectId === scope.projectId)),
      );
      if (dup) throw new PosError('CONFLICT', `« ${account.name} » a déjà le rôle « ${role.name} » sur ${scopeText(scope, this.projectName)}.`);
      // Profil enregistré mais illisible : il n'accorde rien aujourd'hui, mais ce poste ne sait pas ce qu'il accordera une fois
      // compris ; l'attribuer demande donc « toutes les capacités » (au plus prudent).
      const wanted = role.profile === null ? [{ grant: { kind: 'all' } as const, scope: { kind: 'workspace' } as const, rule: null }] : this.delegatedBy(role, scope, account.id);
      this.assertDelegation('access.assign', wanted, `attribuer le rôle « ${role.name} » sur ${scopeText(scope, this.projectName)}`, scope.kind === 'project' ? scope.projectId : null);
      out = this.insertAssignment(account, role, scope);
    });
    return out;
  }

  unassign(id: string): null {
    this.write(() => {
      const state = this.load();
      const asg = state.assignments.find((a) => a.id === id);
      if (!asg) throw new PosError('NOT_FOUND', 'Attribution introuvable.');
      const account = state.accounts.find((a) => a.id === asg.accountId);
      const role = state.roles.find((r) => r.id === asg.roleId);
      // Profil illisible : ce poste ne sait pas ce que ce rôle donne ; le retirer demande « toutes les capacités », comme
      // l'attribuer (S3a-1b, relance 1, R4).
      const wanted = !role ? [] : role.profile === null ? [{ grant: { kind: 'all' } as const, scope: { kind: 'workspace' } as const, rule: null }] : this.delegatedBy(role, asg.scope, asg.accountId);
      this.assertDelegation('access.unassign', wanted, `retirer le rôle « ${role?.name ?? '?'} » sur ${scopeText(asg.scope, this.projectName)}`, asg.scope.kind === 'project' ? asg.scope.projectId : null);
      this.s.db.run('DELETE FROM access_assignments WHERE id = ?', id);
      this.invalidate();
      this.assertManageable();
      if (asg.roleId === SHARING_ROLE_IDS.owner && asg.scope.kind === 'project') this.assertOwnerRemains(asg.scope.projectId);
      const where = scopeText(asg.scope, this.projectName);
      this.s.record({
        projectId: asg.scope.kind === 'project' ? asg.scope.projectId : null,
        entityKind: 'access_assignment',
        entityId: id,
        action: 'access.unassigned',
        changes: [{ field: 'assignment', before: `${account?.name} — ${role?.name} — ${where}`, after: null }],
        data: { summary: assignmentSummary(false, role, account?.name ?? '?', where), accountId: asg.accountId, roleId: asg.roleId },
      });
    });
    return null;
  }

  /* ------------------------------------------------------------ Partage simple d'un projet (P1a) */

  /** Jamais zéro propriétaire (RC-17) : refus, et annulation par la transaction, si le projet n'en a plus. */
  private assertOwnerRemains(projectId: string): void {
    if (!this.isTeam()) return;
    if (!this.lookup.isProject(projectId)) return;
    if (ownerAssignments(this.load(), projectId).length === 0) {
      throw new PosError(
        'VALIDATION',
        `Changement refusé : le projet « ${this.projectName(projectId)} » n’aurait plus de propriétaire. Un projet en a toujours un : utilisez « Changer le propriétaire » dans l’onglet Partage du projet.`,
      );
    }
  }

  /**
   * Contrôle propre aux trois méthodes de partage : l'appelant est propriétaire du projet ou administrateur de l'espace
   * (qui gère les droits), en plus de la permission du catalogue. Un compte « Modification » ou un rôle libre limité
   * au projet n'en est pas. Rejeu reçu « le point fait foi » : vérifié au point, pas refait (comme la délégation).
   */
  private assertSharingCaller(method: string, projectId: string): void {
    if (!this.isTeam()) {
      throw new PosError('VALIDATION', 'Le partage d’un projet demande un espace d’équipe : passez l’espace en équipe dans « Membres et rôles ».');
    }
    const replayed = this.receivedReplayCovers({ projectId });
    if (!this.lookup.isProject(projectId) && !replayed) throw new PosError('NOT_FOUND', 'Projet introuvable.');
    if (replayed) return;
    const state = this.load();
    const caller = state.accounts.find((a) => a.id === this.s.actor.id) ?? null;
    if (this.managesAccessList(state, caller, projectId)) return;
    const message = `Opération refusée : seul le propriétaire du projet ou un administrateur de l’espace peut gérer la liste des accès${caller ? ` ; le compte « ${caller.name} » n’en fait pas partie` : ''}.`;
    this.pendingDenial = { rule: ACCESS_RULES.get(method)!, target: { projectId }, account: caller, message };
    throw new PosError('FORBIDDEN', message, { capability: method, reason: 'owner-or-admin', account: caller ? { id: caller.id, name: caller.name } : null });
  }

  /**
   * Le compte lit et gère la liste des accès du projet : propriétaire **actif** du projet, ou gestion des droits
   * (`MANAGE_CAPABILITY`) accordée sur l'espace. Prédicat sans trace ni refus inscrit, commun à `assertSharingCaller` (les trois
   * méthodes de partage) et à la règle des lignes d'accès de l'historique et du Journal (`accessLineReader`, fuite n° 13).
   * Sans projet (événement de l'espace) : la gestion des droits seule.
   */
  private managesAccessList(state: AccessState, caller: AccessAccount | null, projectId: string | null): boolean {
    if (!caller) return false;
    const owner = caller.active && !!projectId && levelOf(state, projectId, caller.id) === 'owner';
    return owner || this.decideFor(MANAGE_CAPABILITY, WORKSPACE_TARGET, caller).allowed;
  }

  private sharingRole(roleId: string): AccessRole {
    const role = this.load().roles.find((r) => r.id === roleId);
    if (!role) throw new PosError('NOT_FOUND', 'Rôle de partage introuvable : l’espace doit être mis à jour.');
    return role;
  }

  /** Retire une attribution (ligne et trace au journal) ; les contrôles sont ceux de l'appelant. */
  private deleteAssignment(asg: AccessAssignment): void {
    const state = this.load();
    const account = state.accounts.find((a) => a.id === asg.accountId);
    const role = state.roles.find((r) => r.id === asg.roleId);
    this.s.db.run('DELETE FROM access_assignments WHERE id = ?', asg.id);
    this.invalidate();
    const where = scopeText(asg.scope, this.projectName);
    this.s.record({
      projectId: asg.scope.kind === 'project' ? asg.scope.projectId : null,
      entityKind: 'access_assignment',
      entityId: asg.id,
      action: 'access.unassigned',
      changes: [{ field: 'assignment', before: `${account?.name} — ${role?.name} — ${where}`, after: null }],
      data: { summary: assignmentSummary(false, role, account?.name ?? '?', where), accountId: asg.accountId, roleId: asg.roleId },
    });
  }

  /**
   * Remplace **tous** les accès de partage d'un compte sur un projet par `roleId` (ou aucun) — S3a-2a, point 2 : Lecture,
   * Modification, « Partage : Suppression » et tout profil (`projectShareAssignments`) sont retirés avant de poser le
   * nouveau ; sans quoi « aucun accès » ou « Lecture » laisserait le compte changer ou supprimer par un profil gardé. Le
   * Propriétaire n'est jamais retiré ici ; une attribution d'un rôle d'avant n'est pas touchée (les droits s'ajoutent,
   * conception § 2.6 v). L'accès demandé déjà tenu reste la même ligne (ni retirée ni reposée).
   */
  private setProjectLevel(account: AccessAccount, projectId: string, roleId: string | null): void {
    let kept = false;
    for (const asg of projectShareAssignments(this.load(), projectId, account.id)) {
      if (roleId !== null && asg.roleId === roleId && !kept) kept = true;
      else this.deleteAssignment(asg);
    }
    if (roleId && !kept) this.insertAssignment(account, this.sharingRole(roleId), { kind: 'project', projectId });
  }

  /** L'accès de partage du compte sur ce projet est-il déjà exactement `roleId` (ou aucun) ? Alors il n'y a rien à écrire. */
  private projectLevelIs(state: AccessState, projectId: string, accountId: string, roleId: string | null): boolean {
    const held = projectShareAssignments(state, projectId, accountId);
    return roleId === null ? held.length === 0 : held.length === 1 && held[0]!.roleId === roleId;
  }

  /** Propriétaire d'un projet créé : le créateur (crochet `afterProjectCreate`). Hors équipe ou sans compte : rien. */
  grantCreatorOwnership(projectId: string): void {
    if (!this.isTeam()) return;
    const creator = this.load().accounts.find((a) => a.id === this.s.actor.id && a.active);
    if (!creator) return;
    this.write(() => this.insertAssignment(creator, this.sharingRole(SHARING_ROLE_IDS.owner), { kind: 'project', projectId }));
  }

  /** Passage en équipe : les projets existants sans propriétaire reçoivent le compte administrateur. */
  private adoptOrphanProjects(admin: AccessAccount): void {
    const owner = this.sharingRole(SHARING_ROLE_IDS.owner);
    for (const row of this.s.db.all<{ id: string }>('SELECT id FROM projects ORDER BY created_at, id')) {
      // Inscrit à l'espace, pas au projet : la dernière activité des projets existants ne change pas au passage en équipe.
      if (ownerAssignments(this.load(), row.id).length === 0) this.insertAssignment(admin, owner, { kind: 'project', projectId: row.id }, false);
    }
  }

  /**
   * Projets sans propriétaire actif (P1b) : propriétaire désactivé, propriétaire inconnu de l'espace ou aucun. Lecture
   * d'administration ; le transfert passe par `transferProjectOwner` (même contrôle, même journal). Vide hors équipe.
   */
  ownerlessProjects(): OwnerlessProject[] {
    if (!this.isTeam()) return [];
    const state = this.load();
    // Un nom de projet n'est montré qu'à qui le liste (SEC-9) : la permission de cette liste ne donne pas les noms de tous les projets.
    const caller = state.accounts.find((a) => a.id === this.s.actor.id) ?? null;
    const lists = this.listedMemo(caller);
    const out: OwnerlessProject[] = [];
    for (const row of this.s.db.all<{ id: string; name: string }>('SELECT id, name FROM projects WHERE deleted_at IS NULL ORDER BY name COLLATE NOCASE, id')) {
      if (!caller || !lists(row.id)) continue;
      const owners = ownerAssignments(state, row.id);
      const accounts = owners.map((o) => ({ id: o.accountId, account: state.accounts.find((a) => a.id === o.accountId) }));
      if (accounts.some((o) => o.account?.active)) continue;
      const first = accounts[0];
      out.push({
        projectId: row.id,
        projectName: row.name,
        reason: !first ? 'none' : first.account ? 'inactive' : 'missing',
        ownerId: first?.id ?? null,
        ownerName: first?.account?.name ?? null,
      });
    }
    return out;
  }

  projectShares(projectId: string): ProjectSharesView {
    this.assertSharingCaller('access.projectShares', projectId);
    return this.sharesFor(projectId);
  }

  /**
   * La liste des accès d'un projet telle qu'elle est servie à l'appelant (S3a-2a, point 3) : la vue pure (`sharesView`, avec
   * `profileShares`) et `profiles`, les profils que **ce compte** peut donner sur ce projet.
   */
  private sharesFor(projectId: string): ProjectSharesView {
    const state = this.load();
    return { ...sharesView(state, projectId), profiles: this.givableProfiles(state, projectId) };
  }

  /**
   * Profils lisibles que l'appelant peut donner sur ce projet : **la même comparaison** que `shareProject` avec un profil
   * (`profileDelegation`, « pas d'élévation ») — ce qui est servi ici se donne, ce qui n'y est pas est refusé. Rien pour un
   * compte qui ne gère pas (ou plus) la liste des accès. Jamais un rôle d'avant, « Partage : Propriétaire » ni un profil illisible.
   */
  private givableProfiles(state: AccessState, projectId: string): NonNullable<ProjectSharesView['profiles']> {
    const caller = state.accounts.find((a) => a.id === this.s.actor.id) ?? null;
    if (!caller || !this.managesAccessList(state, caller, projectId)) return [];
    const held = heldPermissions(state, caller.id);
    return readableProfileRoles(state)
      .filter(({ profile }) => this.profileDelegation([profile], projectId).every((wanted) => canDelegate(held, wanted, ACCESS_RULES, this.lookup, this.projectName).ok))
      .map(({ role, profile }) => ({ profileId: role.id, profileName: role.name, profile }));
  }

  shareProject(p: { projectId: string; accountId: string; level: 'read' | 'write' | 'none' | 'custom' | 'profile'; profileId?: string | undefined }): ProjectSharesView {
    this.write(() => {
      // L'appelant d'abord (R-A, S3a-2a) : un compte qui ne gère pas la liste des accès reçoit `FORBIDDEN`, avec un refus inscrit
      // au Journal, quel que soit le niveau demandé. Le niveau n'est contrôlé qu'ensuite.
      this.assertSharingCaller('access.shareProject', p.projectId);
      // G0 (D-274 (1)) : l'accès personnalisé est déclaré au contrat ; la grille fine est arrêtée (D-275). Refus net, rien d'écrit.
      if (p.level === 'custom') throw new PosError('UNSUPPORTED', 'L’accès personnalisé (grille des droits) n’est pas encore disponible dans cette version.');
      // Niveau inconnu : refusé, jamais lu comme une Modification (S3a-1b).
      if (p.level !== 'read' && p.level !== 'write' && p.level !== 'none' && p.level !== 'profile') {
        throw new PosError('VALIDATION', 'Niveau de partage inconnu : seuls la Lecture, la Modification, un profil et le retrait de l’accès se donnent ici.');
      }
      const state = this.load();
      // Profil (S3a-2a) : `profileId` nomme un rôle à profil **lisible** — les trois profils de base compris ; jamais un rôle
      // d'avant, « Partage : Propriétaire », un profil illisible ou un identifiant inconnu (même refus : rien n'est dit de plus).
      let given: AccessRole | null = null;
      if (p.level === 'profile') {
        if (p.profileId === undefined) throw new PosError('VALIDATION', 'Donner un profil demande de le nommer ; Lecture, Modification et le retrait n’en portent pas.');
        const role = state.roles.find((r) => r.id === p.profileId);
        if (!role || !profileOfRole(role)) throw new PosError('VALIDATION', 'Ce profil ne peut pas être donné : il est introuvable, illisible sur ce poste, ou ce n’est pas un profil.');
        given = role;
      } else if (p.profileId !== undefined) {
        throw new PosError('VALIDATION', 'Donner un profil demande de le nommer ; Lecture, Modification et le retrait n’en portent pas.');
      }
      const account = state.accounts.find((a) => a.id === p.accountId);
      if (!account) throw new PosError('NOT_FOUND', 'Compte introuvable.');
      const held = levelOf(state, p.projectId, account.id);
      if (held === 'owner') throw new PosError('CONFLICT', `« ${account.name} » est propriétaire de ce projet : pour changer de propriétaire, utilisez « Changer le propriétaire ».`);
      if (p.level !== 'none' && !account.active) throw new PosError('VALIDATION', `Le compte « ${account.name} » est désactivé : réactivez-le avant de partager un projet avec lui.`);
      if (given) {
        // Pas d'élévation : on ne donne un profil que si l'on tient soi-même, sur ce projet, ce qu'il peut donner.
        this.assertDelegation('access.shareProject', this.profileDelegation([profileOfRole(given)!], p.projectId), `donner le profil « ${given.name} » sur le projet « ${this.projectName(p.projectId)} »`, p.projectId);
      }
      // Accès déjà tenu, seul : rien à écrire. Sinon tout accès de partage du compte sur ce projet est remplacé (point 2).
      const roleId = given ? given.id : p.level === 'none' ? null : p.level === 'read' ? SHARING_ROLE_IDS.read : SHARING_ROLE_IDS.write;
      if (this.projectLevelIs(state, p.projectId, account.id, roleId)) return;
      this.setProjectLevel(account, p.projectId, roleId);
    });
    return this.sharesFor(p.projectId);
  }

  transferProjectOwner(p: { projectId: string; newOwnerId: string; formerAccess: 'read' | 'write' | 'none'; motif: string }): ProjectSharesView {
    this.write(() => {
      this.assertSharingCaller('access.transferProjectOwner', p.projectId);
      const state = this.load();
      const next = state.accounts.find((a) => a.id === p.newOwnerId);
      if (!next) throw new PosError('NOT_FOUND', 'Compte introuvable.');
      if (!next.active) throw new PosError('VALIDATION', `Le compte « ${next.name} » est désactivé : il ne peut pas devenir propriétaire.`);
      const owners = ownerAssignments(state, p.projectId);
      if (owners.some((o) => o.accountId === next.id)) throw new PosError('CONFLICT', `« ${next.name} » est déjà propriétaire de ce projet.`);
      const former = owners.map((o) => state.accounts.find((a) => a.id === o.accountId)).filter((a): a is AccessAccount => !!a);
      // Le nouveau propriétaire est posé avant le retrait de l'ancien : jamais zéro propriétaire, même à l'intérieur de l'opération.
      this.setProjectLevel(next, p.projectId, null);
      this.insertAssignment(next, this.sharingRole(SHARING_ROLE_IDS.owner), { kind: 'project', projectId: p.projectId });
      for (const o of owners) this.deleteAssignment(o);
      // L'ancien propriétaire garde **exactement** l'accès choisi (Lecture, Modification ou rien) : « Partage : Suppression » (R1)
      // et tout profil qu'il tenait en plus sur ce projet sont retirés (S3a-2a, point 2 ; choix de la session, à confirmer).
      for (const f of former) this.setProjectLevel(f, p.projectId, p.formerAccess === 'none' ? null : p.formerAccess === 'read' ? SHARING_ROLE_IDS.read : SHARING_ROLE_IDS.write);
      this.assertOwnerRemains(p.projectId);
      const names = former.map((f) => `« ${f.name} »`).join(', ') || 'aucun';
      const kept = p.formerAccess === 'none' ? 'sans accès' : `en ${LEVEL_LABELS[p.formerAccess]}`;
      this.s.record({
        projectId: p.projectId,
        entityKind: 'project',
        entityId: p.projectId,
        action: 'access.owner_changed',
        changes: [{ field: 'owner', before: former.map((f) => f.name).join(', ') || null, after: next.name }],
        data: {
          summary: `Propriétaire du projet « ${this.projectName(p.projectId)} » : ${names} → « ${next.name} » (ancien propriétaire ${kept}). Motif : ${p.motif}`,
          from: former.map((f) => f.id),
          to: next.id,
          formerAccess: p.formerAccess,
          motif: p.motif,
        },
      });
    });
    return this.sharesFor(p.projectId);
  }

  /**
   * Anti-blocage : en mode équipe, au moins un compte actif doit garder la gestion des droits sur tout l'espace ;
   * sinon le changement est refusé (et annulé par la transaction).
   */
  private assertManageable(): void {
    if (!this.isTeam()) return;
    const state = this.load();
    const active = state.accounts.filter((a) => a.active);
    const manages = active.some((a) => this.decideFor(MANAGE_CAPABILITY, WORKSPACE_TARGET, a).allowed);
    // Avec la règle anti-élévation, seul un compte qui détient « toutes les capacités » sur tout l'espace peut les rendre
    // (ou revenir au mode individuel) : il doit toujours en rester un actif (revue R1-K-1).
    const holdsAll = active.some((a) => heldPermissions(state, a.id).some((h) => h.grant.kind === 'all' && h.scope.kind === 'workspace' && h.rule === null));
    if (!manages || !holdsAll) {
      throw new PosError(
        'VALIDATION',
        'Changement refusé : après lui, plus aucun compte actif ne détiendrait « toutes les capacités » sur tout l’espace et la gestion des droits (« Attribuer un rôle »). Personne ne pourrait plus les rendre ni revenir au mode individuel. Gardez au moins un compte actif qui les détient, sans règle.',
      );
    }
  }

  /* ------------------------------------------------------------ Aperçu */

  /**
   * Aperçu demandé pour le compte choisi sur ce poste (second tour d'`acces-resume-projet`) : `access.myPermissions`,
   * ou `access.effective` du compte courant lui-même (profil vu au dernier contrôle d'appel, `guardProfileId`). Ses
   * textes ne nomment alors que les projets de sa liste, comme ses refus (`check`). Sans compte en mode équipe (aucun
   * choix sur le poste — `access.effective` exige un compte) : liste vide, aucun nom. Vue d'un autre compte par un
   * gestionnaire : noms réels, inchangée.
   */
  private ownView(account: AccessAccount | null): boolean {
    if (!this.isTeam()) return false;
    if (!account) return true;
    return this.guardProfileId !== null && this.currentAccount(this.guardProfileId)?.id === account.id;
  }

  /**
   * Aperçu d'un compte ; sans compte en mode individuel : le propriétaire a toutes les capacités. `modules` : modules
   * installés (pour le port `guestsOf`, lot L4) — interne, hors du contrat d'appel.
   */
  effective(accountId: string | null, projectId?: string, modules?: readonly BackendModule[]): EffectivePermissions {
    const account = accountId ? this.load().accounts.find((a) => a.id === accountId) : null;
    if (accountId && !account) throw new PosError('NOT_FOUND', 'Compte introuvable.');
    const copies = this.copiesPort(modules);
    const copy = projectId && !this.lookup.isProject(projectId) ? copies?.projectCopy(this.s, projectId) : null;
    const own = this.ownView(account ?? null);
    // Fuite 2 de COORD-FUITES-D268 : en vue du compte lui-même (mode équipe), un identifiant de projet introuvable rend l'aperçu
    // d'un projet fantôme, identique à celui d'un projet existant absent de sa liste, au lieu de « Projet introuvable. ».
    const missing = !!projectId && !this.lookup.isProject(projectId) && !copy;
    // Relance 1 (m5, m6) : un compte qui liste tous les projets garde « Projet introuvable. » (aucun projet ne lui est caché).
    if (missing && (!own || this.listsEveryProject(account ?? null))) throw new PosError('NOT_FOUND', 'Projet introuvable.');
    const decidedId = missing ? PHANTOM_PROJECT_ID : projectId;
    const state = this.load();
    const individual = !this.isTeam() && !accountId;
    // Liste des projets du compte affiché, une fois par aperçu : réception, conséquences et noms (second tour).
    const lists = this.listedMemo(account ?? null);
    const names = new Map<string, string>();
    const projectName: ProjectNames = (id) => {
      if (!names.has(id)) names.set(id, id === PHANTOM_PROJECT_ID || (own && !lists(id)) ? MASKED_PROJECT : this.projectName(id));
      return names.get(id)!;
    };
    const capabilities = [...ACCESS_RULES.values()].map((rule) => {
      const ordinary = individual
        ? { method: rule.method, label: rule.label, nature: rule.nature, group: rule.group, status: rule.status, decision: 'granted' as const, reasons: [], explanation: 'Mode individuel : le propriétaire de l’espace a toutes les capacités.' }
        : effectiveCapability({ rule, account: account ?? null, state, projectName, projectId: decidedId ?? null });
      // Décider, clôturer, photographier (PIL-V) : refusés à l'appel à qui ne voit pas tout le projet ; l'aperçu dit de même.
      if (!copy && decidedId && account && ordinary.decision === 'granted' && Object.hasOwn(FULL_VIEW_WRITES, rule.method) && !this.readsWholeProject(account, decidedId))
        return { ...ordinary, decision: 'denied' as const, reasons: [], explanation: `Refusé : ${FULL_VIEW_WRITES[rule.method]} demande de voir tous les éléments du projet ; ce compte ne les voit pas tous.` };
      if (!copy || rule.status === 'always') return ordinary;
      const granted = copies && copyReadGranted({
        account: individual ? { id: this.s.actor.id, active: true } : account ?? null,
        method: rule.method,
        rule,
        target: { projectId: null, unresolved: copy.projectId },
        held: this.copyHeld(copies),
      });
      return {
        ...ordinary,
        decision: granted ? 'granted' as const : 'denied' as const,
        reasons: [],
        explanation: granted
          ? 'Lecture de la copie partielle reçue sur ce poste ; seuls les éléments copiés sont accessibles.'
          : 'Cette copie partielle est en lecture seule ; cette opération ne fait pas partie des lectures disponibles sur la copie.',
      };
    });
    const counts = { always: 0, granted: 0, partial: 0, denied: 0 };
    for (const c of capabilities) counts[c.decision] += 1;
    const reach = this.isTeam() && account ? this.projectReaches(account, this.guestPort(modules), lists) : [];
    return {
      notices: ACCESS_NOTICES,
      consequences: this.isTeam() && account ? this.consequences(account, reach, lists) : [],
      account: account ? { id: account.id, name: account.name, active: account.active } : null,
      // Copie détenue par ce poste : son nom (la copie reçue est l'autorisation) ; sinon même nom que les textes.
      target: projectId ? { kind: 'project', projectId, projectName: copy?.name ?? projectName(decidedId!) } : { kind: 'workspace' },
      capabilities,
      counts,
      reach,
    };
  }
}

/**
 * Lectures qui couvrent un fichier de l'espace (revue M2-K-1) : celles de l'élément dont il dépend, d'après le dossier
 * des fichiers gérés, et « Ouvrir un fichier de l'espace ». Un fichier sans élément connu : cette dernière seule.
 */
export function fileReaders(rel: string | null | undefined): string[] {
  const folder = rel?.split('/')[0] === 'files' ? rel.split('/')[1] : undefined;
  const byFolder: Record<string, string[]> = {
    documents: ['items.get', 'documents.get', 'documents.pathToOpen'],
    meetings: ['items.get', 'meetings.get'],
    imports: ['imports.get'],
    connectors: ['connectors.get'],
  };
  return [...(folder ? byFolder[folder] ?? [] : []), 'shell.openPath'];
}

