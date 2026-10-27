/**
 * R-48 (LIV-20261006-1800-M, MC88-M-1, M-19) : tables propres au poste de `connectors` (connexions de tableur, liens,
 * traces de synchronisation) et de `providers` (connexions, tests, envois) retirées par le retrait générique, **avec une
 * synchronisation tracée** : au premier démarrage du point (état initial) et à `sync.join` (espace rejoint). Gardées
 * sur le poste d'origine. Les tables de messagerie (portée projet) sont copiées.
 */
import type { Server } from 'node:http';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const STATION = ['connector_connections', 'connector_links', 'connector_syncs', 'provider_configs', 'provider_tests', 'provider_runs', 'provider_answers'];
let env: TestEnv | null = null;
const servers: Server[] = [];
afterEach(async () => {
  for (const s of servers.splice(0)) {
    s.closeAllConnections?.();
    await new Promise<void>((r) => s.close(() => r()));
  }
  env?.cleanup();
  env = null;
});

const count = (x: BackendApp, t: string) => x.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`)!.n;

describe('retrait générique des tables propres au poste de M', () => {
  it('synchronisation de tableur tracée : point neuf et poste qui rejoint sans connexions ni fournisseurs ; messagerie copiée ; poste d’origine intact', async () => {
    env = testEnv();
    const root = env.root;
    const make = (name: string) => env!.makeApp({ settingsDir: join(root, `reglages-${name}`), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
    const a = make('Camille');
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    const projectId = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    await a.call('items.create', { projectId, typeKey: 'action', title: 'Relancer le prestataire', fields: {} });
    // Connexion de tableur et première synchronisation (export) : une trace dans connector_syncs, des liens.
    mkdirSync(join(root, 'echange'), { recursive: true });
    const c = await a.call('connectors.create', {
      projectId,
      kind: 'spreadsheet',
      label: 'Suivi partagé',
      filePath: join(root, 'echange', 'suivi.csv'),
      spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'project' }] },
    });
    const an = await a.call('connectors.analyse', { id: c.id });
    await a.call('connectors.apply', { id: c.id, fingerprint: an.fingerprint });
    // Connexion d'un fournisseur et compte de messagerie (portée projet).
    await a.call('providers.create', { providerId: 'ollama', label: 'Local', baseUrl: 'http://127.0.0.1:11434', model: 'm' } as never);
    await a.call('connectors.mailCreate', { projectId, label: 'Boîte', imap: { host: '127.0.0.1', port: 143, security: 'none', username: 'u', mailbox: 'INBOX' } });
    for (const t of ['connector_connections', 'connector_links', 'connector_syncs', 'provider_configs']) expect(count(a, t), t).toBeGreaterThan(0);

    const camilleId = (await a.call('access.enableTeam', { confirm: true })).currentAccount!.id;
    const archive = join(root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    // Premier démarrage du point : état initial chargé (avant MC88-M-1, le retrait échouait ici : « IMMUTABLE… »).
    const P = make('Point');
    await openPointWorkspace(P, join(root, 'point'), archive);
    const server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(P, join(root, 'point')) });
    servers.push(server);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    // Poste B qui rejoint : espace restauré sans les tables propres au poste.
    const b = make('Poste-B');
    await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: camilleId, bootstrapToken: BOOT })).token, directory: join(root, 'espaces', 'B') });

    for (const x of [P, b]) {
      for (const t of STATION) expect(count(x, t), t).toBe(0);
      expect(count(x, 'connector_mail_accounts')).toBe(1);
    }
    for (const t of ['connector_connections', 'connector_links', 'connector_syncs', 'provider_configs']) expect(count(a, t), t).toBeGreaterThan(0);
    // Historique commun : nom du fichier seulement, jamais son chemin sur ce poste (MC88-M-3).
    for (const x of [a, P, b]) {
      const ev = x.requireSession().db.all<{ data: string }>("SELECT data FROM events WHERE entity_kind = 'connector'");
      expect(ev.length).toBeGreaterThan(0);
      expect(ev.every((e) => !e.data.includes(join(root, 'echange')) && !/"filePath"/.test(e.data))).toBe(true);
      expect(ev.some((e) => JSON.parse(e.data).fileName === 'suivi.csv')).toBe(true);
    }
    // La trace reste non modifiable sur le poste d'origine.
    expect(() => a.requireSession().db.run("UPDATE connector_syncs SET error = 'x'")).toThrow(/IMMUTABLE/);
  });

  it('MC88-N-1 en symétrie (connectors.0005) : « aucune suppression » rétabli — DELETE direct d’une trace refusé', async () => {
    env = testEnv();
    const root = env.root;
    const a = env.makeApp({ settingsDir: join(root, 'reglages-a'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'Camille', secrets: new MemorySecretStore() });
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    const projectId = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    await a.call('items.create', { projectId, typeKey: 'action', title: 'Relancer le prestataire', fields: {} });
    // Une synchronisation de tableur tracée : au moins une ligne dans connector_syncs.
    mkdirSync(join(root, 'echange'), { recursive: true });
    const c = await a.call('connectors.create', {
      projectId,
      kind: 'spreadsheet',
      label: 'Suivi partagé',
      filePath: join(root, 'echange', 'suivi.csv'),
      spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'project' }] },
    });
    const an = await a.call('connectors.analyse', { id: c.id });
    await a.call('connectors.apply', { id: c.id, fingerprint: an.fingerprint });
    const db = a.requireSession().db;
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM connector_syncs')!.n).toBeGreaterThan(0);
    expect(db.get<{ sql: string }>(`SELECT sql FROM sqlite_master WHERE type = 'trigger' AND name = 'connector_syncs_no_delete'`)?.sql).toMatch(/BEFORE DELETE/);
    expect(() => db.run('DELETE FROM connector_syncs')).toThrow(/IMMUTABLE: la trace d’une synchronisation ne se supprime pas/);
  });

  it('essai statique (MC88-N-1 en symétrie) : aucun code ne supprime une trace de synchronisation hors du retrait générique', () => {
    // Le seul retrait de connector_syncs est le retrait générique des données propres au poste
    // (sync/station.ts, `DELETE FROM ${t}` sur les tables déclarées) ; connector_links, elle, est supprimée
    // légitimement par le service — hors du propos de cet essai.
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const f = join(dir, e.name);
        if (e.isDirectory()) walk(f);
        else if (/\.(ts|tsx)$/.test(e.name)) files.push(f);
      }
    };
    walk(join(__dirname, '../../src'));
    expect(files.length).toBeGreaterThan(100);
    const offenders = files
      .filter((f) => !f.replace(/\\/g, '/').endsWith('src/backend/modules/sync/station.ts'))
      .filter((f) => /DELETE\s+FROM\s+["'`]?connector_syncs\b/i.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });
});
