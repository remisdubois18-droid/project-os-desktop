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

export const ASSISTANT_PROTOCOLS = ['openai', 'anthropic', 'gemini', 'azure-openai', 'openai-responses', 'claude-code'] as const;
export type AssistantProtocol = (typeof ASSISTANT_PROTOCOLS)[number];

/** Capacités de fournisseur (contrats). `transcription` : esquissée seulement (lots P3, P4). */
export const PROVIDER_CAPABILITIES = ['assistant', 'transcription'] as const;
export type ProviderCapability = (typeof PROVIDER_CAPABILITIES)[number];

/**
 * Authentification : aucune, clé obligatoire, clé facultative (point d'accès local ou générique), ou **compte** de la
 * personne (D-430) : connexion par le navigateur, jetons gardés dans le coffre du poste, jamais une clé saisie.
 */
export type ProviderAuth = 'none' | 'api-key' | 'optional-api-key' | 'account';

export interface ProviderDescriptor {
  id: string;
  label: string;
  capability: ProviderCapability;
  /** Protocole de l'adaptateur d'assistant ; `null` pour une autre capacité. */
  protocol: AssistantProtocol | null;
  /** Protocole de l'adaptateur de transcription (mission 2, D2-7) ; `null` pour une autre capacité ou un moteur conçu. */
  transcriptionProtocol?: TranscriptionProtocol | null;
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
  /**
   * Constat FDP-07 (audit du 21/12/2026) : lieu du traitement avec le point d'accès proposé, et cadre contractuel connu.
   * État connu de cette version, jamais vérifié sur un compte réel : à confirmer par l'organisation (délégué à la
   * protection des données). Une autre adresse que celle proposée rend le lieu « selon l'adresse » (`processingPlaceOf`).
   */
  processing: ProcessingInfo;
}

/**
 * Lieu du traitement (RGPD, art. 44 à 46) : `station` sur ce poste ; `eu` dans l'Union européenne ; `us` aux États-Unis
 * (décision d'adéquation du 10 juillet 2023 pour les seules entreprises inscrites au cadre UE–États-Unis) ; `china` en
 * Chine (aucune décision d'adéquation) ; `region` selon la région de la ressource choisie par la personne ; `depends`
 * selon l'adresse saisie (inconnu de ce poste).
 */
export const PROCESSING_ZONES = ['station', 'eu', 'us', 'china', 'region', 'depends'] as const;
export type ProcessingZone = (typeof PROCESSING_ZONES)[number];

/**
 * Cadre contractuel (RGPD, art. 28) : `business` offre professionnelle pour laquelle le fournisseur publie un accord de
 * traitement des données (à accepter par l'organisation) ; `personal` compte personnel sous conditions grand public, sans
 * contrat de sous-traitance avec l'organisation ; `no_personal` accord publié qui interdit les données personnelles sans
 * l'option « zéro conservation » (xAI, accord du 22 septembre 2026, spacexsi.com/legal/data-processing-addendum) ; `unknown` aucun accord connu de cette version ; `none` rien ne part.
 */
export type ProcessingContract = 'business' | 'personal' | 'no_personal' | 'unknown' | 'none';

export interface ProcessingInfo {
  zone: ProcessingZone;
  /** Pays du siège du fournisseur, `null` pour un traitement sur le poste ou une adresse libre. */
  country: string | null;
  contract: ProcessingContract;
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
    processing: { zone: 'us', country: 'États-Unis', contract: 'business' },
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
    processing: { zone: 'us', country: 'États-Unis', contract: 'business' },
  },
  // D-430 : abonnements de la personne. ChatGPT : « Sign in with ChatGPT » ouvert par OpenAI aux logiciels libres
  // installés sur le poste (usage compté dans l'abonnement Plus ou Pro). Claude : Anthropic interdit à un logiciel tiers
  // de reprendre la connexion claude.ai ; seule voie permise, Claude Code non modifié, installé et connecté par la
  // personne elle-même sur son poste — Project OS le lance sans aucun outil et ne voit jamais ses identifiants.
  {
    id: 'chatgpt-account',
    label: 'Compte ChatGPT (abonnement)',
    capability: 'assistant',
    protocol: 'openai-responses',
    defaultBaseUrl: 'https://api.openai.com/v1',
    auth: 'account',
    runsLocally: false,
    models: 'listed',
    requires: [],
    compatibility: `Connexion avec le compte ChatGPT de la personne (abonnement Plus ou Pro) par la page de connexion d’OpenAI ; l’usage compte dans les limites de l’abonnement. ${TO_VERIFY}`,
    docsUrl: 'https://developers.openai.com/siwc/token-sharing-open-source',
    status: 'simulated',
    evidence: 'tests/integration/d430-compte-chatgpt.test.ts',
    processing: { zone: 'us', country: 'États-Unis', contract: 'personal' },
  },
  {
    id: 'claude-code',
    label: 'Compte Claude (par Claude Code du poste)',
    capability: 'assistant',
    protocol: 'claude-code',
    defaultBaseUrl: 'https://api.anthropic.com',
    auth: 'none',
    runsLocally: false,
    models: 'manual',
    requires: [],
    compatibility: `Claude Code doit être installé sur ce poste par l’installateur d’Anthropic et connecté par la personne avec son compte Claude ; Project OS le lance sans aucun outil (ni fichier, ni commande, ni Internet) et ne lit jamais ses identifiants. ${TO_VERIFY}`,
    docsUrl: 'https://code.claude.com/docs/en/legal-and-compliance',
    status: 'simulated',
    evidence: 'tests/integration/d430-claude-code.test.ts',
    processing: { zone: 'us', country: 'États-Unis', contract: 'personal' },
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
    processing: { zone: 'us', country: 'États-Unis', contract: 'business' },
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
    processing: { zone: 'eu', country: 'France', contract: 'business' },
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
    processing: { zone: 'region', country: 'États-Unis', contract: 'business' },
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
    processing: { zone: 'us', country: 'États-Unis', contract: 'no_personal' },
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
    processing: { zone: 'china', country: 'Chine', contract: 'unknown' },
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
    processing: { zone: 'station', country: null, contract: 'none' },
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
    processing: { zone: 'station', country: null, contract: 'none' },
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
    processing: { zone: 'depends', country: null, contract: 'unknown' },
  },
  // Transcription (mission 2, UC-31, R-31) : moteur local sherpa-onnx embarqué dans l'installateur (R-34 : Whisper
  // « small » int8 + VAD Silero, licences Apache-2.0/MIT) — aucune adresse ni clé, aucune donnée ne quitte le poste ;
  // testé par les tests automatisés du dépôt (processus de travail réel ou simulé) ; la qualité et la vitesse en
  // français restent à constater en recette sur un poste réel. Moteur externe par l'API « audio/transcriptions »
  // compatible OpenAI, testé sur serveur simulé. Chaque envoi d'audio exige un accord tracé par `recordings` (D2-7).
  {
    id: 'transcription-local',
    label: 'Transcription sur ce poste (moteur inclus)',
    capability: 'transcription',
    protocol: null,
    transcriptionProtocol: 'local-sherpa',
    defaultBaseUrl: null,
    auth: 'none',
    runsLocally: true,
    models: 'manual',
    requires: [],
    compatibility:
      'Moteur de transcription inclus dans l’application : aucune donnée ne quitte le poste, aucun réseau. Le « test de connexion » est un contrôle du moteur (fichiers du modèle, essai sur un court silence) ; sans moteur installé, il échoue honnêtement. Qualité et vitesse en français à constater en recette sur un poste réel (non faite). Accord avant tout enregistrement ; conservation fixée par le responsable de l’Espace de travail : 12 mois proposés à la mise en route, modifiables ou sans limite (R-31, D-421).',
    docsUrl: null,
    status: 'simulated',
    evidence: 'tests/integration/local-transcription.test.ts',
    processing: { zone: 'station', country: null, contract: 'none' },
  },
  {
    id: 'transcription-external',
    label: 'Transcription externe (API compatible OpenAI, audio/transcriptions)',
    capability: 'transcription',
    protocol: null,
    transcriptionProtocol: 'openai-audio',
    defaultBaseUrl: null,
    auth: 'api-key',
    runsLocally: false,
    models: 'listed',
    requires: [],
    compatibility: `Tout service qui déclare l’API « audio/transcriptions » compatible OpenAI ; adresse et modèle à saisir. Accord distinct avant chaque envoi de l’audio ; aucun envoi par défaut (R-31). ${TO_VERIFY}`,
    docsUrl: 'https://developers.openai.com/api/reference/overview',
    status: 'simulated',
    evidence: 'tests/integration/recordings.test.ts',
    processing: { zone: 'depends', country: null, contract: 'unknown' },
  },
];

/**
 * Protocoles de transcription : API « audio/transcriptions » compatible OpenAI (envoi d'un fichier audio) et moteur
 * embarqué sherpa-onnx (R-34 : aucune donnée ne quitte le poste ; l'audio décodé est remis au processus de travail).
 */
export const TRANSCRIPTION_PROTOCOLS = ['openai-audio', 'local-sherpa'] as const;
export type TranscriptionProtocol = (typeof TRANSCRIPTION_PROTOCOLS)[number];

export function findProvider(id: string): ProviderDescriptor | undefined {
  return PROVIDER_CATALOG.find((p) => p.id === id);
}

/**
 * Contrat « transcription » (mission 2, UC-31 ; `docs/conception/FOURNISSEURS.md` §4.2 ; D2-7) : audio en entrée,
 * segments horodatés, langue, locuteurs si le moteur les donne, données envoyées déclarées. Étendu ici, jamais réécrit
 * ailleurs. Le fichier n'est jamais désigné par un chemin libre : seulement par la référence d'un enregistrement du
 * module `recordings`, qui délivre l'audio contre un accord tracé pour cet envoi.
 */
export interface TranscriptionRequest {
  /** Référence de l'enregistrement (module `recordings`). */
  recordingId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  /** Langue demandée (code ISO 639-1), `null` : détection par le moteur. */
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
  /** Texte complet. */
  text: string;
  segments: TranscriptionSegment[];
  /** Modèle annoncé par la réponse, sinon celui demandé. */
  model: string;
}

/* ------------------------------------------------------------------ Lieu du traitement (constat FDP-07, audit du 21/12/2026) */

/** Hôte (avec le port) d'une adresse, en minuscules ; `null` si illisible. */
function hostOfUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url.trim()).host.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Lieu du traitement d'une connexion : rien ne part (`sendsOutside` faux) → `station` ; une IA « locale » jointe sur une autre
 * machine, ou un fournisseur joint à une autre adresse que celle proposée (relais, ressource privée) → `depends` ; sinon le
 * lieu du catalogue. `provider` : identifiant ou libellé du fournisseur (les aperçus ne portent que le libellé) ; `host` :
 * hôte de la destination (`null` : inconnu, le lieu du catalogue est gardé).
 */
export function processingPlaceOf(input: { provider: string; sendsOutside: boolean; host: string | null }): ProcessingInfo {
  if (!input.sendsOutside) return { zone: 'station', country: null, contract: 'none' };
  const d = PROVIDER_CATALOG.find((p) => p.id === input.provider || p.label === input.provider);
  if (!d || d.runsLocally || d.processing.zone === 'station') return { zone: 'depends', country: null, contract: 'unknown' };
  const proposed = hostOfUrl(d.defaultBaseUrl);
  if (proposed !== null && input.host !== null && input.host.toLowerCase() !== proposed) return { zone: 'depends', country: null, contract: 'unknown' };
  return d.processing;
}

/** Hôte lu dans une destination affichée (« hors du poste : api.mistral.ai (liaison non chiffrée) ») ; `null` sinon. */
export function hostOfDestination(destination: string): string | null {
  const m = /^hors du poste : (\S+)/u.exec(destination);
  return m ? m[1]!.toLowerCase() : null;
}

/** Phrase du lieu du traitement, en français simple. */
export const PROCESSING_ZONE_TEXTS: Readonly<Record<ProcessingZone, string>> = {
  station: 'Traitement sur ce poste : rien ne part.',
  eu: 'Hébergement annoncé dans l’Union européenne par le fournisseur (ses propres sous-traitants peuvent être ailleurs : à vérifier dans son accord de traitement).',
  us: 'Traitement aux États-Unis : transfert hors de l’Union européenne. Il n’est couvert par la décision d’adéquation du 10 juillet 2023 que si le fournisseur est inscrit au cadre UE–États-Unis (à vérifier sur la liste officielle) ; sinon, il faut des clauses contractuelles types.',
  china: 'Traitement en Chine : transfert hors de l’Union européenne vers un pays sans décision d’adéquation. N’envoyez des données personnelles qu’avec l’accord écrit de votre organisation (délégué à la protection des données).',
  region: 'Lieu du traitement : selon la ressource et le type de déploiement choisis à sa création. Un déploiement « Global » peut traiter les données dans n’importe quelle région ; seul un déploiement régional ou « Data Zone EU » le limite à l’Union européenne. Fournisseur établi aux États-Unis.',
  depends: 'Lieu du traitement : selon l’adresse saisie, inconnu de ce poste. À vérifier avant d’envoyer des données personnelles.',
};

/** Phrase du cadre contractuel, en français simple. */
export const PROCESSING_CONTRACT_TEXTS: Readonly<Record<ProcessingContract, string>> = {
  business: 'Contrat de sous-traitance : le fournisseur publie un accord de traitement des données pour son offre payante ou professionnelle, à accepter par votre organisation. Une clé d’une offre gratuite ou d’essai n’en relève pas, et les données peuvent alors servir à entraîner ses modèles.',
  personal: 'Contrat de sous-traitance : aucun avec un abonnement individuel (Plus, Pro, Max…), qui relève des conditions grand public du fournisseur. Seul un compte d’entreprise souscrit par votre organisation (offres Business, Team ou Enterprise) peut en comporter un : à vérifier.',
  no_personal: 'Contrat de sous-traitance : l’accord publié par le fournisseur interdit de lui envoyer des données personnelles sans l’option « zéro conservation », à obtenir auprès de lui. Sans cette option, n’envoyez aucun nom, aucune adresse, aucun compte rendu qui parle d’une personne.',
  unknown: 'Contrat de sous-traitance : aucun accord connu de cette version ; à vérifier auprès du fournisseur.',
  none: '',
};

/** Mise en garde commune : ces informations sont celles de cette version, à confirmer. */
export const PROCESSING_CAVEAT = 'Informations connues de cette version (décembre 2026), non vérifiées auprès du fournisseur : à confirmer par votre délégué à la protection des données.';

/** Lignes à montrer pour une connexion (lieu, puis contrat s'il y a lieu). */
export function processingLines(info: ProcessingInfo): string[] {
  const country = info.country && info.zone !== 'us' && info.zone !== 'china' && info.zone !== 'region' ? ` Fournisseur établi en ${info.country}.` : '';
  return [PROCESSING_ZONE_TEXTS[info.zone] + country, PROCESSING_CONTRACT_TEXTS[info.contract]].filter((t) => t !== '');
}

/** Libellé court du lieu (tableaux). */
export const PROCESSING_ZONE_SHORT: Readonly<Record<ProcessingZone, string>> = {
  station: 'Sur ce poste',
  eu: 'Union européenne (hébergement annoncé)',
  us: 'États-Unis (hors UE)',
  china: 'Chine (hors UE, sans décision d’adéquation)',
  region: 'Selon le déploiement (UE possible)',
  depends: 'Selon l’adresse saisie',
};

/** Libellé court du cadre contractuel (tableaux). */
export const PROCESSING_CONTRACT_SHORT: Readonly<Record<ProcessingContract, string>> = {
  business: 'accord de traitement publié (offre payante)',
  personal: 'abonnement individuel, sans contrat avec votre organisation',
  no_personal: 'données personnelles interdites sans l’option « zéro conservation »',
  unknown: 'aucun accord connu',
  none: '',
};
