/**
 * Contrat « assistant » et adaptateurs **par protocole** (R-27 ; `docs/conception/FOURNISSEURS.md` §4.3) : chaque
 * adaptateur construit la requête HTTP et lit la réponse, sans réseau (fonctions pures, testées unitairement ; le
 * transport est dans le module backend `providers`). Erreurs classées, message lisible en français.
 *
 * Aucune version de modèle figée : le modèle est toujours un paramètre saisi ou choisi dans la liste lue.
 */
import type { AssistantProtocol } from './catalog';
import { withoutThinking } from './reply-text';
import { completionOfStream, eventsOf, isEventStream } from './stream';

/** Message d'une conversation avec un assistant. */
export interface AssistantMessage {
  role: 'user' | 'assistant';
  content: string;
}

/** Requête du contrat « assistant » (texte seulement dans ce lot). */
export interface AssistantRequest {
  system: string;
  messages: AssistantMessage[];
  /** Nombre maximal de jetons produits (exigé par l'API Anthropic) ; réglage de la connexion. */
  maxTokens: number;
}

export interface AssistantUsage {
  inputTokens: number | null;
  outputTokens: number | null;
}

export interface AssistantResponse {
  text: string;
  /** Modèle annoncé par la réponse (sinon celui demandé). */
  model: string;
  usage: AssistantUsage;
  /** Vrai si la limite de longueur a arrêté la réponse avant sa fin (D-848). */
  truncated?: boolean;
}

/** Réglages d'un point d'accès (sans secret). */
export interface EndpointSettings {
  baseUrl: string;
  /** Modèle (Azure : nom du déploiement). */
  model: string;
  /** Azure : version d'API saisie par l'utilisateur. */
  apiVersion?: string | null | undefined;
  /**
   * Option « store: false » (chantier IA-ANON, étape 2) : posée par l'appelant pour une connexion en ligne au service
   * OpenAI (`core/providers/retention.ts` ; effet non vérifié). Absente ou fausse : corps inchangé octet pour octet.
   */
  noRetention?: boolean | undefined;
  /**
   * Limite de longueur sous le nom `max_completion_tokens` (D-580) : OpenAI a remplacé `max_tokens`, que ses modèles qui
   * réfléchissent refusent. Posée par `endpointSettings` ; les autres services compatibles gardent `max_tokens`.
   */
  completionTokens?: boolean | undefined;
  /** Réponse demandée au fur et à mesure (D-1395) : une IA de ce poste ou du réseau interne, posée par `endpointSettings`. */
  stream?: boolean | undefined;
}

export interface HttpRequestSpec {
  method: 'GET' | 'POST';
  url: string;
  headers: Record<string, string>;
  body: string | null;
}

/** Envoi d'octets (fichier audio en `multipart/form-data`, transcription). */
export interface UploadRequestSpec {
  method: 'POST';
  url: string;
  headers: Record<string, string>;
  body: Uint8Array;
}

/** Niveau d'information d'une capacité de modèle : jamais supposée. */
export type CapabilitySource = 'declared-by-provider' | 'declared-by-user' | 'measured' | 'unknown';

export const MODEL_CAPABILITY_KEYS = ['text', 'images', 'audio', 'tools', 'structured', 'context'] as const;
export type ModelCapabilityKey = (typeof MODEL_CAPABILITY_KEYS)[number];

export const MODEL_CAPABILITY_LABELS: Record<ModelCapabilityKey, string> = {
  text: 'Texte',
  images: 'Entrées d’images',
  audio: 'Entrées de sons',
  tools: 'Appels d’outils',
  structured: 'Sorties structurées',
  context: 'Contexte (jetons)',
};

export interface ModelCapability {
  /** `true`/`false`, ou une valeur (contexte en jetons) ; `null` = inconnu. */
  value: boolean | number | null;
  source: CapabilitySource;
}

export interface ModelInfo {
  id: string;
  label: string | null;
  capabilities: Partial<Record<ModelCapabilityKey, ModelCapability>>;
}

export const ASSISTANT_ERROR_KINDS = ['auth', 'rate_limit', 'not_found', 'bad_request', 'server', 'invalid_response', 'network', 'timeout', 'too_large', 'redirect', 'cancelled'] as const;
export type AssistantErrorKind = (typeof ASSISTANT_ERROR_KINDS)[number];

/**
 * Erreur d'un fournisseur, classée ; `message` est lisible et ne contient jamais de secret.
 *
 * Deux textes (chantier `fuites-message-fournisseur`, sonde P10) : `message` est rendu au seul appelant, sur le moment,
 * dans la réponse de l'appel ; il peut contenir le message du fournisseur, qui recopie parfois une partie de la requête.
 * `kept` est le **seul** texte gardé dans une trace, un historique ou un journal : il ne contient aucun texte rendu par
 * le fournisseur. Sans texte du fournisseur, les deux sont égaux (messages fixes de Project OS).
 */
export class AssistantError extends Error {
  /** Texte gardé (trace, historique, journal) : jamais un texte rendu par le fournisseur. */
  readonly kept: string;
  constructor(
    readonly kind: AssistantErrorKind,
    message: string,
    readonly status: number | null = null,
    kept?: string,
  ) {
    super(message);
    this.name = 'AssistantError';
    this.kept = kept ?? message;
  }
}

/** Même erreur complétée d'une note de Project OS (sans texte du fournisseur), sur ses deux textes. */
export function withAssistantNote(e: AssistantError, note: string): AssistantError {
  return new AssistantError(e.kind, `${e.message}${note}`, e.status, `${e.kept}${note}`);
}

const trimSlash = (s: string) => s.replace(/\/+$/, '');

function authHeaders(protocol: AssistantProtocol, secret: string | null): Record<string, string> {
  if (!secret) return {};
  switch (protocol) {
    case 'openai':
    case 'openai-responses':
      return { authorization: `Bearer ${secret}` };
    case 'claude-code':
      return {};
    case 'anthropic':
      return { 'x-api-key': secret };
    case 'gemini':
      return { 'x-goog-api-key': secret };
    case 'azure-openai':
      return { 'api-key': secret };
  }
}

/** Version de l'API Anthropic envoyée dans l'en-tête `anthropic-version` (version du protocole, pas d'un modèle). */
export const ANTHROPIC_API_VERSION = '2023-06-01';

/** Corps de la requête (sans en-tête ni secret) : c'est exactement ce qui est montré avant l'envoi. */
export function chatBody(protocol: AssistantProtocol, settings: EndpointSettings, req: AssistantRequest): unknown {
  switch (protocol) {
    case 'openai':
    case 'azure-openai':
      return {
        ...(protocol === 'openai' ? { model: settings.model } : {}),
        messages: [{ role: 'system', content: req.system }, ...req.messages.map((m) => ({ role: m.role, content: m.content }))],
        ...(settings.completionTokens === true ? { max_completion_tokens: req.maxTokens } : { max_tokens: req.maxTokens }),
        // OpenAI seulement (effet non vérifié, voir `retention.ts`) ; Azure partage cette branche et ne reçoit rien.
        ...(protocol === 'openai' && settings.noRetention === true ? { store: false } : {}),
        ...(protocol === 'openai' && settings.stream === true ? { stream: true, stream_options: { include_usage: true } } : {}),
      };
    case 'anthropic':
      return { model: settings.model, max_tokens: req.maxTokens, system: req.system, messages: req.messages.map((m) => ({ role: m.role, content: m.content })) };
    case 'openai-responses':
      // Compte ChatGPT (D-430) : `store: false` et `stream: true` exigés par OpenAI pour l'usage de l'abonnement ;
      // `max_output_tokens`, `temperature` et les messages de rôle « system » y sont refusés (consigne dans `instructions`).
      return {
        model: settings.model,
        instructions: req.system,
        input: req.messages.map((m) => ({ role: m.role, content: m.content })),
        store: false,
        stream: true,
      };
    case 'claude-code':
      // Ce qui est remis à Claude Code du poste (D-430) : consigne, messages et modèle, rien d'autre.
      return { model: settings.model, system: req.system, messages: req.messages.map((m) => ({ role: m.role, content: m.content })) };
    case 'gemini':
      return {
        systemInstruction: { parts: [{ text: req.system }] },
        contents: req.messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
        generationConfig: { maxOutputTokens: req.maxTokens },
      };
  }
}

function requireApiVersion(settings: EndpointSettings): string {
  const v = settings.apiVersion?.trim();
  if (!v) throw new AssistantError('bad_request', 'Saisissez la version d’API de la ressource Azure (aucune valeur n’est supposée).');
  return v;
}

export function chatUrl(protocol: AssistantProtocol, settings: EndpointSettings): string {
  const base = trimSlash(settings.baseUrl);
  switch (protocol) {
    case 'openai':
      return `${base}/chat/completions`;
    case 'anthropic':
    case 'claude-code':
      // Claude Code : adresse **montrée** comme destination des données (Claude Code l'appelle lui-même) ; Project OS
      // n'y envoie rien directement.
      return `${base}/v1/messages`;
    case 'openai-responses':
      return `${base}/responses`;
    case 'gemini':
      return `${base}/v1beta/models/${encodeURIComponent(settings.model)}:generateContent`;
    case 'azure-openai':
      return `${base}/openai/deployments/${encodeURIComponent(settings.model)}/chat/completions?api-version=${encodeURIComponent(requireApiVersion(settings))}`;
  }
}

/** Genre d'une réponse reçue au fur et à mesure. */
export const EVENT_STREAM = 'text/event-stream';

export function buildChatRequest(protocol: AssistantProtocol, settings: EndpointSettings, secret: string | null, req: AssistantRequest): HttpRequestSpec {
  if (!settings.model.trim()) throw new AssistantError('bad_request', 'Choisissez ou saisissez un modèle.');
  const headers: Record<string, string> = { 'content-type': 'application/json', accept: protocol === 'openai-responses' ? EVENT_STREAM : protocol === 'openai' && settings.stream === true ? `${EVENT_STREAM}, application/json` : 'application/json', ...authHeaders(protocol, secret) };
  if (protocol === 'anthropic') headers['anthropic-version'] = ANTHROPIC_API_VERSION;
  return { method: 'POST', url: chatUrl(protocol, settings), headers, body: JSON.stringify(chatBody(protocol, settings, req)) };
}

/** Requête de la liste des modèles, `null` si le protocole ne la permet pas (Azure : déploiements saisis). */
export function buildModelsRequest(protocol: AssistantProtocol, settings: Pick<EndpointSettings, 'baseUrl'>, secret: string | null): HttpRequestSpec | null {
  const base = trimSlash(settings.baseUrl);
  const headers: Record<string, string> = { accept: 'application/json', ...authHeaders(protocol, secret) };
  switch (protocol) {
    case 'openai':
    case 'openai-responses':
      return { method: 'GET', url: `${base}/models`, headers, body: null };
    case 'anthropic':
      return { method: 'GET', url: `${base}/v1/models`, headers: { ...headers, 'anthropic-version': ANTHROPIC_API_VERSION }, body: null };
    case 'gemini':
      return { method: 'GET', url: `${base}/v1beta/models`, headers, body: null };
    case 'azure-openai':
    case 'claude-code':
      return null;
  }
}

/** En-têtes affichables : secrets masqués. */
export function redactHeaders(headers: Record<string, string>): Record<string, string> {
  const secret = new Set(['authorization', 'x-api-key', 'x-goog-api-key', 'api-key']);
  return Object.fromEntries(Object.entries(headers).map(([k, v]) => [k, secret.has(k.toLowerCase()) ? '••••' : v]));
}

/**
 * Codes d'erreur documentés par les fournisseurs (OpenAI et compatibles : `error.code` ; Anthropic : `error.type` ;
 * Gemini : `error.status` et `error.details[].reason` ; Azure OpenAI : `error.code`), relevé non exhaustif, et le motif
 * fixe en français gardé à leur place. Liste fermée : un code absent n'est simplement pas repris (le message fixe du
 * statut HTTP reste seul).
 */
const KNOWN_PROVIDER_CODES: Readonly<Record<string, string>> = {
  invalid_api_key: 'clé refusée',
  insufficient_quota: 'quota ou crédit épuisé',
  rate_limit_exceeded: 'trop de requêtes',
  model_not_found: 'modèle introuvable',
  context_length_exceeded: 'texte trop long pour le modèle',
  exceed_context_size_error: 'texte trop long pour le modèle',
  authentication_error: 'clé refusée',
  permission_error: 'droit refusé pour cette clé',
  not_found_error: 'modèle ou ressource introuvable',
  rate_limit_error: 'trop de requêtes',
  overloaded_error: 'fournisseur surchargé',
  billing_error: 'quota ou crédit épuisé',
  request_too_large: 'requête trop volumineuse',
  UNAUTHENTICATED: 'clé refusée',
  PERMISSION_DENIED: 'droit refusé pour cette clé',
  API_KEY_INVALID: 'clé refusée',
  RESOURCE_EXHAUSTED: 'quota ou limite atteints',
  NOT_FOUND: 'modèle ou ressource introuvable',
  DeploymentNotFound: 'déploiement introuvable',
  // Compte ChatGPT (D-430), codes publiés par OpenAI pour l'usage de l'abonnement.
  subscription_sharing_user_not_eligible: 'abonnement ChatGPT non admis (Plus ou Pro attendu)',
  subscription_sharing_usage_limit_exceeded: 'limite d’usage de l’abonnement ChatGPT atteinte (voir ChatGPT, Réglages, Usage)',
  subscription_sharing_usage_unavailable: 'usage de l’abonnement ChatGPT momentanément indisponible',
  subscription_sharing_unsupported_capability: 'demande non admise avec un abonnement ChatGPT',
  subscription_sharing_route_not_supported: 'demande non admise avec un abonnement ChatGPT',
  subscription_sharing_invalid_user: 'compte ChatGPT à reconnecter',
  subscription_sharing_user_unavailable: 'compte ChatGPT momentanément indisponible',
  chatpass_v2_scope_not_authorized: 'droit d’usage de l’abonnement non accordé à la connexion',
  chatpass_v2_invalid_authorization_context: 'compte ChatGPT à reconnecter',
};

const CONTEXT_EXCEEDED = /\b(?:available context size|maximum context length|context (?:length|window|size|overflow))/i;
export const CONTEXT_TOO_LONG =
  'Trop de texte pour ce modèle : choisissez moins de types d’éléments. Avec une IA de ce poste, vous pouvez aussi agrandir le contexte du modèle dans Ollama ou LM Studio.';

/** Motif fixe du premier code connu du corps, comparé par égalité exacte ; `null` sinon. Aucun texte du serveur. */
function knownReason(j: unknown): string | null {
  const o = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
  const err = o(o(j).error);
  const details = Array.isArray(err.details) ? err.details.map((d) => o(d).reason) : [];
  for (const c of [...details, err.code, err.type, err.status]) {
    if (typeof c === 'string' && Object.hasOwn(KNOWN_PROVIDER_CODES, c)) return KNOWN_PROVIDER_CODES[c]!;
  }
  return null;
}

/**
 * Erreur HTTP d'un fournisseur → erreur classée (chantier `fuites-message-fournisseur`, sonde P10).
 *
 * - `message` (rendu au seul appelant, sur le moment) : message fixe, complété du message du fournisseur s'il est
 *   lisible (tronqué à 300 caractères) ;
 * - `kept` (seul texte gardé : trace, historique, journal) : message fixe en français qui porte le statut HTTP et la
 *   nature de l'erreur (gardée aussi à part : `kind`, colonne `error_kind`), motif fixe d'un code connu
 *   (`KNOWN_PROVIDER_CODES`) et, s'il y avait un message du fournisseur, la mention qu'il n'est pas conservé.
 *
 * Option retenue, la plus prudente : **aucun texte du serveur n'est gardé**, même s'il ne semble pas recouper le texte
 * envoyé. Un contrôle de recoupement serait incertain (fragments courts, casse, codage JSON, traduction ou reformulation
 * par le serveur) ; seule une valeur exactement égale à un code de la liste fermée passe, remplacée par un motif fixe
 * de Project OS — le code lui-même n'est pas recopié.
 */
export function httpError(status: number, bodyText: string): AssistantError {
  let detail = '';
  let reason: string | null = null;
  try {
    const j = JSON.parse(bodyText) as { error?: { message?: unknown } | string; message?: unknown };
    const m = typeof j.error === 'string' ? j.error : typeof j.error?.message === 'string' ? j.error.message : typeof j.message === 'string' ? j.message : '';
    detail = m.slice(0, 300);
    reason = knownReason(j);
  } catch {
    /* corps non JSON */
  }
  const motive = reason ? ` Motif indiqué par le fournisseur : ${reason}.` : '';
  const shown = detail ? ` Message du fournisseur (montré à l’envoi seulement, non conservé) : « ${detail} ».` : '';
  const notKept = detail ? ' Message du fournisseur non conservé (il peut reprendre le texte envoyé).' : '';
  const make = (kind: AssistantErrorKind, fixed: string) => new AssistantError(kind, `${fixed}${motive}${shown}`, status, `${fixed}${motive}${notKept}`);
  // Gemini rend une clé invalide en 400 : le motif publié suffit à la reconnaître.
  if (status === 401 || status === 403 || (status === 400 && reason === KNOWN_PROVIDER_CODES.API_KEY_INVALID)) return make('auth', `Accès refusé par le fournisseur (${status}) : vérifiez la clé enregistrée.`);
  if (status === 404) return make('not_found', 'Point d’accès ou modèle introuvable (404) : vérifiez l’adresse et le modèle.');
  if (status === 429) return make('rate_limit', 'Limite d’utilisation atteinte (429) : réessayez plus tard ou vérifiez votre offre auprès du fournisseur.');
  // Texte plus long que ce que le modèle peut lire (D-1266) : code connu, ou phrase des IA de ce poste (Ollama, LM Studio, vLLM), sans code.
  if (status === 400 && (reason === KNOWN_PROVIDER_CODES.context_length_exceeded || CONTEXT_EXCEEDED.test(detail))) return make('too_large', CONTEXT_TOO_LONG);
  if (status === 413) return make('too_large', 'Requête trop volumineuse pour le fournisseur (413) : réduisez le texte envoyé.');
  if (status >= 500) return make('server', `Le fournisseur a rencontré une erreur (${status}) : réessayez plus tard.`);
  if (status >= 300 && status < 400) return new AssistantError('redirect', `Le fournisseur a répondu par une redirection (${status}), qui n’est jamais suivie automatiquement : vérifiez l’adresse.`, status);
  return make('bad_request', `Requête refusée par le fournisseur (${status}).`);
}

function parseJson(bodyText: string): Record<string, unknown> {
  try {
    const j = JSON.parse(bodyText) as unknown;
    if (j && typeof j === 'object' && !Array.isArray(j)) return j as Record<string, unknown>;
  } catch {
    /* ci-dessous */
  }
  throw new AssistantError('invalid_response', 'Réponse du fournisseur illisible (JSON attendu) : rien n’a été créé.');
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Refus du modèle Anthropic (`stop_reason: "refusal"`). */
export const ANTHROPIC_REFUSAL = 'Claude a refusé de répondre à cette demande : rien n’a été créé.';
/** Limite de jetons atteinte avant le texte de la réponse (`stop_reason: "max_tokens"`). */
export const ANTHROPIC_MAX_TOKENS = 'La limite de longueur de réponse a été atteinte avant tout texte : augmentez le nombre maximal de jetons de la connexion.';

/** Refus du modèle (OpenAI : champ `refusal` ; Gemini : demande bloquée ou réponse arrêtée par ses règles). */
export const MODEL_REFUSAL = 'Le modèle a refusé de répondre à cette demande : rien n’a été créé.';
/** Motifs d'arrêt de Gemini qui disent un refus, pas une panne. */
const GEMINI_REFUSALS: readonly string[] = ['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'RECITATION', 'SPII'];

/** Texte d'un message « chat/completions » : chaîne, ou liste de blocs (Mistral : blocs `thinking` jamais lus). */
function completionText(content: unknown): string | null {
  if (typeof content === 'string') return content;
  const parts = (Array.isArray(content) ? content : []).map(obj).filter((b) => b.type === 'text' && typeof b.text === 'string').map((b) => b.text as string);
  return parts.length ? parts.join('') : null;
}

/** Réponse arrêtée par une erreur dite au milieu du flux : même classement que celui d'un refus, sans statut. */
function failedStream(error: unknown): AssistantError {
  const e = httpError(400, JSON.stringify({ error }));
  if (e.kind === 'too_large') return e;
  const said = (text: string) => text.replace('Requête refusée par le fournisseur (400).', 'Le fournisseur n’a pas terminé la réponse.');
  return new AssistantError('invalid_response', said(e.message), null, said(e.kept));
}
const STREAM_CUT = 'Réponse du fournisseur incomplète (flux sans fin de réponse) : rien n’a été créé.';

/** Réponse « chat/completions » d'un bloc, ou reçue au fur et à mesure (D-1395) ; un serveur peut répondre d'un bloc malgré la demande. */
function completionBody(bodyText: string): Record<string, unknown> {
  if (!isEventStream(bodyText)) return parseJson(bodyText);
  const { completion, ended, error } = completionOfStream(bodyText);
  if (error) throw failedStream(error);
  if (!ended) throw new AssistantError('invalid_response', STREAM_CUT);
  return completion;
}

/** Lecture d'une réponse de conversation (statut HTTP 2xx attendu). */
export function parseChatResponse(protocol: AssistantProtocol, status: number, bodyText: string, requestedModel: string): AssistantResponse {
  if (status < 200 || status >= 300) throw httpError(status, bodyText);
  if (protocol === 'openai-responses') return parseResponsesStream(bodyText, requestedModel);
  if (protocol === 'claude-code') return parseClaudeCodeOutput(bodyText, requestedModel);
  const j = protocol === 'openai' ? completionBody(bodyText) : parseJson(bodyText);
  let text: string | null = null;
  let truncated = false;
  let usage: AssistantUsage = { inputTokens: null, outputTokens: null };
  let model = typeof j.model === 'string' && j.model ? j.model : requestedModel;
  if (protocol === 'openai' || protocol === 'azure-openai') {
    const choices = Array.isArray(j.choices) ? j.choices : [];
    const choice = obj(choices[0]);
    const message = obj(choice.message);
    // Réflexion écrite dans la réponse par certains serveurs : retirée ici, pour toutes les lectures (D-1489).
    const written = completionText(message.content);
    text = written === null ? null : withoutThinking(written);
    // Texte vide (la réflexion a tout consommé) : même suite qu'un texte absent, avec sa vraie cause.
    if (!text?.trim()) {
      if (typeof message.refusal === 'string' && message.refusal) throw new AssistantError('invalid_response', MODEL_REFUSAL);
      if (choice.finish_reason === 'content_filter') throw new AssistantError('invalid_response', MODEL_REFUSAL);
      if (choice.finish_reason === 'length') throw new AssistantError('too_large', ANTHROPIC_MAX_TOKENS);
    }
    truncated = choice.finish_reason === 'length';
    const u = obj(j.usage);
    usage = { inputTokens: num(u.prompt_tokens), outputTokens: num(u.completion_tokens) };
  } else if (protocol === 'anthropic') {
    const blocks = Array.isArray(j.content) ? j.content : [];
    // Blocs de réflexion (`thinking`) des modèles récents : jamais lus, seul le texte compte.
    const parts = blocks.map(obj).filter((b) => b.type === 'text' && typeof b.text === 'string').map((b) => b.text as string);
    text = parts.length ? parts.join('') : null;
    // Refus du modèle (réponse 200, `stop_reason: "refusal"`) : message fixe, jamais un texte du fournisseur.
    if (j.stop_reason === 'refusal') throw new AssistantError('invalid_response', ANTHROPIC_REFUSAL);
    // Limite de jetons atteinte avant tout texte (la réflexion l'a consommée) : dit comme tel.
    if (text === null && j.stop_reason === 'max_tokens') throw new AssistantError('too_large', ANTHROPIC_MAX_TOKENS);
    truncated = j.stop_reason === 'max_tokens';
    const u = obj(j.usage);
    usage = { inputTokens: num(u.input_tokens), outputTokens: num(u.output_tokens) };
  } else {
    const candidates = Array.isArray(j.candidates) ? j.candidates : [];
    const candidate = obj(candidates[0]);
    const parts = obj(candidate.content).parts;
    // Parties de réflexion (`thought: true`) : jamais lues, seul le texte de la réponse compte.
    const texts = (Array.isArray(parts) ? parts : []).map(obj).filter((p) => p.thought !== true && typeof p.text === 'string').map((p) => p.text as string);
    text = texts.length ? texts.join('') : null;
    if (!text?.trim()) {
      if (obj(j.promptFeedback).blockReason || GEMINI_REFUSALS.includes(String(candidate.finishReason))) throw new AssistantError('invalid_response', MODEL_REFUSAL);
      if (candidate.finishReason === 'MAX_TOKENS') throw new AssistantError('too_large', ANTHROPIC_MAX_TOKENS);
    }
    truncated = candidate.finishReason === 'MAX_TOKENS';
    const u = obj(j.usageMetadata);
    usage = { inputTokens: num(u.promptTokenCount), outputTokens: num(u.candidatesTokenCount) };
    if (typeof j.modelVersion === 'string' && j.modelVersion) model = j.modelVersion;
  }
  if (text === null) throw new AssistantError('invalid_response', 'Réponse du fournisseur sans texte exploitable : rien n’a été créé.');
  return { text, model, usage, ...(truncated ? { truncated } : {}) };
}

/** Lecture de la liste des modèles : identifiants et capacités **déclarées par le fournisseur** quand il les donne. */
export function parseModelsResponse(protocol: AssistantProtocol, status: number, bodyText: string): ModelInfo[] {
  if (status < 200 || status >= 300) throw httpError(status, bodyText);
  const j = parseJson(bodyText);
  const out: ModelInfo[] = [];
  // Compte ChatGPT (D-580) : le même point d'accès rend `models[]` (`slug`, `display_name`, `visibility`), pas `data[]`.
  const accountList = protocol === 'openai-responses' && Array.isArray(j.models);
  if (protocol === 'gemini') {
    for (const m of (Array.isArray(j.models) ? j.models : []).map(obj)) {
      if (typeof m.name !== 'string' || !m.name) continue;
      const methods = Array.isArray(m.supportedGenerationMethods) ? m.supportedGenerationMethods : null;
      const context = num(m.inputTokenLimit);
      out.push({
        id: m.name.replace(/^models\//, ''),
        label: typeof m.displayName === 'string' ? m.displayName : null,
        capabilities: {
          ...(methods ? { text: { value: methods.includes('generateContent'), source: 'declared-by-provider' as const } } : {}),
          ...(context !== null ? { context: { value: context, source: 'declared-by-provider' as const } } : {}),
        },
      });
    }
  } else {
    for (const m of (accountList ? (j.models as unknown[]) : Array.isArray(j.data) ? j.data : []).map(obj)) {
      const id = accountList ? m.slug : m.id;
      if (typeof id !== 'string' || !id) continue;
      // Catalogue d'un compte ChatGPT (D-430) : seules les entrées `visibility: "list"` sont à proposer.
      if (typeof m.visibility === 'string' && m.visibility !== 'list') continue;
      out.push({ id, label: typeof m.display_name === 'string' ? m.display_name : null, capabilities: {} });
    }
  }
  if (!out.length && !accountList && !Array.isArray(protocol === 'gemini' ? j.models : j.data)) {
    throw new AssistantError('invalid_response', 'Liste des modèles illisible : saisissez le modèle explicitement.');
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

/** Texte d'un objet « réponse » de l'API Responses : blocs `output_text` des messages produits. */
function responsesText(response: Record<string, unknown>): string | null {
  const parts: string[] = [];
  for (const item of (Array.isArray(response.output) ? response.output : []).map(obj)) {
    if (item.type !== 'message') continue;
    for (const c of (Array.isArray(item.content) ? item.content : []).map(obj)) {
      if (c.type === 'output_text' && typeof c.text === 'string') parts.push(c.text);
      if (c.type === 'refusal') throw new AssistantError('invalid_response', MODEL_REFUSAL);
    }
  }
  return parts.length ? parts.join('') : null;
}

/**
 * Lecture du flux d'événements de l'API Responses (compte ChatGPT, D-430 : `stream: true` exigé). Seul l'événement
 * `response.completed` fait foi ; `response.failed`, `response.incomplete` ou `error` : erreur classée, avec un code
 * connu repris par son motif fixe, jamais le texte du serveur dans ce qui est gardé. Flux sans fin : réponse illisible.
 */
export function parseResponsesStream(bodyText: string, requestedModel: string): AssistantResponse {
  let completed: Record<string, unknown> | null = null;
  let failure: unknown = null;
  for (const ev of eventsOf(bodyText)) {
    if (ev.type === 'response.completed') completed = obj(ev.response);
    else if (ev.type === 'response.failed' || ev.type === 'response.incomplete') failure = obj(ev.response).error ?? { code: ev.type };
    else if (ev.type === 'error') failure = ev.error ?? ev;
  }
  if (!completed) throw failure ? failedStream(failure) : new AssistantError('invalid_response', STREAM_CUT);
  const text = responsesText(completed);
  if (text === null) throw new AssistantError('invalid_response', 'Réponse du fournisseur sans texte exploitable : rien n’a été créé.');
  const u = obj(completed.usage);
  return { text, model: typeof completed.model === 'string' && completed.model ? completed.model : requestedModel, usage: { inputTokens: num(u.input_tokens), outputTokens: num(u.output_tokens) }, ...(cutByLength(completed) ? { truncated: true } : {}) };
}

/** Réponse arrêtée par la limite de longueur (`status: "incomplete"`, motif `max_output_tokens`). */
const cutByLength = (response: Record<string, unknown>): boolean => obj(response.incomplete_details).reason === 'max_output_tokens';

/**
 * Lecture de la sortie de `claude -p --output-format json` (Claude Code du poste, D-430) : `result` est le texte,
 * `is_error` une erreur (connexion absente, limite de l'abonnement…) dite par un message fixe, sans le texte de Claude
 * Code dans ce qui est gardé ; `modelUsage` nomme le modèle réellement employé.
 */
export function parseClaudeCodeOutput(stdout: string, requestedModel: string): AssistantResponse {
  let j: Record<string, unknown>;
  try {
    // Dernière ligne JSON (Claude Code peut écrire des avertissements avant).
    const lines = stdout.trim().split(/\r?\n/).filter((l) => l.trim().startsWith('{'));
    j = obj(JSON.parse(lines.at(-1) ?? ''));
  } catch {
    throw new AssistantError('invalid_response', 'Réponse de Claude Code illisible (JSON attendu) : rien n’a été créé. Vérifiez que Claude Code est à jour.');
  }
  const result = typeof j.result === 'string' ? j.result : null;
  if (j.is_error === true || (j.subtype !== undefined && j.subtype !== 'success')) {
    const said = (result ?? '').slice(0, 300);
    const login = /log ?in|auth|credential|connect/i.test(said);
    const limit = /limit|usage|quota|rate/i.test(said);
    const fixed = login
      ? 'Claude Code n’est pas connecté à votre compte Claude : ouvrez un terminal, lancez « claude », puis connectez-vous (commande /login).'
      : limit
        ? 'Limite d’usage de votre abonnement Claude atteinte : réessayez plus tard.'
        : 'Claude Code a signalé une erreur : rien n’a été créé.';
    const kind = login ? 'auth' : limit ? 'rate_limit' : 'server';
    throw new AssistantError(kind, said ? `${fixed} Message de Claude Code (montré à l’envoi seulement, non conservé) : « ${said} ».` : fixed, null, fixed);
  }
  if (result === null || !result.trim()) throw new AssistantError('invalid_response', 'Réponse de Claude Code sans texte exploitable : rien n’a été créé.');
  const u = obj(j.usage);
  const used = Object.keys(obj(j.modelUsage));
  return { text: result, model: used[0] ?? requestedModel, usage: { inputTokens: num(u.input_tokens), outputTokens: num(u.output_tokens) }, ...(j.stop_reason === 'max_tokens' ? { truncated: true } : {}) };
}
