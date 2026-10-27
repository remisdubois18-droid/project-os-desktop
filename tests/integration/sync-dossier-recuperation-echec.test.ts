/**
 * Tranche T1c de la fiche `sync-documents` — dossier de récupération (D-SD-9 A), essai (2) : l'écriture du dossier est
 * impossible pendant un réalignement → le réalignement s'arrête, la copie d'origine reste entière (jamais de perte) ; une
 * fois l'obstacle levé, le réalignement suivant verse le dossier.
 *
 * Obstacle : sous les fichiers d'un document importé sur le projet perdu, à copier au dossier
 * (`files/recovery/<entrée>/documents/<objet>/…`), un fichier dont le chemin est juste sous la longueur maximale d'un
 * chemin du système : sa copie au dossier, plus profonde, échoue (`ENAMETOOLONG`) — comme un disque plein ou un droit
 * refusé (l'essai tourne aussi sous un compte administrateur, où un droit retiré ne bloque pas). Seule la copie du
 * dossier l'écrit ailleurs : les fichiers d'un projet perdu ne sont pas reportés. Linux seulement (`PATH_MAX` = 4096).
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { withRecommendedDocuments } from '../../src/core/documents/recommended';
import { simpleMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const RW = [
  { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
  { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
] as const;

let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
  env?.cleanup();
});

function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
}

describe('T1c (2) — écriture du dossier de récupération impossible', () => {
  it.skipIf(process.platform !== 'linux')('réalignement arrêté, copie d’origine entière (objet, pièce, journal) ; obstacle levé : le dossier est versé au réalignement suivant', async () => {
    env = testEnv();
    const root = env.root;
    const a = app('Camille');
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    await a.call('methods.importDefinition', { definition: { ...withRecommendedDocuments(simpleMethod), key: 'exemple.echec', version: '1.0.0', name: 'Méthode — essai (2)' } });
    const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.echec' })).id;
    const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'exemple.echec' })).id;
    const meetingBeta = (await a.call('meetings.schedule', { projectId: beta, title: 'Comité Beta', date: '2026-10-02' })).meeting.id;
    const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const bob = await a.call('access.createAccount', { name: 'Bob' });
    const rw = await a.call('access.createRole', { name: 'Écriture', permissions: [...RW] });
    await a.call('access.assign', { accountId: bob.id, roleId: rw.id, scope: { kind: 'project', projectId: alpha } });
    const assignBeta = await a.call('access.assign', { accountId: bob.id, roleId: rw.id, scope: { kind: 'project', projectId: beta } });
    const archive = join(root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = app('Point');
    const pointDir = join(root, 'point');
    await openPointWorkspace(p, pointDir, archive);
    authority = new PointAuthority(p, pointDir);
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    await a.call('sync.register');
    const b = app('Bob');
    const wsB = join(root, 'espaces', 'B');
    await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: bob.id, bootstrapToken: BOOT })).token, directory: wsB });
    await b.call('access.selectAccount', { accountId: bob.id });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });

    // Travail de B sur Beta : une pièce (contenu du magasin) et un objet créé.
    const src = join(root, 'piece.txt');
    writeFileSync(src, 'PIECE DE B');
    const piece = await b.call('meetings.addAttachment', { meetingId: meetingBeta, sourcePath: src });
    const created = await b.call('items.create', { projectId: beta, typeKey: 'action', title: 'Créé sur B' });
    const docSrc = join(root, 'doc.txt');
    writeFileSync(docSrc, 'DOCUMENT DE B');
    const doc = await b.call('documents.importFile', { projectId: beta, typeKey: 'document', sourcePath: docSrc, title: 'Document de B' });
    const docDir = join(wsB, 'files', 'documents', doc.item.id);
    expect(readdirSync(docDir).length).toBeGreaterThan(0);
    const db = () => b.requireSession().db;
    const journal = () => db().all<{ id: string; state: string; reason: string | null }>(`SELECT id, state, reason FROM sync_ops WHERE method NOT LIKE 'sync.%' ORDER BY local_seq`);
    const journalBefore = journal();
    // Obstacle : un fichier du document au chemin de 4 080 caractères (copié au dossier de récupération seulement).
    const deep = join(docDir, 'profond');
    let base = deep;
    while (4_080 - base.length - 1 > 250) base = join(base, 'd'.repeat(200));
    mkdirSync(base, { recursive: true });
    const tube = join(base, 'f'.repeat(4_080 - base.length - 1));
    expect(tube.length).toBe(4_080);
    writeFileSync(tube, 'X');

    await a.call('access.unassign', { id: assignBeta.id });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
    const failed = await b.call('sync.syncNow');
    expect(failed.realigned).toBe(false);
    expect(failed.message).toMatch(/réalignement refusé/);
    // Copie d'origine entière : projet perdu encore là, objet créé, pièce au magasin, journal inchangé, aucun dossier.
    expect(b.requireSession().info.directory).toBe(wsB);
    expect(db().get('SELECT 1 AS x FROM projects WHERE id = ?', beta)).toBeTruthy();
    expect(db().get<{ title: string }>('SELECT title FROM items WHERE id = ?', created.id)!.title).toBe('Créé sur B');
    expect(readFileSync(join(wsB, 'files', '.contents', piece.sha256), 'utf8')).toBe('PIECE DE B');
    expect(journal().map((r) => r.id)).toEqual(journalBefore.map((r) => r.id));
    expect(db().get<{ n: number }>('SELECT COUNT(*) AS n FROM sync_recovery_items')!.n).toBe(0);
    expect(existsSync(join(wsB, 'files', 'recovery'))).toBe(false);
    expect(db().get<{ title: string }>('SELECT title FROM items WHERE id = ?', doc.item.id)!.title).toBe('Document de B');
    expect(readFileSync(tube, 'utf8')).toBe('X');

    // Obstacle levé : le réalignement suivant verse le dossier (pièce, écritures, fichiers du document), rien n'a été perdu.
    rmSync(deep, { recursive: true });
    const ok = await b.call('sync.syncNow');
    expect(ok).toMatchObject({ ok: true, realigned: true });
    const rows = db().all<{ kind: string; origin_operation_id: string; file_path: string | null }>('SELECT kind, origin_operation_id, file_path FROM sync_recovery_items');
    // Deux contenus d'écritures non acceptées : la pièce, et (DOC-1a : le document est désormais une écriture réplicable
    // qui porte son fichier par empreinte) la version du document.
    const contentTexts = rows.filter((r) => r.kind === 'contents').map((r) => readFileSync(join(wsB, ...r.file_path!.split('/')), 'utf8'));
    expect(contentTexts.sort()).toEqual(['DOCUMENT DE B', 'PIECE DE B']);
    expect(rows.filter((r) => r.kind === 'operation').map((r) => r.origin_operation_id).sort()).toEqual(journalBefore.map((r) => r.id).sort());
    expect(existsSync(join(wsB, 'files', '.contents', piece.sha256))).toBe(false);
    const docEntry = db().get<{ file_path: string }>(`SELECT file_path FROM sync_recovery_items WHERE kind = 'operation' AND entity_id = ?`, doc.item.id)!;
    const kept: string[] = [];
    const walk = (d: string) => {
      for (const n of readdirSync(d, { withFileTypes: true })) n.isDirectory() ? walk(join(d, n.name)) : kept.push(readFileSync(join(d, n.name), 'utf8'));
    };
    walk(join(wsB, ...docEntry.file_path.split('/')));
    expect(kept).toContain('DOCUMENT DE B');
  });
});
