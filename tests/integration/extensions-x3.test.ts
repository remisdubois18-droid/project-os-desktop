/**
 * Extensions à code, lot X3 partie 1 (mission 2 du chantier N) : propositions de création (`data.write`, D2-8), fichier
 * choisi (`files.choose`), hôtes réseau déclarés et accordés (`network.hosts`), plafond des accords (`scopeContains` de
 * K). Plan de vérification §4 applicable : écriture refusée hors accord, proposition créée, modification refusée, hôte
 * non déclaré refusé, adresse privée refusée y compris après résolution, fichier hors choix refusé.
 *
 * L'hôte est le DOUBLE DE TEST `FakeHost` (aucune isolation, aucun code exécuté) ; le transport réseau réel
 * (`pinnedFetch`) est éprouvé avec une résolution simulée et un serveur local, jamais Internet.
 */
import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { registerExtensionHost } from '../../src/backend/modules/extensions/host-port';
import { pinnedFetch, registerExtensionFetch } from '../../src/backend/modules/extensions/network';
import type { ExtensionScope } from '../../src/core/contracts/api/extensions';
import { buildCodeExtension } from '../fixtures/extensions/builder';
import { FakeHost } from '../fixtures/extensions/fake-host';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let host: FakeHost;
let p1: string;
let p2: string;
let action1: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'espace'), name: 'Espace' });
  await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] }); // essais d'extensions non signées (D-350 : refusées par défaut)
  p1 = (await app.call('projects.create', { name: 'Projet accordé', methodKey: 'builtin.simple' })).id;
  p2 = (await app.call('projects.create', { name: 'Projet voisin', methodKey: 'builtin.simple' })).id;
  action1 = (await app.call('items.create', { projectId: p1, typeKey: 'action', title: 'Action existante' })).id;
  host = new FakeHost();
  registerExtensionHost(app, host);
});
afterEach(() => env.cleanup());

const file = (name: string) => join(env.root, name);
type Grant = { permission: string; scope: ExtensionScope; hosts?: (string | { origin: string; local?: boolean })[] };

async function install(permissions: string[], grants: Grant[], extra: Parameters<typeof buildCodeExtension>[2] = {}) {
  const path = buildCodeExtension(file(`e${Math.random().toString(36).slice(2)}.posext`), 'return 1;', { permissions, ...extra });
  const i = await app.call('extensions.inspect', { path });
  expect(i.findings.filter((f) => f.severity === 'blocking')).toEqual([]);
  return app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants });
}

const run = async (program: FakeHost['program']) => {
  host.program = program;
  return (await app.call('extensions.run', { id: 'exemple.lecture' })).result as Record<string, { ok: boolean; data?: Record<string, unknown>; error?: { code: string; message: string } }>;
};

describe('data.write : propositions de création seulement (D2-8)', () => {
  it('proposition créée par le noyau, source fixée par le courtier ; hors portée, objet existant, modification, transition, suppression refusés', async () => {
    await install(['data.write'], [{ permission: 'data.write', scope: { kind: 'type', typeKey: 'action', projectId: p1 } }]);
    const r = await run(async (ctx) => ({
      created: await ctx.call('proposals.create', { projectId: p1, targetTypeKey: 'action', title: 'Relancer le fournisseur', excerpt: 'Ligne 3 du fichier' }),
      otherType: await ctx.call('proposals.create', { projectId: p1, targetTypeKey: 'decision', title: 'x' }),
      otherProject: await ctx.call('proposals.create', { projectId: p2, targetTypeKey: 'action', title: 'x' }),
      forgedSource: await ctx.call('proposals.create', { projectId: p1, targetTypeKey: 'action', title: 'x', sourceKind: 'ai' }),
      update: await ctx.call('items.update', { id: action1, rev: 1, title: 'modifié' }),
      transition: await ctx.call('items.transition', { id: action1, rev: 1, to: 'termine' }),
      remove: await ctx.call('items.delete', { id: action1, rev: 1 }),
      direct: await ctx.call('items.create', { projectId: p1, typeKey: 'action', title: 'x' }),
    }));
    const act = await app.call('extensions.activity', { id: 'exemple.lecture' });
    expect(r.created, JSON.stringify(act.calls.map((c) => c.message))).toMatchObject({ ok: true, data: { status: 'pending' } });
    for (const k of ['otherType', 'otherProject']) expect(r[k], k).toMatchObject({ ok: false, error: { code: 'scope' } });
    expect(r.forgedSource).toMatchObject({ ok: false, error: { code: 'malformed' } });
    for (const k of ['update', 'transition', 'remove', 'direct']) {
      expect(r[k], k).toMatchObject({ ok: false, error: { code: 'write_refused', message: expect.stringContaining('n’écrit que par des propositions') } });
    }
    const proposals = await app.call('proposals.list', { projectId: p1 });
    expect(proposals).toHaveLength(1);
    expect(proposals[0]).toMatchObject({ sourceKind: 'extension', status: 'pending', payload: { title: 'Relancer le fournisseur' } });
    expect(proposals[0]!.sourceExcerpt).toMatch(/^Extension « Lecture d’un projet \(exemple\) » 1\.0\.0 \(exécution [0-9a-f-]{36}\) : Ligne 3 du fichier$/);
    expect(proposals[0]!.sourceId).toBeNull();
    // Source lisible écrite par le courtier (opération de service de l'exécution, P3-6), jamais par le code.
    expect(proposals[0]!.sourceLabel).toBe('Extension « Lecture d’un projet (exemple) » 1.0.0');
    // Rien n'a changé dans l'état officiel.
    expect((await app.call('items.get', { id: action1 })).title).toBe('Action existante');
    expect((await app.call('items.list', { projectId: p1 })).map((i) => i.title)).toEqual(['Action existante']);
  });

  it('accord data.write sur un objet existant : ne couvre aucune création (P3-6) ; sans accord data.write : refus', async () => {
    const path = buildCodeExtension(file('w.posext'), 'return 1;', { permissions: ['data.write'] });
    const i = await app.call('extensions.inspect', { path });
    const r0 = await app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [{ permission: 'data.write', scope: { kind: 'object', objectId: action1 } }] });
    const create = await run(async (ctx) => ({ c: await ctx.call('proposals.create', { projectId: p1, targetTypeKey: 'action', title: 'x' }) }));
    expect(create.c).toMatchObject({ ok: false, error: { code: 'scope' } });
    await app.call('extensions.revoke', { id: 'exemple.lecture', grantId: r0.extension.grants[0]!.id });
    const r = await run(async (ctx) => ({ w: await ctx.call('proposals.create', { projectId: p1, targetTypeKey: 'action', title: 'x' }) }));
    expect(r.w).toMatchObject({ ok: false, error: { code: 'permission' } });
  });
});

describe('files.choose : fichier choisi dans le dialogue du système, lecture seule', () => {
  let chosen: string | null = null;
  beforeEach(() => {
    // Double du dialogue natif (le shell du bureau n'existe pas hors Electron) : rend le fichier « choisi ».
    app.registerHandlers({ 'shell.chooseFile': () => chosen }, { override: true });
  });

  it('contenu remis ; aucun chemin rendu ; annulation ; fichiers de l’espace, des réglages, lien, trop gros refusés ; au plus 3 choix', async () => {
    await install(['files.choose'], [{ permission: 'files.choose', scope: { kind: 'workspace' } }]);
    const outside = join(env.root, 'dehors');
    mkdirSync(outside);
    writeFileSync(join(outside, 'note.txt'), 'CONTENU CHOISI');
    writeFileSync(join(outside, 'gros.bin'), Buffer.alloc(600 * 1024));
    symlinkSync(join(outside, 'note.txt'), join(outside, 'lien.txt'));
    mkdirSync(env.settingsDir, { recursive: true });
    writeFileSync(join(env.settingsDir, 'secrets.json'), 'SECRET');
    const inWorkspace = join(env.workspacesDir, 'espace', 'fichier.txt');
    writeFileSync(inWorkspace, 'ESPACE');
    const sequence = [join(outside, 'note.txt'), null, join(env.settingsDir, 'secrets.json'), inWorkspace, join(outside, 'lien.txt'), join(outside, 'gros.bin')];
    const results: unknown[] = [];
    // Plusieurs exécutions : au plus 3 choix par exécution.
    for (let n = 0; n < 2; n++) {
      const r = await run(async (ctx) => {
        const out = [];
        for (let k = 0; k < 3; k++) {
          chosen = sequence.shift() ?? null;
          out.push(await ctx.call('files.choose', { title: 'Choisir un export' }));
        }
        out.push(await ctx.call('files.choose', {}));
        return out;
      });
      results.push(...(r as unknown as unknown[]));
    }
    const [ok, cancel, settings, fourth, workspace, link, big, eighth] = results as { ok: boolean; data?: Record<string, unknown>; error?: { code: string } }[];
    expect(ok).toMatchObject({ ok: true, data: { chosen: true, name: 'note.txt', size: 14 } });
    expect(Buffer.from(ok!.data!.base64 as string, 'base64').toString()).toBe('CONTENU CHOISI');
    expect(JSON.stringify(ok)).not.toContain(outside);
    expect(cancel).toMatchObject({ ok: true, data: { chosen: false } });
    expect(settings).toMatchObject({ ok: false, error: { code: 'file' } });
    expect(fourth).toMatchObject({ ok: false, error: { code: 'limit' } });
    for (const x of [workspace, link, big]) expect(x).toMatchObject({ ok: false, error: { code: 'file' } });
    expect(eighth).toMatchObject({ ok: false, error: { code: 'limit' } });
    expect(JSON.stringify(results)).not.toContain('SECRET');
    expect(JSON.stringify(results)).not.toContain('ESPACE');
  });

  it('accord de fichier : portée « tout l’espace » seulement ; sans accord : refus', async () => {
    const path = buildCodeExtension(file('f.posext'), 'return 1;', { permissions: ['files.choose'] });
    const i = await app.call('extensions.inspect', { path });
    await expect(
      app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [{ permission: 'files.choose', scope: { kind: 'project', projectId: p1 } }] }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
    await app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true });
    chosen = join(env.root, 'x.txt');
    const r = await run(async (ctx) => ({ f: await ctx.call('files.choose', {}) }));
    expect(r.f).toMatchObject({ ok: false, error: { code: 'permission' } });
  });
});

describe('network.hosts : hôtes déclarés et accordés, HTTPS, adresse résolue contrôlée', () => {
  const API = 'https://api.exemple.org';
  const LOCAL = 'https://nas.local.exemple:8443';

  it('manifeste : HTTPS seulement, origine sans chemin, permission exigée ; origines normalisées (nom international, port par défaut)', async () => {
    const codes = async (spec: Parameters<typeof buildCodeExtension>[2]) =>
      (await app.call('extensions.inspect', { path: buildCodeExtension(file(`n${Math.random()}.posext`), 'return 1;', spec) })).findings.filter((f) => f.severity === 'blocking').map((f) => f.code);
    expect(await codes({ permissions: ['network.hosts'], network: { hosts: [{ url: 'http://api.exemple.org' }] } })).toEqual(['network']);
    expect(await codes({ permissions: ['network.hosts'], network: { hosts: [{ url: 'https://api.exemple.org/v1' }] } })).toEqual(['network']);
    expect(await codes({ permissions: ['network.hosts'], network: { hosts: [{ url: 'https://u:p@api.exemple.org' }] } })).toEqual(['network']);
    expect(await codes({ permissions: [], network: { hosts: [{ url: API }] } })).toContain('network');
    expect(await codes({ permissions: ['network.hosts'] })).toEqual(['network']);
    const i = await app.call('extensions.inspect', {
      path: buildCodeExtension(file('ok.posext'), 'return 1;', { permissions: ['network.hosts'], network: { hosts: [{ url: 'https://BÜCHER.example:443' }, { url: LOCAL, local: true }] } }),
    });
    expect(i.manifest!.network!.hosts).toEqual([
      { origin: 'https://xn--bcher-kva.example', local: false },
      { origin: LOCAL, local: true },
    ]);
  });

  it('requête vers un hôte accordé ; hôte non déclaré, non accordé, http refusés ; cookies retirés ; secrets masqués dans le journal', async () => {
    const seen: { url: string; headers: Record<string, string> }[] = [];
    registerExtensionFetch(app, () => async (url, init) => {
      seen.push({ url, headers: init.headers });
      const body = new TextEncoder().encode(JSON.stringify({ réponse: 42 }));
      let done = false;
      return {
        status: 200,
        headers: { get: (n: string) => (n === 'content-type' ? 'application/json' : null) },
        body: { getReader: () => ({ read: async () => (done ? { done: true } : ((done = true), { done: false, value: body })), cancel: async () => undefined }) },
      };
    });
    await install(['network.hosts'], [{ permission: 'network.hosts', scope: { kind: 'workspace' }, hosts: [API] }], {
      network: { hosts: [{ url: API }, { url: 'https://autre.exemple.org' }] },
    });
    const r = await run(async (ctx) => ({
      ok: await ctx.call('network.fetch', { url: `${API}/v1/items?q=1`, headers: { authorization: 'Bearer SECRET-TOKEN-123456', cookie: 'session=volée' } }),
      notGranted: await ctx.call('network.fetch', { url: 'https://autre.exemple.org/x' }),
      notDeclared: await ctx.call('network.fetch', { url: 'https://inconnu.exemple.org/x' }),
      http: await ctx.call('network.fetch', { url: 'http://api.exemple.org/x' }),
    }));
    expect(r.ok).toMatchObject({ ok: true, data: { status: 200, headers: { 'content-type': 'application/json' }, text: '{"réponse":42}' } });
    for (const k of ['notGranted', 'notDeclared', 'http']) expect(r[k], k).toMatchObject({ ok: false, error: { code: 'network' } });
    expect(seen).toHaveLength(1);
    expect(seen[0]!.headers).not.toHaveProperty('cookie');
    expect(seen[0]!.headers.authorization).toBe('Bearer SECRET-TOKEN-123456');
    const activity = await app.call('extensions.activity', { id: 'exemple.lecture' });
    expect(JSON.stringify(activity)).not.toContain('SECRET-TOKEN');
    expect(activity.calls.find((c) => c.allowed)!.target).toBe('GET https://api.exemple.org/v1/items');
  });

  it('X4, « Réseau » : redirection vers un hôte non déclaré jamais suivie (redirect « manual »), une seule requête', async () => {
    const seen: { url: string; redirect: string }[] = [];
    registerExtensionFetch(app, () => async (url, init) => {
      seen.push({ url, redirect: (init as { redirect: string }).redirect });
      let done = false;
      const body = new TextEncoder().encode('déplacé');
      return {
        status: 302,
        headers: { get: (n: string) => (n === 'location' ? 'https://inconnu.exemple.org/vol' : null) },
        body: { getReader: () => ({ read: async () => (done ? { done: true } : ((done = true), { done: false, value: body })), cancel: async () => undefined }) },
      };
    });
    await install(['network.hosts'], [{ permission: 'network.hosts', scope: { kind: 'workspace' }, hosts: [API] }], { network: { hosts: [{ url: API }] } });
    const r = await run(async (ctx) => ({ moved: await ctx.call('network.fetch', { url: `${API}/deplace` }) }));
    // La réponse 302 est rendue telle quelle au code ; l'hôte non déclaré n'est jamais contacté par le courtier.
    expect(r.moved).toMatchObject({ ok: true, data: { status: 302 } });
    expect(seen).toEqual([{ url: `${API}/deplace`, redirect: 'manual' }]);
  });

  it('accord d’hôtes : parmi les hôtes déclarés seulement, au moins un', async () => {
    const path = buildCodeExtension(file('h.posext'), 'return 1;', { permissions: ['network.hosts'], network: { hosts: [{ url: API }] } });
    const i = await app.call('extensions.inspect', { path });
    for (const hosts of [['https://autre.exemple.org'], undefined]) {
      await expect(
        app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [{ permission: 'network.hosts', scope: { kind: 'workspace' }, ...(hosts ? { hosts } : {}) }] }),
      ).rejects.toMatchObject({ code: 'VALIDATION' });
    }
  });

  it('adresse privée ou de métadonnées refusée APRÈS résolution (changement d’adresse DNS) ; hôte local déclaré : connexion à l’adresse contrôlée', async () => {
    let answer = '10.0.0.8';
    const lookup = (_h: string, cb: (e: Error | null, a: { address: string; family: number }[]) => void) => cb(null, [{ address: answer, family: answer.includes(':') ? 6 : 4 }]);
    registerExtensionFetch(app, (allowLocal, refusal) => pinnedFetch(allowLocal, refusal, { lookup }));
    // Serveur local qui enregistre les connexions (la poignée TLS échoue : seule la connexion compte).
    const connections: number[] = [];
    const server = createServer((sock) => {
      connections.push(Date.now());
      sock.destroy();
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;
    try {
      // Accès au réseau local accordé explicitement pour l'hôte déclaré local (M2-N-1).
      await install(['network.hosts'], [{ permission: 'network.hosts', scope: { kind: 'workspace' }, hosts: [API, { origin: `https://nas.local.exemple:${port}`, local: true }] }], {
        network: { hosts: [{ url: API }, { url: `https://nas.local.exemple:${port}`, local: true }] },
      });
      const r1 = await run(async (ctx) => ({ priv: await ctx.call('network.fetch', { url: `${API}/x` }) }));
      // Texte fermé au code (RX-5) : ni adresse résolue ni motif détaillé ; le détail reste au journal.
      expect(r1.priv).toEqual({ ok: false, error: { code: 'network', message: 'Adresse refusée (réseau local ou réservé) : la requête n’est pas envoyée.' } });
      answer = '169.254.169.254';
      const r2 = await run(async (ctx) => ({ meta: await ctx.call('network.fetch', { url: `${API}/latest/meta-data` }) }));
      expect(r2.meta!.error!.message).toBe('Adresse refusée (réseau local ou réservé) : la requête n’est pas envoyée.');
      answer = '::ffff:127.0.0.1';
      const r3 = await run(async (ctx) => ({ mapped: await ctx.call('network.fetch', { url: `${API}/x` }) }));
      expect(r3.mapped!.error!.message).toBe('Adresse refusée (réseau local ou réservé) : la requête n’est pas envoyée.');
      const journal = (await app.call('extensions.activity', { id: 'exemple.lecture' })).calls.map((c) => c.message).join(' ');
      for (const detail of ['adresse privée', '169.254.169.254', 'boucle locale']) expect(journal).toContain(detail);
      const r4 = await run(async (ctx) => ({ literal: await ctx.call('network.fetch', { url: 'https://127.0.0.1/x' }) }));
      expect(r4.literal).toMatchObject({ ok: false, error: { code: 'network' } });
      expect(connections).toEqual([]);
      // Hôte déclaré local : la connexion a lieu, à l'adresse résolue et contrôlée (127.0.0.1).
      answer = '127.0.0.1';
      const r5 = await run(async (ctx) => ({ local: await ctx.call('network.fetch', { url: `https://nas.local.exemple:${port}/x` }) }));
      expect(r5.local).toMatchObject({ ok: false, error: { code: 'network' } });
      expect(connections).toHaveLength(1);
    } finally {
      server.close();
    }
  });
});

describe('plafond des accords (R-29, scopeContains de K)', () => {
  it('accord hors plafond refusé ; plafond resserré : l’accord existant n’ouvre plus rien', async () => {
    await app.call('extensions.setPolicy', {
      requireSignature: false,
      approvedPublishers: [],
      ceiling: [{ permission: 'data.read', scope: { kind: 'project', projectId: p1 } }],
    });
    const path = buildCodeExtension(file('c.posext'), 'return 1;', { permissions: ['data.read', 'data.write'] });
    const i = await app.call('extensions.inspect', { path });
    for (const g of [
      { permission: 'data.read', scope: { kind: 'workspace' } as ExtensionScope },
      { permission: 'data.read', scope: { kind: 'project', projectId: p2 } as ExtensionScope },
      { permission: 'data.write', scope: { kind: 'project', projectId: p1 } as ExtensionScope },
    ]) {
      await expect(app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [g] })).rejects.toMatchObject({
        code: 'VALIDATION',
        message: expect.stringContaining('plafond'),
      });
    }
    await app.call('extensions.install', {
      path,
      checksum: i.checksum,
      acceptUnsigned: true,
      grants: [{ permission: 'data.read', scope: { kind: 'type', typeKey: 'action', projectId: p1 } }],
    });
    const before = await run(async (ctx) => ({ l: await ctx.call('items.list', { projectId: p1 }) }));
    expect(before.l!.ok).toBe(true);
    await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [], ceiling: [{ permission: 'data.read', scope: { kind: 'project', projectId: p2 } }] });
    const after = await run(async (ctx) => ({ l: await ctx.call('items.list', { projectId: p1 }) }));
    expect(after.l).toMatchObject({ ok: false, error: { code: 'permission' } });
    // Aucun plafond : l'accord reprend effet.
    await app.call('extensions.setPolicy', { requireSignature: false, approvedPublishers: [], ceiling: null });
    expect((await run(async (ctx) => ({ l: await ctx.call('items.list', { projectId: p1 }) }))).l!.ok).toBe(true);
    expect((await app.call('extensions.policy')).ceiling).toBeNull();
  });
});
