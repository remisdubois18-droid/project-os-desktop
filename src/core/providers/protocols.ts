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

/** Erreur d'un fournisseur, classée ; `message` est lisible et ne contient jamais de secret. */
export class AssistantError extends Error {
  constructor(
    readonly kind: AssistantErrorKind,
    message: string,
    readonly status: number | null = null,
  ) {
    super(message);
    this.name = 'AssistantError';
  }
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

/** Erreur HTTP d'un fournisseur → erreur classée, avec le message du fournisseur s'il est lisible (tronqué). */
export function httpError(status: number, bodyText: string): AssistantError {
  let detail = '';
  try {
    const j = JSON.parse(bodyText) as { error?: { message?: unknown } | string; message?: unknown };
    const m = typeof j.error === 'string' ? j.error : typeof j.error?.message === 'string' ? j.error.message : typeof j.message === 'string' ? j.message : '';
    detail = m.slice(0, 300);
  } catch {
    /* corps non JSON */
  }
  const suffix = detail ? ` Message du fournisseur : « ${detail} ».` : '';
  if (status === 401 || status === 403) return new AssistantError('auth', `Accès refusé par le fournisseur (${status}) : vérifiez la clé enregistrée.${suffix}`, status);
  if (status === 404) return new AssistantError('not_found', `Point d’accès ou modèle introuvable (404) : vérifiez l’adresse et le modèle.${suffix}`, status);
  if (status === 429) return new AssistantError('rate_limit', `Limite d’utilisation atteinte (429) : réessayez plus tard ou vérifiez votre offre auprès du fournisseur.${suffix}`, status);
  if (status === 413) return new AssistantError('too_large', `Requête trop volumineuse pour le fournisseur (413) : réduisez le texte envoyé.${suffix}`, status);
  if (status >= 500) return new AssistantError('server', `Le fournisseur a rencontré une erreur (${status}) : réessayez plus tard.${suffix}`, status);
  if (status >= 300 && status < 400) return new AssistantError('redirect', `Le fournisseur a répondu par une redirection (${status}), qui n’est jamais suivie automatiquement : vérifiez l’adresse.`, status);
  return new AssistantError('bad_request', `Requête refusée par le fournisseur (${status}).${suffix}`, status);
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
    const parts = blocks.map(obj).filter((b) => b.type === 'text' && typeof b.text === 'string').map((b) => b.text as string);
    text = parts.length ? parts.join('') : null;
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
