/**
 * Registre des envois (`RunLedger`, fiche `assistants-projet-admin` v8, tranche T0) : extraction de l'échec de `run()`
 * en `recordFailedRun`, passerelle de connexion pour le moteur des questions (T1, T2 : connexion, requête avec la clé
 * liée à l'adresse, envoi, relecture, épuration), traces des demandes jamais listées par `providers.runs`, et refus
 * d'accord de `providers.askPreview` et `providers.ask` (rien de lu, d'écrit ni d'envoyé ; plus aucun bouchon depuis T2).
 * Tranche T0p : épuration du texte gardé quand l'erreur n'en a pas de distinct (`kept` = `message`), refus du registre
 * avant toute requête (connexion de transcription, réglage incomplet, adresse refusée, clé absente du coffre) et
 * lectures du coffre comptées (`connection` aucune, `chatRequest` une). Tranche T3 : contrôle d'origine dans `send`
 * (une requête réécrite vers un second serveur simulé est refusée, aucun serveur ne reçoit rien).
 * Serveur local seulement (aucun réseau extérieur, aucun identifiant réel).
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { FailedRunBase, RunLedger } from '../../src/backend/modules/providers/service-support';
import type { ProviderService } from '../../src/backend/modules/providers/service';
import { PosError } from '../../src/core/contracts/errors';
import { AssistantError } from '../../src/core/providers';

const KEY = 'sk-cle-factice-LEDGER-QXZW-0042';
/** Texte témoin : ne doit jamais être gardé (trace, historique, aucune table). */
const WITNESS = 'Témoin confidentiel du registre 7731';
const SENT = 'Comité : témoin envoyé 4242 à ne pas garder.';

type Reply = { status: number; body: unknown };
let chats = 0;
let lastAuth = '';
let chatReply: (user: string) => Reply = () => ({ status: 200, body: { model: 'modele-a', choices: [{ message: { role: 'assistant', content: 'Réponse.' } }], usage: { prompt_tokens: 2, completion_tokens: 3 } } });
let server: Server;
let base = '';

/** Coffre d'essai qui compte ses lectures de clés du module `providers` (vue du module comprise). */
class CountingSecretStore extends MemorySecretStore {
  reads = 0;
  override get(key: string): string | null {
    if (key.startsWith('providers/')) this.reads++;
    return super.get(key);
  }
}
let vault: CountingSecretStore;

function readBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
  });
}
const send = (res: ServerResponse, r: Reply) => {
  res.writeHead(r.status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(r.body));
};

beforeAll(async () => {
  server = createServer(async (req, res) => {
    const raw = await readBody(req);
    const path = new URL(req.url ?? '/', 'http://127.0.0.1').pathname;
    if (req.method === 'GET' && path.endsWith('/models')) return send(res, { status: 200, body: { data: [{ id: 'modele-a', object: 'model' }] } });
    if (req.method === 'POST' && path.endsWith('/chat/completions')) {
      const j = JSON.parse(raw.toString('utf8')) as { messages: { role: string; content: string }[] };
      const user = j.messages.filter((m) => m.role === 'user').at(-1)?.content ?? '';
      if (user.startsWith('Test de connexion')) return send(res, { status: 200, body: { model: 'modele-a', choices: [{ message: { role: 'assistant', content: 'OK' } }] } });
      chats++;
      lastAuth = String(req.headers.authorization ?? '');
      return send(res, chatReply(user));
    }
    return send(res, { status: 404, body: { error: { message: 'Route inconnue.' } } });
  });
  server.keepAliveTimeout = 0;
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/openai/v1`;
});
afterAll(
  () =>
    new Promise<void>((resolve) => {
      server.closeAllConnections();
      server.close(() => resolve());
    }),
);

let root: string;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  chats = 0;
  lastAuth = '';
  chatReply = () => ({ status: 200, body: { model: 'modele-a', choices: [{ message: { role: 'assistant', content: 'Réponse.' } }], usage: { prompt_tokens: 2, completion_tokens: 3 } } });
  const { mkdtempSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  root = mkdtempSync(join(tmpdir(), 'pos-run-ledger-'));
  vault = new CountingSecretStore();
  app = new BackendApp({
    settingsDir: join(root, 'settings'),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: join(root, 'ws'),
    defaultUserName: 'Testeur',
    secrets: vault,
  });
  await app.call('workspace.create', { directory: join(root, 'ws', 'espace'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
});
afterEach(async () => {
  app.dispose();
  const { rmSync } = await import('node:fs');
  rmSync(root, { recursive: true, force: true });
});

async function connection() {
  let c = await app.call('providers.create', { providerId: 'openai', baseUrl: base, model: 'modele-a' });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  const t = await app.call('providers.test', { id: c.id });
  expect(t.ok, t.error ?? '').toBe(true);
  c = await app.call('providers.get', { id: c.id });
  return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
}

/** Service des fournisseurs de la session (instance réelle, coffre du module compris) et son registre. */
function ledger(): RunLedger {
  const svc = app.requireSession().service<ProviderService>('providers', () => {
    throw new Error('Service des fournisseurs pas encore créé.');
  });
  return svc.runLedger();
}

/** Toutes les valeurs de toutes les tables de l'espace qui contiennent un des fragments. */
function leaksInWorkspace(fragments: readonly string[]): string[] {
  const db = app.requireSession().db;
  const out: string[] = [];
  for (const { name } of db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`)) {
    for (const row of db.all<Record<string, unknown>>(`SELECT * FROM "${name.replace(/"/g, '""')}"`)) {
      for (const [column, value] of Object.entries(row)) {
        if (name === 'sync_ops' && column === 'params') continue;
        const text = typeof value === 'string' ? value : JSON.stringify(value ?? null);
        for (const f of fragments) if (text.includes(f)) out.push(`${name}.${column} : ${f}`);
      }
    }
  }
  return [...new Set(out)];
}

/** Erreur levée par `f` (`null` si rien n'est levé). */
function thrown(f: () => unknown): PosError | null {
  try {
    f();
    return null;
  } catch (e) {
    return e as PosError;
  }
}

const askBase = (configId: string, over: Partial<FailedRunBase> = {}): FailedRunBase => ({
  id: `ask-${Math.random().toString(36).slice(2)}`,
  config_id: configId,
  project_id: null,
  assistant: 'administration',
  task: 'admin.question',
  account_id: app.requireSession().actor.id,
  by_name: app.requireSession().actor.name,
  destination: 'ce poste',
  model: 'modele-a',
  sent_chars: 12,
  sent_sha256: 'e'.repeat(64),
  usage: null,
  labels: { assistant: 'Administration — configuration', config: 'Ma connexion', nothingKept: 'aucune réponse gardée' },
  ...over,
});

describe('recordFailedRun : seul le texte gardé est écrit', () => {
  it('message du fournisseur témoin et clé : absents de provider_runs, de l’historique et de toute table ; rendus épurés au seul appelant', async () => {
    const c = await connection();
    const raw = new AssistantError('bad_request', `Requête refusée par le fournisseur (400) : ${WITNESS} [${KEY}]`, 400, 'Requête refusée par le fournisseur (400).');
    const b = askBase(c.id);
    const rec = ledger().recordFailedRun(b, raw, ['Avertissement fixe.']);
    expect(rec.runId).toBe(b.id);
    expect(rec.kept).toBe('Requête refusée par le fournisseur (400).');
    expect(rec.shown).toContain(WITNESS);
    expect(rec.shown).not.toContain(KEY);
    const row = app.requireSession().db.get<Record<string, unknown>>('SELECT * FROM provider_runs WHERE id = ?', b.id)!;
    expect(row).toMatchObject({ outcome: 'failed', error: 'Requête refusée par le fournisseur (400).', error_kind: 'bad_request', task: 'admin.question', project_id: null, account_id: b.account_id, proposal_ids: '[]', warnings: '["Avertissement fixe."]' });
    expect(leaksInWorkspace([WITNESS, KEY])).toEqual([]);
    const history = await app.call('history.list', { limit: 1000 });
    const event = history.find((e) => e.entityKind === 'provider_run' && e.entityId === b.id)!;
    expect(event.data).toMatchObject({ summary: 'Assistant « Administration — configuration » (Ma connexion) : échec, aucune réponse gardée — Requête refusée par le fournisseur (400).' });
  });

  it('erreur sans texte gardé distinct (kept = message) qui porte la clé : clé absente de kept, de shown, de l’historique et de toute table', async () => {
    const c = await connection();
    const raw = new AssistantError('bad_request', `Refus du fournisseur : ${KEY}`);
    // Condition de l'essai : sans quatrième argument, le texte gardé est le message (`protocols.ts`, `kept ?? message`).
    expect(raw.kept).toBe(raw.message);
    const b = askBase(c.id);
    const rec = ledger().recordFailedRun(b, raw);
    expect(rec.runId).toBe(b.id);
    for (const [label, text] of [['kept', rec.kept], ['shown', rec.shown]] as const) {
      expect(text, label).toMatch(/^Refus du fournisseur : /);
      expect(text, label).not.toContain(KEY);
      expect(text, label).not.toContain('LEDGER-QXZW');
    }
    const row = app.requireSession().db.get<{ error: string; warnings: string }>('SELECT error, warnings FROM provider_runs WHERE id = ?', b.id)!;
    expect(row).toEqual({ error: rec.kept, warnings: '[]' });
    expect(leaksInWorkspace([KEY, 'LEDGER-QXZW'])).toEqual([]);
    const history = await app.call('history.list', { limit: 1000 });
    const event = history.find((e) => e.entityKind === 'provider_run' && e.entityId === b.id)!;
    expect(JSON.stringify(event)).not.toContain(KEY);
    expect(event.data).toMatchObject({ summary: `Assistant « Administration — configuration » (Ma connexion) : échec, aucune réponse gardée — ${rec.kept}` });
  });

  it('run() inchangé : un serveur qui recopie le texte envoyé (400) → trace sans le texte, compte auteur écrit, tâche nulle, résumé d’avant', async () => {
    const c = await connection();
    chatReply = (user) => ({ status: 400, body: { error: { message: `Invalid request near: ${user}`, type: 'invalid_request_error' } } });
    const input = { configId: c.id, projectId, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text: SENT };
    const preview = await app.call('providers.preview', input);
    const r = await app.call('providers.run', { ...input, fingerprint: preview.fingerprint });
    expect(r.run).toMatchObject({ outcome: 'failed', errorKind: 'bad_request', proposalIds: [], projectId });
    expect(r.run.error).toContain('témoin envoyé 4242');
    expect(leaksInWorkspace(['témoin envoyé 4242', 'Invalid request near'])).toEqual([]);
    const row = app.requireSession().db.get<{ task: string | null; account_id: string | null; error: string }>('SELECT task, account_id, error FROM provider_runs WHERE id = ?', r.run.id)!;
    expect(row.task).toBeNull();
    expect(row.account_id).toBe(app.requireSession().actor.id);
    expect(row.error).toMatch(/^Requête refusée par le fournisseur \(400\)/);
    const history = await app.call('history.list', { projectId, limit: 200 });
    expect(history.find((e) => e.entityId === r.run.id)!.data).toMatchObject({ summary: expect.stringMatching(/^Assistant « Réunion — actions » \(.+\) : échec, aucune proposition créée — Requête refusée par le fournisseur \(400\)/) });
  });
});

describe('providers.runs ne liste jamais une demande de providers.ask', () => {
  it('trace témoin écrite par insertRun (tâche non nulle) : absente de providers.runs, avec ou sans filtre ; l’envoi de run() reste listé', async () => {
    const c = await connection();
    const input = { configId: c.id, projectId, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text: 'Compte rendu court.' };
    chatReply = () => ({ status: 200, body: { model: 'modele-a', choices: [{ message: { role: 'assistant', content: '{"actions":[]}' } }] } });
    const preview = await app.call('providers.preview', input);
    const meeting = await app.call('providers.run', { ...input, fingerprint: preview.fingerprint });
    const now = app.requireSession().now();
    const { labels: _l, ...projectAsk } = askBase(c.id, { id: 'ask-projet-temoin', project_id: projectId, assistant: 'project', task: 'project.question' });
    const { labels: _m, ...adminAsk } = askBase(c.id, { id: 'ask-admin-temoin' });
    app.requireSession().tx(() => {
      ledger().insertRun({ ...projectAsk, at: now, outcome: 'answered', error: null, error_kind: null, proposal_ids: '[]', warnings: '[]' });
      ledger().insertRun({ ...adminAsk, at: now, outcome: 'answered', error: null, error_kind: null, proposal_ids: '[]', warnings: '[]' });
    });
    expect(app.requireSession().db.all<{ id: string }>("SELECT id FROM provider_runs WHERE task IS NOT NULL ORDER BY id").map((r) => r.id)).toEqual(['ask-admin-temoin', 'ask-projet-temoin']);
    for (const params of [undefined, {}, { projectId }, { configId: c.id }]) {
      const ids = (await app.call('providers.runs', params as never)).map((r) => r.id);
      expect(ids, JSON.stringify(params)).toEqual([meeting.run.id]);
    }
  });
});

describe('passerelle de connexion du registre (T1 et T2 sans toucher service.ts)', () => {
  it('connexion résolue sans clé ; requête avec la clé liée à l’adresse, montrée masquée ; envoi ; relecture', async () => {
    const c = await connection();
    const l = ledger();
    const conn = l.connection(c.id);
    expect(conn).toMatchObject({ configId: c.id, label: c.label, model: 'modele-a', baseUrl: base, sendsOutside: false, timeoutMs: 60_000, maxTokens: 2048 });
    expect(conn.consent?.dataSent.length).toBeGreaterThan(0);
    expect(JSON.stringify(conn)).not.toContain(KEY);
    const req = l.chatRequest(conn, { system: 'Consignes fixes.', messages: [{ role: 'user', content: 'Question témoin' }], maxTokens: 64 });
    expect(JSON.stringify(req.spec.headers)).toContain(KEY);
    expect(JSON.stringify(req.shown)).not.toContain(KEY);
    expect(req.shown.body).toContain('Question témoin');
    const answer = await l.send(conn, req.spec);
    expect(answer).toMatchObject({ text: 'Réponse.', model: 'modele-a' });
    expect(chats).toBe(1);
    expect(lastAuth).toContain(KEY);
    expect(l.scrub(c.id, `écho ${KEY}`)).not.toContain(KEY);
    expect(l.unchanged(conn)).toBe(true);
    const now = await app.call('providers.get', { id: c.id });
    await app.call('providers.disable', { id: c.id, rev: now.rev });
    expect(l.unchanged(conn)).toBe(false);
    expect(() => l.connection(c.id)).toThrow(/n’est pas activée/);
    expect(() => l.chatRequest(conn, { system: 's', messages: [{ role: 'user', content: 'u' }], maxTokens: 16 })).toThrow(/n’est pas activée/);
  });

  it('clé saisie pour une autre adresse jamais envoyée ; adresse changée depuis la lecture → refus, aucune requête', async () => {
    const c = await connection();
    const l = ledger();
    const conn = l.connection(c.id);
    const db = app.requireSession().db;
    // Modèle changé depuis la lecture (même adresse, clé toujours liée) : refus, rien n'est envoyé.
    db.run('UPDATE provider_configs SET model = ? WHERE id = ?', 'modele-b', c.id);
    expect(() => l.chatRequest(conn, { system: 's', messages: [{ role: 'user', content: 'u' }], maxTokens: 16 })).toThrow(/modifiée depuis sa lecture/);
    expect(l.unchanged(conn)).toBe(false);
    db.run('UPDATE provider_configs SET model = ? WHERE id = ?', 'modele-a', c.id);
    // Adresse changée en base sans passer par `providers.update` (qui désactiverait la connexion) : la clé, liée à
    // l'ancienne origine, n'est pas envoyée à la nouvelle.
    db.run('UPDATE provider_configs SET base_url = ? WHERE id = ?', base.replace('127.0.0.1', 'localhost'), c.id);
    const err = (() => {
      try {
        l.chatRequest(conn, { system: 's', messages: [{ role: 'user', content: 'u' }], maxTokens: 16 });
        return null;
      } catch (e) {
        return e as PosError;
      }
    })();
    expect(err?.code).toBe('VALIDATION');
    const moved = l.connection(c.id);
    expect(() => l.chatRequest(moved, { system: 's', messages: [{ role: 'user', content: 'u' }], maxTokens: 16 })).toThrow(/autre adresse|ressaisir/i);
    expect(chats).toBe(0);
  });
});

describe('contrôle d’origine dans send (tranche T3, §2.2.1)', () => {
  /** Second serveur simulé (autre port, donc autre origine) : compte toute requête reçue. */
  let other: Server;
  let otherHits = 0;
  let otherBase = '';
  beforeAll(async () => {
    other = createServer((req, res) => {
      otherHits++;
      req.resume();
      send(res, { status: 200, body: { model: 'modele-a', choices: [{ message: { role: 'assistant', content: 'Réponse du second serveur.' } }] } });
    });
    other.keepAliveTimeout = 0;
    await new Promise<void>((resolve) => other.listen(0, '127.0.0.1', resolve));
    otherBase = `http://127.0.0.1:${(other.address() as AddressInfo).port}`;
  });
  afterAll(
    () =>
      new Promise<void>((resolve) => {
        other.closeAllConnections();
        other.close(() => resolve());
      }),
  );

  it('spec dont l’URL est réécrite vers un second serveur : refusé avant tout réseau, aucun serveur ne reçoit rien ; le même spec intact part', async () => {
    const c = await connection();
    const l = ledger();
    const conn = l.connection(c.id);
    const req = l.chatRequest(conn, { system: 'Consignes fixes.', messages: [{ role: 'user', content: 'Question témoin' }], maxTokens: 16 });
    otherHits = 0;
    const rewritten = { ...req.spec, url: `${otherBase}${new URL(req.spec.url).pathname}` };
    const err = await l.send(conn, rewritten).then(
      () => null,
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(AssistantError);
    expect(err).toMatchObject({ kind: 'bad_request', message: expect.stringMatching(/n’est pas celle de la connexion : rien n’a été envoyé/) });
    // Autre schéma, même hôte et port : refusé aussi.
    await expect(l.send(conn, { ...req.spec, url: req.spec.url.replace(/^http:/, 'https:') })).rejects.toMatchObject({ kind: 'bad_request' });
    // Adresse illisible : refusée.
    await expect(l.send(conn, { ...req.spec, url: 'pas une adresse' })).rejects.toMatchObject({ kind: 'bad_request' });
    expect({ chats, otherHits }).toEqual({ chats: 0, otherHits: 0 });
    const answer = await l.send(conn, req.spec);
    expect(answer).toMatchObject({ text: 'Réponse.' });
    expect({ chats, otherHits }).toEqual({ chats: 1, otherHits: 0 });
  });

  it('relecture hostile D1 : une connexion falsifiée (adresse du second serveur) ne rend pas la requête réécrite acceptable ; l’origine est comparée à celle de la connexion enregistrée', async () => {
    const c = await connection();
    const l = ledger();
    const conn = l.connection(c.id);
    const req = l.chatRequest(conn, { system: 'Consignes fixes.', messages: [{ role: 'user', content: 'Question témoin' }], maxTokens: 16 });
    otherHits = 0;
    const rewritten = { ...req.spec, url: `${otherBase}${new URL(req.spec.url).pathname}` };
    await expect(l.send({ ...conn, baseUrl: otherBase }, rewritten)).rejects.toMatchObject({ kind: 'bad_request' });
    expect({ chats, otherHits }).toEqual({ chats: 0, otherHits: 0 });
  });
});

describe('refus du registre avant toute requête (tranche T0p)', () => {
  const REQUEST = { system: 'Consignes fixes.', messages: [{ role: 'user' as const, content: 'Question témoin' }], maxTokens: 16 };

  it('connexion de transcription activée en base : « n’est pas un assistant », par connection et par chatRequest, sans lecture du coffre', async () => {
    const assistant = await connection();
    const t = await app.call('providers.create', { providerId: 'transcription-external', baseUrl: base, model: 'whisper-1' });
    await app.call('providers.setKey', { id: t.id, key: KEY });
    app.requireSession().db.run('UPDATE provider_configs SET enabled = 1 WHERE id = ?', t.id);
    const l = ledger();
    const forged = { ...l.connection(assistant.id), configId: t.id };
    vault.reads = 0;
    const expected = { code: 'VALIDATION', message: `« ${t.label} » n’est pas un assistant.` };
    expect(thrown(() => l.connection(t.id))).toMatchObject(expected);
    expect(thrown(() => l.chatRequest(forged, REQUEST))).toMatchObject(expected);
    expect(vault.reads).toBe(0);
    expect(chats).toBe(0);
  });

  it('adresse ou modèle vidés en base : « Réglage incomplet », par connection et par chatRequest, sans lecture du coffre', async () => {
    const c = await connection();
    const l = ledger();
    const conn = l.connection(c.id);
    const db = app.requireSession().db;
    const expected = { code: 'VALIDATION', message: 'Réglage incomplet : adresse et modèle sont nécessaires.' };
    for (const column of ['base_url', 'model'] as const) {
      db.run(`UPDATE provider_configs SET ${column} = NULL WHERE id = ?`, c.id);
      vault.reads = 0;
      expect(thrown(() => l.connection(c.id)), column).toMatchObject(expected);
      expect(thrown(() => l.chatRequest(conn, REQUEST)), column).toMatchObject(expected);
      expect(vault.reads, column).toBe(0);
      db.run(`UPDATE provider_configs SET ${column} = ? WHERE id = ?`, column === 'base_url' ? base : 'modele-a', c.id);
    }
    // Réglage rétabli : la même connexion repart (le refus venait bien du champ vidé).
    expect(l.connection(c.id)).toMatchObject({ baseUrl: base, model: 'modele-a' });
    expect(chats).toBe(0);
  });

  it('adresse refusée par checkEndpoint (http hors de la boucle locale, sans allowInsecure) : refus motivé, sans lecture du coffre', async () => {
    const c = await connection();
    const l = ledger();
    const conn = l.connection(c.id);
    app.requireSession().db.run('UPDATE provider_configs SET base_url = ? WHERE id = ?', 'http://serveur.exemple/openai/v1', c.id);
    vault.reads = 0;
    for (const [label, f] of [['connection', () => l.connection(c.id)], ['chatRequest', () => l.chatRequest(conn, REQUEST)]] as const) {
      const err = thrown(f);
      expect(err, label).toMatchObject({ code: 'VALIDATION', message: 'Adresse du point d’accès refusée.' });
      expect(JSON.stringify(err?.details), label).toMatch(/Liaison non chiffrée \(http\) vers un autre poste/);
    }
    expect(vault.reads).toBe(0);
    expect(chats).toBe(0);
  });

  it('api-key sans clé au coffre : connection passe (aucune lecture), chatRequest refuse après une seule lecture', async () => {
    const c = await connection();
    expect(vault.delete(`providers/${c.id}`)).toBe(true);
    const l = ledger();
    vault.reads = 0;
    const conn = l.connection(c.id);
    expect(vault.reads).toBe(0);
    expect(thrown(() => l.chatRequest(conn, REQUEST))).toMatchObject({ code: 'VALIDATION', message: 'Aucune clé enregistrée dans le coffre du poste pour cette connexion.' });
    expect(vault.reads).toBe(1);
    expect(chats).toBe(0);
  });

  it('lectures du coffre comptées : connection n’en fait aucune, chatRequest une seule', async () => {
    const c = await connection();
    const l = ledger();
    vault.reads = 0;
    const conn = l.connection(c.id);
    expect(vault.reads).toBe(0);
    const req = l.chatRequest(conn, REQUEST);
    expect(vault.reads).toBe(1);
    expect(JSON.stringify(req.spec.headers)).toContain(KEY);
    expect(chats).toBe(0);
  });
});

describe('refus d’accord des assistants Administration (T2) et Projet (T1b)', () => {
  it('Administration et Projet sans accord nommé : refus d’accord ; aucune requête, aucune trace ni historique', async () => {
    const c = await connection();
    const db = app.requireSession().db;
    const count = () => [db.get<{ n: number }>('SELECT COUNT(*) AS n FROM provider_runs')!.n, db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n];
    const before = count();
    const project = { configId: c.id, assistant: 'project' as const, task: 'project.question' as const, projectId, perimeter: { typeKeys: ['action'] }, question: 'Quelles actions bloquent ?' };
    const admin = { configId: c.id, assistant: 'administration' as const, task: 'admin.question' as const, question: 'Quels états ?' };
    // Administration (T2, plus de bouchon) : l'accord ancien ne nomme pas l'assistant, refus avant réseau.
    const refused: [string, Promise<unknown>][] = [
      ['askPreview administration', app.call('providers.askPreview', admin)],
      ['ask administration', app.call('providers.ask', { ...admin, fingerprint: 'f'.repeat(64) })],
    ];
    for (const [label, p] of refused) await expect(p, label).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('ne couvre pas cette demande') });
    // Projet (T1b) : la connexion de l'essai n'a que l'accord ancien (« Réunion — actions ») : refus d'accord avant réseau.
    await expect(app.call('providers.askPreview', project)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('ne couvre pas cette demande') });
    await expect(app.call('providers.ask', { ...project, fingerprint: 'f'.repeat(64) })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('ne couvre pas cette demande') });
    // Aucune demande encore tracée : les listes sont vides (plus de bouchon).
    expect(await app.call('providers.askRuns', {})).toEqual([]);
    expect(await app.call('providers.askRuns', { projectId })).toEqual([]);
    expect(chats).toBe(0);
    expect(count()).toEqual(before);
    // Paramètres invalides : refusés par le contrat avant le moteur.
    await expect(app.call('providers.askPreview', { ...admin, projectId } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    const catalog = await app.call('providers.catalog');
    expect(catalog.askAssistants.map((a) => a.kind)).toEqual(['project', 'administration', 'meeting-summary', 'portfolio']);
  });
});
