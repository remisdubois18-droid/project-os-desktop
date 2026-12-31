/**
 * Serveur simulé local des fournisseurs d'assistants (aucun identifiant réel, aucun réseau extérieur) : un seul
 * serveur HTTP sur 127.0.0.1, un préfixe par protocole :
 * - `/openai/v1` : API compatible OpenAI (`GET /models`, `POST /chat/completions`, en-tête `authorization: Bearer`) ;
 *   `POST /responses` : API Responses en flux d'événements (compte ChatGPT, D-430 ; `store: false` et `stream: true` exigés) ;
 * - `/anthropic` : API Anthropic (`GET /v1/models`, `POST /v1/messages`, `x-api-key`, `anthropic-version`) ;
 * - `/gemini` : API Gemini (`GET /v1beta/models`, `POST /v1beta/models/<m>:generateContent`, `x-goog-api-key`) ;
 * - `/azure` : API Azure OpenAI (`POST /openai/deployments/<d>/chat/completions?api-version=…`, `api-key`).
 * Formes de réponse reprises de la documentation publique des protocoles telle que connue du chantier ; pannes
 * simulables (erreur, JSON invalide, délai, refus d'accès, redirection, réponse sans texte).
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export type SimulatedMode = 'ok' | 'server-error' | 'invalid-json' | 'delay' | 'slow-body' | 'no-text' | 'rate-limit' | 'redirect' | 'models-unavailable';

export interface SimulatedAssistantOptions {
  /** Clé attendue ; `null` : aucune clé exigée. */
  key: string | null;
  models: string[];
  mode: SimulatedMode;
  delayMs: number;
  /** Refus d'accès qui renvoie la clé présentée tronquée (comme certains fournisseurs) : « sk-abc…wxyz ». */
  echoKey: boolean;
  /** Liste des modèles d'un compte ChatGPT (`models[].slug`) au lieu de celle d'une clé (`data[].id`). */
  accountModels: boolean;
  /** Refuse `max_tokens`, comme les modèles récents d'OpenAI (`max_completion_tokens` attendu). */
  refuseMaxTokens: boolean;
  /** Transcription rendue par `POST …/audio/transcriptions` (moteur de transcription simulé). */
  transcript: string;
  /** Moteur de transcription qui refuse `verbose_json` et rend le texte seul, comme `gpt-transcribe` (D-1255). */
  textOnly?: boolean;
  /** Texte rendu par le modèle pour une requête (hors test de connexion). */
  reply: (userText: string) => string;
  /** Panne (500) à partir de la N+1-ième requête d'assistant (hors test de connexion) ; `null` : jamais. */
  failAfterReplies: number | null;
  /** Réponse arrêtée par la limite de longueur, hors test de connexion (`finish_reason: 'length'`, protocole OpenAI). */
  cut?: boolean;
  /** Modèles chargés, comme le dit Ollama (`/api/ps`) : contexte par nom de modèle. */
  loaded?: Record<string, number>;
  /** Répond comme Ollama à `/api/version` et `/api/show` (D-1485) : hôte qui exécute le modèle, `null` sur le poste, `muet` sans fiche lisible. */
  ollama?: Record<string, string | null>;
  /** Appelé à la réception de chaque demande, avant d'y répondre. */
  during?: ((path: string) => Promise<void>) | undefined;
  /** Autre logiciel du poste qui imite Ollama à moitié : version sans fiche (`half`), ou liaison coupée sur une adresse inconnue (`cuts`). */
  mimics?: 'half' | 'cuts' | undefined;
  /** Répond d'un bloc malgré `stream: true` (protocole OpenAI). */
  whole?: boolean;
  /** Réponse au fur et à mesure (protocole OpenAI, `stream: true`) : attend entre les deux moitiés du texte. */
  halfway?: () => Promise<void>;
  /** Flux arrêté avant sa fin (`cut-off`), ou par une erreur annoncée au milieu (`error`). */
  broken?: 'cut-off' | 'error' | null;
}

export interface RecordedRequest {
  protocol: 'openai' | 'anthropic' | 'gemini' | 'azure' | 'unknown';
  method: string;
  path: string;
  headers: Record<string, string | string[] | undefined>;
  body: string;
}

export interface SimulatedAssistantServer {
  url: string;
  /** Adresse de base à saisir pour chaque protocole. */
  base: { openai: string; anthropic: string; gemini: string; azure: string };
  requests: RecordedRequest[];
  uploads: ReceivedUpload[];
  set(opts: Partial<SimulatedAssistantOptions>): void;
  close(): Promise<void>;
}

export const DEFAULT_TRANSCRIPT = 'Bonjour à tous. Alice enverra le compte rendu avant le 5 octobre. Bob prépare le budget révisé.';

/** Envois d'audio reçus (taille du fichier, modèle, langue), pour vérifier ce qui est parti. */
export interface ReceivedUpload {
  model: string | null;
  language: string | null;
  fileName: string | null;
  fileBytes: number;
}

export const DEFAULT_REPLY = (text: string): string =>
  JSON.stringify({
    actions: [
      { title: 'Envoyer le compte rendu aux participants', assignee: 'Alice', due: '2026-10-05', excerpt: text.slice(0, 40) },
      { title: 'Préparer le budget révisé', assignee: null, due: null, excerpt: null },
    ],
  });

function readRaw(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
  });
}

/** Lecture minimale d'un corps `multipart/form-data` (champs texte, fichier). */
function parseMultipart(raw: Buffer, contentType: string): { fields: Record<string, string>; file: { name: string; bytes: number } | null } {
  const boundary = /boundary=([^;]+)/.exec(contentType)?.[1];
  const fields: Record<string, string> = {};
  let file: { name: string; bytes: number } | null = null;
  if (!boundary) return { fields, file };
  const text = raw.toString('latin1');
  for (const part of text.split(`--${boundary}`)) {
    const sep = part.indexOf('\r\n\r\n');
    if (sep < 0) continue;
    const head = part.slice(0, sep);
    const body = part.slice(sep + 4).replace(/\r\n$/, '');
    const name = /name="([^"]+)"/.exec(head)?.[1];
    if (!name) continue;
    const filename = /filename="([^"]*)"/.exec(head)?.[1];
    if (filename !== undefined) file = { name: filename, bytes: Buffer.byteLength(body, 'latin1') };
    else fields[name] = Buffer.from(body, 'latin1').toString('utf8');
  }
  return { fields, file };
}

/** Mode « corps lent » : en-têtes et début du corps tout de suite, fin du corps après le délai. */
let slowBodyMs = 0;

function send(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json', ...headers });
  if (slowBodyMs > 0 && text.length > 1) {
    res.write(text.slice(0, 1));
    setTimeout(() => res.end(text.slice(1)), slowBodyMs).unref();
    return;
  }
  res.end(text);
}

/** Texte de l'utilisateur (dernier message) selon le protocole. */
function userText(protocol: RecordedRequest['protocol'], body: string): string {
  try {
    const j = JSON.parse(body) as Record<string, unknown>;
    if (protocol === 'gemini') {
      const contents = j.contents as { parts: { text: string }[] }[];
      return contents.at(-1)?.parts.map((p) => p.text).join('') ?? '';
    }
    if (Array.isArray(j.input)) return (j.input as { role: string; content: string }[]).filter((m) => m.role === 'user').at(-1)?.content ?? '';
    const messages = j.messages as { role: string; content: string }[];
    return messages.filter((m) => m.role === 'user').at(-1)?.content ?? '';
  } catch {
    return '';
  }
}

export async function startSimulatedAssistantServer(initial: Partial<SimulatedAssistantOptions> = {}): Promise<SimulatedAssistantServer> {
  const opts: SimulatedAssistantOptions = { key: null, models: ['modele-simule-a', 'modele-simule-b'], mode: 'ok', delayMs: 0, echoKey: false, accountModels: false, refuseMaxTokens: false, transcript: DEFAULT_TRANSCRIPT, reply: DEFAULT_REPLY, failAfterReplies: null, ...initial };
  let replies = 0;
  const requests: RecordedRequest[] = [];
  const uploads: ReceivedUpload[] = [];

  const server: Server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const path = url.pathname;
    const protocol: RecordedRequest['protocol'] = path.startsWith('/openai/') ? 'openai' : path.startsWith('/anthropic/') ? 'anthropic' : path.startsWith('/gemini/') ? 'gemini' : path.startsWith('/azure/') ? 'azure' : 'unknown';
    const raw = await readRaw(req);
    const body = raw.toString('utf8');
    requests.push({ protocol, method: req.method ?? '', path: `${path}${url.search}`, headers: { ...req.headers }, body });

    // Le modèle est lent, pas la question « où s'exécute-t-il ? » (D-1485) : « pendant l'envoi » reste bien pendant l'envoi.
    if (opts.mode === 'delay' && !/\/api\/(version|show)$/.test(path)) await new Promise((r) => setTimeout(r, opts.delayMs));
    slowBodyMs = opts.mode === 'slow-body' ? opts.delayMs : 0;
    if (opts.mode === 'redirect') return send(res, 302, '', { location: 'http://127.0.0.1:9/ailleurs' });

    await opts.during?.(path);
    if (opts.mimics === 'cuts' && path.endsWith('/api/version')) return void req.socket.destroy();
    if (opts.mimics && path.endsWith('/api/version')) return send(res, 200, { version: '1.0' });
    if (path === '/api/ps' && opts.loaded) return send(res, 200, { models: Object.entries(opts.loaded).map(([name, context_length]) => ({ name, model: name, context_length })) });

    if (opts.ollama && path.endsWith('/api/version')) return send(res, 200, { version: '0.40.26' });
    if (opts.ollama && path.endsWith('/api/show')) {
      const name = String((JSON.parse(body) as { model?: unknown }).model ?? '');
      const place = opts.ollama[name];
      if (place === undefined) return send(res, 404, { error: `model '${name}' not found` });
      if (place === 'muet') return send(res, 500, { error: 'fiche illisible' });
      return send(res, 200, { details: { family: 'essai' }, capabilities: ['completion'], ...(place ? { remote_model: 'grand-modele', remote_host: place } : {}) });
    }

    // Authentification propre à chaque protocole.
    const presented =
      protocol === 'openai'
        ? (req.headers.authorization ?? '').replace(/^Bearer /, '')
        : protocol === 'anthropic'
          ? String(req.headers['x-api-key'] ?? '')
          : protocol === 'gemini'
            ? String(req.headers['x-goog-api-key'] ?? '')
            : String(req.headers['api-key'] ?? '');
    if (opts.key !== null && presented !== opts.key) {
      if (opts.echoKey) return send(res, 401, { error: { message: `Incorrect API key provided: ${presented.slice(0, 6)}****${presented.slice(-4)}. You can find your API key in your account.` } });
      return send(res, 401, protocol === 'anthropic' ? { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } } : { error: { message: 'Clé invalide (serveur simulé).' } });
    }
    if (protocol === 'anthropic' && req.headers['anthropic-version'] === undefined) return send(res, 400, { type: 'error', error: { message: 'anthropic-version manquant' } });
    if (opts.mode === 'rate-limit') return send(res, 429, { error: { message: 'Trop de requêtes (serveur simulé).' } });
    if (opts.mode === 'server-error') return send(res, 500, { error: { message: 'Panne simulée.' } });

    const isModels = req.method === 'GET' && /\/models$/.test(path);
    if (isModels) {
      if (opts.mode === 'models-unavailable') return send(res, 404, { error: { message: 'Liste indisponible (serveur simulé).' } });
      if (protocol === 'gemini') {
        return send(res, 200, { models: opts.models.map((m) => ({ name: `models/${m}`, displayName: m.toUpperCase(), inputTokenLimit: 32768, supportedGenerationMethods: ['generateContent'] })) });
      }
      if (protocol === 'openai' && opts.accountModels) {
        return send(res, 200, { models: [...opts.models.map((m) => ({ slug: m, display_name: m.toUpperCase(), visibility: 'list' })), { slug: 'modele-cache', display_name: 'Caché', visibility: 'hide' }] });
      }
      if (protocol === 'openai' || protocol === 'anthropic') return send(res, 200, { data: [...opts.models.map((m) => ({ id: m, ...(protocol === 'anthropic' ? { display_name: m.toUpperCase(), type: 'model' } : { object: 'model', visibility: 'list' }) })), ...(protocol === 'openai' ? [{ id: 'modele-cache', object: 'model', visibility: 'hide' }] : [])] });
      return send(res, 404, { error: { message: 'Inconnu.' } });
    }
    if (req.method !== 'POST') return send(res, 404, { error: { message: `Route inconnue : ${path}` } });

    // Moteur de transcription simulé (API « audio/transcriptions » compatible OpenAI, réponse `verbose_json`).
    if (protocol === 'openai' && path.endsWith('/audio/transcriptions')) {
      const form = parseMultipart(raw, String(req.headers['content-type'] ?? ''));
      uploads.push({ model: form.fields.model ?? null, language: form.fields.language ?? null, fileName: form.file?.name ?? null, fileBytes: form.file?.bytes ?? 0 });
      if (!form.file || !form.fields.model) return send(res, 400, { error: { message: 'Fichier ou modèle manquant.' } });
      if (!opts.models.includes(form.fields.model)) return send(res, 404, { error: { message: `Modèle inconnu : ${form.fields.model}` } });
      if (opts.mode === 'invalid-json') {
        res.writeHead(200, { 'content-type': 'application/json' });
        return res.end('{ pas du json');
      }
      if (opts.textOnly && form.fields.response_format !== 'json') return send(res, 400, { error: { message: `response_format '${form.fields.response_format}' is not compatible with this model.`, param: 'response_format' } });
      if (opts.textOnly) return send(res, 200, { text: opts.transcript, usage: { type: 'tokens', total_tokens: 59 } });
      const sentences = opts.transcript.split(/(?<=\.)\s+/).filter(Boolean);
      return send(res, 200, {
        task: 'transcribe',
        language: form.fields.language ?? 'french',
        duration: sentences.length * 3,
        text: opts.transcript,
        segments: sentences.map((t, i) => ({ id: i, start: i * 3, end: i * 3 + 3, text: t })),
      });
    }

    // Modèle demandé.
    let model = '';
    try {
      if (protocol === 'gemini') model = decodeURIComponent(/\/v1beta\/models\/([^/:]+):generateContent$/.exec(path)?.[1] ?? '');
      else if (protocol === 'azure') {
        model = decodeURIComponent(/\/openai\/deployments\/([^/]+)\/chat\/completions$/.exec(path)?.[1] ?? '');
        if (!url.searchParams.get('api-version')) return send(res, 400, { error: { message: 'api-version manquant' } });
      } else model = String((JSON.parse(body) as { model?: unknown }).model ?? '');
    } catch {
      return send(res, 400, { error: { message: 'JSON invalide' } });
    }
    const known = protocol === 'azure' || opts.models.includes(model);
    if (!known) return send(res, 404, { error: { message: `Modèle inconnu : ${model}` } });

    if (opts.refuseMaxTokens && protocol === 'openai' && 'max_tokens' in (JSON.parse(body) as object)) return send(res, 400, { error: { message: "Unsupported parameter: 'max_tokens' is not supported with this model." } });
    const responses = protocol === 'openai' && path.endsWith('/responses');
    if (responses) {
      const j = JSON.parse(body) as Record<string, unknown>;
      if (j.store !== false || j.stream !== true || 'max_output_tokens' in j || 'messages' in j) return send(res, 400, { error: { code: 'subscription_sharing_unsupported_capability', message: 'Champs refusés (serveur simulé).' } });
    }
    const text = userText(protocol, body);
    if (!text.startsWith('Test de connexion') && opts.failAfterReplies !== null && ++replies > opts.failAfterReplies) return send(res, 500, { error: { message: 'Panne simulée.' } });
    const answer = text.startsWith('Test de connexion') ? 'OK' : opts.reply(text);
    if (opts.mode === 'invalid-json') {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end('{ pas du json');
    }
    const noText = opts.mode === 'no-text';
    if (responses) {
      const response = { id: 'resp_sim', object: 'response', status: 'completed', model, output: noText ? [] : [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: answer }] }], usage: { input_tokens: 12, output_tokens: 34 } };
      const events = [
        { type: 'response.created', response: { ...response, status: 'in_progress', output: [] } },
        ...(noText ? [] : [{ type: 'response.output_text.delta', delta: answer.slice(0, 10) }]),
        { type: 'response.completed', response },
      ];
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      return res.end(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(''));
    }
    if (protocol === 'openai' && !opts.whole && opts.mode !== 'slow-body' && (JSON.parse(body) as { stream?: unknown }).stream === true) {
      const event = (e: unknown) => res.write(`data: ${JSON.stringify(e)}\n\n`);
      const chunk = (delta: object, finish_reason: string | null = null) => event({ id: 'sim-1', object: 'chat.completion.chunk', model, choices: [{ index: 0, delta, finish_reason }] });
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      chunk({ role: 'assistant', content: '' });
      const half = Math.ceil(answer.length / 2);
      if (!noText) chunk({ content: answer.slice(0, half) });
      await opts.halfway?.();
      if (opts.broken === 'error') event({ error: { message: 'Panne simulée au milieu.' } });
      if (opts.broken) return res.end();
      if (!noText) chunk({ content: answer.slice(half) });
      chunk({}, opts.cut && !text.startsWith('Test de connexion') ? 'length' : 'stop');
      event({ id: 'sim-1', object: 'chat.completion.chunk', model, choices: [], usage: { prompt_tokens: 12, completion_tokens: 34 } });
      return res.end('data: [DONE]\n\n');
    }
    if (protocol === 'openai' || protocol === 'azure') {
      return send(res, 200, { id: 'sim-1', object: 'chat.completion', model, choices: [{ index: 0, message: { role: 'assistant', content: noText ? null : answer }, finish_reason: opts.cut && !text.startsWith('Test de connexion') ? 'length' : 'stop' }], usage: { prompt_tokens: 12, completion_tokens: 34 } });
    }
    if (protocol === 'anthropic') {
      return send(res, 200, { id: 'msg_sim', type: 'message', role: 'assistant', model, content: noText ? [] : [{ type: 'text', text: answer }], usage: { input_tokens: 12, output_tokens: 34 } });
    }
    return send(res, 200, { candidates: noText ? [] : [{ content: { role: 'model', parts: [{ text: answer }] } }], usageMetadata: { promptTokenCount: 12, candidatesTokenCount: 34 }, modelVersion: model });
  });

  // Aucune fermeture d'une connexion inactive par le serveur (MC27-M-1, demande K-18) : sous la charge de `npm run verify`,
  // la boucle d'événements peut être retardée de plus de 5 s (délai par défaut) entre deux appels, et le client reprenait
  // la connexion que le serveur fermait au même moment (« ECONNRESET »). Le client ferme lui-même ses connexions
  // inactives ; `close()` ferme toutes les connexions.
  server.keepAliveTimeout = 0;
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    url,
    base: { openai: `${url}/openai/v1`, anthropic: `${url}/anthropic`, gemini: `${url}/gemini`, azure: `${url}/azure` },
    requests,
    uploads,
    set: (o) => {
      if ('failAfterReplies' in o) replies = 0;
      Object.assign(opts, o);
    },
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}
