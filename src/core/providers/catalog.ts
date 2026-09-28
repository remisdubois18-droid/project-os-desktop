/**
 * Catalogue des fournisseurs (décisions R-19 et R-27 du propriétaire, conception `docs/conception/FOURNISSEURS.md`
 * §4.3) : chaque fournisseur est une **description** (protocole, point d'accès proposé, authentification, liste des
 * modèles), pas du code dans le cœur ; ajouter un fournisseur compatible = ajouter une description.
 *
 * - Liste d'intégration (concrétisation technique révisable, R-27) : OpenAI, Anthropic Claude, Google Gemini, Mistral,
 *   Microsoft Azure/Foundry, xAI/Grok, DeepSeek ; en local : Ollama, LM Studio ; adaptateur générique.
 * - **Aucune version de modèle figée** : la liste est lue auprès du fournisseur quand son API le permet ; sinon saisie
 *   explicite. Aucun modèle n'est présélectionné.
 * - Les points d'accès proposés viennent de la documentation publique des fournisseurs telle que connue du chantier
 *   (non consultée depuis l'environnement de développement) : modifiables, **à vérifier** avec un compte réel.
 * - État : `simulated` seulement parce que `tests/integration/providers-simulated.test.ts` exerce **chaque**
 *   description contre le serveur simulé de son protocole ; la compatibilité réelle n'est pas vérifiée (aucun compte).
 * - Coûts et limites : jamais inventés ; « inconnu » tant que l'utilisateur ne les saisit pas.
 */
import type { ProviderStatus } from './status';

export const ASSISTANT_PROTOCOLS = ['openai', 'anthropic', 'gemini', 'azure-openai'] as const;
export type AssistantProtocol = (typeof ASSISTANT_PROTOCOLS)[number];

export const ASSISTANT_PROTOCOL_LABELS: Record<AssistantProtocol, string> = {
  openai: 'API compatible OpenAI (chat/completions)',
  anthropic: 'API Anthropic (messages)',
  gemini: 'API Gemini (generateContent)',
  'azure-openai': 'API Azure OpenAI (déploiements)',
};

/** Capacités de fournisseur (contrats). `transcription` : esquissée seulement (lots P3, P4). */
export const PROVIDER_CAPABILITIES = ['assistant', 'transcription'] as const;
export type ProviderCapability = (typeof PROVIDER_CAPABILITIES)[number];

/** Authentification : aucune, clé obligatoire, clé facultative (point d'accès local ou générique). */
export type ProviderAuth = 'none' | 'api-key' | 'optional-api-key';

export interface ProviderDescriptor {
  id: string;
  label: string;
  capability: ProviderCapability;
  /** Protocole de l'adaptateur (assistants) ; `null` pour une capacité seulement esquissée. */
  protocol: AssistantProtocol | null;
  /** Point d'accès proposé (modifiable) ; `null` : à saisir (ressource Azure, point générique). */
  defaultBaseUrl: string | null;
  auth: ProviderAuth;
  /** Le fournisseur s'exécute sur le poste avec son point d'accès proposé (la destination réelle se déduit de l'adresse). */
  runsLocally: boolean;
  /** Liste des modèles lue auprès du fournisseur (`listed`) ou saisie (`manual`). */
  models: 'listed' | 'manual';
  /** Réglages supplémentaires exigés (Azure : version d'API, saisie par l'utilisateur, jamais inventée). */
  requires: ('apiVersion')[];
  /** Note de compatibilité (toujours « à vérifier » pour un service réel non recetté). */
  compatibility: string;
  /** Documentation de référence transmise par le propriétaire (`REP-20260928-0615-R-27`), non consultée ici. */
  docsUrl: string | null;
  status: ProviderStatus;
  /** Test automatisé qui justifie l'état (chemin dans le dépôt), `null` pour un fournisseur seulement conçu. */
  evidence: string | null;
}

const SIMULATED = 'tests/integration/providers-simulated.test.ts';
const TO_VERIFY = 'Compatibilité avec le service réel à vérifier lors d’une recette avec un compte réel (non faite).';

export const PROVIDER_CATALOG: readonly ProviderDescriptor[] = [
  {
    id: 'openai',
    label: 'OpenAI',
    capability: 'assistant',
    protocol: 'openai',
    defaultBaseUrl: 'https://api.openai.com/v1',
    auth: 'api-key',
    runsLocally: false,
    models: 'listed',
    requires: [],
    compatibility: TO_VERIFY,
    docsUrl: 'https://developers.openai.com/api/reference/overview',
    status: 'simulated',
    evidence: SIMULATED,
  },
  {
    id: 'anthropic',
    label: 'Anthropic Claude',
    capability: 'assistant',
    protocol: 'anthropic',
    defaultBaseUrl: 'https://api.anthropic.com',
    auth: 'api-key',
    runsLocally: false,
    models: 'listed',
    requires: [],
    compatibility: TO_VERIFY,
    docsUrl: 'https://platform.claude.com/docs/en/api/overview',
    status: 'simulated',
    evidence: SIMULATED,
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    capability: 'assistant',
    protocol: 'gemini',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com',
    auth: 'api-key',
    runsLocally: false,
    models: 'listed',
    requires: [],
    compatibility: TO_VERIFY,
    docsUrl: 'https://ai.google.dev/gemini-api/docs/models',
    status: 'simulated',
    evidence: SIMULATED,
  },
  {
    id: 'mistral',
    label: 'Mistral',
    capability: 'assistant',
    protocol: 'openai',
    defaultBaseUrl: 'https://api.mistral.ai/v1',
    auth: 'api-key',
    runsLocally: false,
    models: 'listed',
    requires: [],
    compatibility: `Point d’accès compatible OpenAI déclaré par le fournisseur. ${TO_VERIFY}`,
    docsUrl: 'https://docs.mistral.ai/',
    status: 'simulated',
    evidence: SIMULATED,
  },
  {
    id: 'azure',
    label: 'Microsoft Azure / Foundry',
    capability: 'assistant',
    protocol: 'azure-openai',
    defaultBaseUrl: null,
    auth: 'api-key',
    runsLocally: false,
    models: 'manual',
    requires: ['apiVersion'],
    compatibility: `Adresse de la ressource, nom du déploiement et version d’API à saisir (aucune valeur supposée). Un point d’accès Foundry compatible OpenAI peut aussi passer par l’adaptateur générique. ${TO_VERIFY}`,
    docsUrl: 'https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure',
    status: 'simulated',
    evidence: SIMULATED,
  },
  {
    id: 'xai',
    label: 'xAI Grok',
    capability: 'assistant',
    protocol: 'openai',
    defaultBaseUrl: 'https://api.x.ai/v1',
    auth: 'api-key',
    runsLocally: false,
    models: 'listed',
    requires: [],
    compatibility: `Point d’accès compatible OpenAI déclaré par le fournisseur. ${TO_VERIFY}`,
    docsUrl: 'https://docs.x.ai/overview',
    status: 'simulated',
    evidence: SIMULATED,
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    capability: 'assistant',
    protocol: 'openai',
    defaultBaseUrl: 'https://api.deepseek.com',
    auth: 'api-key',
    runsLocally: false,
    models: 'listed',
    requires: [],
    compatibility: `Point d’accès compatible OpenAI déclaré par le fournisseur. ${TO_VERIFY}`,
    docsUrl: 'https://api-docs.deepseek.com/guides/harness',
    status: 'simulated',
    evidence: SIMULATED,
  },
  {
    id: 'ollama',
    label: 'Ollama (local)',
    capability: 'assistant',
    protocol: 'openai',
    defaultBaseUrl: 'http://localhost:11434/v1',
    auth: 'optional-api-key',
    runsLocally: true,
    models: 'listed',
    requires: [],
    compatibility: `Point d’accès compatible OpenAI déclaré par Ollama ; aucune donnée ne quitte le poste tant que l’adresse reste locale. ${TO_VERIFY}`,
    docsUrl: 'https://docs.ollama.com/api/openai-compatibility',
    status: 'simulated',
    evidence: SIMULATED,
  },
  {
    id: 'lmstudio',
    label: 'LM Studio (local)',
    capability: 'assistant',
    protocol: 'openai',
    defaultBaseUrl: 'http://localhost:1234/v1',
    auth: 'optional-api-key',
    runsLocally: true,
    models: 'listed',
    requires: [],
    compatibility: `Point d’accès compatible OpenAI déclaré par LM Studio ; aucune donnée ne quitte le poste tant que l’adresse reste locale. ${TO_VERIFY}`,
    docsUrl: 'https://lmstudio.ai/docs/developer/openai-compat',
    status: 'simulated',
    evidence: SIMULATED,
  },
  {
    id: 'generic',
    label: 'Point d’accès compatible OpenAI (générique)',
    capability: 'assistant',
    protocol: 'openai',
    defaultBaseUrl: null,
    auth: 'optional-api-key',
    runsLocally: false,
    models: 'listed',
    requires: [],
    compatibility: 'Tout service qui déclare une API compatible OpenAI ; la compatibilité se constate par le test de connexion.',
    docsUrl: null,
    status: 'simulated',
    evidence: SIMULATED,
  },
  // Transcription (lots P3, P4) : contrat esquissé seulement ; jamais activable tant qu'aucun moteur n'est testé.
  {
    id: 'transcription-local',
    label: 'Transcription locale (moteur à choisir)',
    capability: 'transcription',
    protocol: null,
    defaultBaseUrl: null,
    auth: 'none',
    runsLocally: true,
    models: 'manual',
    requires: [],
    compatibility: 'Lots P3 et P4 : moteur à évaluer (licence, taille, qualité en français) ; accord avant tout enregistrement, durées de conservation fixées par le responsable de l’espace, aucune par défaut (R-31).',
    docsUrl: null,
    status: 'designed',
    evidence: null,
  },
  {
    id: 'transcription-external',
    label: 'Transcription externe (service à choisir)',
    capability: 'transcription',
    protocol: null,
    defaultBaseUrl: null,
    auth: 'api-key',
    runsLocally: false,
    models: 'manual',
    requires: [],
    compatibility: 'Lots P3 et P4 : accord distinct avant chaque envoi de l’audio à un moteur externe ; aucun envoi par défaut ; conservation fixée par le responsable de l’espace (R-31).',
    docsUrl: null,
    status: 'designed',
    evidence: null,
  },
];

export function findProvider(id: string): ProviderDescriptor | undefined {
  return PROVIDER_CATALOG.find((p) => p.id === id);
}

/**
 * Contrat « transcription » (esquisse, lots P3 et P4 ; `docs/conception/FOURNISSEURS.md` §4.2) : audio en entrée,
 * segments horodatés, langue, locuteurs si disponibles, données envoyées déclarées. Aucune implémentation.
 */
export interface TranscriptionRequest {
  audioPath: string;
  language: string | null;
}
export interface TranscriptionSegment {
  startMs: number;
  endMs: number;
  text: string;
  speaker: string | null;
}
export interface TranscriptionResult {
  language: string | null;
  segments: TranscriptionSegment[];
}
