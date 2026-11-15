/**
 * DOC-1d-POINT — le point rouvre son espace et sert l'état réduit avec des versions répliquées (UC-42, UC-27, UC-25).
 * Correctif du bloquant de DOC-1a (`docs/chantiers/DOC-1A-DOCUMENTS.md`, demande 1) : `workspace/integrity.ts` exigeait sur
 * le disque tout fichier d'une ligne `document_versions`, or le point ne reçoit les contenus que dans son magasin propre.
 * Montage réel (point + serveur HTTP en boucle locale + postes A et B), comme `documents-replication-deux-postes.test.ts`.
 * Statut maximal de la preuve : « intégré (Linux), postes simulés ».
 */
import { chmodSync, mkdirSync, readFileSync, statSync, truncateSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { objectFileDirsOf } from '../../src/backend/modules/sync/scopes';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { Binding } from '../../src/core/contracts/api/documents';
import { noteBody, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const BIG = 128 * 1024 * 1024 + 1;
let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
const apps: BackendApp[] = [];

afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
  for (const a of apps.splice(0)) a.dispose();
  env?.cleanup();
});

function app(name: string): BackendApp {
  const a = env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore(), modules: BACKEND_MODULES });
  apps.push(a);
  return a;
}

const sync = async (...xs: BackendApp[]) => {
  for (const x of xs) expect(await x.call('sync.syncNow')).toMatchObject({ ok: true });
};
const settle = async (a: BackendApp, b: BackendApp) => {
  await sync(a, b);
  await sync(a, b);
  await sync(a, b);
};
const rows = <T>(x: BackendApp, sql: string, ...args: unknown[]) => x.requireSession().db.all<T>(sql, ...args);
const dirOf = (x: BackendApp) => x.requireSession().info.directory;
const READ_ALL: AccessPermission[] = [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }];

interface VRow { id: string; document_id: string; version: number; relative_path: string; sha256: string; size: number }
const versionsOf = (x: BackendApp, documentId: string) => rows<VRow>(x, 'SELECT id, document_id, version, relative_path, sha256, size FROM document_versions WHERE document_id = ? ORDER BY version', documentId);

/** Point + A (Camille, inscrit) + B (Camille-2, joint) ; projets Alpha (lu par Lou) et Beta (non lu par Lou). */
async function montage() {
  env = testEnv();
  const dirA = join(env.root, 'espaces', 'A');
  const dirB = join(env.root, 'espaces', 'B');
  const a = app('Camille');
  await a.call('workspace.create', { directory: dirA, name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: noteMethod() });
  const alpha = (await a.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: NOTE_METHOD_KEY })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', code: 'BET', methodKey: NOTE_METHOD_KEY })).id;
  const t = await a.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await a.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await a.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const lecture = await a.call('access.createRole', { name: 'Lecture', permissions: READ_ALL });
  await a.call('access.assign', { accountId: lou.id, roleId: lecture.id, scope: { kind: 'project', projectId: alpha } });
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(env.root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  const tokA = await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT });
  await a.call('sync.setToken', { token: tokA.token });
  await a.call('sync.register');
  const b = app('Camille-2');
  await b.call('sync.join', { url, profile: 'poste', token: tokA.token, directory: dirB });
  await b.call('access.selectAccount', { accountId: camille.id });
  const joinAs = async (name: string, accountId: string, directory: string) => {
    const c = app(name);
    await c.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId, bootstrapToken: BOOT })).token, directory });
    await c.call('access.selectAccount', { accountId });
    return c;
  };
  return { a, b, p, pointDir, alpha, beta, templateId: t.id, dirA, dirB, camilleId: camille.id, louId: lou.id, joinAs };
}

const generated = async (a: BackendApp, projectId: string, templateId: string, title = 'Rapport A') => (await a.call('documents.generate', { projectId, templateId, title })).document.item.id;
const bigDocx = (name: string) => {
  const file = join(env.root, name);
  writeDocx(file);
  truncateSync(file, BIG);
  expect(statSync(file).size).toBe(BIG);
  return file;
};
const reopen = async (x: BackendApp) => {
  const directory = dirOf(x);
  await x.call('workspace.close');
  await x.call('workspace.open', { directory });
};
const MISSING = /référencé par la base est absent/;

describe('DOC-1d — le point rouvre son espace avec des versions répliquées (A : absence tolérée au point seulement)', () => {
  it('le point se rouvre ; son fichier de version n’est pas dans son espace (contenu au magasin du point)', async () => {
    const { a, b, p, alpha, templateId } = await montage();
    const documentId = await generated(a, alpha, templateId);
    await settle(a, b);
    const v = versionsOf(p, documentId);
    expect(v).toHaveLength(1);
    await reopen(p);
    expect(versionsOf(p, documentId)).toEqual(v);
  });

  it('le point sauvegarde son espace (backup.create) : l’archive est faite sans le fichier des versions', async () => {
    const { a, b, p, alpha, templateId } = await montage();
    await generated(a, alpha, templateId);
    await settle(a, b);
    const destination = join(env.root, 'sauvegarde-point.zip');
    await p.call('backup.create', { destination });
    expect(statSync(destination).size).toBeGreaterThan(0);
  });

  it('l’empreinte d’un fichier PRÉSENT reste vérifiée au point : un fichier altéré empêche l’ouverture', async () => {
    const { a, b, p, alpha, templateId } = await montage();
    const documentId = await generated(a, alpha, templateId);
    await settle(a, b);
    const v = versionsOf(p, documentId)[0]!;
    const directory = dirOf(p);
    await p.call('workspace.close');
    const target = join(directory, ...v.relative_path.split('/'));
    mkdirSync(join(target, '..'), { recursive: true });
    writeFileSync(target, Buffer.from('AUTRE CONTENU'));
    await expect(p.call('workspace.open', { directory })).rejects.toThrowError(/ne correspond plus à son empreinte/);
  });

  it('un poste d’équipe qui n’est pas le point : un fichier réellement manquant reste signalé à l’ouverture', async () => {
    const { a, b, alpha, templateId, dirB } = await montage();
    const documentId = await generated(a, alpha, templateId);
    await settle(a, b);
    const v = versionsOf(b, documentId)[0]!;
    await b.call('workspace.close');
    const { rmSync } = await import('node:fs');
    rmSync(join(dirB, ...v.relative_path.split('/')));
    await expect(b.call('workspace.open', { directory: dirB })).rejects.toThrowError(MISSING);
  });

  it('espace individuel : un fichier manquant reste signalé, même avec un marqueur de point forgé, même au-delà de 128 Mio', async () => {
    env = testEnv();
    const dir = join(env.root, 'espaces', 'solo');
    const a = app('Solo');
    await a.call('workspace.create', { directory: dir, name: 'Solo' });
    await a.call('methods.importDefinition', { definition: noteMethod() });
    const projectId = (await a.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: NOTE_METHOD_KEY })).id;
    const small = (await a.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: writeDocx(join(env.root, 'Petit.docx')), title: 'Petit' })).item.id;
    const big = (await a.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: bigDocx('Gros.docx'), title: 'Gros' })).item.id;
    const s = a.requireSession();
    s.db.run(`INSERT INTO sync_state (key, value) VALUES ('point_space', '1') ON CONFLICT (key) DO UPDATE SET value = excluded.value`);
    const { rmSync } = await import('node:fs');
    const smallPath = versionsOf(a, small)[0]!.relative_path;
    const bigPath = versionsOf(a, big)[0]!.relative_path;
    await a.call('workspace.close');
    rmSync(join(dir, ...smallPath.split('/')));
    await expect(a.call('workspace.open', { directory: dir })).rejects.toThrowError(MISSING);
    writeFileSync(join(dir, ...smallPath.split('/')), 'x');
    rmSync(join(dir, ...smallPath.split('/')));
    rmSync(join(dir, ...bigPath.split('/')));
    await expect(a.call('workspace.open', { directory: dir })).rejects.toThrowError(MISSING);
  }, 120_000);
});

describe('DOC-1d — version au-delà de 128 Mio (withoutContent, D-SD-5) : absence voulue, l’espace se rouvre', () => {
  it('le poste récepteur, le point et l’émetteur se rouvrent ; l’émetteur qui perdrait son fichier reste signalé', async () => {
    const { a, b, p, alpha, dirA } = await montage();
    const documentId = (await a.call('documents.importFile', { projectId: alpha, typeKey: 'note', sourcePath: bigDocx('Gros.docx'), title: 'Très gros' })).item.id;
    await settle(a, b);
    const vb = versionsOf(b, documentId);
    expect(vb).toHaveLength(1);
    expect(vb[0]!.size).toBe(BIG);
    expect(() => statSync(join(dirOf(b), ...vb[0]!.relative_path.split('/')))).toThrow();
    await reopen(b);
    await reopen(p);
    expect(versionsOf(b, documentId)).toEqual(vb);
    expect(versionsOf(p, documentId)).toEqual(vb);
    // Le poste qui a créé le fichier l'a : s'il le perd, rien n'est tu pour autant sur un fichier PRÉSENT altéré.
    const target = join(dirA, ...versionsOf(a, documentId)[0]!.relative_path.split('/'));
    await a.call('workspace.close');
    // Fichier de version publié en lecture seule (contrat) : protection levée le temps de l'altération, puis remise, seuls
    // les octets changent. Sous Windows, 0o444 est l'attribut READONLY, qui s'impose aussi à l'administrateur (root l'ignore
    // sous Linux).
    expect(statSync(target).mode & 0o222).toBe(0);
    chmodSync(target, 0o644);
    truncateSync(target, 10);
    chmodSync(target, 0o444);
    await expect(a.call('workspace.open', { directory: dirA })).rejects.toThrowError(/ne correspond plus à son empreinte/);
  }, 180_000);

  it('un nouveau poste rejoint un espace qui contient une version sans contenu : la ligne arrive, pas de fichier', async () => {
    const { a, b, alpha, joinAs, louId } = await montage();
    const documentId = (await a.call('documents.importFile', { projectId: alpha, typeKey: 'note', sourcePath: bigDocx('Gros.docx'), title: 'Très gros' })).item.id;
    await settle(a, b);
    const c = await joinAs('Lou', louId, join(env.root, 'espaces', 'C'));
    expect(versionsOf(c, documentId)).toHaveLength(1);
    await reopen(c);
    expect(versionsOf(c, documentId)).toHaveLength(1);
  }, 180_000);
});

describe('DOC-1d — jonction d’un nouveau poste après un document répliqué : état réduit servi, fichiers rendus par le magasin du point', () => {
  it('Lou (lit Alpha, pas Beta) rejoint : le fichier de la version d’Alpha est posé à l’identique ; rien de Beta', async () => {
    const { a, b, p, alpha, beta, templateId, joinAs, louId } = await montage();
    const docAlpha = await generated(a, alpha, templateId, 'Rapport Alpha');
    const docBeta = await generated(a, beta, templateId, 'Secret Beta');
    await a.call('documents.importVersion', { documentId: docAlpha, sourcePath: writeDocx(join(env.root, 'V2.docx'), noteBody(), 'Version 2'), note: 'v2' });
    await settle(a, b);
    const dirC = join(env.root, 'espaces', 'C');
    const c = await joinAs('Lou', louId, dirC);
    const va = versionsOf(a, docAlpha);
    const vc = versionsOf(c, docAlpha);
    expect(vc).toEqual(va);
    expect(vc).toHaveLength(2);
    for (const v of vc) expect(readFileSync(join(dirC, ...v.relative_path.split('/')))).toEqual(readFileSync(join(dirOf(a), ...v.relative_path.split('/'))));
    expect(rows(c, 'SELECT id FROM items WHERE id = ?', docBeta)).toHaveLength(0);
    expect(rows(c, 'SELECT id FROM document_versions WHERE document_id = ?', docBeta)).toHaveLength(0);
    expect(() => statSync(join(dirC, 'files', 'documents', docBeta))).toThrow();
    // Le poste rejoint se rouvre ; le point, lui, n'a pas reçu de fichier dans son espace (rien n'y est laissé par la jonction).
    await reopen(c);
    expect(versionsOf(c, docAlpha)).toEqual(va);
    expect(() => statSync(join(dirOf(p), 'files', 'documents', docAlpha))).toThrow();
    // La marque du point n'est jamais servie : le poste rejoint ne tolère aucune absence (retirée avec les données propres au poste).
    expect(rows(c, `SELECT key FROM sync_state WHERE key = 'point_space'`)).toEqual([]);
    const details = (x: BackendApp) => rows(x, 'SELECT * FROM document_details WHERE document_id = ?', docAlpha);
    expect(details(c)).toEqual(details(a));
  }, 180_000);

  it('Camille (lit tout) rejoint sur un troisième poste : les deux documents, fichiers à l’octet près', async () => {
    const { a, b, alpha, beta, templateId, joinAs, camilleId } = await montage();
    const d1 = await generated(a, alpha, templateId, 'Rapport Alpha');
    const d2 = await generated(a, beta, templateId, 'Rapport Beta');
    await settle(a, b);
    const dirC = join(env.root, 'espaces', 'C');
    const c = await joinAs('Camille-3', camilleId, dirC);
    for (const id of [d1, d2]) {
      const vc = versionsOf(c, id);
      expect(vc).toEqual(versionsOf(a, id));
      expect(readFileSync(join(dirC, ...vc[0]!.relative_path.split('/')))).toEqual(readFileSync(join(dirOf(a), ...vc[0]!.relative_path.split('/'))));
    }
  }, 180_000);
});

describe('DOC-1d — restes de DOC-1a', () => {
  it('objectFileDirsOf recopie servedSubdir (le contournement withServedSubdirs n’est plus nécessaire)', () => {
    const dirs = objectFileDirsOf(BACKEND_MODULES);
    expect(dirs.find((d) => d.dir === 'documents')).toMatchObject({ table: 'document_details', servedSubdir: 'versions' });
    expect(dirs.filter((d) => d.servedSubdir === undefined && 'servedSubdir' in d)).toEqual([]);
  });

  it('un fichier du Dossier partagé d’un autre contenu que la version reçue : jamais écrasé, et le message du cycle le dit', async () => {
    const { a, b, alpha, templateId } = await montage();
    const shared = join(env.root, 'partage-B');
    mkdirSync(shared, { recursive: true });
    expect(await b.call('documents.setFolder', { folderPath: shared })).toMatchObject({ status: 'reachable' });
    const documentId = await generated(a, alpha, templateId, 'Altéré');
    const v = versionsOf(a, documentId)[0]!;
    const other = join(shared, ...v.relative_path.slice('files/documents/'.length).split('/'));
    mkdirSync(join(other, '..'), { recursive: true });
    writeFileSync(other, Buffer.from('AUTRE CONTENU'));
    await sync(a);
    await sync(a);
    const messages: string[] = [];
    for (let i = 0; i < 3; i += 1) messages.push(((await b.call('sync.syncNow')) as { message: string }).message);
    expect(readFileSync(other)).toEqual(Buffer.from('AUTRE CONTENU'));
    expect(messages.join(' | ')).toMatch(/dossier partagé.*(autre contenu|ne correspond)/i);
  });
});

describe('DOC-1d — action d’historique documents.version_displaced (nom seulement)', () => {
  it('un compte qui lit le projet voit l’événement tel quel, dans l’historique comme dans le Journal, même si ses données nomment un projet non lu', async () => {
    env = testEnv();
    const a = app('Marc');
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'ws'), name: 'Équipe' });
    await a.call('methods.importDefinition', { definition: noteMethod() });
    const travaux = (await a.call('projects.create', { name: 'Travaux', methodKey: NOTE_METHOD_KEY })).id;
    await a.call('projects.create', { name: 'Projet caché', methodKey: NOTE_METHOD_KEY });
    const item = await a.call('items.create', { projectId: travaux, typeKey: 'note', title: 'Une note' });
    const s = a.requireSession();
    for (const [id, action] of [['evt-deplacee', 'documents.version_displaced'], ['evt-connue', 'documents.version_imported']] as const) {
      s.db.run(
        `INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, changes, data) VALUES (?, '2026-10-27T08:00:00Z', NULL, 'Marc', ?, 'document', ?, ?, '[]', ?)`,
        id,
        travaux,
        item.id,
        action,
        JSON.stringify({ summary: 'Voir le projet « Projet caché »' }),
      );
    }
    const marc = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
    await a.call('access.selectAccount', { accountId: marc.id });
    const lea = await a.call('access.createAccount', { name: 'Léa' });
    const role = await a.call('access.createRole', { name: 'Lecteur', permissions: READ_ALL });
    await a.call('access.assign', { accountId: lea.id, roleId: role.id, scope: { kind: 'project', projectId: travaux } });
    await a.call('access.selectAccount', { accountId: lea.id });
    const history = await a.call('history.list', { projectId: travaux, limit: 100 });
    const known = history.find((e) => e.action === 'documents.version_imported');
    const displaced = history.find((e) => e.action === 'documents.version_displaced');
    expect(known?.data).toMatchObject({ summary: 'Voir le projet « Projet caché »' });
    expect(displaced?.data).toMatchObject({ summary: 'Voir le projet « Projet caché »' });
    const journal = await a.call('backup.auditQuery', { projectId: travaux, limit: 100 });
    const rowsOf = (action: string) => (journal as unknown as { events: { action: string; data: unknown }[] }).events.find((e) => e.action === action);
    expect(JSON.stringify(rowsOf('documents.version_imported')?.data)).toContain('Projet caché');
    expect(JSON.stringify(rowsOf('documents.version_displaced')?.data)).toContain('Projet caché');
  });
});
