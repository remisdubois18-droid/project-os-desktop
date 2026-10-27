/**
 * Serveur simulé « recopie » des fournisseurs d'assistants (S1, UC-41) : fichier propre, `assistant-server.ts` reste
 * inchangé. Même disposition (un serveur sur 127.0.0.1, un préfixe par protocole : `/openai/v1`, `/anthropic`,
 * `/gemini`, `/azure`) et mêmes en-têtes d'authentification. Aucun identifiant réel, aucun réseau extérieur. Trois modes :
 * - `echo-text` : répond 400 en recopiant le **texte envoyé** (dernier message de l'utilisateur) dans le message d'erreur ;
 * - `echo-text-ok` : répond 200 dont le texte du modèle est le **texte envoyé** ;
 * - `echo-key` : répond 401 en recopiant la **clé entière** présentée, en clair, en base64 et en hexadécimal.
 * Les requêtes reçues sont gardées (`requests`) pour vérifier ce qui est parti et ce qui ne l'est pas.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { RecordedRequest } from './assistant-server';

export type EchoMode = 'echo-text' | 'echo-text-ok' | 'echo-key';

export interface EchoAssistantOptions {
  mode: EchoMode;
  /** Modèles rendus par la liste des modèles. */
  models: string[];
}

export interface EchoAssistantServer {
  url: string;
  base: { openai: string; anthropic: string; gemini: string; azure: string };
  requests: RecordedRequest[];
  set(opts: Partial<EchoAssistantOptions>): void;
  close(): Promise<void>;
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  });
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

/** Texte envoyé par l'utilisateur (dernier message) ; à défaut, le corps entier reçu. */
function sentText(protocol: RecordedRequest['protocol'], body: string): string {
  try {
    const j = JSON.parse(body) as Record<string, unknown>;
    if (protocol === 'gemini') return (j.contents as { parts: { text: string }[] }[]).at(-1)?.parts.map((p) => p.text).join('') ?? body;
    return (j.messages as { role: string; content: string }[]).filter((m) => m.role === 'user').at(-1)?.content ?? body;
  } catch {
    return body;
  }
}

function presentedKey(protocol: RecordedRequest['protocol'], req: IncomingMessage): string {
  if (protocol === 'openai') return (req.headers.authorization ?? '').replace(/^Bearer /, '');
  if (protocol === 'anthropic') return String(req.headers['x-api-key'] ?? '');
  if (protocol === 'gemini') return String(req.headers['x-goog-api-key'] ?? '');
  return String(req.headers['api-key'] ?? '');
}

/** Message d'erreur selon la forme propre au protocole. */
function errorBody(protocol: RecordedRequest['protocol'], message: string): unknown {
  return protocol === 'anthropic' ? { type: 'error', error: { type: 'invalid_request_error', message } } : { error: { message } };
}

export async function startEchoAssistantServer(initial: Partial<EchoAssistantOptions> = {}): Promise<EchoAssistantServer> {
  const opts: EchoAssistantOptions = { mode: 'echo-text', models: ['modele-simule-a'], ...initial };
  const requests: RecordedRequest[] = [];

  const server: Server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const path = url.pathname;
    const protocol: RecordedRequest['protocol'] = path.startsWith('/openai/') ? 'openai' : path.startsWith('/anthropic/') ? 'anthropic' : path.startsWith('/gemini/') ? 'gemini' : path.startsWith('/azure/') ? 'azure' : 'unknown';
    const body = await readBody(req);
    requests.push({ protocol, method: req.method ?? '', path: `${path}${url.search}`, headers: { ...req.headers }, body });

    if (protocol === 'unknown') return send(res, 404, { error: { message: `Route inconnue : ${path}` } });
    if (req.method === 'GET' && /\/models$/.test(path)) {
      if (protocol === 'gemini') return send(res, 200, { models: opts.models.map((m) => ({ name: `models/${m}`, supportedGenerationMethods: ['generateContent'] })) });
      return send(res, 200, { data: opts.models.map((id) => ({ id })) });
    }
    if (req.method !== 'POST') return send(res, 404, { error: { message: `Route inconnue : ${path}` } });

    const text = sentText(protocol, body);
    if (opts.mode === 'echo-key') {
      const key = presentedKey(protocol, req);
      if (!key) return send(res, 401, errorBody(protocol, 'Refus : aucune clé présentée (serveur simulé).'));
      const b64 = Buffer.from(key).toString('base64');
      const hex = Buffer.from(key).toString('hex');
      return send(res, 401, errorBody(protocol, `Clé refusée (serveur simulé) — clair : ${key} ; base64 : ${b64} ; hexadécimal : ${hex}.`));
    }
    if (opts.mode === 'echo-text') return send(res, 400, errorBody(protocol, `Requête refusée (serveur simulé), texte reçu : ${text}`));

    if (protocol === 'openai' || protocol === 'azure') return send(res, 200, { id: 'echo-1', object: 'chat.completion', choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1 } });
    if (protocol === 'anthropic') return send(res, 200, { id: 'msg_echo', type: 'message', role: 'assistant', content: [{ type: 'text', text }], usage: { input_tokens: 1, output_tokens: 1 } });
    return send(res, 200, { candidates: [{ content: { role: 'model', parts: [{ text }] } }], usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1 } });
  });

  // Comme `assistant-server.ts` : pas de fermeture d'une connexion inactive par le serveur (MC27-M-1).
  server.keepAliveTimeout = 0;
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    url,
    base: { openai: `${url}/openai/v1`, anthropic: `${url}/anthropic`, gemini: `${url}/gemini`, azure: `${url}/azure` },
    requests,
    set: (o) => {
      Object.assign(opts, o);
    },
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}
