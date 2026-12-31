/**
 * CONTRAT PARTAGÉ — API interne du noyau (responsable : coordination).
 * Utilisée par l'interface via le pont IPC et par les tests d'intégration directement.
 */
import type { RecoverySheet, RecoveryStatus } from '../../domain/recovery-key';
import { z } from 'zod';
import { isIsoDate } from '../../domain/dates';
import { CONSTRAINT_TYPES } from '../../domain/task-constraint';
import { PAUSE_TOO_MANY, PAUSES_MAX } from '../../domain/task-pauses';
import { workspacePasswordProblem } from '../../domain/workspace-password';
import type {
  Actor,
  AppInfo,
  ShippedComponents,
  Baseline,
  BaselineComparison,
  ClosureOverview,
  HistoryEvent,
  Item,
  Link,
  ArchivedDraft,
  MethodVersionRecord,
  MigrationPlan,
  ModuleColumnValues,
  LeftBehindRecord,
  MigrationRecord,
  PhaseOverview,
  MethodVersionSummary,
  Project,
  ProjectDetail,
  ProjectSummary,
  Proposal,
  RecentWorkspace,
  TransitionOption,
  UnreadableItem,
  WorkspaceInfo,
  WorkspaceOpening,
} from '../entities';
import { MILESTONE_DECISIONS, PROJECT_STATUSES, PROPOSAL_STATUSES, TRANSITIONS_MAX } from '../entities';
import type { Issue, PosErrorData } from '../errors';
import { METHOD_KEY_PATTERN, MODULE_COLUMN_PATTERN, QUICK_FIELD_TYPES, SEMVER_PATTERN } from '../method';
import { MethodElementIdSchema } from '../method-v2';
import { fieldValuesSchema, idSchema, jsonDocumentSchema, METHOD_DEFINITION_MAX_BYTES, noParams, replayIdSchema, revSchema, type ModuleApi } from './common';

/**
 * Nouveau mot de passe de l'espace (D-315 ; D-396, constat SEC-N08) : douze caractères au moins et pas un mot de passe
 * courant (`workspacePasswordProblem`, même règle et mêmes phrases que l'écran). Un mot de passe déjà choisi, plus court,
 * ouvre toujours son espace : la règle ne vaut qu'à la création et au changement.
 */
const workspacePassword = z
  .string()
  .max(1024)
  .superRefine((value, ctx) => {
    const problem = workspacePasswordProblem(value);
    if (problem) ctx.addIssue({ code: 'custom', message: problem });
  });
const methodRef = z.strictObject({ key: z.string().min(1).max(120), version: z.string().min(1).max(32) });
const shortText = (max: number) => z.string().trim().max(max);

/**
 * Rang d'une carte (D1A) : 1 à 128 chiffres ou lettres non accentuées (`src/core/domain/rank.ts`) ; le service ne le calcule
 * jamais. Messages en français courant : on y parle de la « place » de la carte.
 */
const rankSchema = z
  .string()
  .min(1, 'La place de la carte est vide.')
  .max(128, 'La place de la carte est trop longue (128 signes au plus).')
  .regex(/^[0-9A-Za-z]+$/, 'La place de la carte ne contient que des chiffres et des lettres non accentuées.');

/** Définition de méthode transmise à l'API : document JSON borné (SEC-D-7) ; la forme est jugée en aval. */
const methodDefinition = jsonDocumentSchema(METHOD_DEFINITION_MAX_BYTES);
/** Clé déclarée dans une méthode — type d'objet, état ou phase (SEC-D-7) : marge des clés de champs (`FIELD_KEY_MAX`). */
const methodLocalKey = z.string().min(1).max(200);
/** Décision reçue du décideur, inscrite par la personne responsable (D-771) ; même forme que `ReceivedDecision`. */
const receivedDecision = z.strictObject({ person: shortText(200).min(1), source: shortText(500).min(1) });
/** Date réelle d'un élément (D-333) : AAAA-MM-JJ qui existe (même contrôle que le noyau, `isIsoDate`). */
const actualDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ.')
  .refine((v) => isIsoDate(v), 'Cette date n’existe pas au calendrier.')
  .refine((v) => v >= '2000-01-01' && v <= '2999-12-31', 'Une date réelle va du 1er janvier 2000 au 31 décembre 2999.');

/** Longueur maximale du motif de dépréciation d'une version de méthode (`methods.deprecate`) et du motif d'archivage d'un brouillon. */
export const METHOD_DEPRECATION_REASON_MAX = 1000;
/** Longueurs maximales de la note de version (SM-11, posée à la publication) et de « À quels projets » (ARB-I-03). */
export const METHOD_RELEASE_NOTE_MAX = 2000;

/** D-783 : espaces demandés, par leur identifiant (`core/spaces/catalog.ts`). */
const spaceIds = z.array(z.string().min(1).max(60)).min(1, 'Choisissez au moins une rubrique.').max(50);
/** `project` : une copie de la méthode, pour ce projet seul ; `method` : une nouvelle version de la méthode, que d'autres projets peuvent suivre. */
const spaceScope = z.enum(['project', 'method']);
export type SpaceScope = z.infer<typeof spaceScope>;

/** D-915 : champ ajouté depuis un projet ; `typeKey` nul : la fiche du projet. */
const addedField = z.strictObject({
  typeKey: z.string().min(1).max(80).nullable(),
  label: z.string().trim().min(1, 'Donnez un nom au champ.').max(120),
  type: z.enum(QUICK_FIELD_TYPES),
  options: z.array(z.string().max(120)).max(200).optional(),
  section: z.string().min(1).max(80).nullable(),
});

export interface ProjectSpacesOverview {
  spaces: { id: string; label: string; purpose: string; present: boolean; refusal: string | null }[];
  /** Choix permis, celui proposé en premier. */
  scopes: SpaceScope[];
  /** Autres projets qui suivent la même méthode. */
  otherProjects: number;
}

export interface ProjectSpacePlan {
  /** Méthode que le projet suivra. */
  methodName: string;
  methodVersion: string;
  /** Espaces ajoutés, par leur nom. */
  spaces: string[];
  types: string[];
  fields: string[];
  plan: MigrationPlan;
}

export interface ProjectFieldPlan extends ProjectSpacePlan {
  /** Choix permis, celui proposé en premier, et celui de cet aperçu. */
  scopes: SpaceScope[];
  scope: SpaceScope;
  otherProjects: number;
}
export const METHOD_APPLIES_TO_MAX = 500;

/**
 * Genres d'événement d'historique (`entity_kind`) que le code écrit, relevés le 2026-10-30 : le filtre `kinds` de `history.list`
 * n'accepte que ceux-là. `tests/integration/tl2-historique-api.test.ts` relit le code et échoue si un genre écrit manque ici.
 */
export const HISTORY_KINDS = [
  'access_account',
  'access_assignment',
  'access_denial',
  'access_invitation',
  'access_recovery',
  'access_role',
  'analysis',
  'board',
  'booking',
  'card_file',
  'checklist',
  'comment',
  'communication',
  'connector',
  'connector_channel',
  'connector_check',
  'connector_sync',
  'document',
  'document_folder',
  // Mandat D-288, tranche j2 : preuve gardée avec une décision de jalon (ligne à part, masquée hors du module Documents).
  'document_proof',
  'document_review',
  'document_template',
  'message_template',
  'diagram_template',
  'document_charter',
  'network',
  'project_template',
  'work_template',
  'element_pack',
  'extension',
  'google_account',
  'flow',
  'form',
  'import',
  'item',
  'label',
  'lecture',
  'link',
  'm365_account',
  'm365_file',
  'm365_send',
  'mail_account',
  'mailsend_phrase',
  'meeting',
  'method',
  'plan_study',
  'portfolio_criterion',
  'portfolio_request',
  'portfolio_program',
  'portfolio_arbitration',
  'portfolio_selection',
  'portfolio_report',
  'portfolio_goal',
  'portfolio_freeze',
  'portfolio_priority',
  'profile',
  'project',
  'project_file',
  'project_file_out',
  'project_relay',
  'project_relay_out',
  'project_signer_out',
  'proposal',
  'provider',
  'provider_run',
  'recording',
  'recording_capture',
  'recording_consent',
  'recording_retention',
  'recording_share',
  'recording_share_authorization',
  'recording_share_gap',
  'recording_share_grant',
  'recording_transcript',
  'report',
  'resource_assignment',
  'resource_capacity',
  'resource_rate',
  'runsheet',
  'shared_thing',
  'storage_account',
  'storage_file',
  'supplier',
  'survey',
  'sync_point',
  'team',
  'timesheet',
  'timesheet_remaining',
  'ui_template',
  'workcal_person',
  'workcal_project',
  'workcal_team',
  'workspace',
] as const;

/**
 * Instantané d'une référence de base, tel que la capture l'écrit (`project_baselines.snapshot`) : formes de `BaselineItem`,
 * `BaselineMilestone` et `BaselineBudgetSnapshot` (`entities.ts`), sans clé supplémentaire. Chaque clé est exigée : une
 * capture écrit toujours les quatre parties.
 */
const baselineItemSnapshot = z.strictObject({
  id: idSchema,
  ref: z.string().max(200),
  typeKey: methodLocalKey,
  title: z.string().max(2000),
  state: methodLocalKey.nullable(),
  phase: methodLocalKey.nullable(),
  start: z.string().max(40).nullable(),
  due: z.string().max(40).nullable(),
  fields: fieldValuesSchema,
  parentId: idSchema.nullable().optional(),
});
const baselineMilestoneSnapshot = z.strictObject({ phaseKey: methodLocalKey, label: z.string().max(500), plannedEnd: z.string().max(40).nullable() });
const baselineAmount = z.number().finite().nullable();
const baselineBudgetSnapshot = z.strictObject({
  currency: z.string().max(40),
  planned: baselineAmount,
  committed: baselineAmount,
  actual: baselineAmount,
  envelope: z.strictObject({ label: z.string().max(500), value: baselineAmount }).nullable(),
});
export const baselineSnapshotSchema = z.strictObject({
  methodVersion: z.string().max(32),
  items: z.array(baselineItemSnapshot),
  milestones: z.array(baselineMilestoneSnapshot),
  budget: baselineBudgetSnapshot.nullable(),
});
export type BaselineSnapshotParams = z.infer<typeof baselineSnapshotSchema>;

/** Origine commune d'une proposition (création, modification, transition). */
/** Clé d'une méthode cible (stu-C2) : même forme qu'une clé de méthode (`METHOD_KEY_PATTERN`), 120 caractères au plus. */
const methodTargetKey = z.string().max(120).regex(METHOD_KEY_PATTERN);
/** Décisions sur les éléments restés derrière le projet (SM-26) : clé `‹sorte›:‹identifiant›` bornée, 200 au plus. */
const leftBehindResolutions = z
  .record(z.string().min(3).max(240).regex(/^(phase|deliverable|meeting|point):.+$/), z.enum(['complete', 'not_applicable']))
  .refine((m) => Object.keys(m).length <= 200, 'Trop d’éléments à trancher.');

const proposalSource = {
  projectId: idSchema,
  sourceKind: z.string().min(1).max(64),
  sourceId: idSchema.nullable().optional(),
  sourceExcerpt: shortText(10000).nullable().optional(),
};

/** Ancien nom du poste, avec la date où il a été remplacé (F2). */
export interface NameHistoryEntry {
  name: string;
  at: string;
}
/** État du nom de session du poste (F2) : confirmé au premier geste de partage, puis modifiable une seule fois. */
/**
 * Disque monté sans lettre de lecteur (D233-DISQUE-SANS-LETTRE, point 14 de D-226, option (c), « en laissant le choix ») : un
 * dossier créé par Project OS dont le volume diffère de celui de son dossier parent **et** dont le chemin réel ne se relève pas est
 * refusé (partage de projets, documents) ; la personne peut l'autoriser pour ce dossier, sur ce poste. Réglage du poste : jamais
 * dans l'espace, jamais sauvegardé ni synchronisé.
 */
export type StationMountPlace = 'documents' | 'partage';
export type StationMountSeenIn = 'partage' | 'documents' | 'synchronisation';
export interface StationMount {
  place: StationMountPlace;
  /** Chemin dans l'espace avec des « / » : sert au geste (`workspace.allowMount`, `workspace.forgetMount`), jamais à l'affichage (il peut porter un identifiant). */
  path: string;
  /** Libellé écrit pour une personne, sans identifiant (« Dossier du document « Titre » »). */
  label: string;
  /** Refusé : heure du refus (ISO 8601, mémoire de la session) ; autorisé : heure de l'autorisation. */
  at: string;
  /** Refusés seulement : où le refus a été vu. */
  seenIn?: StationMountSeenIn;
}
export interface StationMounts {
  /** Refusés récemment depuis le lancement de Project OS (mémoire de session, 20 au plus), le plus récent en premier. */
  refused: StationMount[];
  /** Autorisés sur ce poste, pour l'espace ouvert (50 au plus), le plus récent en premier. */
  allowed: StationMount[];
}

export interface NameStatus {
  name: string;
  confirmed: boolean;
  locked: boolean;
  changesLeft: 0 | 1;
  history: NameHistoryEntry[];
}

/** Ce geste en annule un autre : les automatismes que celui-ci avait réveillés sont défaits avec lui, et aucun ne se réveille (D-603). */
const undoSchema = z.literal(true);

export const coreParams = {
  'app.info': noParams,
  /** Composants tiers livrés et leurs licences (EFC-13) ; `null` hors application construite. */
  'app.components': noParams,
  /** État du démarrage : dernier espace et éventuelle erreur de réouverture automatique (UC-02). */
  'app.startup': noParams,

  'profile.get': noParams,
  /** `acknowledged` : posé seulement par la fenêtre qui a montré « ce sera la seule fois » (F2) ; sans lui, un nom confirmé ne se change pas. */
  /** `sharedName` : l'écran a dit qu'un autre membre de l'équipe porte déjà ce nom, et la personne le garde (D-857, D-1211). */
  'profile.update': z.strictObject({ name: shortText(120).min(1), acknowledged: z.boolean().optional(), sharedName: z.boolean().optional() }),
  /** État du nom de session du poste : confirmé, verrouillé, anciens noms (F2). */
  'profile.nameStatus': noParams,
  /** Confirme le nom du profil tel qu'il est, sans saisie (premier geste de partage, F2). */
  'profile.confirmName': noParams,

  'workspace.current': noParams,
  'workspace.recent': noParams,
  'workspace.suggestDirectory': z.strictObject({ name: shortText(120) }),
  /**
   * `password` : mot de passe de l'espace (D-315), qui permet de le rouvrir sur un autre poste ; l'interface l'exige, et
   * l'application de bureau refuse sa création sans lui, par l'écran comme par le pont (`VALIDATION`, SAP-07 de l'audit du
   * 21/12/2026). Absent (bancs d'essai hors bureau seulement) : la clé de l'espace n'est gardée que sur ce poste, jusqu'au
   * choix d'un mot de passe (`workspace.setPassword`).
   * `rememberOnStation` : case « Se souvenir sur ce poste » (décochée par défaut) ; sans elle, la clé n'est tenue qu'en
   * mémoire et le mot de passe est demandé à chaque ouverture.
   */
  'workspace.create': z.strictObject({ directory: z.string().min(1).max(1024), name: shortText(120).min(1), password: workspacePassword.optional(), rememberOnStation: z.boolean().optional() }),
  /**
   * `takeOverLock` : reprise d'un espace ouvert sur un autre poste (écart EC-24), après confirmation explicite ; poste
   * et date du verrou tels qu'affichés (un verrou qui a changé entre-temps n'est pas repris). Reprise tracée.
   */
  'workspace.open': z.strictObject({
    directory: z.string().min(1).max(1024),
    takeOverLock: z.strictObject({ host: z.string().min(1).max(255), since: z.string().min(1).max(64) }).optional(),
    /**
     * Dossier des documents partagé de l'entreprise, sur ce poste (P4D, D-33) : chemin local, jamais capturé ni répliqué.
     * Pris en compte seulement si les documents de l'espace manquent dans son dossier et qu'aucun dossier n'est réglé pour
     * ce poste ; le dossier doit contenir au moins l'un des fichiers manquants, sinon refus et rien n'est écrit.
     */
    documentsFolderPath: z.string().min(1).max(1024).optional(),
    /** Mot de passe de l'espace (D-315), saisi quand sa clé n'est pas encore sur ce poste (`WORKSPACE_KEY_NEEDED`). */
    password: z.string().min(1).max(1024).optional(),
    /** Case « Se souvenir sur ce poste » (D-315) : la clé ouverte par `password` est écrite sur ce poste ; sinon tenue en mémoire jusqu'à la fermeture. */
    rememberOnStation: z.boolean().optional(),
    /**
     * D-372 : ouvrir même si aucun fichier de document n'est dans l'espace et qu'aucun dossier des documents n'est réglé
     * (« Ouvrir sans ces documents ») ; les pièces absentes sont listées dans « Fichiers à vérifier ».
     */
    withoutMissingDocuments: z.boolean().optional(),
    /**
     * D-619 : mettre à jour l'espace sans les fichiers conservés que le refus `damaged_before_update` vient de nommer : l'empreinte de leur
     * liste, donnée par ce refus. Une autre liste entre-temps, même de même longueur : de nouveau refusé, avec les fichiers nommés.
     */
    updateWithoutFiles: z.string().regex(/^[0-9a-f]{64}$/).optional(),
    /**
     * D-1284 : le refus `details.rebuild` propose de refaire le fichier d'identité absent ou abîmé d'après la base ; la personne l'a demandé.
     * Sans effet si le fichier se lit.
     */
    rebuildManifest: z.boolean().optional(),
    /**
     * Accord pour protéger un espace antérieur au chiffrement (SEC-N02, réponse à `WORKSPACE_NOT_PROTECTED`) : mot de passe
     * choisi pour lui (12 caractères au moins, pas un mot de passe courant). Sa base est alors chiffrée, une fois, et le journal le dit.
     */
    protectWithPassword: z.string().min(1).max(1024).optional(),
  }),
  /** Chiffrement de l'espace ouvert (D-315) : mot de passe choisi ou non, clé gardée sur ce poste ou non, protection. */
  'workspace.keyStatus': noParams,
  /**
   * Case « Se souvenir sur ce poste » de l'espace ouvert (D-315) : `remember` vrai écrit sa clé sur ce poste (`password`,
   * le mot de passe de l'espace, exigé quand il en a un) ; faux l'en efface (« Oublier ce poste »).
   */
  'workspace.rememberOnStation': z.strictObject({ remember: z.boolean(), password: z.string().min(1).max(1024).optional() }),
  /** Choisit ou change le mot de passe de l'espace ouvert (D-315) ; `current` exigé quand un mot de passe existe déjà. */
  /**
   * `renewKey` (D-396, constat SEC-N09) : renouvelle aussi la clé des données (la base est réécrite avec une clé neuve) ;
   * une copie ancienne du dossier ou une ancienne sauvegarde reste ouvrable avec l'ancien mot de passe, la base actuelle non.
   */
  'workspace.setPassword': z.strictObject({ current: z.string().min(1).max(1024).optional(), password: workspacePassword, renewKey: z.boolean().optional() }),
  /**
   * Comment ce poste garderait la clé d'un espace (D-396, constat SEC-N10), sans espace ouvert : `os` (protection du
   * système), `none` (aucune). `canRemember` faux : la case « Se souvenir sur ce poste » est refusée sur ce poste.
   */
  'workspace.stationProtection': noParams,
  /**
   * Clé de secours à imprimer (D-485). `recoveryPrepare` (mot de passe exigé) rend les mots, une seule fois ; rien n'est écrit avant
   * `recoveryConfirm`, qui cite le repère de la feuille recopiée. Refaire : les deux mêmes appels. Les mots recopiés d'une feuille
   * voyagent sous le nom `passphrase` : ce nom les tient hors de tout journal (`SECRET_PARAM`).
   */
  'workspace.recoveryStatus': noParams,
  'workspace.recoveryPrepare': z.strictObject({ password: z.string().min(1).max(1024) }),
  'workspace.recoveryConfirm': z.strictObject({ mark: z.string().min(1).max(16) }),
  'workspace.recoveryRemove': z.strictObject({ password: z.string().min(1).max(1024) }),
  /** « Mot de passe oublié ? » puis « J'ai ma clé de secours » : ouvre l'espace avec les mots de la feuille. */
  'workspace.openWithRecovery': z.strictObject({
    directory: z.string().min(1).max(1024),
    passphrase: z.string().min(1).max(1024),
    takeOverLock: z.strictObject({ host: z.string().min(1).max(255), since: z.string().min(1).max(64) }).optional(),
    documentsFolderPath: z.string().min(1).max(1024).optional(),
    withoutMissingDocuments: z.boolean().optional(),
    updateWithoutFiles: z.string().regex(/^[0-9a-f]{64}$/).optional(),
    rebuildManifest: z.boolean().optional(),
  }),
  /** Nouveau mot de passe d'un espace que sa feuille vient d'ouvrir ; refusé dans tout autre cas. */
  'workspace.recoverySetPassword': z.strictObject({ password: workspacePassword }),
  /** Réglage du poste « Verrouiller après … minutes » (FDP-04, D-465) ; `null` : jamais après inactivité. */
  'workspace.lockSettings': noParams,
  'workspace.setLockAfter': z.strictObject({ minutes: z.number().int().min(1).max(480).nullable() }),
  'workspace.close': noParams,
  /**
   * Annule l'ouverture en cours pendant la sauvegarde de sécurité qui précède une mise à jour de l'espace (EC-25) :
   * l'ouverture échoue avec `CANCELLED`, l'espace n'est pas modifié. `cancelled` : faux s'il n'y a rien à annuler.
   */
  'workspace.cancelOpening': noParams,
  'workspace.forgetRecent': z.strictObject({ directory: z.string().min(1).max(1024) }),
  'workspace.rename': z.strictObject({ name: shortText(120).min(1) }),
  /** Disques montés sans lettre de ce poste, pour l'espace ouvert (D233-DISQUE-SANS-LETTRE) : refusés récemment et autorisés. Réglage du poste : jamais capté. */
  'workspace.mounts': noParams,
  /**
   * Autorise sur ce poste le dossier `path` (un dossier créé par Project OS, verdict « disque monté sans lettre »). `acknowledged` :
   * posé seulement par la fenêtre qui a montré l'avertissement et la case cochée ; sans lui, refus `VALIDATION` et rien n'est écrit.
   * `path` : `projets-partages` pour `partage`, `files/documents/…` (avec des « / », sous la racine des documents) pour `documents`.
   */
  'workspace.allowMount': z.strictObject({
    place: z.enum(['documents', 'partage']),
    path: z.string().min(1).max(1024),
    acknowledged: z.boolean().optional(),
  }),
  /** Retire l'autorisation de ce dossier pour l'espace ouvert (le refus revient au prochain usage). */
  'workspace.forgetMount': z.strictObject({ place: z.enum(['documents', 'partage']), path: z.string().min(1).max(1024) }),

  'methods.list': z.strictObject({ includeDrafts: z.boolean().optional() }).optional(),
  'methods.get': methodRef,
  'methods.validate': z.strictObject({ definition: methodDefinition }),
  /**
   * Crée un brouillon, vide ou copié d'une version existante (nouvelle clé ou nouvelle version).
   * SM-11 : `definition` (facultative) est la définition initiale, écrite dans la même transaction (clé, version et nom sont
   * imposés par l'appel) ; `appliesTo` (« À quels projets », 500 signes au plus) ; `methodUid` est ajouté par le service à
   * l'opération journalisée pour que le rejeu donne le même identifiant partout : un appel local qui le fournit est refusé.
   * Une installation plus ancienne refuse ces paramètres (schéma strict) : mettre à jour le point d'abord, puis les postes ;
   * ils ne sont envoyés que s'ils sont remplis.
   */
  'methods.createDraft': z.strictObject({
    from: methodRef.optional(),
    key: z.string().min(1).max(120).optional(),
    version: z.string().min(1).max(32).optional(),
    name: shortText(120).min(1).optional(),
    definition: methodDefinition.optional(),
    appliesTo: shortText(METHOD_APPLIES_TO_MAX).optional(),
    methodUid: replayIdSchema.optional(),
  }),
  /**
   * `baseChecksum` (facultatif, stu-T5a, REV-ST-3 e) : empreinte du brouillon tel que l'écran l'a lu ; s'il a changé depuis,
   * refus CONFLICT avec l'empreinte actuelle dans `details.currentChecksum` (le contenu se relit par `methods.get`, soumis
   * au droit de lecture) : jamais d'écrasement silencieux. Contrôle du poste qui écrit : retiré des paramètres avant la
   * capture, jamais répliqué (une installation plus ancienne, au schéma strict, le refuserait) ; ignoré au rejeu d'une
   * opération qui le porterait. Conflit entre deux PC : STU-5 c chez SD.
   */
  'methods.updateDraft': z.strictObject({
    key: z.string().min(1).max(120),
    version: z.string().min(1).max(32),
    definition: methodDefinition,
    baseChecksum: z.string().regex(/^[0-9a-f]{64}$/).optional(),
  }),
  /**
   * Ancien appel, gardé pour rejouer d'anciennes opérations (ARB-I-06 (4)) : il ARCHIVE le brouillon (rien n'est supprimé),
   * sous l'identifiant de l'opération. Forme inchangée.
   */
  'methods.deleteDraft': methodRef,
  /** `releaseNote` (facultative, SM-11) : note de version posée à la publication, figée ensuite (envoyée seulement si remplie). */
  'methods.publish': z.strictObject({
    key: z.string().min(1).max(120),
    version: z.string().min(1).max(32),
     releaseNote: shortText(METHOD_RELEASE_NOTE_MAX).min(1).optional(),
    /** Empreinte du brouillon telle que l'écran l'a lue ou enregistrée (facultative, répliquée) : différente au rejeu, rien n'est publié (constat 5). */
    checksum: z.string().regex(/^[0-9a-f]{64}$/).optional(),
  }),
  /**
   * Archive un brouillon (SM-11, ARB-I-06) : il quitte la liste des méthodes, rien n'est effacé. `checksum` est l'empreinte du
   * brouillon telle que l'écran l'a lue, **répliquée** et contrôlée à l'appel et au rejeu (une archive est figée).
   */
  'methods.archiveDraft': z.strictObject({
    key: z.string().min(1).max(120),
    version: z.string().min(1).max(32),
    checksum: z.string().regex(/^[0-9a-f]{64}$/),
    reason: shortText(METHOD_DEPRECATION_REASON_MAX).optional(),
    /** Identité du brouillon telle que l'écran l'a lue (facultative, répliquée) : différente de celle de la ligne, rien n'est archivé. */
    methodUid: replayIdSchema.optional(),
  }),
  /** Restaure un brouillon archivé à la version annoncée à l'écran (`restoreAs` de `methods.archivedDrafts`). */
  'methods.restoreDraft': z.strictObject({ id: replayIdSchema, version: z.string().regex(SEMVER_PATTERN) }),
  /** Brouillons archivés (d'une clé ou de toutes), avec la version de restauration calculée. Lecture, jamais `anyAccount`. */
  'methods.archivedDrafts': z.strictObject({ key: z.string().min(1).max(120).optional() }).optional(),
  /** Déprécie une version publiée (motif obligatoire) : plus proposée pour les nouveaux projets ni les migrations. */
  'methods.deprecate': z.strictObject({ key: z.string().min(1).max(120), version: z.string().min(1).max(32), reason: shortText(METHOD_DEPRECATION_REASON_MAX).min(1) }),
  /** Remet en service une version dépréciée. */
  'methods.reinstate': methodRef,
  /**
   * Importe une définition publiée ailleurs (UC-13). Jamais de remplacement silencieux :
   * même clé et version déjà présentes → aucun changement si identique, CONFLICT sinon.
   */
  'methods.importDefinition': z.strictObject({ definition: methodDefinition }),

  /**
   * `deleted` (A5) : par défaut les projets supprimés ne sont pas listés ; `'only'` ne rend qu'eux (liste « Supprimés »),
   * `'include'` rend tout (export complet). `order: 'activity'` : dernière activité en tête, la date que montre la page « Projets »
   * (D-1317) ; sinon, dernière écriture de la fiche du projet.
   */
  'projects.list': z
    .strictObject({
      status: z.array(z.enum(PROJECT_STATUSES)).max(PROJECT_STATUSES.length).optional(),
      deleted: z.enum(['only', 'include']).optional(),
      order: z.literal('activity').optional(),
    })
    .optional(),
  'projects.get': z.strictObject({ id: idSchema }),
  /**
   * Valeurs des colonnes calculées par les modules pour les objets du projet (écarts EC-09, EC-16) : chaque module
   * applique sa propre règle (niveau de risque, document à examiner). Une colonne d'un module absent ou qui ne
   * concerne pas la méthode du projet rend des valeurs vides.
   */
  'projects.columnValues': z.strictObject({
    projectId: idSchema,
    keys: z.array(z.string().regex(MODULE_COLUMN_PATTERN, 'Colonne calculée invalide : « module.colonne » attendu.')).min(1).max(20),
  }),
  'projects.create': z.strictObject({
    name: shortText(200).min(1),
    code: shortText(40).optional(),
    description: shortText(10000).optional(),
    methodKey: z.string().min(1).max(120),
    methodVersion: z.string().min(1).max(32).optional(),
    fields: fieldValuesSchema.optional(),
  }),
  /**
   * Supprime un projet (A5, UC-37) : il sort des listes et ne se modifie plus, son statut et tout son contenu restent ;
   * aucune date n'est reçue (posée par le service). Idempotent à la même révision. `restore` le rend tel qu'il était.
   * Migration `core.0013_project_trash` à sens unique : en équipe, tous les postes doivent être à jour avant de l'employer.
   */
  'projects.delete': z.strictObject({ id: idSchema, rev: revSchema }),
  'projects.restore': z.strictObject({ id: idSchema, rev: revSchema }),
  'projects.update': z.strictObject({
    id: idSchema,
    rev: revSchema,
    name: shortText(200).min(1).optional(),
    code: shortText(40).nullable().optional(),
    description: shortText(10000).optional(),
    fields: fieldValuesSchema.optional(),
  }),

  /** Impact d'une migration vers une autre version publiée de la même méthode (UC-14). */
  /**
   * `toKey` (facultatif, stu-C2, REV-ST-1) : changer de méthode vers une copie de la méthode du projet (filiation par clé,
   * `MethodVersionSummary.derivedFromKey`) ; absent, ou égal à la clé du projet = même méthode, nouvelle version. Une
   * installation plus ancienne refuse ce paramètre (schéma strict) : mettre à jour le point d'abord, puis les postes.
   */
  'projects.migrationPlan': z.strictObject({ id: idSchema, toVersion: z.string().min(1).max(32), toKey: methodTargetKey.optional(), resolutions: leftBehindResolutions.optional(), back: idSchema.optional() }),
  /** Migration acceptée explicitement ; `stateMappings[typeKey][ancienÉtat] = nouvelÉtat`. */
  'projects.migrate': z.strictObject({
    id: idSchema,
    rev: revSchema,
    toVersion: z.string().min(1).max(32),
    /** Méthode cible quand elle n'est pas celle du projet (stu-C2) : copie descendante de la méthode du projet. */
    toKey: methodTargetKey.optional(),
    /**
     * SEC-D-7 : une méthode n'a pas 200 types ni un type 200 états ; les clés sont bornées comme les clés de
     * champs. `z.record` ne borne pas le nombre de clés : la cardinalité est contrôlée par `refine`.
     */
    stateMappings: z
      .record(
        z.string().max(200),
        z.record(z.string().max(200), z.string().max(200)).refine((m) => Object.keys(m).length <= 200, 'Trop de correspondances pour un type.'),
      )
      .refine((m) => Object.keys(m).length <= 200, 'Trop de types en correspondance d’états.')
      .optional(),
    acceptDataLoss: z.boolean().optional(),
    /** SM-26 : décision de chaque élément nouveau resté derrière le projet (`‹sorte›:‹identifiant›` → « complete » ou « not_applicable »). */
    resolutions: leftBehindResolutions.optional(),
    /** D-1091 : changement de version que ce passage défait ; la cible est alors la version quittée à ce moment-là, même archivée ou d'origine. */
    back: idSchema.optional(),
  }),
  /** D-783 : espaces que le projet a déjà, et ceux qu'il peut recevoir. Lecture. */
  'projects.spaces': z.strictObject({ id: idSchema }),
  /** D-783 : ce que l'ajout ferait. Rien n'est écrit. */
  'projects.spacePlan': z.strictObject({ id: idSchema, spaces: spaceIds, scope: spaceScope }),
  /** D-783 : prépare la version de la méthode, la publie et y fait passer le projet, en une fois. */
  'projects.addSpaces': z.strictObject({ id: idSchema, rev: revSchema, spaces: spaceIds, scope: spaceScope }),
  /** D-915 : ce que l'ajout d'un champ ferait. Rien n'est écrit. */
  'projects.fieldPlan': z.strictObject({ id: idSchema, field: addedField, scope: spaceScope.optional() }),
  /** D-915 : ajoute un champ à une fiche du projet ; même chemin que `projects.addSpaces`. */
  'projects.addField': z.strictObject({ id: idSchema, rev: revSchema, field: addedField, scope: spaceScope }),
  'projects.migrations': z.strictObject({ id: idSchema }),
  /** SM-26 : décisions prises sur les éléments restés derrière le projet, toutes gardées (la première n'est jamais effacée). */
  'projects.resolutions': z.strictObject({ id: idSchema }),
  /** SM-26 : changer la décision d'un élément déjà tranché (par la personne qui l'a prise) ; une ligne de plus, rien n'est effacé. */
  'projects.resolveLeftBehind': z.strictObject({ id: idSchema, rev: revSchema, key: z.string().min(3).max(240), decision: z.enum(['complete', 'not_applicable']) }),
  /** Clôture (UC-22) : prérequis, décision humaine, bilan obligatoire. */
  'projects.closureOverview': z.strictObject({ id: idSchema }),
  'projects.close': z.strictObject({
    id: idSchema,
    rev: revSchema,
    kind: z.enum(['approved', 'approved_with_reserves', 'derogation']),
    comment: shortText(10000).min(1),
    reserves: shortText(5000).optional(),
    received: receivedDecision.optional(),
  }),
  'projects.reopen': z.strictObject({ id: idSchema, rev: revSchema, reason: shortText(2000).min(1) }),
  'projects.archive': z.strictObject({ id: idSchema, rev: revSchema }),
  'projects.unarchive': z.strictObject({ id: idSchema, rev: revSchema }),

  /** Références (UC-19) : instantanés immuables, liés le cas échéant à un changement approuvé. */
  'baselines.list': z.strictObject({ projectId: idSchema }),
  'baselines.capture': z.strictObject({ projectId: idSchema, label: shortText(200).min(1), changeId: idSchema.optional() }),
  /** `typeKeys` : types de la vue du planning, pour le planning de la référence (`plan`) seulement ; tous par défaut. */
  'baselines.compare': z.strictObject({ projectId: idSchema, baselineId: idSchema, typeKeys: z.array(methodLocalKey).max(200).optional() }),

  /** Phases et jalons (UC-09, UC-20). */
  'phases.overview': z.strictObject({ projectId: idSchema }),
  'phases.decide': z.strictObject({
    projectId: idSchema,
    rev: revSchema,
    phaseKey: methodLocalKey,
    /**
     * Identifiant d'un point de validation de l'étape (SM-14) : la décision porte sur ce point, jamais sur la sortie. Absent : décision
     * de la sortie de l'étape, comme avant. Un poste ou un point sans ce paramètre le refuse (schéma strict).
     */
    pointKey: MethodElementIdSchema.optional(),
    kind: z.enum(MILESTONE_DECISIONS),
    comment: shortText(5000).optional(),
    reserves: shortText(5000).optional(),
    received: receivedDecision.optional(),
  }),
  /**
   * Planifie (ou déplanifie avec `null`) la date prévue du jalon de sortie d'une phase non passée. Contrôle de version (audit du 2026-12-11,
   * DATA-08, US-010, D-351) : `previousPlannedEnd` est la date prévue que l'écran montrait ; si elle a changé entre-temps, refus `CONFLICT`
   * qui dit la date actuelle, sans rien écrire (jamais « la dernière écriture gagne »).
   */
  'phases.plan': z.strictObject({
    projectId: idSchema,
    phaseKey: methodLocalKey,
    plannedEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ.').nullable(),
    previousPlannedEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ.').nullable(),
  }),
  /** Crée ce que la méthode prévoit d'office à l'étape en cours et qui n'a jamais été créé (D-767) : projet neuf, ou reprise à la demande. */
  'phases.createExpected': z.strictObject({ projectId: idSchema }),
  /**
   * Attribue (ou retire avec `person: null`) un rôle de projet de la méthode (ADR-R7) : information
   * seulement ; tracé dans l'historique du projet.
   */
  'phases.assignRole': z.strictObject({
    projectId: idSchema,
    roleKey: z.string().min(1).max(64),
    person: shortText(200).nullable(),
    /**
     * Absence datée du titulaire (mandat D-288, j4a ; D-297), ajout seul. `{ from, to }` la déclare (dates `AAAA-MM-JJ`, bornes
     * comprises) ; `{ withdraw }` la marque retirée. L'appel n'écrit que l'absence : `person` est le titulaire actuel. Depuis
     * jalons-suites, c'est `absenceRecord` (calculé au poste d'origine) qui fait foi : `holder` et `delegates`, facultatifs, sont ce que
     * l'appelant voit, seulement comparés (différents : refus) ; une opération d'avant, qui ne porte qu'eux, est rejouée avec eux.
     */
    absence: z
      .union([
        z.strictObject({
          from: z.string().max(10),
          to: z.string().max(10),
          // Facultatifs depuis jalons-suites (mandat D-288) : le relevé est calculé au poste d'origine (`absenceRecord`) ; envoyés, ils
          // sont comparés à ce relevé (différents : refus), comme avant.
          holder: z.strictObject({ person: shortText(200), accountId: idSchema.nullable().optional() }).optional(),
          delegates: z
            .array(z.strictObject({ roleKey: z.string().min(1).max(64), label: shortText(200), person: shortText(200).nullable(), accountId: idSchema.nullable().optional() }))
            .max(50)
            .optional(),
        }),
        z.strictObject({ withdraw: idSchema }),
      ])
      .optional(),
    /**
     * Relevé d'une absence déclarée (mandat D-288, jalons-suites ; ajout seul) : titulaire et délégataires prévus **calculés au poste
     * d'origine** par la règle unique (`delegatesAt`) et ajoutés par le noyau aux paramètres journalisés de l'opération
     * (`JOURNAL_ADDABLE_KEYS`) ; le point et le rejeu reçu l'écrivent tel quel, jamais recalculé. Envoyé par un appelant, il est
     * seulement comparé au relevé calculé (différent : `CONFLICT`).
     */
    absenceRecord: z
      .strictObject({
        holder: z.strictObject({ person: shortText(200), accountId: idSchema.nullable() }),
        delegates: z
          .array(z.strictObject({ roleKey: z.string().min(1).max(64), label: shortText(200), person: shortText(200).nullable(), accountId: idSchema.nullable() }))
          .max(50),
      })
      .optional(),
  }),
  /** Retour arrière d'une migration, possible tant que rien n'a été modifié depuis. */
  'projects.revertMigration': z.strictObject({ id: idSchema, rev: revSchema, migrationId: idSchema }),

  'items.list': z.strictObject({
    projectId: idSchema,
    /** SEC-D-7 : les types d'une méthode ; `ids` jusqu'à la taille d'un import complet (`IMPORT_MAX_ROWS`). */
    typeKeys: z.array(z.string().max(200)).max(500).optional(),
    ids: z.array(idSchema).max(5000).optional(),
    includeDeleted: z.boolean().optional(),
  }),
  'items.get': z.strictObject({ id: idSchema }),
  'items.create': z.strictObject({
    projectId: idSchema,
    typeKey: methodLocalKey,
    title: shortText(500).min(1),
    fields: fieldValuesSchema.optional(),
    /** Phase de rattachement ; par défaut la phase courante du projet. */
    phase: methodLocalKey.nullable().optional(),
    /** Document attendu de la méthode que porte l'élément (SM-17) ; refusé si la méthode du projet ne le demande pas. */
    methodElement: MethodElementIdSchema.optional(),
    /** Parent dans le découpage du projet (BAO-2) : un élément du même projet, non supprimé ; absent : à la racine. */
    parentId: idSchema.optional(),
  }),
  'items.update': z.strictObject({
    id: idSchema,
    rev: revSchema,
    title: shortText(500).min(1).optional(),
    /** Correctif partiel : clé absente = inchangé ; `null` = effacer la valeur. */
    fields: fieldValuesSchema.optional(),
    phase: methodLocalKey.nullable().optional(),
    undo: undoSchema.optional(),
  }),
  /** Fiches enregistrées que l'application ne sait plus lire : dites à l'écran, jamais tues. */
  'items.unreadable': z.strictObject({ projectId: idSchema }),
  'items.availableTransitions': z.strictObject({ id: idSchema }),
  /** La même lecture pour les lignes d'un tableau ; un élément introuvable est absent de la réponse. */
  'items.listTransitions': z.strictObject({ ids: z.array(idSchema).min(1).max(TRANSITIONS_MAX) }),
  'items.transition': z.strictObject({
    id: idSchema,
    rev: revSchema,
    to: methodLocalKey,
    comment: shortText(2000).optional(),
    /** Dérogation justifiée à des conditions non remplies (transition déclarée `derogable`). */
    derogation: z.strictObject({ reason: shortText(2000).min(1) }).optional(),
    /** Réponses aux champs demandés par ce passage (`TransitionOption.ask`, D-596), écrites avec le statut ; tout autre champ est refusé. */
    fields: fieldValuesSchema.optional(),
    /** Place de la carte dans sa nouvelle colonne (D1A) ; absent : elle garde son rang. */
    rank: rankSchema.optional(),
    undo: undoSchema.optional(),
  }),
  /**
   * Annule le dernier changement de statut d'un élément (D-605) : la personne qui l'a fait, sur ce poste, dans les dix minutes. Le statut
   * d'avant revient sans repasser par les conditions de la méthode ; le Journal garde les deux passages. `to` : statut auquel le geste
   * veut revenir ; un autre passage a eu lieu entre-temps : refusé (`CONFLICT`), rien n'est écrit.
   */
  'items.undoTransition': z.strictObject({ id: idSchema, rev: revSchema, to: methodLocalKey.optional() }),
  /** Change la place d'une carte sans toucher à son contenu (D1A) : ni `rev`, ni dates, ni auteur ; rang identique : rien d'écrit. */
  'items.reorder': z.strictObject({ id: idSchema, rank: rankSchema }),
  /** Change le parent d'un élément (BAO-2) : ni `rev`, ni dates, ni auteur, comme `items.reorder` ; `null` : à la racine. */
  'items.setParent': z.strictObject({ id: idSchema, parentId: idSchema.nullable() }),
  /** Place d'un élément parmi les lignes du planning (D-945) : rang (`null` : celui de sa référence) et, s'il est donné, parent, ensemble. */
  'items.setPlanPlace': z.strictObject({ id: idSchema, parentId: idSchema.nullable().optional(), planRank: rankSchema.nullable() }),
  /**
   * Avancement réel d'un élément (D-333) : pourcentage achevé, début réel, fin réelle, écrits ensemble (les trois valeurs voulues, `null` : vide).
   * Ni `rev`, ni dates, ni auteur de la fiche, comme `items.setParent` (une fiche ouverte ailleurs s'enregistre encore). Règles : `actual-progress.ts`.
   */
  'items.setProgress': z.strictObject({
    id: idSchema,
    percentComplete: z.number().int('Le pourcentage achevé est un nombre entier.').min(0, 'Le pourcentage achevé va de 0 à 100.').max(100, 'Le pourcentage achevé va de 0 à 100.'),
    actualStart: actualDate.nullable(),
    actualEnd: actualDate.nullable(),
  }),
  /**
   * Contrainte de date, date limite (D-555 ; `null` : aucune), demi-journées (D-1368) et arrêts (D-1555) d'un élément ; un paramètre absent reste comme il est. Ni `rev`,
   * ni dates, ni auteur de la fiche, comme `items.setProgress` ; aucune date de la tâche ne change. Règles : `task-constraint.ts`, `day-halves.ts`.
   */
  'items.setScheduling': z.strictObject({
    id: idSchema,
    constraint: z.strictObject({ type: z.enum(CONSTRAINT_TYPES), date: actualDate.nullable() }).nullable().optional(),
    deadline: actualDate.nullable().optional(),
    /** Commence l'après-midi (`start`), finit à midi (`end`). */
    halves: z.strictObject({ start: z.boolean(), end: z.boolean() }).optional(),
    /** Arrêts (D-1555) : premier et dernier jour sans travail ; liste vide : aucun. */
    pauses: z.array(z.strictObject({ from: actualDate, to: actualDate })).max(PAUSES_MAX, PAUSE_TOO_MANY).optional(),
  }),
  'items.delete': z.strictObject({ id: idSchema, rev: revSchema }),
  'items.restore': z.strictObject({ id: idSchema, rev: revSchema }),

  'links.list': z.strictObject({
    projectId: idSchema,
    itemId: idSchema.optional(),
    /** SEC-D-7 : comme `links.create` — une nature plus longue ne peut correspondre à aucun lien. */
    kind: z.string().max(64).optional(),
    /** Inclure aussi les liens d'autres projets qui visent un objet de ce projet (dépendances entrantes). */
    includeIncoming: z.boolean().optional(),
  }),
  'links.create': z.strictObject({
    projectId: idSchema,
    fromId: idSchema,
    toId: idSchema,
    kind: z.string().min(1).max(64),
    /** GANTT-LIENS (D-258, CH-128) : type et décalage d'une dépendance ; absents = « fin → début, 0 jour ». Bornes contrôlées par le service. */
    dependencyType: z.string().max(8).optional(),
    lagDays: z.number().optional(),
  }),
  /** GANTT-LIENS (D-258, CH-128) : change le type ou le décalage d'une dépendance, au moins l'un des deux ; le lien garde son identifiant. */
  'links.update': z.strictObject({ id: idSchema, dependencyType: z.string().max(8).optional(), lagDays: z.number().optional() }),
  'links.delete': z.strictObject({ id: idSchema }),

  'proposals.list': z.strictObject({
    projectId: idSchema,
    status: z.array(z.enum(PROPOSAL_STATUSES)).max(PROPOSAL_STATUSES.length).optional(),
    /** SEC-D-7 : comme `sourceKind` à l'écriture (`proposalSource`). */
    sourceKind: z.string().max(64).optional(),
    sourceId: idSchema.optional(),
  }),
  /**
   * Proposition soumise à validation humaine (D-08). `kind` (P3-6, D2-8) : `create` (défaut) crée un objet à
   * l'acceptation ; `update` modifie le titre ou des champs d'un objet existant ; `transition` le fait changer d'état.
   * Pour `update` et `transition`, `baseRev` est la révision lue par l'auteur de la proposition : une révision différente
   * est refusée (`CONFLICT`) ; les valeurs attendues avant sont lues par le noyau.
   */
  /**
   * Union discriminée par `kind` (absent : création) : une erreur nomme le champ fautif (revue P3-6, P36-9). La source
   * lisible (`Proposal.sourceLabel`) n'est jamais un paramètre : elle vient de l'opération de service en cours.
   */
  'proposals.create': z.discriminatedUnion('kind', [
    z.strictObject({
      ...proposalSource,
      kind: z.literal('create').optional(),
      targetTypeKey: methodLocalKey,
      payload: z.strictObject({ title: shortText(500).min(1), fields: fieldValuesSchema.optional() }),
    }),
    z.strictObject({
      ...proposalSource,
      kind: z.literal('update'),
      itemId: idSchema,
      baseRev: z.number().int().min(1),
      payload: z.strictObject({ title: shortText(500).min(1).optional(), fields: fieldValuesSchema.optional() }),
    }),
    z.strictObject({ ...proposalSource, kind: z.literal('transition'), itemId: idSchema, baseRev: z.number().int().min(1), to: z.string().min(1).max(64) }),
  ]),
  /** Validation humaine : l'appelant est l'acteur courant. `overrides` = acceptation avec modification. */
  'proposals.accept': z.strictObject({
    id: idSchema,
    overrides: z.strictObject({ title: shortText(500).min(1).optional(), fields: fieldValuesSchema.optional() }).optional(),
    note: shortText(2000).optional(),
  }),
  'proposals.reject': z.strictObject({ id: idSchema, note: shortText(2000).optional() }),

  'history.list': z
    .strictObject({
      /**
       * TL2 (lecture seule) : ne garder que ces genres d'événement (`entity_kind`), filtrés **dans la requête, avant la borne** `limit`.
       * 1 à 16 genres, sans doublon, pris dans `HISTORY_KINDS` (les genres écrits par le code) ; toute autre entrée est refusée en
       * entier. Absent : comportement inchangé. La forme du résultat ne change pas.
       */
      kinds: z
        .array(z.enum(HISTORY_KINDS))
        .min(1)
        .max(16)
        .refine((k) => new Set(k).size === k.length, 'Un genre d’événement ne se répète pas.')
        .optional(),
      projectId: idSchema.optional(),
      entityId: idSchema.optional(),
      /** Événements de plusieurs éléments en une seule lecture (D-666), du plus récent au plus ancien ; la borne `limit` porte sur l'ensemble. */
      entityIds: z.array(idSchema).min(1).max(5000).optional(),
      limit: z.number().int().min(1).max(1000).optional(),
      beforeSeq: z.number().int().optional(),
      /**
       * Avec `projectId` : ajoute les événements des liens d'autres projets qui visent ce projet (dépendances
       * entrantes, EC-14) ; lus depuis l'événement unique du projet aval, qui garde son `projectId`.
       */
      includeIncomingLinks: z.boolean().optional(),
      /** Seulement les exceptions justifiées (changements de statut, jalons, clôture) ; filtrées dans la requête, avant la borne `limit`. */
      derogations: z.literal(true).optional(),
    })
    .optional(),
} as const;

export interface CoreResults {
  'app.info': AppInfo;
  'app.components': ShippedComponents | null;
  /** `opening` : réouverture du dernier espace encore en cours de mise à jour (EC-25), sinon `null`. */
  /** `reopening` : réouverture du démarrage annoncée et pas encore terminée (sa fin est signalée par `workspace.opening` à `null`). */
  /**
   * `settingsRepaired` (FSE-09, audit du 21/12/2026) : réglages du poste trouvés abîmés au lancement : `copy` = repris de leur copie
   * de secours, `reset` = remis aux valeurs par défaut ; absent ou `null` : rien d'abîmé.
   */
  'app.startup': { lastWorkspace: string | null; reopenError: PosErrorData | null; opening: WorkspaceOpening | null; reopening: boolean; settingsRepaired?: 'copy' | 'reset' | null };
  'profile.get': Actor;
  'profile.update': Actor;
  'profile.nameStatus': NameStatus;
  'profile.confirmName': NameStatus;
  'workspace.current': WorkspaceInfo | null;
  'workspace.recent': RecentWorkspace[];
  'workspace.suggestDirectory': string;
  'workspace.create': WorkspaceInfo;
  'workspace.open': WorkspaceInfo;
  'workspace.keyStatus': { passwordSet: boolean; remembered: boolean; protection: 'os' | 'none' };
  'workspace.rememberOnStation': { passwordSet: boolean; remembered: boolean; protection: 'os' | 'none' };
  'workspace.setPassword': { passwordSet: true; remembered: boolean; protection: 'os' | 'none' };
  'workspace.stationProtection': { protection: 'os' | 'none'; canRemember: boolean };
  'workspace.recoveryStatus': RecoveryStatus;
  'workspace.recoveryPrepare': RecoverySheet & { words: string[]; workspaceName: string };
  'workspace.recoveryConfirm': RecoveryStatus;
  'workspace.recoveryRemove': RecoveryStatus;
  'workspace.openWithRecovery': WorkspaceInfo;
  'workspace.recoverySetPassword': { passwordSet: true; remembered: boolean; protection: 'os' | 'none' };
  'workspace.lockSettings': { afterMinutes: number | null };
  'workspace.setLockAfter': { afterMinutes: number | null };
  'workspace.close': null;
  'workspace.cancelOpening': { cancelled: boolean };
  'workspace.forgetRecent': RecentWorkspace[];
  'workspace.rename': WorkspaceInfo;
  'workspace.mounts': StationMounts;
  'workspace.allowMount': StationMounts;
  'workspace.forgetMount': StationMounts;
  'methods.list': MethodVersionSummary[];
  'methods.get': MethodVersionRecord;
  'methods.validate': { issues: Issue[] };
  'methods.createDraft': MethodVersionRecord;
  'methods.updateDraft': MethodVersionRecord;
  'methods.deleteDraft': null;
  'methods.publish': MethodVersionRecord;
  'methods.archiveDraft': ArchivedDraft;
  'methods.restoreDraft': MethodVersionRecord;
  'methods.archivedDrafts': ArchivedDraft[];
  'methods.deprecate': MethodVersionRecord;
  'methods.reinstate': MethodVersionRecord;
  /** `warnings` : problèmes des blocs de modules, signalés sans refuser l'import (EC-15). */
  'methods.importDefinition': { record: MethodVersionRecord; created: boolean; warnings?: Issue[] };
  'projects.list': ProjectSummary[];
  'projects.get': ProjectDetail;
  'projects.columnValues': ModuleColumnValues;
  'projects.create': Project;
  'projects.update': Project;
  'projects.migrationPlan': MigrationPlan;
  'projects.migrate': { project: Project; migration: MigrationRecord };
  'projects.spaces': ProjectSpacesOverview;
  'projects.spacePlan': ProjectSpacePlan;
  'projects.addSpaces': { project: Project; migration: MigrationRecord };
  'projects.fieldPlan': ProjectFieldPlan;
  'projects.addField': { project: Project; migration: MigrationRecord };
  'projects.migrations': MigrationRecord[];
  'projects.resolutions': LeftBehindRecord[];
  'projects.resolveLeftBehind': Project;
  'projects.revertMigration': Project;
  'projects.closureOverview': ClosureOverview;
  'projects.close': Project;
  'projects.reopen': Project;
  'projects.archive': Project;
  'projects.unarchive': Project;
  'projects.delete': Project;
  'projects.restore': Project;
  'baselines.list': Baseline[];
  'baselines.capture': Baseline;
  'baselines.compare': BaselineComparison;
  'phases.overview': PhaseOverview;
  'phases.decide': PhaseOverview;
  'phases.plan': PhaseOverview;
  'phases.createExpected': PhaseOverview;
  'phases.assignRole': PhaseOverview;
  'items.list': Item[];
  'items.get': Item;
  'items.create': Item;
  'items.update': Item;
  'items.unreadable': UnreadableItem[];
  'items.availableTransitions': TransitionOption[];
  'items.listTransitions': { id: string; options: TransitionOption[] }[];
  'items.transition': Item;
  'items.undoTransition': Item;
  'items.reorder': Item;
  'items.setParent': Item;
  'items.setProgress': Item;
  'items.setScheduling': Item;
  'items.setPlanPlace': Item;
  'items.delete': Item;
  'items.restore': Item;
  /** `toEnd` (additif, lot L5) : extrémité de remplacement servie quand l'objet cible est absent de la copie détenue. */
  'links.list': Link[];
  'links.create': Link;
  'links.update': Link;
  'links.delete': null;
  'proposals.list': Proposal[];
  'proposals.create': Proposal;
  'proposals.accept': { proposal: Proposal; item: Item };
  'proposals.reject': Proposal;
  'history.list': HistoryEvent[];
}

export type CoreApi = ModuleApi<typeof coreParams, CoreResults>;
