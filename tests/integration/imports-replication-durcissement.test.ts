/**
 * REP-IMP-3 (UC-06, UC-42) : durcissement de la réplication des imports après la revue adversariale du merge REP-IMP-2.
 * Un essai par défaut (A à L de la fiche `docs/chantiers/REP-IMP-3-durcissement-replication.md`), écrit d'abord rouge.
 * Montage à deux postes et un point, comme `imports-replication-deux-postes.test.ts`.
 */
import { writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const WS = { kind: 'workspace' } as const;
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

/**
 * Point + poste A (inscrit) + poste B (joint) sur le même projet « Alpha ». `member` : permissions d'un second compte
 * « Ivo » (rôle sur tout l'espace) qui tient alors les deux postes ; sinon l'administrateur Camille.
 */
async function montage(member?: AccessPermission[]) {
  env = testEnv();
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  let ivo: { id: string } | null = null;
  if (member) {
    ivo = await a.call('access.createAccount', { name: 'Ivo' });
    const role = await a.call('access.createRole', { name: 'Rôle d’Ivo', permissions: member });
    await a.call('access.assign', { accountId: ivo.id, roleId: role.id, scope: WS });
  }
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(env.root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(p, pointDir) });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  const tokCamille = await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT });
  await a.call('sync.setToken', { token: tokCamille.token });
  await a.call('sync.register');
  let token = tokCamille.token;
  let who = camille.id;
  if (ivo) {
    const tokIvo = await a.call('sync.issueAccountToken', { accountId: ivo.id, bootstrapToken: BOOT });
    await a.call('access.selectAccount', { accountId: ivo.id });
    await a.call('sync.setToken', { token: tokIvo.token });
    await a.call('sync.register', { confirm: true });
    token = tokIvo.token;
    who = ivo.id;
  }
  const b = app('Poste-B');
  await b.call('sync.join', { url, profile: 'poste', token, directory: join(env.root, 'espaces', 'B') });
  await b.call('access.selectAccount', { accountId: who });
  return { a, b, p, alpha, camille, who };
}

const SETTINGS = { mapping: ['externalKey', 'title'], externalSource: 'jira' };
const csv = (name: string, text: string): string => {
  const path = join(env.root, name);
  writeFileSync(path, text, 'utf8');
  return path;
};
async function importFile(app: BackendApp, projectId: string, sourcePath: string, settings: Record<string, unknown> = SETTINGS) {
  const preview = await app.call('imports.preview', { target: { projectId }, sourcePath, typeKey: 'action', settings });
  return app.call('imports.execute', { target: { projectId }, sourcePath, typeKey: 'action', settings, fingerprint: preview.fingerprint });
}
interface Row { id: string; ref: string; title: string; origin: string; deleted_at: string | null; rev: number }
const items = (app: BackendApp) => app.requireSession().db.all<Row>('SELECT id, ref, title, origin, deleted_at, rev FROM items ORDER BY ref');
const live = (app: BackendApp) => items(app).filter((r) => !r.deleted_at);
const keyOf = (r: Row): string => JSON.parse(r.origin).externalKey as string;
const sync = async (...apps: BackendApp[]) => {
  for (const x of apps) expect(await x.call('sync.syncNow')).toMatchObject({ ok: true });
};
const settle = async (a: BackendApp, b: BackendApp) => {
  await sync(a, b);
  await sync(a, b);
};
const journal = async (app: BackendApp) => (await app.call('sync.journal')).entries.map((e) => ({ method: e.method, state: e.state, error: e.error?.message ?? null }));

/* ------------------------------------------------------------------------------------------------ P1 */

describe('REP-IMP-3 A : ce que l’auteur ne pourrait pas faire rejouer n’est ni importé ni journalisé', () => {
  const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
  const cap = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });
  const role = (...methods: string[]): AccessPermission[] => [
    { grant: READ, scope: WS },
    { grant: { kind: 'group', group: 'items', nature: 'write' }, scope: WS },
    cap('imports.preview'),
    ...methods.map(cap),
  ];

  it('un rôle qui n’a que « imports.execute » est refusé clairement avant toute écriture (plus de divergence permanente)', async () => {
    const { a, alpha } = await montage(role('imports.execute'));
    const path = csv('tickets.csv', 'Clé;Titre\nPRJ-1;Premier ticket\n');
    const preview = await a.call('imports.preview', { target: { projectId: alpha.id }, sourcePath: path, typeKey: 'action', settings: SETTINGS });
    await expect(a.call('imports.execute', { target: { projectId: alpha.id }, sourcePath: path, typeKey: 'action', settings: SETTINGS, fingerprint: preview.fingerprint })).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: expect.stringContaining('imports.apply'),
    });
    expect(items(a)).toHaveLength(0);
    expect(await journal(a)).toEqual([]);
  }, 120_000);

  it('avec « imports.execute » et « imports.apply », l’import voyage jusqu’au poste B', async () => {
    const { a, b, alpha } = await montage(role('imports.execute', 'imports.apply'));
    await importFile(a, alpha.id, csv('tickets.csv', 'Clé;Titre\nPRJ-1;Premier ticket\nPRJ-2;Second ticket\n'));
    await settle(a, b);
    expect((await journal(a)).map((e) => e.state)).not.toContain('refused');
    expect(live(b).map((r) => r.title)).toEqual(['Premier ticket', 'Second ticket']);
  }, 120_000);
});

describe('REP-IMP-3 B : une ligne dont l’élément a changé ne fait pas échouer le lot', () => {
  it('lot reçu après une modification concurrente : les autres lignes s’appliquent, la ligne est signalée', async () => {
    const { a, b, p, alpha } = await montage();
    await importFile(a, alpha.id, csv('un.csv', 'Clé;Titre\nPRJ-1;Premier ticket\nPRJ-2;Second ticket\n'));
    await settle(a, b);
    // A prépare un second import (met à jour les deux tickets) ; B modifie PRJ-1 et l’envoie au point avant.
    const second = await importFile(a, alpha.id, csv('deux.csv', 'Clé;Titre\nPRJ-1;Premier revu par A\nPRJ-2;Second revu par A\n'));
    expect(second.counts).toMatchObject({ updated: 2 });
    const prj1 = live(b).find((r) => keyOf(r) === 'PRJ-1')!;
    await b.call('items.update', { id: prj1.id, rev: prj1.rev, title: 'Premier modifié par B' });
    await sync(b);
    await sync(a);
    await sync(b);
    for (const [name, x] of [['point', p], ['B', b]] as const) {
      const titles = Object.fromEntries(live(x).map((r) => [keyOf(r), r.title]));
      expect(titles, name).toEqual({ 'PRJ-1': 'Premier modifié par B', 'PRJ-2': 'Second revu par A' });
    }
    // Le point n’a pas refusé le lot ; le compte rendu du lot dit la ligne non appliquée.
    expect((await journal(a)).map((e) => e.state)).not.toContain('refused');
    const lotB = await b.call('imports.get', { id: second.id });
    expect(lotB.counts.skipped).toBe(1);
    expect(lotB.rows.find((r) => r.line === 2)?.message ?? '').toContain('modifié depuis l’aperçu');
  }, 180_000);
});

describe('REP-IMP-3 C : deux lignes « mettre à jour » du même élément', () => {
  it('l’exécution locale les accepte comme avant REP-IMP-2 (la seconde s’applique après la première)', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Local' });
    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await importFile(a, alpha.id, csv('un.csv', 'Clé;Titre\nPRJ-1;Premier ticket\n'));
    const settings = { ...SETTINGS, decisions: { '1': 'update' as const } };
    const path = csv('doublon.csv', 'Clé;Titre\nPRJ-1;Titre intermédiaire\nPRJ-1;Titre final\n');
    const batch = await importFile(a, alpha.id, path, settings);
    expect(batch.counts.updated).toBe(2);
    expect(live(a).map((r) => r.title)).toEqual(['Titre final']);
  }, 60_000);
});

describe('REP-IMP-3 F : doublons de clé externe', () => {
  it('deux postes qui importent le même export avant de se synchroniser : aucun doublon de clé au point', async () => {
    const { a, b, p, alpha } = await montage();
    const text = 'Clé;Titre\nPRJ-1;Premier ticket\nPRJ-2;Second ticket\n';
    const lotA = await importFile(a, alpha.id, csv('a.csv', text));
    await importFile(b, alpha.id, csv('b.csv', text));
    await settle(a, b);
    await settle(a, b);
    const keys = (x: BackendApp) => live(x).map(keyOf).sort();
    expect(keys(p)).toEqual(['PRJ-1', 'PRJ-2']);
    expect(keys(a)).toEqual(['PRJ-1', 'PRJ-2']);
    expect(keys(b)).toEqual(['PRJ-1', 'PRJ-2']);
    // Le lot reçu au point compte les lignes ignorées (celui de B, arrivé après).
    const onPoint = p.requireSession().db.all<{ id: string; counts: string }>('SELECT id, counts FROM import_batches');
    const skipped = onPoint.map((r) => (JSON.parse(r.counts) as { skipped: number }).skipped);
    expect(skipped.reduce((x, y) => x + y, 0)).toBe(2);
    expect(onPoint.map((r) => r.id)).toContain(lotA.id);
  }, 180_000);
});

describe('REP-IMP-3 G : annulation rejouée', () => {
  it('un élément modifié ailleurs n’empêche pas l’annulation des autres, la ligne est signalée', async () => {
    const { a, b, p, alpha } = await montage();
    const batch = await importFile(a, alpha.id, csv('un.csv', 'Clé;Titre\nPRJ-1;Premier ticket\nPRJ-2;Second ticket\n'));
    await settle(a, b);
    const prj1 = live(b).find((r) => keyOf(r) === 'PRJ-1')!;
    await b.call('items.update', { id: prj1.id, rev: prj1.rev, title: 'Premier modifié par B' });
    await sync(b);
    await a.call('imports.revert', { id: batch.id, reason: 'Mauvais fichier' });
    await sync(a);
    await sync(b);
    for (const [name, x] of [['point', p], ['B', b]] as const) {
      expect(live(x).map(keyOf), name).toEqual(['PRJ-1']);
      expect(live(x)[0]!.title, name).toBe('Premier modifié par B');
    }
    expect((await journal(a)).map((e) => e.state)).not.toContain('refused');
    const lotB = await b.call('imports.get', { id: batch.id });
    expect(lotB.revertedAt).not.toBeNull();
    expect(lotB.revertReason).toContain('1 ligne non annulée');
  }, 180_000);
});
