/**
 * Serveur simulé « recopie » (S1, UC-41) : chaque mode, sur chaque protocole. Aucune clé réelle : clé témoin fictive.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { startEchoAssistantServer, type EchoAssistantServer } from '../helpers/simulated/assistant-echo';

const KEY = 'sk-temoin-ABCDEF0123456789-fin';
const QUESTION = 'Texte unique envoyé : Œuvre « 42 » & co';

let server: EchoAssistantServer | undefined;
afterEach(async () => {
  await server?.close();
  server = undefined;
});

interface Call { url: (s: EchoAssistantServer) => string; headers: Record<string, string>; body: unknown }
const CALLS: Record<'openai' | 'anthropic' | 'gemini' | 'azure', Call> = {
  openai: { url: (s) => `${s.base.openai}/chat/completions`, headers: { authorization: `Bearer ${KEY}` }, body: { model: 'm', messages: [{ role: 'user', content: QUESTION }] } },
  anthropic: { url: (s) => `${s.base.anthropic}/v1/messages`, headers: { 'x-api-key': KEY, 'anthropic-version': '2023-06-01' }, body: { model: 'm', messages: [{ role: 'user', content: QUESTION }] } },
  gemini: { url: (s) => `${s.base.gemini}/v1beta/models/m:generateContent`, headers: { 'x-goog-api-key': KEY }, body: { contents: [{ role: 'user', parts: [{ text: QUESTION }] }] } },
  azure: { url: (s) => `${s.base.azure}/openai/deployments/d/chat/completions?api-version=2024-02-01`, headers: { 'api-key': KEY }, body: { messages: [{ role: 'user', content: QUESTION }] } },
};

async function post(s: EchoAssistantServer, c: Call, key = true): Promise<{ status: number; text: string }> {
  const headers: Record<string, string> = { 'content-type': 'application/json', ...(key ? c.headers : {}) };
  const res = await fetch(c.url(s), { method: 'POST', headers, body: JSON.stringify(c.body) });
  return { status: res.status, text: await res.text() };
}

describe.each(Object.keys(CALLS) as (keyof typeof CALLS)[])('serveur « recopie » : %s', (protocol) => {
  it('mode « texte » : répond 400 en recopiant le texte envoyé', async () => {
    server = await startEchoAssistantServer({ mode: 'echo-text' });
    const r = await post(server, CALLS[protocol]);
    expect(r.status).toBe(400);
    expect(r.text).toContain(QUESTION);
    expect(server.requests).toHaveLength(1);
  });

  it('mode « texte, réponse normale » : 200 dont le texte du modèle est le texte envoyé', async () => {
    server = await startEchoAssistantServer({ mode: 'echo-text-ok' });
    const r = await post(server, CALLS[protocol]);
    expect(r.status).toBe(200);
    expect(r.text).toContain(JSON.stringify(QUESTION).slice(1, -1));
  });

  it('mode « clé » : refus 401 qui recopie la clé entière, en clair, en base64 et en hexadécimal', async () => {
    server = await startEchoAssistantServer({ mode: 'echo-key' });
    const r = await post(server, CALLS[protocol]);
    expect(r.status).toBe(401);
    expect(r.text).toContain(KEY);
    expect(r.text).toContain(Buffer.from(KEY).toString('base64'));
    expect(r.text).toContain(Buffer.from(KEY).toString('hex'));
    expect(server.requests[0]?.body).toContain(QUESTION);
  });
});

describe('serveur « recopie » : limites', () => {
  it('mode « clé » sans clé présentée : ne recopie rien d’inventé', async () => {
    server = await startEchoAssistantServer({ mode: 'echo-key' });
    const r = await post(server, CALLS.openai, false);
    expect(r.status).toBe(401);
    expect(r.text).toContain('aucune clé');
  });

  it('liste des modèles servie, mode modifiable en cours de route, route inconnue en 404', async () => {
    server = await startEchoAssistantServer({ mode: 'echo-text', models: ['m1'] });
    const list = await fetch(`${server.base.openai}/models`, { headers: CALLS.openai.headers });
    expect(((await list.json()) as { data: { id: string }[] }).data.map((m) => m.id)).toEqual(['m1']);
    server.set({ mode: 'echo-text-ok' });
    expect((await post(server, CALLS.openai)).status).toBe(200);
    expect((await fetch(`${server.url}/nulle-part`, { method: 'POST' })).status).toBe(404);
  });
});
