/**
 * Contrat « assistant » et adaptateurs **par protocole** (R-27 ; `docs/conception/FOURNISSEURS.md` §4.3) : chaque
 * adaptateur construit la requête HTTP et lit la réponse, sans réseau (fonctions pures, testées unitairement ; le
 * transport est dans le module backend `providers`). Erreurs classées, message lisible en français.
 *
 * Aucune version de modèle figée : le modèle est toujours un paramètre saisi ou choisi dans la liste lue.
 */
import type { AssistantProtocol } from './catalog';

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

export const ASSISTANT_ERROR_KINDS = ['auth', 'rate_limit', 'not_found', 'bad_request', 'server', 'invalid_response', 'network', 'timeout', 'too_large', 'redirect'] as const;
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
      return { authorization: `Bearer ${secret}` };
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
        max_tokens: req.maxTokens,
        // OpenAI seulement (effet non vérifié, voir `retention.ts`) ; Azure partage cette branche et ne reçoit rien.
        ...(protocol === 'openai' && settings.noRetention === true ? { store: false } : {}),
      };
    case 'anthropic':
      return { model: settings.model, max_tokens: req.maxTokens, system: req.system, messages: req.messages.map((m) => ({ role: m.role, content: m.content })) };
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
      return `${base}/v1/messages`;
    case 'gemini':
      return `${base}/v1beta/models/${encodeURIComponent(settings.model)}:generateContent`;
    case 'azure-openai':
      return `${base}/openai/deployments/${encodeURIComponent(settings.model)}/chat/completions?api-version=${encodeURIComponent(requireApiVersion(settings))}`;
  }
}

export function buildChatRequest(protocol: AssistantProtocol, settings: EndpointSettings, secret: string | null, req: AssistantRequest): HttpRequestSpec {
  if (!settings.model.trim()) throw new AssistantError('bad_request', 'Choisissez ou saisissez un modèle.');
  const headers: Record<string, string> = { 'content-type': 'application/json', accept: 'application/json', ...authHeaders(protocol, secret) };
  if (protocol === 'anthropic') headers['anthropic-version'] = ANTHROPIC_API_VERSION;
  return { method: 'POST', url: chatUrl(protocol, settings), headers, body: JSON.stringify(chatBody(protocol, settings, req)) };
}

/** Requête de la liste des modèles, `null` si le protocole ne la permet pas (Azure : déploiements saisis). */
export function buildModelsRequest(protocol: AssistantProtocol, settings: Pick<EndpointSettings, 'baseUrl'>, secret: string | null): HttpRequestSpec | null {
  const base = trimSlash(settings.baseUrl);
  const headers: Record<string, string> = { accept: 'application/json', ...authHeaders(protocol, secret) };
  switch (protocol) {
    case 'openai':
      return { method: 'GET', url: `${base}/models`, headers, body: null };
    case 'anthropic':
      return { method: 'GET', url: `${base}/v1/models`, headers: { ...headers, 'anthropic-version': ANTHROPIC_API_VERSION }, body: null };
    case 'gemini':
      return { method: 'GET', url: `${base}/v1beta/models`, headers, body: null };
    case 'azure-openai':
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
};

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
  if (status === 401 || status === 403) return make('auth', `Accès refusé par le fournisseur (${status}) : vérifiez la clé enregistrée.`);
  if (status === 404) return make('not_found', 'Point d’accès ou modèle introuvable (404) : vérifiez l’adresse et le modèle.');
  if (status === 429) return make('rate_limit', 'Limite d’utilisation atteinte (429) : réessayez plus tard ou vérifiez votre offre auprès du fournisseur.');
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

/** Lecture d'une réponse de conversation (statut HTTP 2xx attendu). */
export function parseChatResponse(protocol: AssistantProtocol, status: number, bodyText: string, requestedModel: string): AssistantResponse {
  if (status < 200 || status >= 300) throw httpError(status, bodyText);
  const j = parseJson(bodyText);
  let text: string | null = null;
  let usage: AssistantUsage = { inputTokens: null, outputTokens: null };
  let model = typeof j.model === 'string' && j.model ? j.model : requestedModel;
  if (protocol === 'openai' || protocol === 'azure-openai') {
    const choices = Array.isArray(j.choices) ? j.choices : [];
    const content = obj(obj(choices[0]).message).content;
    text = typeof content === 'string' ? content : null;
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
    const u = obj(j.usage);
    usage = { inputTokens: num(u.input_tokens), outputTokens: num(u.output_tokens) };
  } else {
    const candidates = Array.isArray(j.candidates) ? j.candidates : [];
    const parts = obj(obj(candidates[0]).content).parts;
    const texts = (Array.isArray(parts) ? parts : []).map(obj).filter((p) => typeof p.text === 'string').map((p) => p.text as string);
    text = texts.length ? texts.join('') : null;
    const u = obj(j.usageMetadata);
    usage = { inputTokens: num(u.promptTokenCount), outputTokens: num(u.candidatesTokenCount) };
    if (typeof j.modelVersion === 'string' && j.modelVersion) model = j.modelVersion;
  }
  if (text === null) throw new AssistantError('invalid_response', 'Réponse du fournisseur sans texte exploitable : rien n’a été créé.');
  return { text, model, usage };
}

/** Lecture de la liste des modèles : identifiants et capacités **déclarées par le fournisseur** quand il les donne. */
export function parseModelsResponse(protocol: AssistantProtocol, status: number, bodyText: string): ModelInfo[] {
  if (status < 200 || status >= 300) throw httpError(status, bodyText);
  const j = parseJson(bodyText);
  const out: ModelInfo[] = [];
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
    for (const m of (Array.isArray(j.data) ? j.data : []).map(obj)) {
      if (typeof m.id !== 'string' || !m.id) continue;
      out.push({ id: m.id, label: typeof m.display_name === 'string' ? m.display_name : null, capabilities: {} });
    }
  }
  if (!out.length && !Array.isArray(protocol === 'gemini' ? j.models : j.data)) {
    throw new AssistantError('invalid_response', 'Liste des modèles illisible : saisissez le modèle explicitement.');
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}
