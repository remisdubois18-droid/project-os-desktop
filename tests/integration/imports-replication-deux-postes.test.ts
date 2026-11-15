/**
 * REP-IMP (UC-06, UC-42) : les éléments créés par un import parviennent aux autres postes de l'équipe, avec leur provenance
 * (lot, clé externe, outil d'origine), sans rejouer la lecture du fichier du poste. `imports.execute` (chemin local) se
 * journalise sous `imports.apply` (plan converti) ; `imports.revert` est rejoué partout. Deux postes et un point (même
 * montage que `imports-cle-externe-deux-postes.test.ts`).
 */
import { writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv;
let server: Server | null = null;
afterEach(async () => {
  if (server) await new Promise<void>((r) => server!.close(() => r()));
  server = null;
  env.cleanup();
});

function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name });
}

/** Point + poste A (inscrit) + poste B (joint) sur le même projet « Alpha ». */
async function montage() {
  env = testEnv();
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(env.root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(p, pointDir) });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  const tokA = await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT });
  await a.call('sync.setToken', { token: tokA.token });
  await a.call('sync.register');
  const b = app('Camille-2');
  await b.call('sync.join', { url, profile: 'poste', token: tokA.token, directory: join(env.root, 'espaces', 'B') });
  await b.call('access.selectAccount', { accountId: camille.id });
  return { a, b, alpha };
}

const SETTINGS = { mapping: ['externalKey', 'title'], externalSource: 'jira' };
const csv = (name: string, text: string): string => {
  const path = join(env.root, name);
  writeFileSync(path, text, 'utf8');
  return path;
};
async function importFile(app: BackendApp, projectId: string, sourcePath: string) {
  const preview = await app.call('imports.preview', { target: { projectId }, sourcePath, typeKey: 'action', settings: SETTINGS });
  return app.call('imports.execute', { target: { projectId }, sourcePath, typeKey: 'action', settings: SETTINGS, fingerprint: preview.fingerprint });
}
const items = (app: BackendApp) =>
  app.requireSession().db.all<{ id: string; ref: string; title: string; origin: string; deleted_at: string | null }>('SELECT id, ref, title, origin, deleted_at FROM items ORDER BY ref');
const sync = async (...apps: BackendApp[]) => {
  for (const x of apps) expect(await x.call('sync.syncNow')).toMatchObject({ ok: true });
};

describe('REP-IMP : réplication des éléments d’un import sur deux postes', () => {
  it('après un import sur A, B voit les éléments, le lot et la même provenance ; aucun chemin ne voyage', async () => {
    const { a, b, alpha } = await montage();
    const path = csv('tickets.csv', 'Clé;Titre\nPRJ-1;Premier ticket\nPRJ-2;Second ticket\n');
    const batch = await importFile(a, alpha.id, path);
    const journal = await a.call('sync.journal');
    expect(journal.entries.map((e) => ({ method: e.method, state: e.state }))).toEqual([{ method: 'imports.apply', state: 'pending' }]);
    await sync(a, b);
    await sync(a, b);
    const onA = items(a);
    const onB = items(b);
    expect(onA).toHaveLength(2);
    expect(onB).toEqual(onA);
    for (const row of onB) expect(JSON.parse(row.origin)).toMatchObject({ kind: 'import', importId: batch.id, externalSource: 'jira' });
    expect(onB.map((r) => JSON.parse(r.origin).externalKey)).toEqual(['PRJ-1', 'PRJ-2']);
    const lotB = await b.call('imports.get', { id: batch.id });
    expect(lotB.counts).toEqual(batch.counts);
    expect(lotB.rows.map((r) => [r.outcome, r.itemId, r.ref])).toEqual(batch.rows.map((r) => [r.outcome, r.itemId, r.ref]));
    expect(lotB.storedPath).toBeNull();
    // Rien du poste importateur dans l'opération journalisée.
    const stored = a.requireSession().db.all<{ method: string; params: string | null }>('SELECT method, params FROM sync_ops').map((r) => `${r.method} ${r.params}`).join('\n');
    expect(stored).not.toContain(env.root);
    // Les paramètres sont du JSON : sous Windows les « \ » du chemin y sont doublés, la forme brute ne les y trouverait jamais.
    expect(stored).not.toContain(JSON.stringify(env.root).slice(1, -1));
    expect(stored).not.toContain('sourcePath');
    expect(stored).toContain('PRJ-1');
  }, 90_000);

  it('un second import du même export sur B met à jour par la clé externe, sans doublon, sur les deux postes', async () => {
    const { a, b, alpha } = await montage();
    await importFile(a, alpha.id, csv('un.csv', 'Clé;Titre\nPRJ-1;Premier ticket\nPRJ-2;Second ticket\n'));
    await sync(a, b);
    await sync(a, b);
    const second = await importFile(b, alpha.id, csv('deux.csv', 'Clé;Titre\nPRJ-1;Premier ticket revu\nPRJ-2;Second ticket\nPRJ-3;Troisième\n'));
    expect(second.counts).toMatchObject({ created: 1, updated: 1, unchanged: 1 });
    await sync(b, a);
    await sync(a, b);
    const onA = items(a);
    expect(onA.map((r) => r.title)).toEqual(['Premier ticket revu', 'Second ticket', 'Troisième']);
    expect(items(b)).toEqual(onA);
  }, 90_000);

  it('l’annulation du lot sur A retire les éléments sur B', async () => {
    const { a, b, alpha } = await montage();
    const batch = await importFile(a, alpha.id, csv('tickets.csv', 'Clé;Titre\nPRJ-1;Premier ticket\nPRJ-2;Second ticket\n'));
    await sync(a, b);
    await sync(a, b);
    expect(items(b).filter((r) => !r.deleted_at)).toHaveLength(2);
    await a.call('imports.revert', { id: batch.id, reason: 'Mauvais fichier' });
    await sync(a, b);
    await sync(a, b);
    expect(items(b).filter((r) => !r.deleted_at)).toHaveLength(0);
    const shape = (rows: ReturnType<typeof items>) => rows.map((r) => ({ ...r, deleted_at: r.deleted_at !== null }));
    expect(shape(items(b))).toEqual(shape(items(a)));
    expect((await b.call('imports.get', { id: batch.id })).revertedAt).not.toBeNull();
  }, 90_000);

  it('un import refusé (aperçu périmé) ne journalise rien ; une ligne en erreur n’est pas écrite sur B', async () => {
    const { a, b, alpha } = await montage();
    const path = csv('tickets.csv', 'Clé;Titre\nPRJ-1;Premier ticket\nPRJ-2;\n');
    const preview = await a.call('imports.preview', { target: { projectId: alpha.id }, sourcePath: path, typeKey: 'action', settings: SETTINGS });
    await expect(a.call('imports.execute', { target: { projectId: alpha.id }, sourcePath: path, typeKey: 'action', settings: SETTINGS, fingerprint: 'périmée' })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect((await a.call('sync.journal')).entries).toEqual([]);
    await a.call('imports.execute', { target: { projectId: alpha.id }, sourcePath: path, typeKey: 'action', settings: SETTINGS, fingerprint: preview.fingerprint });
    await sync(a, b);
    await sync(a, b);
    expect(items(b).map((r) => r.title)).toEqual(['Premier ticket']);
    expect(items(b)).toEqual(items(a));
    // Une ligne refusée ou en erreur voyage comme résultat (ligne, issue), jamais comme écriture à rejouer.
    const sent = JSON.parse(a.requireSession().db.get<{ params: string }>("SELECT params FROM sync_ops WHERE method = 'imports.apply'")!.params) as { rows: { outcome: string; write?: unknown }[] };
    expect(sent.rows.map((r) => [r.outcome, r.write !== undefined])).toEqual([['created', true], ['error', false]]);
  }, 90_000);

  it('un lot trop volumineux pour une opération est refusé en mode équipe (rien n’est importé, jamais tronqué)', async () => {
    const { a, alpha } = await montage();
    const lines = ['Clé;Titre'];
    for (let i = 0; i < 5000; i++) lines.push(`PRJ-${i};${'x'.repeat(480)} ${i}`);
    const path = csv('gros.csv', `${lines.join('\n')}\n`);
    const preview = await a.call('imports.preview', { target: { projectId: alpha.id }, sourcePath: path, typeKey: 'action', settings: SETTINGS });
    expect(preview.counts.create).toBe(5000);
    await expect(a.call('imports.execute', { target: { projectId: alpha.id }, sourcePath: path, typeKey: 'action', settings: SETTINGS, fingerprint: preview.fingerprint })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringContaining('trop volumineux'),
    });
    expect(items(a)).toHaveLength(0);
    expect((await a.call('sync.journal')).entries).toEqual([]);
  }, 120_000);

  it('(iv) imports.apply n’est pas appelable depuis l’écran, même avec des paramètres valables', async () => {
    const { a, alpha } = await montage();
    const params = {
      batchId: 'lot-direct',
      target: { projectId: alpha.id },
      typeKey: 'action',
      source: { name: 'x.csv', sha256: null, size: 1, encoding: 'utf-8' as const, delimiter: ';' as const },
      settings: {},
      decisionConfirmation: null,
      rows: [{ index: 0, line: 2, outcome: 'created' as const, title: 'Intrus', message: null, itemId: null, itemRef: null, write: { decision: 'create' as const, title: 'Intrus', fields: {}, steps: [], sourceLabel: 'x', externalKey: null, externalSource: null, rev: null } }],
    };
    await expect(a.call('imports.apply', params)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(items(a)).toHaveLength(0);
  }, 60_000);
});
