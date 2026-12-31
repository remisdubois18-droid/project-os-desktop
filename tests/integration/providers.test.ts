/**
 * Chantier M — fournisseurs et assistants (UC-40, UC-41) par l'API réelle (SQLite temporaire, serveur simulé local) :
 * fournisseur « conçu » jamais activable ; activation seulement après test réussi du réglage courant et accord
 * explicite ; changement d'adresse ou de modèle = désactivation ; clé dans le coffre du poste, jamais dans l'espace,
 * la sauvegarde ni l'export ; refus explicite sans chiffrement ; données envoyées = aperçu (empreinte) ; pannes
 * (erreur, délai, réseau, JSON invalide, redirection, limite) → rien de créé, cause lisible, reprise ; propositions
 * créées en attente, jamais appliquées sans validation humaine ; persistance après réouverture.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { ZipReader } from '../../src/backend/util/zip';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import type { ProviderConfig } from '../../src/core/contracts/api/providers';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-simule-0123456789-SECRET';
let server: SimulatedAssistantServer;
let env: TestEnv;
let app: BackendApp;
let wsDir: string;
let projectId: string;

beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY });
});
afterAll(() => server.close());

beforeEach(async () => {
  server.set({ mode: 'ok', key: KEY, delayMs: 0 });
  env = testEnv();
  app = env.makeApp();
  wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const refresh = (c: ProviderConfig) => app.call('providers.get', { id: c.id });

async function ready(opts: { timeoutSeconds?: number } = {}): Promise<ProviderConfig> {
  let c = await app.call('providers.create', { providerId: 'openai', baseUrl: server.base.openai, model: 'modele-simule-a', ...(opts.timeoutSeconds ? { options: { timeoutSeconds: opts.timeoutSeconds } } : {}) });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  const t = await app.call('providers.test', { id: c.id });
  expect(t.ok, t.error ?? '').toBe(true);
  c = await refresh(c);
  return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
}

const input = (configId: string) => ({ configId, projectId, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text: 'Réunion : Alice envoie le compte rendu avant le 5 octobre.' });

async function run(configId: string) {
  const preview = await app.call('providers.preview', input(configId));
  return app.call('providers.run', { ...input(configId), fingerprint: preview.fingerprint });
}

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? filesUnder(p) : [p];
  });
}

describe('catalogue et activation', () => {
  it('fournisseur conçu : visible, jamais configurable ni activable ; testés : activables', async () => {
    const cat = await app.call('providers.catalog');
    // Moteur embarqué (R-34) : implémenté, activable après auto-test — état honnête « testé (tests automatisés) ».
    const tr = cat.providers.find((p) => p.id === 'transcription-local')!;
    expect(tr).toMatchObject({ status: 'simulated', statusLabel: 'à essayer sur ce poste', activatable: true, transcriptionProtocol: 'local-sherpa' });
    await expect(app.call('providers.create', { providerId: 'inconnu-inexistant' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(cat.providers.find((p) => p.id === 'openai')).toMatchObject({ statusLabel: 'à essayer avec votre compte', activatable: true });
    expect(cat.assistants.map((a) => a.kind)).toEqual(['meeting-actions']);
  });

  it('désactivée par défaut ; activation refusée sans clé, sans test réussi ou sans accord ; accord tracé', async () => {
    let c = await app.call('providers.create', { providerId: 'openai', baseUrl: server.base.openai, model: 'modele-simule-a' });
    expect(c.enabled).toBe(false);
    expect(c.activationBlockers.join(' ')).toMatch(/clé.*test de connexion/s);
    await expect(app.call('providers.enable', { id: c.id, rev: c.rev, consent: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    // Sans accord explicite : refusé à la frontière (valeur littérale `true` exigée).
    await expect(app.call('providers.enable', { id: c.id, rev: c.rev, consent: false as unknown as true })).rejects.toMatchObject({ code: 'VALIDATION' });
    c = await app.call('providers.setKey', { id: c.id, key: 'mauvaise-cle' });
    const bad = await app.call('providers.test', { id: c.id });
    expect(bad).toMatchObject({ ok: false, errorKind: 'auth' });
    expect(bad.error).toMatch(/clé/);
    c = await app.call('providers.setKey', { id: c.id, key: KEY });
    expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
    c = await refresh(c);
    c = await app.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
    expect(c.enabled).toBe(true);
    expect(c.consent).toMatchObject({ by: 'Testeur', destination: expect.stringMatching(/ce poste/) });
    expect(c.consent!.dataSent.join(' ')).toMatch(/compte rendu/);
    const events = await app.call('history.list', { entityId: c.id });
    expect(events.map((e) => e.action)).toEqual(expect.arrayContaining(['created', 'key_set', 'tested', 'enabled']));
  });

  it('changer d’adresse ou de modèle désactive et retire l’accord ; changer le nom ne désactive pas', async () => {
    let c = await ready();
    c = await app.call('providers.update', { id: c.id, rev: c.rev, label: 'Mon assistant' });
    expect(c.enabled).toBe(true);
    c = await app.call('providers.update', { id: c.id, rev: c.rev, model: 'modele-simule-b' });
    expect(c).toMatchObject({ enabled: false, consent: null });
    expect(c.activationBlockers.join(' ')).toMatch(/test de connexion/);
  });

  it('liaison http non chiffrée vers un autre poste : bloque l’activation sans accord explicite', async () => {
    const c = await app.call('providers.create', { providerId: 'generic', baseUrl: 'http://192.0.2.10:8080/v1', model: 'm' });
    expect(c.activationBlockers.join(' ')).toMatch(/non chiffrée/);
    expect(c.sendsOutside).toBe(true);
  });
});

describe('coffre des secrets', () => {
  it('clé jamais rendue par l’API ni présente dans l’espace, la sauvegarde ou l’export', async () => {
    const c = await ready();
    expect(JSON.stringify(await app.call('providers.list'))).not.toContain(KEY);
    expect(JSON.stringify(await app.call('history.list', { limit: 1000 }))).not.toContain(KEY);
    await run(c.id);
    const backup = join(env.root, 'sauvegarde.zip');
    await app.call('backup.create', { destination: backup });
    const exported = join(env.root, 'export.json');
    await app.call('backup.exportData', { destination: exported, password: 'mot-de-passe-de-test' });
    await app.call('workspace.close');
    for (const f of filesUnder(wsDir)) expect(readFileSync(f).includes(Buffer.from(KEY)), f).toBe(false);
    // Export chiffré (SEC-01) : la clé n'apparaît ni dans l'enveloppe ni dans le contenu déchiffré.
    expect(readFileSync(exported).includes(Buffer.from(KEY))).toBe(false);
    expect((await decryptPayload(exported, { password: 'mot-de-passe-de-test' })).plain.includes(Buffer.from(KEY))).toBe(false);
    const zip = ZipReader.open(backup);
    try {
      for (const e of zip.entries) expect(zip.read(e).includes(Buffer.from(KEY)), e.name).toBe(false);
    } finally {
      zip.close();
    }
  });

  it('poste sans chiffrement : la clé est refusée explicitement, jamais écrite', async () => {
    const plain = new BackendApp({
      settingsDir: join(env.root, 's2'),
      appName: 'Project OS',
      appVersion: '0.0.0-test',
      platform: process.platform,
      desktop: false,
      defaultWorkspacesDir: env.workspacesDir,
      defaultUserName: 'Testeur',
      secrets: new MemorySecretStore(false),
    });
    try {
      await plain.call('workspace.create', { directory: join(env.workspacesDir, 'ws2'), name: 'WS2' });
      const c = await plain.call('providers.create', { providerId: 'openai', baseUrl: server.base.openai });
      expect(c.vaultAvailable).toBe(false);
      await expect(plain.call('providers.setKey', { id: c.id, key: KEY })).rejects.toMatchObject({ code: 'UNSUPPORTED', message: expect.stringMatching(/chiffrement/) });
      expect((await plain.call('providers.get', { id: c.id })).hasKey).toBe(false);
    } finally {
      plain.dispose();
    }
  });

  it('retrait : clé effacée du coffre, historique conservé', async () => {
    let c = await ready();
    c = await app.call('providers.archive', { id: c.id, rev: c.rev });
    expect(c).toMatchObject({ enabled: false, hasKey: false });
    expect(c.archivedAt).not.toBeNull();
    expect(await app.call('providers.list')).toEqual([]);
    expect(await app.call('providers.list', { includeArchived: true })).toHaveLength(1);
  });
});

describe('assistant « Réunion — actions »', () => {
  it('données envoyées = aperçu ; propositions en attente, aucun objet créé sans validation ; validation humaine', async () => {
    const c = await ready();
    const before = (await app.call('items.list', { projectId })).length;
    const preview = await app.call('providers.preview', input(c.id));
    expect(preview.request.body).toContain('Alice envoie le compte rendu');
    expect(JSON.stringify(preview.request.headers)).not.toContain(KEY);
    expect(preview.costs).toMatch(/inconnu/);
    expect(preview.dataSent.join(' ')).toMatch(/compte rendu/);
    // La demande de lieu du modèle (D-1485) ne porte aucune donnée.
    const asked = () => server.requests.filter((q) => !q.path.endsWith('/api/version')).length;
    const sentBefore = asked();
    const r = await app.call('providers.run', { ...input(c.id), fingerprint: preview.fingerprint });
    expect(asked()).toBe(sentBefore + 1);
    expect(server.requests.at(-1)!.body).toBe(preview.request.body);
    expect(r.run).toMatchObject({ outcome: 'proposed', sentChars: preview.size, usage: { inputTokens: 12, outputTokens: 34 } });
    expect(r.proposals).toHaveLength(2);
    expect(r.proposals[0]).toMatchObject({ sourceKind: 'ai', status: 'pending', payload: { title: 'Envoyer le compte rendu aux participants', fields: { echeance: '2026-10-05', responsable: 'Alice' } } });
    expect((await app.call('items.list', { projectId })).length).toBe(before);
    const accepted = await app.call('proposals.accept', { id: r.proposals[0]!.id });
    expect(accepted.item.origin).toMatchObject({ kind: 'proposal', sourceKind: 'ai', validatedBy: 'Testeur' });
    await app.call('proposals.reject', { id: r.proposals[1]!.id, note: 'Hors sujet' });
    expect((await app.call('items.list', { projectId })).length).toBe(before + 1);
    expect(await app.call('providers.runs', { projectId })).toHaveLength(1);
  });

  it('empreinte différente (texte modifié après l’aperçu) : rien n’est envoyé', async () => {
    const c = await ready();
    const preview = await app.call('providers.preview', input(c.id));
    const sent = server.requests.length;
    await expect(app.call('providers.run', { ...input(c.id), text: 'Autre texte', fingerprint: preview.fingerprint })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(server.requests.length).toBe(sent);
  });

  it('connexion désactivée : aperçu et envoi refusés', async () => {
    let c = await ready();
    c = await app.call('providers.disable', { id: c.id, rev: c.rev });
    await expect(app.call('providers.preview', input(c.id))).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/pas activée/) });
  });

  it('type d’objet qui n’est pas une action : refusé', async () => {
    const c = await ready();
    const project = await app.call('projects.get', { id: projectId });
    const other = project.method.definition.objectTypes.find((t) => !t.traits.includes('action'))!;
    await expect(app.call('providers.preview', { ...input(c.id), targetTypeKey: other.key })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  const failures: [string, Parameters<SimulatedAssistantServer['set']>[0], RegExp, string][] = [
    ['panne du fournisseur', { mode: 'server-error' }, /erreur \(500\)/, 'server'],
    ['limite atteinte', { mode: 'rate-limit' }, /Limite/, 'rate_limit'],
    ['JSON invalide', { mode: 'invalid-json' }, /illisible/, 'invalid_response'],
    ['réponse sans texte', { mode: 'no-text' }, /sans texte/, 'invalid_response'],
    ['redirection', { mode: 'redirect' }, /redirection/, 'redirect'],
    ['délai dépassé', { mode: 'delay', delayMs: 2500 }, /délai/, 'timeout'],
    ['réponse inexploitable', { reply: () => 'Je ne peux pas répondre.' }, /pas exploitable/, 'invalid_response'],
  ];
  for (const [label, mode, message, kind] of failures) {
    it(`${label} : aucune proposition, cause lisible tracée, reprise possible`, async () => {
      const c = await ready({ timeoutSeconds: 1 });
      server.set(mode);
      const r = await run(c.id);
      expect(r.run).toMatchObject({ outcome: 'failed', errorKind: kind, proposalIds: [] });
      expect(r.run.error).toMatch(message);
      expect(r.proposals).toEqual([]);
      expect(await app.call('proposals.list', { projectId })).toEqual([]);
      server.set({ mode: 'ok', delayMs: 0, reply: (await import('../helpers/simulated/assistant-server')).DEFAULT_REPLY });
      const again = await run(c.id);
      expect(again.run.outcome).toBe('proposed');
    });
  }

  it('fournisseur injoignable : cause lisible, rien de créé', async () => {
    let c = await ready();
    const closed = await startSimulatedAssistantServer();
    const url = closed.base.openai;
    await closed.close();
    c = await app.call('providers.update', { id: c.id, rev: c.rev, baseUrl: url });
    // Autre hôte (port) : la clé a été effacée (m2) ; ressaisie explicite.
    expect(c.hasKey).toBe(false);
    await app.call('providers.setKey', { id: c.id, key: KEY });
    const t = await app.call('providers.test', { id: c.id });
    expect(t).toMatchObject({ ok: false, errorKind: 'network' });
    expect(t.error).toMatch(/injoignable/);
  });

  it('persistance après réouverture : connexion activée, envois et propositions conservés', async () => {
    const c = await ready();
    await run(c.id);
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: wsDir });
    expect((await app.call('providers.get', { id: c.id })).enabled).toBe(true);
    expect(await app.call('providers.runs')).toHaveLength(1);
    expect((await app.call('proposals.list', { projectId, status: ['pending'] })).length).toBe(2);
  });
});

describe('relance 1 (revue du moment C)', () => {
  it('C1 : corps de réponse trop lent → délai appliqué au corps, rien de créé', async () => {
    const c = await ready({ timeoutSeconds: 1 });
    server.set({ mode: 'slow-body', delayMs: 2500 });
    const r = await run(c.id);
    expect(r.run).toMatchObject({ outcome: 'failed', errorKind: 'timeout' });
    expect(r.run.error).toMatch(/Aucune réponse complète/);
    expect(await app.call('proposals.list', { projectId })).toEqual([]);
  }, 15_000);

  it('C3 : clé renvoyée tronquée par le fournisseur → aucun fragment dans le test, l’historique, la sauvegarde ou l’export', async () => {
    const WRONG = 'sk-mauvaise-cle-TRONQUEE-QXZW'; // suffixe hors hexadécimal : jamais présent dans un identifiant
    server.set({ echoKey: true });
    let c = await app.call('providers.create', { providerId: 'openai', baseUrl: server.base.openai, model: 'modele-simule-a' });
    c = await app.call('providers.setKey', { id: c.id, key: WRONG });
    const t = await app.call('providers.test', { id: c.id });
    expect(t).toMatchObject({ ok: false, errorKind: 'auth' });
    expect(t.error).toMatch(/Accès refusé/);
    const fragments = [WRONG, WRONG.slice(0, 6), WRONG.slice(-4), 'sk-mau'];
    const visible = JSON.stringify([t, await app.call('providers.list'), await app.call('history.list', { limit: 1000 })]);
    for (const f of fragments) expect(visible, f).not.toContain(f);
    const backup = join(env.root, 'sauvegarde.zip');
    await app.call('backup.create', { destination: backup });
    const exported = join(env.root, 'export.json');
    await app.call('backup.exportData', { destination: exported, password: 'mot-de-passe-de-test' });
    // Enveloppe POSENC et contenu déchiffré : aucun fragment de la clé (SEC-01).
    for (const f of fragments) expect(readFileSync(exported).includes(Buffer.from(f)), f).toBe(false);
    const plain = (await decryptPayload(exported, { password: 'mot-de-passe-de-test' })).plain;
    for (const f of fragments) expect(plain.includes(Buffer.from(f)), f).toBe(false);
    const zip = ZipReader.open(backup);
    try {
      for (const e of zip.entries) for (const f of fragments) expect(zip.read(e).includes(Buffer.from(f)), `${e.name} ${f}`).toBe(false);
    } finally {
      zip.close();
    }
    server.set({ echoKey: false });
  });

  it('m2 : la clé ne suit pas un changement d’hôte ; un changement de chemin sur le même hôte la garde', async () => {
    let c = await ready();
    c = await app.call('providers.update', { id: c.id, rev: c.rev, baseUrl: `${server.url}/openai/v2` });
    expect(c.hasKey).toBe(true);
    c = await app.call('providers.update', { id: c.id, rev: c.rev, baseUrl: `http://localhost:${new URL(server.url).port}/openai/v1` });
    expect(c).toMatchObject({ hasKey: false, enabled: false });
    const events = await app.call('history.list', { entityId: c.id });
    expect(events[0]!.data).toMatchObject({ summary: expect.stringMatching(/clé effacée du coffre, à ressaisir/) });
  });
});

describe('relance 2 (revue du moment C de la relance 1)', () => {
  it('R1-M-1 : changement d’hôte fait sur un autre poste → la clé de ce poste n’est jamais envoyée au nouvel hôte', async () => {
    const c = await ready();
    await app.call('workspace.close');
    const other = env.makeApp();
    await other.call('workspace.open', { directory: wsDir });
    const seen = await other.call('providers.get', { id: c.id });
    expect(seen.hasKey).toBe(false);
    await other.call('providers.update', { id: c.id, rev: seen.rev, baseUrl: `http://localhost:${new URL(server.url).port}/openai/v1` });
    await other.call('workspace.close');
    await app.call('workspace.open', { directory: wsDir });
    const back = await app.call('providers.get', { id: c.id });
    expect(back).toMatchObject({ hasKey: false, keyToReEnter: true, enabled: false });
    expect(back.activationBlockers.join(' ')).toMatch(/Clé à ressaisir/);
    const before = server.requests.length;
    const t = await app.call('providers.test', { id: c.id });
    expect(t).toMatchObject({ ok: false, errorKind: 'auth' });
    expect(t.error).toMatch(/saisi pour une autre adresse/);
    // Aucune requête n'est partie : ni vers le nouvel hôte, ni avec la clé de ce poste.
    expect(server.requests.length).toBe(before);
    expect((await app.call('providers.setKey', { id: c.id, key: KEY })).hasKey).toBe(true);
  });

  it('clé liée à l’adresse : refusée sans adresse', async () => {
    const c = await app.call('providers.create', { providerId: 'generic' });
    await expect(app.call('providers.setKey', { id: c.id, key: KEY })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/adresse/) });
  });
});
