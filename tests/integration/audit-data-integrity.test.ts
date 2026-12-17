import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { requiredFiles, requireFilesOnDisk } from '../../src/backend/workspace/integrity';
import { ZipReader, ZipWriter } from '../../src/backend/util/zip';
import { BACKUP_MANIFEST_ENTRY, DB_ENTRY } from '../../src/core/backup/format';
import { openWorkspaceDb, testEnv, type TestEnv } from '../helpers/backend';
import { StationKeyStore } from '../../src/backend/workspace/keys';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { writeDocx } from '../fixtures/documents/docx-builder';

let env: TestEnv;
beforeEach(() => { env = testEnv(); });
afterEach(() => env.cleanup());
const hash = (b: Buffer) => createHash('sha256').update(b).digest('hex');
/** Outil extérieur (D-397) : la garde JSON de la base refuse l'écriture abîmée ; elle est d'abord retirée, comme le ferait cet outil. */
const dropJsonGuard = (db: { exec(sql: string): void }) => db.exec('DROP TRIGGER IF EXISTS items_json_guard_update');
async function workspace() {
  const app = env.makeApp();
  const directory = join(env.workspacesDir, 'audit');
  await app.call('workspace.create', { directory, name: 'Témoin intégrité' });
  const project = await app.call('projects.create', { name: 'Projet témoin', methodKey: 'builtin.simple' });
  const item = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Avant', fields: { description: 'Donnée à préserver', priorite: 'haute' } });
  return { app, directory, project, item };
}
async function document() {
  const ctx = await workspace();
  await ctx.app.call('methods.importDefinition', { definition: noteMethod() });
  const p = await ctx.app.call('projects.create', { name: 'Documents', methodKey: NOTE_METHOD_KEY });
  const source = writeDocx(join(env.root, 'source.docx'));
  const imported = await ctx.app.call('documents.importFile', { projectId: p.id, typeKey: 'note', sourcePath: source, title: 'Document conservé' });
  const version = ctx.app.requireSession().db.get<{ relative_path: string }>('SELECT relative_path FROM document_versions WHERE document_id = ?', imported.item.id)!;
  return { ...ctx, versionPath: version.relative_path, documentProject: p, source };
}

/** Archive cohérente avec SON manifeste, mais incohérente avec les références métier. */
function corruptArchive(source: string, destination: string, fault: string, versionPath: string, itemId: string): void {
  const reader = ZipReader.open(source);
  const entries = new Map(reader.entries.map((e) => [e.name, reader.read(e)]));
  reader.close();
  const manifest = JSON.parse(entries.get(BACKUP_MANIFEST_ENTRY)!.toString());
  if (fault === 'fichier absent') entries.delete(versionPath);
  else if (fault === 'fichier altéré') entries.set(versionPath, Buffer.from('version remplacée'));
  else {
    const dbPath = join(env.root, `injection-${fault}.sqlite`);
    writeFileSync(dbPath, entries.get(DB_ENTRY)!);
    // Base chiffrée (D-315) : clé de l'espace sauvegardé, gardée sur le poste des essais.
    const keyId = (JSON.parse(entries.get('project-os-key.json')!.toString()) as { keyId: string }).keyId;
    const db = new SqliteDb(dbPath, { key: new StationKeyStore(env.settingsDir, null).get(keyId)!.key });
    try {
      if (fault === 'clé étrangère') {
        db.exec('PRAGMA foreign_keys=OFF');
        db.run('UPDATE items SET project_id = ? WHERE id = ?', 'projet-absent', itemId);
      } else {
        dropJsonGuard(db);
        db.run('UPDATE items SET fields = ? WHERE id = ?', '{"description":"encore récupérable"', itemId);
      }
    } finally { db.close(); }
    entries.set(DB_ENTRY, readFileSync(dbPath));
  }
  manifest.entries = manifest.entries.filter((e: { path: string }) => entries.has(e.path)).map((e: { path: string }) => {
    const data = entries.get(e.path)!;
    return { path: e.path, size: data.length, sha256: hash(data) };
  });
  manifest.summary.files = manifest.entries.filter((e: { path: string }) => e.path.startsWith('files/')).length;
  entries.set(BACKUP_MANIFEST_ENTRY, Buffer.from(JSON.stringify(manifest)));
  const writer = new ZipWriter(destination);
  for (const [name, data] of entries) writer.add(name, data);
  writer.finish();
}

describe('ARCH-001 : intégrité référentielle et fichiers conservés', () => {
  it('refuse ouverture et sauvegarde nominales sur un orphelin, sans modifier ses octets métier', async () => {
    const { app, directory, item } = await workspace();
    const db = app.requireSession().db;
    db.exec('PRAGMA foreign_keys=OFF');
    db.run('UPDATE items SET project_id = ? WHERE id = ?', 'projet-absent', item.id);
    db.exec('PRAGMA foreign_keys=ON');
    expect(db.get('PRAGMA quick_check')).toMatchObject({ quick_check: 'ok' });
    const destination = join(env.root, 'refusee.zip');
    await expect(app.call('backup.create', { destination })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID', details: { integrity: 'foreign_keys' } });
    expect(existsSync(destination)).toBe(false);
    await app.call('workspace.close');
    await expect(app.call('workspace.open', { directory })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID', details: { integrity: 'foreign_keys' } });
    const raw = openWorkspaceDb(directory, env.settingsDir, { readOnly: true });
    try { expect(raw.get('SELECT project_id, title FROM items WHERE id = ?', item.id)).toMatchObject({ project_id: 'projet-absent', title: 'Avant' }); }
    finally { raw.close(); }
  });

  it.each(['fichier absent', 'fichier altéré', 'clé étrangère', 'JSON tronqué'])('inspecter/restaurer refuse %s même si les SHA-256 du manifeste correspondent', async (fault) => {
    const { app, versionPath, item } = await document();
    const good = join(env.root, 'bonne.zip');
    await app.call('backup.create', { destination: good });
    const bad = join(env.root, 'incoherente.zip');
    corruptArchive(good, bad, fault, versionPath, item.id);
    const bytes = readFileSync(bad);
    await expect(app.call('backup.inspect', { path: bad })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
    const restored = join(env.root, 'restauree');
    await expect(app.call('backup.restore', { path: bad, directory: restored })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
    expect(existsSync(restored)).toBe(false);
    expect(readFileSync(bad)).toEqual(bytes);
  });

  it('la liste automatique ne déclare pas valide une archive dont seul le manifeste est lisible', async () => {
    const { app, directory, versionPath, item } = await document();
    const good = join(env.root, 'automatique-source.zip');
    await app.call('backup.create', { destination: good });
    const automatic = join(directory, 'files', 'backup', 'auto');
    mkdirSync(automatic, { recursive: true });
    corruptArchive(good, join(automatic, 'avant-migration.posbackup'), 'fichier absent', versionPath, item.id);
    expect(await app.call('backup.listAutomatic')).toMatchObject([{ valid: false, error: expect.stringContaining('fichier conservé') }]);
  });

  it('une version absente bloque la sauvegarde ; la réouverture la signale sans fermer l’espace (D-372) ; la source reste récupérable', async () => {
    const { app, directory, versionPath, source } = await document();
    rmSync(join(directory, versionPath));
    await expect(app.call('backup.create', { destination: join(env.root, 'absente.zip') })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID', details: { integrity: 'missing_file', path: versionPath } });
    await app.call('workspace.close');
    await app.call('workspace.open', { directory });
    expect(await app.call('backup.filesToCheck')).toMatchObject([{ path: versionPath, kind: 'document', problem: 'missing' }]);
    expect(existsSync(source)).toBe(true);
  });

  it('témoin complet : nouvelle copie restaurée, version identique et données relues', async () => {
    const { app, directory, versionPath, item } = await document();
    const sourceBytes = readFileSync(join(directory, versionPath));
    const archive = join(env.root, 'complete.zip');
    await app.call('backup.create', { destination: archive });
    expect(await app.call('backup.inspect', { path: archive })).toMatchObject({ valid: true });
    const restored = join(env.root, 'copie');
    await app.call('backup.restore', { path: archive, directory: restored });
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: restored });
    expect(await app.call('items.get', { id: item.id })).toMatchObject({ title: item.title, fields: item.fields });
    expect(readFileSync(join(restored, versionPath))).toEqual(sourceBytes);
  });

  it('documents rangés hors de l’espace (P4B) : écartés du contrôle, seulement ceux du dossier réglé ou notés par une sauvegarde', () => {
    const db = new SqliteDb(':memory:');
    try {
      db.exec(`CREATE TABLE document_versions(relative_path TEXT, sha256 TEXT, size INTEGER);
        CREATE TABLE document_template_versions(relative_path TEXT, sha256 TEXT, size INTEGER);
        CREATE TABLE import_batches(stored_path TEXT, file_sha256 TEXT, size INTEGER);`);
      db.run('INSERT INTO document_versions VALUES (?, ?, ?)', 'files/documents/d1/versions/v1.docx', '0'.repeat(64), 10);
      db.run('INSERT INTO document_template_versions VALUES (?, ?, ?)', 'files/documents/modeles/m1/v1.docx', '1'.repeat(64), 10);
      db.run('INSERT INTO import_batches VALUES (?, ?, ?)', 'files/imports/lot.zip', '2'.repeat(64), 10);
      expect(() => requireFilesOnDisk(db, env.root)).toThrow(/fichier conservé.*absent/);
      // Dossier réglé : les documents ne sont plus exigés dans l'espace, mais un fichier d'import manquant l'est toujours.
      expect(requiredFiles(db, true).map((f) => f.table)).toEqual(['import_batches']);
      expect(() => requireFilesOnDisk(db, env.root, true)).toThrow(/fichier conservé.*absent/);
      db.run('DELETE FROM import_batches');
      expect(() => requireFilesOnDisk(db, env.root, true)).not.toThrow();
      // Liste notée par une sauvegarde : seuls ces chemins-là sont écartés.
      expect(requiredFiles(db, new Set(['files/documents/d1/versions/v1.docx'])).map((f) => f.path)).toEqual(['files/documents/modeles/m1/v1.docx']);
    } finally { db.close(); }
  });

  it('ne réclame pas un audio déjà purgé ni le contenu d’un partage distant', () => {
    const db = new SqliteDb(':memory:');
    try {
      db.exec(`CREATE TABLE recordings(file_path TEXT, sha256 TEXT, size INTEGER, audio_deleted_at TEXT);
        CREATE TABLE recording_shares(sha256 TEXT, size INTEGER);
        CREATE TABLE meeting_attachments(relative_path TEXT, sha256 TEXT, size INTEGER);`);
      db.run('INSERT INTO recordings VALUES (?, ?, ?, ?)', 'files/recordings/purge.wav', '0'.repeat(64), 42, '2026-10-12');
      db.run('INSERT INTO recording_shares VALUES (?, ?)', '1'.repeat(64), 42);
      db.run('INSERT INTO meeting_attachments VALUES (?, ?, ?)', 'files/meetings/a-distance.pdf', '2'.repeat(64), 42);
      expect(() => requireFilesOnDisk(db, env.root)).not.toThrow();
      db.run('UPDATE recordings SET audio_deleted_at = NULL');
      expect(() => requireFilesOnDisk(db, env.root)).toThrow(/fichier conservé.*absent/);
    } finally { db.close(); }
  });
});

describe('ARCH-002 : un COMMIT ne devient pas un rollback de notification', () => {
  it('garde le résultat, le fichier et l’historique après une exception app.onChange', async () => {
    const { app, directory, documentProject, source } = await document();
    app.onChange(() => { throw new Error('panne de fenêtre simulée'); });
    const saved = await app.call('documents.importFile', { projectId: documentProject.id, typeKey: 'note', sourcePath: source, title: 'Commit durable' });
    const rows = app.requireSession().db.all<{ relative_path: string }>('SELECT relative_path FROM document_versions WHERE document_id = ?', saved.item.id);
    expect(rows).toHaveLength(1);
    expect(existsSync(join(directory, rows[0]!.relative_path))).toBe(true);
    expect((await app.call('history.list', { entityId: saved.item.id })).length).toBeGreaterThan(0);
  });

  it('continue les listeners session sains et ne remet pas la capture transactionnelle en arrière', async () => {
    const { app } = await workspace();
    const s = app.requireSession();
    const notices = vi.fn();
    const captured = vi.fn();
    const original = s.captureHook;
    s.captureHook = { ...original!, onTransaction: captured };
    s.onChange(() => { throw new Error('premier écouteur indisponible'); });
    s.onChange(notices);
    const created = await app.call('projects.create', { name: 'Commit notifié', methodKey: 'builtin.simple' });
    expect(created.name).toBe('Commit notifié');
    expect(captured).toHaveBeenCalledTimes(1);
    expect(notices).toHaveBeenCalledTimes(1);
    expect((await app.call('projects.list')).filter((p) => p.id === created.id)).toHaveLength(1);
    s.captureHook = original;
  });
});

describe('ARCH-004 : conserver les octets corrompus', () => {
  it.each(['{"description":"reste intact"', '[]', 'null', '{"description":{"objet":"invalide"}}', '{"priorite":"option-inconnue"}'])('refuse lecture/renommage destructif pour %s', async (stored) => {
    const { app, item } = await workspace();
    const db = app.requireSession().db;
    dropJsonGuard(db);
    db.run('UPDATE items SET fields = ? WHERE id = ?', stored, item.id);
    const count = db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;
    await expect(app.call('items.get', { id: item.id })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
    await expect(app.call('items.update', { id: item.id, rev: item.rev, title: 'Renommé' })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
    expect(db.get('SELECT fields, title, rev FROM items WHERE id = ?', item.id)).toMatchObject({ fields: stored, title: item.title, rev: item.rev });
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n).toBe(count);
  });

  it('refuse le JSON tronqué dès la réouverture, sans modifier la colonne', async () => {
    const { app, directory, item } = await workspace();
    dropJsonGuard(app.requireSession().db);
    app.requireSession().db.run('UPDATE items SET fields = ? WHERE id = ?', '{"description":"présent"', item.id);
    await app.call('workspace.close');
    await expect(app.call('workspace.open', { directory })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID', details: { integrity: 'json' } });
  });
});
