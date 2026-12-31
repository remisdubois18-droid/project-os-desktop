/**
 * CONTRAT DE MODULE « providers » — responsable : session de domaine AP (UC-40, UC-41), depuis le 2026-10-20 ; le chemin de
 * transcription locale (`providers.transcribe`, UC-31) reste au chantier M. Les méthodes de ce module sont préfixées par
 * `providers.`. Une tranche à la fois (registre) ; journal des contrats écrit par la coordination.
 * Décisions R-18, R-19, R-26, R-27 ; régime des écritures : RC-01 (`docs/coordination/REGISTRE_DECISIONS.md`).
 *
 * Principes :
 * - catalogue de fournisseurs décrits (`core/providers/catalog.ts`), chacun avec son état (« conçu », « testé sur
 *   serveur simulé », « vérifié sur un compte réel ») ; **un fournisseur conçu n'est jamais activable** ;
 * - une **connexion** (réglage d'un fournisseur dans l'espace) est désactivée par défaut ; elle ne s'active qu'après un
 *   test de connexion réussi sur son réglage courant et l'accord explicite sur les données envoyées et leur
 *   destination ; tout changement d'adresse ou de modèle la désactive (nouvel accord) ;
 * - la clé est gardée dans le **coffre du poste** (`providers/<connexion>`), jamais dans l'espace, une sauvegarde ou un
 *   export ; l'API ne rend jamais sa valeur, seulement sa présence ;
 * - un assistant n'envoie que les données montrées par `providers.preview` (empreinte vérifiée par `providers.run`) et
 *   ne crée que des **propositions** (D-08), validées ou rejetées par un humain avec `proposals.accept`/`reject` ;
 * - aucun appel réseau sans action explicite (test, liste des modèles, envoi) ; aucun modèle figé ; coûts et limites
 *   jamais inventés (« inconnu » sauf saisie) ;
 * - assistants « Projet » et « Administration » (UC-41, fiche `assistants-projet-admin`) : `providers.askPreview`,
 *   `providers.ask`, `providers.askRuns` (moteurs : `backend/modules/providers/ask-service.ts`). Le serveur assemble le contexte : l'écran ne donne que la question
 *   et le périmètre ; une demande porte sur un seul projet ou sur l'espace, jamais les deux. Les traces de ces demandes
 *   (`askRuns`) ne portent ni question, ni réponse, ni référence, ni identifiant de proposition, ni avertissement libre.
 */
import { z } from 'zod';
import type { ProviderDescriptor, TranscriptionResult } from '../../providers/catalog';
import type { ProviderStatus, RealAccountVerification } from '../../providers/status';
import type { AssistantDefinition, AssistantKind } from '../../providers/assistants';
import type { AskAssistantDefinition, AskAssistantKind, AskTaskKey } from '../../providers/ask';
import type { DataKind } from '../../providers/consent';
import type { DataClassKey } from '../../providers/data-classes';
import type { AiEstimate, AiSpeed } from '../../providers/measure';
import type { AssistantErrorKind, AssistantUsage, CapabilitySource, ModelCapabilityKey } from '../../providers/protocols';
import { ASSISTANT_KINDS } from '../../providers/assistants';
import { ADMIN_ASK_TASKS, ASK_ASSISTANT_KINDS, ASK_HISTORY_ANSWER_MAX, ASK_HISTORY_MAX, ASK_PERIMETER_TYPES_MAX, ASK_QUESTION_MAX, MEETING_SUMMARY_TASKS, PORTFOLIO_ASK_TASKS, PROJECT_ASK_TASKS } from '../../providers/ask';
import { KEY_SERVICE_IDS } from '../../providers/key-services';
import { MODEL_CAPABILITY_KEYS } from '../../providers/protocols';
import type { Proposal } from '../entities';
import { idSchema, noParams, revSchema, type ModuleApi } from './common';

const capabilitySchema = z.strictObject({
  value: z.union([z.boolean(), z.number().int().min(0).max(100_000_000), z.null()]),
  source: z.enum(['declared-by-provider', 'declared-by-user', 'measured', 'unknown']),
});

/** Modèle saisi ou lu, avec sa matrice de capacités (jamais supposée). */
const modelEntrySchema = z.strictObject({
  id: z.string().trim().min(1).max(200),
  label: z.string().max(200).nullable().optional(),
  source: z.enum(['listed', 'manual']),
  capabilities: z.partialRecord(z.enum(MODEL_CAPABILITY_KEYS), capabilitySchema).optional(),
});
export type ProviderModelEntry = z.infer<typeof modelEntrySchema>;

const optionsSchema = z.strictObject({
  /** Nombre maximal de jetons produits par réponse (exigé par certaines API). */
  maxTokens: z.number().int().min(16).max(200_000).optional(),
  /** Délai maximal d'une requête, en secondes. */
  timeoutSeconds: z.number().int().min(1).max(600).optional(),
  /** Azure : version d'API saisie (aucune valeur supposée). */
  apiVersion: z.string().trim().max(40).optional(),
  /** Accord explicite pour une liaison http (non chiffrée) hors du poste. */
  allowInsecure: z.boolean().optional(),
  /** Coûts et limites saisis par l'utilisateur à partir des informations du fournisseur (jamais inventés). */
  costNote: z.string().trim().max(2000).optional(),
  /** Modèles saisis ou lus, et capacités déclarées ou mesurées. */
  models: z.array(modelEntrySchema).max(500).optional(),
  /** Transcription : modèle dont le service a refusé la réponse avec les heures (D-1255). */
  untimedModel: z.string().trim().max(200).optional(),
  /** Modèle exécuté ailleurs que sur ce poste : hôte dit par le logiciel du poste (D-1485). Écrit par le test ou l'envoi, jamais par l'écran. */
  runsAt: z.string().trim().max(200).optional(),
});
export type ProviderOptions = z.infer<typeof optionsSchema>;

const labelParam = z.string().trim().min(1).max(200);
const urlParam = z.string().trim().min(1).max(2000);

const assistantInput = {
  configId: idSchema,
  projectId: idSchema,
  assistant: z.enum(ASSISTANT_KINDS),
  /** Type d'objet des propositions (trait attendu par l'assistant). */
  targetTypeKey: z.string().min(1).max(80),
  /**
   * Texte saisi, collé ou transcrit (compte rendu, transcription) : c'est ce qui est envoyé. Au-delà de 20 000
   * caractères, il est découpé en parties envoyées une à une (mission 2, D2-7) ; 200 000 caractères au plus.
   */
  text: z.string().trim().min(1).max(200_000),
  /** Objet source facultatif (ex. la réunion), relié aux objets créés par validation. */
  sourceItemId: idSchema.optional(),
};

/** Question posée à un assistant (4 000 caractères au plus). */
const askQuestion = z.string().trim().min(1).max(ASK_QUESTION_MAX);
/**
 * Périmètre d'une demande de projet : types d'objet choisis à l'envoi (un appel de lecture par type, D9). Seuls les
 * types que le compte liste en entier sont envoyés (moteur T1) ; les classes (T15) et sources (T18) s'ajouteront ici.
 */
const askPerimeter = z.strictObject({
  typeKeys: z
    .array(z.string().min(1).max(80))
    .min(1)
    .max(ASK_PERIMETER_TYPES_MAX)
    .refine((keys) => new Set(keys).size === keys.length, 'Un type figure deux fois dans le périmètre.'),
});
/**
 * Échanges précédents d'une conversation avec l'assistant Projet (chantier ASSISTANT-IA-CLAUDE) : du plus ancien au plus
 * récent, tels que l'écran les a reçus. Ils partent dans la même demande, neutralisés et bornés par le serveur
 * (`context-pack.ts`), et entrent dans l'empreinte de l'aperçu comme le reste du corps envoyé.
 *
 * `sources` (assistant « Tous les projets ») : sources vérifiées de cette réponse, `ref` et `label` d'`AskSourceRef`. Un repère
 * (« T-1 ») vaut pour sa seule demande : dans l'échange rappelé, le serveur le remplace par ce qu'il désignait alors.
 */
const askHistory = z
  .array(
    z.strictObject({
      question: z.string().trim().min(1).max(ASK_QUESTION_MAX),
      answer: z.string().max(ASK_HISTORY_ANSWER_MAX),
      sources: z.array(z.strictObject({ ref: z.string().min(1).max(200), label: z.string().max(2000) })).max(200).optional(),
    }),
  )
  .max(ASK_HISTORY_MAX);
/** Demande à l'assistant Projet : un seul projet. */
const askProjectInput = {
  configId: idSchema,
  assistant: z.literal('project'),
  task: z.enum(PROJECT_ASK_TASKS),
  projectId: idSchema,
  perimeter: askPerimeter,
  question: askQuestion,
  history: askHistory.optional(),
};
/** Demande à l'assistant Administration : l'espace, jamais un projet (aucun `projectId`). */
const askAdminInput = {
  configId: idSchema,
  assistant: z.literal('administration'),
  task: z.enum(ADMIN_ASK_TASKS),
  question: askQuestion,
};
/** Demande à l'assistant « Réunion — résumé » (C1) : la réunion d'un projet ; le texte envoyé est celui que le serveur retient. */
const askMeetingSummaryInput = {
  configId: idSchema,
  assistant: z.literal('meeting-summary'),
  task: z.enum(MEETING_SUMMARY_TASKS),
  projectId: idSchema,
  meetingId: idSchema,
};
/**
 * Demande à l'assistant « Tous les projets » (US-049, D-354) : l'espace, jamais un projet ; le serveur choisit ce qui part
 * (état de chaque projet en cours, éléments trouvés pour la question). Conversation comme pour l'assistant Projet.
 */
const askPortfolioInput = {
  configId: idSchema,
  assistant: z.literal('portfolio'),
  task: z.enum(PORTFOLIO_ASK_TASKS),
  question: askQuestion,
  history: askHistory.optional(),
};
const askFingerprint = z.string().min(1).max(128);

export const providersParams = {
  /** Catalogue : fournisseurs décrits, état, activabilité, capacités ; assistants disponibles. */
  'providers.catalog': noParams,
  /** Connexions de l'espace (retirées comprises sur demande). */
  'providers.list': z.strictObject({ includeArchived: z.boolean().optional() }).optional(),
  'providers.get': z.strictObject({ id: idSchema }),
  /**
   * État du moteur de transcription du poste (lecture seule, aucune écriture ni historique) : `not_installed` (fichiers
   * du moteur absents), `to_prepare` (présent, connexion à créer, activer ou contrôler de nouveau), `failing` (dernier
   * contrôle en échec, cause rendue) ou `ready` (connexion activée, contrôle réussi sur le réglage courant).
   */
  'providers.localEngine': noParams,
  /**
   * Modèle de transcription du poste (D-334) : téléchargé une fois par poste depuis les adresses épinglées (empreintes
   * contrôlées), ou copié depuis un dossier choisi (poste sans internet). Rend l'état du moteur après installation.
   */
  'providers.localModelDownload': noParams,
  'providers.localModelImport': z.strictObject({ directory: z.string().min(1).max(4096) }),
  /** Avancement de l'installation du modèle en cours (`null` si aucune). */
  'providers.localModelProgress': noParams,
  /** Annule l'installation du modèle en cours (rien n'est gardé). */
  'providers.localModelCancel': noParams,
  /** Nouvelle connexion à un fournisseur du catalogue (désactivée). */
  'providers.create': z.strictObject({
    providerId: z.string().min(1).max(64),
    label: labelParam.optional(),
    baseUrl: urlParam.optional(),
    model: z.string().trim().max(200).optional(),
    options: optionsSchema.optional(),
  }),
  /** Modification (révision optimiste) ; un changement d'adresse ou de modèle désactive la connexion. */
  'providers.update': z.strictObject({
    id: idSchema,
    rev: revSchema,
    label: labelParam.optional(),
    baseUrl: urlParam.optional(),
    model: z.string().trim().max(200).optional(),
    options: optionsSchema.optional(),
  }),
  /** Retrait (désactive, efface la clé du coffre ; historique conservé). */
  'providers.archive': z.strictObject({ id: idSchema, rev: revSchema }),
  /**
   * Enregistre la clé dans le coffre du poste (refus explicite si le poste ne peut pas chiffrer).
   * Plancher de 4 caractères (SEC-C-3) : `scrubSecrets` ne masque jamais un secret plus court — une clé de 1 à 3
   * caractères reviendrait en clair dans un message du fournisseur ; refus avant toute écriture.
   */
  'providers.setKey': z.strictObject({
    id: idSchema,
    key: z.string().min(4, 'La clé fait moins de 4 caractères : elle ne pourrait pas être masquée dans les messages du fournisseur.').max(4000),
  }),
  'providers.clearKey': z.strictObject({ id: idSchema }),
  /**
   * Service branché par clé en une étape (D-318, D-581) : reprend la connexion de ce service (ou la crée, désactivée),
   * enregistre la clé dans le coffre du poste, puis fait comme `providers.chooseModel`. N'active rien.
   */
  'providers.connectKey': z.strictObject({
    providerId: z.enum(KEY_SERVICE_IDS),
    key: z.string().min(4, 'La clé fait moins de 4 caractères : elle ne pourrait pas être masquée dans les messages du fournisseur.').max(4000),
    model: z.string().trim().min(1).max(200).optional(),
    baseUrl: urlParam.optional(),
  }),
  /**
   * Lit la liste des modèles, retient le modèle demandé (sinon celui déjà choisi s'il est toujours offert, sinon le modèle
   * proposé) et lance le test (D-581). N'active rien : l'activation reste `providers.enable`, avec l'accord explicite.
   */
  'providers.chooseModel': z.strictObject({ id: idSchema, model: z.string().trim().min(1).max(200).optional() }),
  /**
   * Compte ChatGPT (D-430) : connexion « ChatGPT (mon compte) » reprise ou créée désactivée, page de connexion d'OpenAI
   * ouverte dans le navigateur du système ; le retour est attendu en arrière-plan (`account.pending`, puis
   * `account.name` ou `account.lastError`). N'active rien.
   */
  'providers.connectChatGpt': noParams,
  /** Abandon d'une connexion ChatGPT en cours. */
  'providers.cancelChatGpt': z.strictObject({ id: idSchema }),
  /**
   * Compte Claude par Claude Code installé sur le poste (D-430) : connexion « Claude (mon compte) » reprise ou créée,
   * modèle (alias « sonnet », « opus », « haiku ») retenu, test lancé. N'active rien.
   */
  'providers.connectClaudeCode': z.strictObject({ model: z.enum(['sonnet', 'opus', 'haiku']).optional() }),
  /** Test de connexion (appel réseau explicite) : liste des modèles si possible, puis courte requête au modèle choisi. */
  'providers.test': z.strictObject({ id: idSchema }),
  /**
   * Vérification complète sur le service réel (D-346, US-043) : test de connexion, puis trois demandes **fictives**
   * (aucune donnée de l'espace) qui passent par les mêmes consignes et la même lecture que l'assistant — question avec
   * sources, changement proposé, actions d'un compte rendu — et contrôlent chaque réponse. Une vérification réussie sur
   * le réglage courant est la preuve datée qui fait dire « vérifié sur un compte réel ». Connexion d'assistant seulement.
   */
  'providers.verify': z.strictObject({ id: idSchema }),
  /**
   * Activation : état testé, test réussi sur le réglage courant, accord explicite sur les données envoyées.
   * `assistants` (tranche T3, D6) : assistants nommés par l'accord d'une connexion d'assistant (`meeting-actions`,
   * `project`, `administration`), au moins un, sans valeur inconnue (`VALIDATION`) ; absent : « Réunion — actions »
   * seul. L'accord écrit porte `assistants` et `kinds` (genres de toutes les tâches de ces assistants). Refusé
   * (`VALIDATION`) pour une connexion de transcription, dont l'accord reste celui d'avant T3.
   */
  'providers.enable': z.strictObject({ id: idSchema, rev: revSchema, consent: z.literal(true), assistants: z.array(z.string().max(64)).max(16).optional() }),
  'providers.disable': z.strictObject({ id: idSchema, rev: revSchema }),
  /** Données exactes qui seraient envoyées, sans envoi ; empreinte à rendre à `providers.run`. */
  'providers.preview': z.strictObject(assistantInput),
  /** Envoi confirmé des données montrées ; crée des propositions en attente (jamais d'objet). */
  'providers.run': z.strictObject({
    ...assistantInput,
    fingerprint: z.string().min(1).max(128),
    /**
     * Texte tiré d'une transcription (module `recordings`) : l'accord d'enregistrement de sa réunion est relu par
     * `recordings.sendAllowed` avant CHAQUE partie et avant de créer les propositions ; retiré → envoi arrêté, rien de
     * reçu n'est conservé (M2R1-M-1, M2R1-M-2).
     */
    recordingGuard: z
      .strictObject({ transcriptId: idSchema, consentId: idSchema })
      .optional(),
  }),
  /**
   * Transcription d'un enregistrement par un moteur externe (mission 2, D2-7) : ne reçoit qu'une **référence**
   * d'enregistrement et le jeton d'un accord d'envoi émis par `recordings` ; sans accord tracé pour cet envoi, refus.
   * Appelée par `recordings.transcribe` (dispatcher) ; rend le texte, sans rien conserver.
   */
  'providers.transcribe': z.strictObject({
    recordingId: idSchema,
    configId: idSchema,
    consentToken: z.string().min(16).max(200),
    /**
     * Moteur embarqué seulement (`local-sherpa`) : fichier WAV décodé (16 kHz mono) écrit par `recordings.transcribe`
     * dans le dossier des enregistrements de l'espace ; absent ou refusé pour un moteur externe.
     */
    localWavPath: z.string().min(1).max(600).optional(),
  }),
  /**
   * Dictée courte (D-1104) : le son préparé par l'écran (WAV 16 kHz mono) est lu par le moteur de ce poste, et par lui seul. Le fichier de travail
   * est effacé aussitôt ; ni son, ni texte, ni trace ne sont gardés. Rend le texte, à relire par la personne.
   */
  'providers.dictate': z.strictObject({ wav: z.instanceof(Uint8Array) }),
  /**
   * Envois d'assistants (réussis et échoués), du plus récent au plus ancien. Seulement les envois de `providers.run`
   * (« Réunion — actions ») : les demandes de `providers.ask` sont listées par `providers.askRuns`.
   */
  'providers.runs': z.strictObject({ projectId: idSchema.optional(), configId: idSchema.optional() }).optional(),
  /**
   * Aperçu d'une demande à l'assistant Projet ou Administration, sans envoi : données exactes qui seraient envoyées
   * (contexte assemblé par le serveur selon les droits du compte), éléments non envoyés, empreinte à rendre à
   * `providers.ask`. Union discriminée par `assistant`.
   */
  'providers.askPreview': z.discriminatedUnion('assistant', [z.strictObject(askProjectInput), z.strictObject(askAdminInput), z.strictObject(askMeetingSummaryInput), z.strictObject(askPortfolioInput)]),
  /**
   * Envoi confirmé d'une demande (empreinte de l'aperçu) ; rend une réponse en texte simple avec ses sources vérifiées,
   * jamais une écriture. Données changées depuis l'aperçu : `CONFLICT`, rien n'est envoyé.
   */
  'providers.ask': z.discriminatedUnion('assistant', [
    z.strictObject({ ...askProjectInput, fingerprint: askFingerprint }),
    z.strictObject({ ...askAdminInput, fingerprint: askFingerprint }),
    z.strictObject({ ...askMeetingSummaryInput, fingerprint: askFingerprint }),
    z.strictObject({ ...askPortfolioInput, fingerprint: askFingerprint }),
  ]),
  /**
   * Texte déjà arrivé d'une demande en cours (D-1395), pour l'écran qui l'attend : ni vérifié, ni gardé. `fingerprint` : celle de
   * la demande envoyée. `null` : rien d'arrivé, un service qui répond d'un bloc, une demande finie, ou un accord retiré entre-temps.
   */
  'providers.askPartial': z.strictObject({ configId: idSchema, fingerprint: askFingerprint }),
  /** Arrête la demande en cours sur une connexion (D-582) : la réponse n'est ni attendue ni gardée. */
  'providers.cancelAsk': z.strictObject({ configId: idSchema }),
  /**
   * Mesure d'une IA de ce poste (D-1397) : deux demandes inventées, rien de l'espace. `projectId` : projet dont on veut le temps
   * attendu. Occupe la connexion comme une demande, et s'arrête par `providers.cancelAsk`.
   */
  'providers.measure': z.strictObject({ configId: idSchema, projectId: idSchema.optional() }),
  /** Mémoire de ce poste, pour conseiller un modèle (D-1397). */
  'providers.stationMemory': noParams,
  /** Consommation du mois en cours par connexion (D-582), d'après les traces d'envoi ; jamais un prix. */
  'providers.usage': noParams,
  /** Traces des demandes de `providers.ask` (sans contenu), du plus récent au plus ancien. */
  'providers.askRuns': z
    .strictObject({ projectId: idSchema.optional(), configId: idSchema.optional(), assistant: z.enum(ASK_ASSISTANT_KINDS).optional() })
    .optional(),
  /**
   * Réponses gardées sur ce poste pour le **seul compte choisi** (jamais un compte passé en paramètre), non effacées,
   * de la plus récente à la plus ancienne. Droits de lecture relus à chaque appel : une réponse dont une lecture n'est
   * plus permise, ou dont le projet n'est plus sur le poste, est rendue masquée (sans contenu).
   */
  'providers.answers': z.strictObject({ projectId: idSchema.optional() }).optional(),
  /** Efface le contenu d'une réponse gardée (auteur seul ; autre compte ou inconnue : `NOT_FOUND`) ; la ligne reste comme trace. */
  'providers.deleteAnswer': z.strictObject({ id: idSchema }),
} as const;

/* ------------------------------------------------------------------ Résultats */

export interface ProviderCatalogEntry extends ProviderDescriptor {
  statusLabel: string;
  /**
   * Dernière vérification complète réussie de ce fournisseur dans cet espace (D-346) : alors `status` vaut `verified` ;
   * `null` sans preuve (l'état reste celui du catalogue).
   */
  verification: RealAccountVerification | null;
  activatable: boolean;
  /** Raison pour laquelle le fournisseur n'est pas activable, sinon `null`. */
  notActivatableReason: string | null;
}

export interface ProviderTestResult {
  id: string;
  configId: string;
  at: string;
  by: string;
  ok: boolean;
  /** Révision de la connexion au début du test. */
  rev: number;
  /** Le test porte sur le réglage courant (adresse, modèle, version d'API, liaison) : seul un tel test réussi permet l'activation. */
  current: boolean;
  /** Étapes du test, lisibles. */
  steps: { label: string; ok: boolean; detail: string }[];
  error: string | null;
  errorKind: AssistantErrorKind | null;
  models: string[];
  durationMs: number;
}

/** Vérification complète d'une connexion d'assistant sur le service réel (D-346), gardée sans aucun texte du fournisseur. */
export interface ProviderVerification {
  id: string;
  configId: string;
  providerId: string;
  at: string;
  by: string;
  /** Tous les contrôles réussis. */
  ok: boolean;
  /** Modèle et destination vérifiés. */
  model: string;
  destination: string;
  /** Adresse de ce poste (IA locale) : « vérifié sur ce poste », jamais « sur un compte réel ». */
  onStation: boolean;
  /** La vérification porte sur le réglage courant (adresse, modèle, version d'API, liaison). */
  current: boolean;
  /** Contrôles, dans l'ordre : textes fixes de Project OS, jamais la réponse du fournisseur. */
  checks: { label: string; ok: boolean; detail: string }[];
  durationMs: number;
}

/** État du moteur de transcription du poste (C2) : le texte de l'écran se compose côté écran. */
export interface LocalModelInstall {
  mode: 'download' | 'import';
  done: number;
  of: number;
}

export interface LocalEngineState {
  /**
   * `model_missing` (D-334) : moteur installé, modèle à télécharger ou à copier depuis un dossier (installateur allégé) ;
   * `not_installed` : moteur lui-même absent (installation incomplète).
   */
  state: 'not_installed' | 'model_missing' | 'to_prepare' | 'failing' | 'ready';
  /** Détail technique (fichiers manquants, cause du dernier échec) : pour le bloc « Détails techniques » seulement. */
  detail: string;
  /** Connexion du moteur du poste (la première non retirée, de préférence l'activée), si elle existe. */
  configId: string | null;
  /** Taille du modèle à installer (octets), annoncée avant le téléchargement. */
  modelBytes?: number;
  /** Installation du modèle en cours, s'il y en a une. */
  modelInstall?: LocalModelInstall | null;
}

export interface ProviderConfig {
  id: string;
  providerId: string;
  providerLabel: string;
  capability: ProviderDescriptor['capability'];
  status: ProviderStatus;
  statusLabel: string;
  label: string;
  baseUrl: string | null;
  model: string | null;
  options: ProviderOptions;
  /** Destination des données (poste ou hors du poste), déduite de l'adresse ; moteur embarqué : « ce poste ». */
  destination: string;
  sendsOutside: boolean;
  /** Moteur embarqué dans l'application (transcription locale, R-34) : aucune adresse ni clé, aucune donnée envoyée. */
  embedded: boolean;
  /** Présence d'une clé dans le coffre du poste (jamais sa valeur). */
  hasKey: boolean;
  /** Une clé existe sur ce poste mais a été saisie pour une autre adresse : jamais envoyée, à ressaisir (R1-M-1). */
  keyToReEnter: boolean;
  /**
   * Connexion par compte (D-430, ChatGPT) : compte connecté (adresse, sinon `null`), connexion en cours (adresse de la
   * page de connexion, à ouvrir ou copier si le navigateur ne l'a pas été) et cause du dernier échec, sans secret.
   */
  account?: { name: string | null; pending: { authorizationUrl: string; expiresAt: string; opened: boolean } | null; lastError: string | null };
  /**
   * Un coffre est en service sur ce poste (CH-87 : trousseau OS, applicatif déclaré — y compris
   * verrouillé : l'écriture rend alors l'erreur dédiée `details.vaultLocked` et l'interface invite à
   * déverrouiller — ou clair sous acceptation tracée). Faux : aucune clé n'est enregistrée.
   */
  vaultAvailable: boolean;
  enabled: boolean;
  /**
   * Accord sur les données envoyées. `assistants` et `kinds` (clés stables de `core/providers/consent.ts`) sont écrits
   * pour une connexion d'assistant à partir de la tranche T3 ; absents dans un accord ancien (lu par la table figée).
   */
  consent: { by: string; at: string; destination: string; dataSent: string[]; assistants?: string[]; kinds?: string[] } | null;
  lastTest: ProviderTestResult | null;
  /** Dernière vérification complète (D-346), réussie ou non ; `null` si aucune. */
  verification: ProviderVerification | null;
  /** Conditions d'activation non remplies (vide : activable). */
  activationBlockers: string[];
  rev: number;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  archivedAt: string | null;
}

/** Résultat d'une connexion en une étape : la connexion, le test lancé et les modèles lus (identifiants). */
export interface AssistantConnection {
  config: ProviderConfig;
  test: ProviderTestResult;
  models: string[];
}

/** Consommation d'une connexion pendant le mois en cours, telle que dite par le service (D-582). */
export interface ProviderUsage {
  configId: string;
  /** Premier jour du mois compté (`AAAA-MM-JJ`). */
  since: string;
  requests: number;
  /** Unités de texte (jetons) envoyées et reçues, somme des demandes qui les ont dites. */
  inputTokens: number;
  outputTokens: number;
  /** Demandes dont le service n'a pas dit la consommation (échec, arrêt, service muet). */
  unknown: number;
}

export interface ProvidersCatalog {
  providers: ProviderCatalogEntry[];
  assistants: AssistantDefinition[];
  /** Assistants interrogés par `providers.ask` (Projet, Administration), leurs tâches et genres de données. */
  askAssistants: AskAssistantDefinition[];
  capabilityLabels: Record<ModelCapabilityKey, string>;
  capabilitySourceLabels: Record<CapabilitySource, string>;
}

export interface AssistantPreview {
  config: { id: string; label: string; providerLabel: string; model: string; destination: string; sendsOutside: boolean };
  assistant: AssistantDefinition;
  target: { key: string; label: string };
  /** Genres de données envoyées. */
  dataSent: string[];
  /** Adresse appelée, en-têtes (secrets masqués) et corps exact envoyé (première partie). */
  request: { method: string; url: string; headers: Record<string, string>; body: string };
  /** Toutes les requêtes envoyées, une par partie du texte (une seule en dessous de 20 000 caractères). */
  requests: { method: string; url: string; headers: Record<string, string>; body: string }[];
  /** Nombre total de caractères envoyés. */
  size: number;
  /** Coûts et limites saisis, sinon « inconnu ». */
  costs: string;
  fingerprint: string;
  /**
   * Genres de source de la tâche que l'accord de la connexion ne couvre pas (tranche T3, `checkPreviewConsent`) : vide
   * si toutes les sources sont couvertes. L'aperçu est admis ; l'envoi depuis une source non couverte est refusé avant
   * tout réseau. Seul l'écran de la réunion l'affiche (O-22).
   */
  consentGaps: DataKind[];
}

export interface AssistantRun {
  id: string;
  configId: string;
  configLabel: string;
  projectId: string;
  assistant: AssistantKind;
  at: string;
  by: string;
  destination: string;
  model: string;
  sentChars: number;
  /** `drafted` : trace d'une ancienne version, brouillons rendus sans créer les propositions ; plus jamais écrit. */
  outcome: 'proposed' | 'drafted' | 'failed';
  error: string | null;
  errorKind: AssistantErrorKind | null;
  proposalIds: string[];
  warnings: string[];
  usage: AssistantUsage | null;
}

export interface AssistantRunResult {
  run: AssistantRun;
  proposals: Proposal[];
}

/** Genre de données envoyé par une demande, par clé stable et libellé. */
export interface AskDataKindEntry {
  key: DataKind;
  label: string;
}

/** Aperçu d'une demande à l'assistant Projet ou Administration (rien n'est envoyé). */
export interface AskPreview {
  config: { id: string; label: string; providerLabel: string; model: string; destination: string; sendsOutside: boolean };
  assistant: { kind: AskAssistantKind; label: string };
  task: { key: AskTaskKey; label: string };
  /** Projet de la demande ; `null` pour l'assistant Administration (l'espace). */
  projectId: string | null;
  /** Genres de données envoyés par cette demande. */
  dataKinds: AskDataKindEntry[];
  /**
   * Classes de données du réglage jointes à cette demande (clés seulement) ; `[]` : le minimum seul, ou assistant que le réglage ne
   * concerne pas. Un changement redemande l'accord sur l'aperçu dans une conversation.
   */
  classes: DataClassKey[];
  /** Éléments envoyés, par type (ou par méthode pour l'Administration), avec leur nombre. */
  sent: { label: string; count: number }[];
  /**
   * Éléments non envoyés, au-delà des bornes : le type et le nombre.
   */
  notSent: { label: string; reason: 'limit'; count: number }[];
  /** Mentions fixes montrées avec l'aperçu. */
  notices: string[];
  /** Valeurs remplacées par des étiquettes, par genre (D-1011) ; `null` : la demande reste sur ce poste, rien n'est masqué. */
  masked: { label: string; count: number }[] | null;
  /** Un projet de la demande veut son aperçu à chaque question (D-1011) ; toujours faux pour une IA de ce poste. */
  mustShow: boolean;
  /** Adresse appelée, en-têtes (secrets masqués) et corps exact envoyé. */
  request: { method: string; url: string; headers: Record<string, string>; body: string };
  /** Nombre total de caractères envoyés. */
  size: number;
  /** Coûts et limites saisis, sinon « inconnu ». */
  costs: string;
  fingerprint: string;
}

/**
 * Trace d'une demande de `providers.ask` : **aucun contenu** (ni
 * question, ni réponse, ni référence, ni identifiant de proposition, ni avertissement libre, ni message du fournisseur) ;
 * seulement assistant, tâche, date, auteur, destination, modèle, issue et compteurs.
 */
export interface AskRun {
  id: string;
  configId: string;
  configLabel: string;
  /** `null` pour l'assistant Administration. */
  projectId: string | null;
  assistant: AskAssistantKind;
  task: AskTaskKey;
  at: string;
  /** Nom de la personne qui a envoyé la demande. */
  by: string;
  /** Destination et modèle au moment de l'envoi (la connexion a pu changer depuis). */
  destination: string;
  model: string;
  outcome: 'answered' | 'failed';
  errorKind: AssistantErrorKind | null;
  counts: { sentChars: number; warnings: number; proposals: number };
  /**
   * Classes de données du réglage parties avec un envoi réussi de l'assistant Projet (AP-FIN-B2 ; D10 d'AP-T15) : clés
   * seulement, jamais une valeur ; `[]` : le minimum seul. `null` : sans objet (Administration, résumé de réunion, échec,
   * trace d'avant `providers.0008_runs_classes`).
   */
  classes: DataClassKey[] | null;
}

/** Source citée par une réponse : `verified` si sa référence figure exactement dans le contexte envoyé. */
export interface AskSourceRef {
  ref: string;
  verified: boolean;
  /** Objet du projet ouvrable depuis la réponse (source vérifiée d'un objet), sinon `null`. */
  itemId: string | null;
  /**
   * Assistant « Tous les projets » (D-354) seulement, source vérifiée : projet de la source (ouvrable même sans objet) et
   * désignation lisible (« Refonte · A-12 Relancer le prestataire »). Absents pour les autres assistants.
   */
  projectId?: string;
  label?: string;
  /** Ce que la réponse dit de contraire à l'élément (D-1013), en phrases ; absent : rien de contraire n'a été relevé. */
  gaps?: string[];
}

/** Réponse de l'assistant : texte simple, non officiel, rendu au seul compte qui a posé la question. */
export interface AskAnswer {
  text: string;
  sources: AskSourceRef[];
  /** Mentions fixes (« Une source citée montre d'où vient l'information, pas qu'elle est exacte. »). */
  notices: string[];
}

export interface AskResult {
  run: AskRun;
  /** Réponse, `null` en cas d'échec. */
  answer: AskAnswer | null;
  /**
   * Échec : message complet (épuré des secrets) rendu au seul appelant, dans la réponse de cet appel ; jamais stocké
   * (la trace ne garde que sa nature). `null` sans échec.
   */
  error: string | null;
  /** Avertissements complets, rendus au seul appelant (la trace n'en garde que le nombre). */
  warnings: string[];
  /**
   * Changements proposés par l'assistant Projet (D-324), devenus des propositions du noyau en attente de validation
   * (`proposals.accept`, `proposals.reject`) ; vide pour les autres assistants et en cas d'échec.
   */
  proposals: Proposal[];
}

/**
 * Réponse gardée d'une demande à l'assistant Projet ou Administration, gardée sur ce poste. `masked` : une
 * lecture notée n'est plus permise ou le projet n'est plus sur ce poste ; `question`, `answer` et `warnings` sont alors
 * vides (effaçable quand même).
 */
export interface ProviderAnswer {
  id: string;
  /** Trace d'envoi de la demande (`AskRun.id`). */
  runId: string;
  /** Projet de la demande ; `null` pour l'assistant Administration. */
  projectId: string | null;
  assistant: AskAssistantKind;
  task: AskTaskKey;
  at: string;
  masked: boolean;
  /** Texte fixe expliquant le masquage ; `null` si la réponse est lisible. */
  maskedReason: string | null;
  question: string | null;
  answer: AskAnswer | null;
  warnings: string[];
  /** Changements proposés avec cette réponse (D-324), à relire par `proposals.list` ; vide si la réponse est masquée. */
  proposalIds: string[];
}

export interface TranscribeResult {
  result: TranscriptionResult;
  configLabel: string;
  providerLabel: string;
  model: string;
  destination: string;
}

export interface ProvidersResults {
  'providers.transcribe': TranscribeResult;
  'providers.dictate': { text: string };
  'providers.catalog': ProvidersCatalog;
  'providers.list': ProviderConfig[];
  'providers.get': ProviderConfig;
  'providers.localEngine': LocalEngineState;
  'providers.localModelDownload': LocalEngineState;
  'providers.localModelImport': LocalEngineState;
  'providers.localModelProgress': LocalModelInstall | null;
  'providers.localModelCancel': { cancelled: boolean };
  'providers.create': ProviderConfig;
  'providers.update': ProviderConfig;
  'providers.archive': ProviderConfig;
  'providers.setKey': ProviderConfig;
  'providers.clearKey': ProviderConfig;
  'providers.connectKey': AssistantConnection;
  'providers.chooseModel': AssistantConnection;
  'providers.connectChatGpt': ProviderConfig;
  'providers.cancelChatGpt': ProviderConfig;
  'providers.connectClaudeCode': AssistantConnection;
  'providers.test': ProviderTestResult;
  'providers.verify': ProviderVerification;
  'providers.enable': ProviderConfig;
  'providers.disable': ProviderConfig;
  'providers.preview': AssistantPreview;
  'providers.run': AssistantRunResult;
  'providers.runs': AssistantRun[];
  'providers.askPreview': AskPreview;
  'providers.ask': AskResult;
  'providers.askPartial': { text: string | null };
  'providers.cancelAsk': { cancelled: boolean };
  'providers.measure': AiMeasure;
  'providers.stationMemory': { gigabytes: number };
  'providers.usage': ProviderUsage[];
  'providers.askRuns': AskRun[];
  'providers.answers': ProviderAnswer[];
  'providers.deleteAnswer': { id: string };
}

/** Mesure d'une IA de ce poste (D-1397). */
export interface AiMeasure {
  model: string;
  /** Secondes pour charger le modèle après une pause. */
  startSeconds: number;
  speed: AiSpeed;
  /** Jetons que le modèle garde en tête ; `null` si le logiciel ne le dit pas. */
  context: number | null;
  /** Temps attendu pour une question sur le projet demandé ; `null` si sa demande ne peut pas être préparée (accord, projet clos). */
  project: AiEstimate | null;
}

/** Paramètres d'une demande à l'assistant Projet ou Administration (aperçu). */
export type AskInput = z.infer<(typeof providersParams)['providers.askPreview']>;
/** Paramètres d'un envoi confirmé (avec l'empreinte de l'aperçu). */
export type AskSendInput = z.infer<(typeof providersParams)['providers.ask']>;

export type ProvidersApi = ModuleApi<typeof providersParams, ProvidersResults>;
