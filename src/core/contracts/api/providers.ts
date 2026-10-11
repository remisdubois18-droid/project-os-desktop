/**
 * CONTRAT DE MODULE « providers » — responsable : Chantier M — Fournisseurs (UC-39 outils, UC-40, UC-41 ; plus tard
 * UC-31). Les méthodes de ce module sont préfixées par `providers.`. Seul le responsable du module modifie ce fichier.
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
 *   jamais inventés (« inconnu » sauf saisie).
 */
import { z } from 'zod';
import type { ProviderDescriptor, TranscriptionResult } from '../../providers/catalog';
import type { ProviderStatus } from '../../providers/status';
import type { AssistantDefinition, AssistantKind } from '../../providers/assistants';
import type { AssistantErrorKind, AssistantUsage, CapabilitySource, ModelCapabilityKey } from '../../providers/protocols';
import { ASSISTANT_KINDS } from '../../providers/assistants';
import { MODEL_CAPABILITY_KEYS } from '../../providers/protocols';
import type { FieldValues, Proposal } from '../entities';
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

export const providersParams = {
  /** Catalogue : fournisseurs décrits, état, activabilité, capacités ; assistants disponibles. */
  'providers.catalog': noParams,
  /** Connexions de l'espace (retirées comprises sur demande). */
  'providers.list': z.strictObject({ includeArchived: z.boolean().optional() }).optional(),
  'providers.get': z.strictObject({ id: idSchema }),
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
  /** Test de connexion (appel réseau explicite) : liste des modèles si possible, puis courte requête au modèle choisi. */
  'providers.test': z.strictObject({ id: idSchema }),
  /** Activation : état testé, test réussi sur le réglage courant, accord explicite sur les données envoyées. */
  'providers.enable': z.strictObject({ id: idSchema, rev: revSchema, consent: z.literal(true) }),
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
      .strictObject({
        transcriptId: idSchema,
        consentId: idSchema,
        /**
         * Mode équipe (EC-54) : les propositions ne sont **pas** créées ici — elles sont présentées (brouillons propres
         * au poste, `drafts` du résultat), puis publiées par l'appel capté `recordingShares.publishProposals`.
         */
        defer: z.boolean().optional(),
      })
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
  /** Envois d'assistants (réussis et échoués), du plus récent au plus ancien. */
  'providers.runs': z.strictObject({ projectId: idSchema.optional(), configId: idSchema.optional() }).optional(),
} as const;

/* ------------------------------------------------------------------ Résultats */

export interface ProviderCatalogEntry extends ProviderDescriptor {
  statusLabel: string;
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
   * Un coffre est en service sur ce poste (CH-87 : trousseau OS, applicatif déclaré — y compris
   * verrouillé : l'écriture rend alors l'erreur dédiée `details.vaultLocked` et l'interface invite à
   * déverrouiller — ou clair sous acceptation tracée). Faux : aucune clé n'est enregistrée.
   */
  vaultAvailable: boolean;
  enabled: boolean;
  consent: { by: string; at: string; destination: string; dataSent: string[] } | null;
  lastTest: ProviderTestResult | null;
  /** Conditions d'activation non remplies (vide : activable). */
  activationBlockers: string[];
  rev: number;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  archivedAt: string | null;
}

export interface ProvidersCatalog {
  providers: ProviderCatalogEntry[];
  assistants: AssistantDefinition[];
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
  /** `drafted` : brouillons rendus sans créer les propositions (mode équipe, EC-54 ; publication à part). */
  outcome: 'proposed' | 'drafted' | 'failed';
  error: string | null;
  errorKind: AssistantErrorKind | null;
  proposalIds: string[];
  warnings: string[];
  usage: AssistantUsage | null;
}

/** Brouillon de proposition présenté sans être créé (mode équipe, EC-54) : publié par `recordingShares.publishProposals`. */
export interface AssistantDraft {
  /** Identifiant de la proposition à créer — celui porté par le brouillon (imposé à la publication). */
  proposalId: string;
  title: string;
  fields: FieldValues;
  /** Citation du texte envoyé : rangée dans `recording_excerpts` dès l'extraction, jamais dans la proposition. */
  excerpt: string | null;
}

export interface AssistantRunResult {
  run: AssistantRun;
  proposals: Proposal[];
  /** Brouillons quand `run.outcome === 'drafted'` ; vide sinon. */
  drafts: AssistantDraft[];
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
  'providers.catalog': ProvidersCatalog;
  'providers.list': ProviderConfig[];
  'providers.get': ProviderConfig;
  'providers.create': ProviderConfig;
  'providers.update': ProviderConfig;
  'providers.archive': ProviderConfig;
  'providers.setKey': ProviderConfig;
  'providers.clearKey': ProviderConfig;
  'providers.test': ProviderTestResult;
  'providers.enable': ProviderConfig;
  'providers.disable': ProviderConfig;
  'providers.preview': AssistantPreview;
  'providers.run': AssistantRunResult;
  'providers.runs': AssistantRun[];
}

export type ProvidersApi = ModuleApi<typeof providersParams, ProvidersResults>;
