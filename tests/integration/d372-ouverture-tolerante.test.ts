/**
 * D-372 (audit du 16/12/2026, DATA-N01, chantier B4) — un fichier conservé abîmé ou disparu ne ferme plus l'espace.
 *
 * Critères d'acceptation essayés sur le backend réel : avec une pièce modifiée ou absente, l'espace s'ouvre ; la pièce est
 * nommée (document, version) ; le reste s'ouvre ; « Remplacer depuis une sauvegarde » remet la pièce et le signalement
 * disparaît ; un fichier dont l'empreinte diffère est refusé et rien ne change ; une base réellement abîmée reste refusée, avec
 * la marche à suivre ; pièces de cartes comprises.
 */
import { appendFileSync, chmodSync, closeSync, copyFileSync, existsSync, fstatSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync, writeSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LOST_FILES_META } from '../../src/backend/workspace/integrity';
import { DAMAGED_DATABASE_MESSAGE } from '../../src/backend/workspace/manager';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule } from '../../src/backend/modules/types';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { octetsDeVersion, versionSurDisque } from '../helpers/magasin';

let env: TestEnv;
beforeEach(() => {
  env = testEnv();
});
afterEach(() => env.cleanup());

const PASSWORD = 'mot-de-passe-de-sauvegarde';

async function workspaceWithDocuments() {
  const app = env.makeApp();
  const directory = join(env.workspacesDir, 'tolerante');
  await app.call('workspace.create', { directory, name: 'Témoin D-372', password: 'essai-chiffrement', rememberOnStation: true });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  const project = await app.call('projects.create', { name: 'Projet témoin', methodKey: NOTE_METHOD_KEY });
  const damaged = await app.call('documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: writeDocx(join(env.root, 'abime.docx')), title: 'Compte rendu abîmé' });
  const intact = await app.call('documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: writeDocx(join(env.root, 'intact.docx'), undefined, 'Autre en-tête {{reference}}'), title: 'Compte rendu intact' });
  const db = app.requireSession().db;
  const pathOf = (id: string) => db.get<{ relative_path: string }>('SELECT relative_path FROM document_versions WHERE document_id = ?', id)!.relative_path;
  return { app, directory, project, damaged, intact, damagedPath: pathOf(damaged.item.id), damagedFile: versionSurDisque(app, pathOf(damaged.item.id)), intactPath: pathOf(intact.item.id) };
}

/** Ajoute un octet à un fichier conservé (lecture seule sur le disque), comme dans la preuve p01 de l'audit. */
function appendByte(path: string): void {
  chmodSync(path, 0o644);
  appendFileSync(path, 'x');
}

describe('D-372 : ouverture tolérante', () => {
  it('pièce modifiée d’un octet : l’espace s’ouvre, la pièce est nommée, le reste est lisible, sa lecture reste refusée', async () => {
    const { app, directory, damaged, intact, damagedPath, damagedFile } = await workspaceWithDocuments();
    await app.call('workspace.close');
    appendByte(damagedFile);

    const info = await app.call('workspace.open', { directory });
    expect(info.directory).toBe(directory);
    const list = await app.call('backup.filesToCheck');
    expect(list).toEqual([
      expect.objectContaining({ path: damagedPath, kind: 'document', problem: 'altered', title: 'Compte rendu abîmé', project: 'Projet témoin', version: '1' }),
    ]);
    expect(list[0]!.date).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    // Les autres documents et éléments s'ouvrent.
    expect((await app.call('documents.get', { documentId: intact.item.id })).versions).toHaveLength(1);
    expect(await app.call('items.get', { id: damaged.item.id })).toMatchObject({ title: 'Compte rendu abîmé' });
    // La pièce abîmée elle-même n'est jamais servie comme bonne (contrôle d'empreinte à la lecture, inchangé).
    await expect(app.call('documents.viewVersion', { documentId: damaged.item.id })).rejects.toBeTruthy();
  });

  it('pièce absente : l’espace s’ouvre et la pièce est signalée « absente »', async () => {
    const { app, directory, damagedPath, damagedFile } = await workspaceWithDocuments();
    await app.call('workspace.close');
    rmSync(damagedFile, { force: true });
    await app.call('workspace.open', { directory });
    expect(await app.call('backup.filesToCheck')).toMatchObject([{ path: damagedPath, problem: 'missing', title: 'Compte rendu abîmé' }]);
  });

  it('pièce remplacée par un lien : signalée, jamais suivie', async () => {
    const { app, directory, damagedPath, damagedFile } = await workspaceWithDocuments();
    await app.call('workspace.close');
    const target = damagedFile;
    const elsewhere = join(env.root, 'ailleurs.docx');
    copyFileSync(target, elsewhere);
    chmodSync(target, 0o644);
    rmSync(target);
    symlinkSync(elsewhere, target);
    await app.call('workspace.open', { directory });
    expect(await app.call('backup.filesToCheck')).toMatchObject([{ path: damagedPath, problem: 'missing' }]);
  });

  it('« Remplacer depuis une sauvegarde » remet la pièce, le signalement disparaît et le Journal le trace', async () => {
    const { app, directory, damagedPath, damagedFile } = await workspaceWithDocuments();
    const original = octetsDeVersion(app, damagedPath);
    const archive = join(env.root, 'avant.posbackup');
    await app.call('backup.create', { destination: archive, password: PASSWORD });
    await app.call('workspace.close');
    appendByte(damagedFile);
    await app.call('workspace.open', { directory });

    // Mot de passe faux : refus, rien ne change.
    await expect(app.call('backup.replaceDamagedFile', { path: damagedPath, from: 'backup', source: archive, password: 'pas-le-bon-mot' })).rejects.toBeTruthy();
    expect(await app.call('backup.filesToCheck')).toHaveLength(1);

    const r = await app.call('backup.replaceDamagedFile', { path: damagedPath, from: 'backup', source: archive, password: PASSWORD });
    expect(r.replaced).toMatchObject({ title: 'Compte rendu abîmé' });
    expect(r.remaining).toEqual([]);
    expect(await app.call('backup.filesToCheck')).toEqual([]);
    expect(octetsDeVersion(app, damagedPath)).toEqual(original);
    // Pièce conservée de nouveau en lecture seule.
    expect(statSync(damagedFile).mode & 0o222).toBe(0);
    const journal = app.requireSession().db.all<{ data: string }>("SELECT data FROM events WHERE action = 'file_replaced'");
    expect(journal).toHaveLength(1);
    expect(JSON.parse(journal[0]!.data).summary).toMatch(/endommagée remplacée depuis une sauvegarde : « Compte rendu abîmé »/);
    // Réouverture : plus rien à vérifier, la sauvegarde est de nouveau permise.
    await app.call('workspace.close');
    await app.call('workspace.open', { directory });
    expect(await app.call('backup.filesToCheck')).toEqual([]);
    await app.call('backup.create', { destination: join(env.root, 'apres.posbackup'), password: PASSWORD });
  });

  it('remplacement par un fichier : empreinte différente refusée sans rien toucher, copie exacte acceptée', async () => {
    const { app, directory, damagedPath, damagedFile } = await workspaceWithDocuments();
    const copy = join(env.root, 'copie-exacte.docx');
    writeFileSync(copy, octetsDeVersion(app, damagedPath));
    await app.call('workspace.close');
    rmSync(damagedFile, { force: true });
    await app.call('workspace.open', { directory });

    const wrong = join(env.root, 'autre.docx');
    writeFileSync(wrong, 'un autre contenu');
    await expect(app.call('backup.replaceDamagedFile', { path: damagedPath, from: 'file', source: wrong })).rejects.toMatchObject({ code: 'VALIDATION', details: { mismatch: true } });
    expect(existsSync(damagedFile)).toBe(false);
    expect(await app.call('backup.filesToCheck')).toHaveLength(1);

    // V-09 : espace repris par un autre poste : rien n'est posé dans son dossier ; verrou revenu, le remplacement passe.
    const lock = join(directory, '.project-os.lock');
    const token = join(lock, readdirSync(lock)[0]!);
    const other = join(lock, '01234567-89ab-cdef-0123-456789abcdef.json');
    renameSync(token, other);
    await expect(app.call('backup.replaceDamagedFile', { path: damagedPath, from: 'file', source: copy })).rejects.toMatchObject({ code: 'WORKSPACE_LOCKED', details: { lockLost: true } });
    expect(existsSync(damagedFile)).toBe(false);
    renameSync(other, token);

    await app.call('backup.replaceDamagedFile', { path: damagedPath, from: 'file', source: copy });
    expect(await app.call('backup.filesToCheck')).toEqual([]);
    expect(octetsDeVersion(app, damagedPath)).toEqual(readFileSync(copy));
  });

  it('seules les pièces de la liste peuvent être écrites', async () => {
    // Deux documents de contenus différents : la copie de l'un n'a jamais l'empreinte de l'autre.
    const { app, damagedPath, intactPath } = await workspaceWithDocuments();
    const copy = join(env.root, 'copie.docx');
    writeFileSync(copy, octetsDeVersion(app, intactPath));
    await expect(app.call('backup.replaceDamagedFile', { path: intactPath, from: 'file', source: copy })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(app.call('backup.replaceDamagedFile', { path: damagedPath, from: 'file', source: copy })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('une sauvegarde qui n’a pas la pièce est refusée', async () => {
    const { app, directory, damagedPath, damagedFile } = await workspaceWithDocuments();
    await app.call('workspace.close');
    rmSync(damagedFile, { force: true });
    // Sa copie de travail aussi : identique, elle serait dans la sauvegarde et rendrait la pièce.
    rmSync(join(directory, damagedPath, '..', '..'), { recursive: true, force: true });
    await app.call('workspace.open', { directory });
    // Sauvegarde faite pendant que la pièce manque : incomplète et dite telle (D-1032), elle ne la rend pas.
    const without = await app.call('backup.create', { destination: join(env.root, 'sans.posbackup'), password: PASSWORD });
    expect(without.leftOut).toHaveLength(1);
    await expect(app.call('backup.replaceDamagedFile', { path: damagedPath, from: 'backup', source: without.path, password: PASSWORD })).rejects.toMatchObject({ code: 'VALIDATION' });
    // Sauvegarde d'un autre espace : la pièce n'y est pas.
    const other = env.makeApp({ settingsDir: env.settingsDir });
    const otherDir = join(env.workspacesDir, 'autre');
    await app.call('workspace.close');
    await other.call('workspace.create', { directory: otherDir, name: 'Autre', password: 'essai-chiffrement', rememberOnStation: true });
    const otherArchive = join(env.root, 'autre.posbackup');
    await other.call('backup.create', { destination: otherArchive, password: PASSWORD });
    await other.call('workspace.close');
    await app.call('workspace.open', { directory });
    await expect(app.call('backup.replaceDamagedFile', { path: damagedPath, from: 'backup', source: otherArchive, password: PASSWORD })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('backup.filesToCheck')).toHaveLength(1);
  });

  it('pièce jointe d’une carte absente : même règle (signalée, espace ouvert)', async () => {
    const { app, directory } = await workspaceWithDocuments();
    const simple = await app.call('projects.create', { name: 'Simple', methodKey: 'builtin.simple' });
    const card = await app.call('items.create', { projectId: simple.id, typeKey: 'action', title: 'Carte avec pièce' });
    const source = join(env.root, 'piece.txt');
    writeFileSync(source, 'Contenu de la pièce');
    await app.call('cardfile.add', { itemId: card.id, sourcePath: source });
    const row = app.requireSession().db.get<{ id: string; file_name: string }>('SELECT id, file_name FROM card_files WHERE item_id = ?', card.id)!;
    const rel = `files/cards/${card.id}/${row.id}-${row.file_name}`;
    await app.call('workspace.close');
    rmSync(join(directory, rel), { force: true });
    await app.call('workspace.open', { directory });
    expect(await app.call('backup.filesToCheck')).toMatchObject([{ path: rel, kind: 'card', problem: 'missing', title: 'piece.txt' }]);
    await app.call('backup.replaceDamagedFile', { path: rel, from: 'file', source });
    expect(await app.call('backup.filesToCheck')).toEqual([]);
  });

  it('base réellement abîmée : refus maintenu, avec la marche à suivre', async () => {
    const { app, directory } = await workspaceWithDocuments();
    await app.call('workspace.close');
    const db = join(directory, 'workspace.sqlite');
    const fd = openSync(db, 'r+');
    try {
      const size = fstatSync(fd).size;
      writeSync(fd, Buffer.alloc(4096, 0x5a), 0, 4096, Math.max(4096, Math.floor(size / 2 / 4096) * 4096));
    } finally {
      closeSync(fd);
    }
    await expect(app.call('workspace.open', { directory })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID', message: DAMAGED_DATABASE_MESSAGE });
    expect(DAMAGED_DATABASE_MESSAGE).toMatch(/copie complète/);
    expect(DAMAGED_DATABASE_MESSAGE).toMatch(/Restaurer une sauvegarde/);
  });

  it('relecture : mise à jour de l’espace en attente avec une pièce abîmée : refus net, pièce nommée, rien modifié', async () => {
    const { app, directory, damagedFile } = await workspaceWithDocuments();
    await app.call('workspace.close');
    appendByte(damagedFile);
    const demo: BackendModule = { id: 'demo', migrations: [{ id: 'demo.0001_table', description: 'table de démonstration', up: (db) => db.exec('CREATE TABLE demo_x (id TEXT)') }] };
    const updated = env.makeApp({ modules: [...BACKEND_MODULES, demo] });
    await expect(updated.call('workspace.open', { directory })).rejects.toMatchObject({
      code: 'WORKSPACE_INVALID',
      message: expect.stringMatching(/doit mettre à jour l’Espace de travail.*« N-1 Compte rendu abîmé\.docx ».*n’a pas été modifié/),
      details: { integrity: 'damaged_before_update', count: 1 },
    });
    // Aucune sauvegarde de sécurité commencée, aucune migration appliquée : l'ancienne version rouvre et répare.
    await app.call('workspace.open', { directory });
    expect(app.requireSession().db.get("SELECT 1 AS x FROM _migrations WHERE id = 'demo.0001_table'")).toBeUndefined();
    expect(await app.call('backup.filesToCheck')).toHaveLength(1);
  });

  it('mise à jour sans les fichiers nommés (D-619) : copie de sécurité restaurable, fichier abîmé laissé à sa place, rien déclaré perdu', async () => {
    const { app, directory, damagedPath, damagedFile } = await workspaceWithDocuments();
    await app.call('workspace.close');
    const good = readFileSync(damagedFile);
    appendByte(damagedFile);
    const demo: BackendModule = { id: 'demo', migrations: [{ id: 'demo.0001_table', description: 'table de démonstration', up: (db) => db.exec('CREATE TABLE demo_x (id TEXT)') }] };
    const updated = env.makeApp({ modules: [...BACKEND_MODULES, demo] });
    const steps: string[] = [];
    updated.onWorkspaceOpening((o) => void (o && steps.push(o.phase)));
    const refusal = async (list?: string) => {
      const e = (await updated.call('workspace.open', { directory, ...(list ? { updateWithoutFiles: list } : {}) }).catch((x: unknown) => x)) as { details: { list: string } };
      expect(e).toMatchObject({ details: { integrity: 'damaged_before_update', canLeave: true, count: 1 } });
      return e.details.list;
    };
    const altered = await refusal();
    // L'accord vaut pour cette liste, pas pour un même nombre d'autres défauts : le fichier disparaît entre-temps, puis revient abîmé.
    const bad = readFileSync(damagedFile);
    rmSync(damagedFile);
    const missing = await refusal(altered);
    expect(missing).not.toBe(altered);
    writeFileSync(damagedFile, bad);
    await updated.call('workspace.open', { directory, updateWithoutFiles: altered });
    expect(steps[0]).toBe('Contrôle des fichiers de l’Espace de travail');
    expect(await updated.call('backup.filesToCheck')).toMatchObject([{ path: damagedPath, problem: 'altered' }]);
    expect(updated.requireSession().db.get('SELECT 1 AS x FROM workspace_meta WHERE key = ?', LOST_FILES_META)).toBeUndefined();
    const [copy] = (await updated.call('backup.listAutomatic')) as { path: string }[];
    const back = join(env.root, 'retour');
    await updated.call('backup.restore', { path: copy!.path, directory: back });
    await updated.call('workspace.open', { directory: back });
    const { db } = updated.requireSession();
    expect(JSON.parse(db.get<{ value: string }>('SELECT value FROM workspace_meta WHERE key = ?', LOST_FILES_META)!.value)).toMatchObject([{ path: damagedPath }]);
    // Le bon fichier remis : il revient seul à l'ouverture suivante.
    await updated.call('workspace.close');
    const place = join(back, relative(directory, damagedFile));
    mkdirSync(dirname(place), { recursive: true });
    writeFileSync(place, good);
    await updated.call('workspace.open', { directory: back });
    expect(updated.requireSession().db.get('SELECT 1 AS x FROM workspace_meta WHERE key = ?', LOST_FILES_META)).toBeUndefined();
    expect(await updated.call('backup.filesToCheck')).toEqual([]);
  });

  it('relecture : fichier trop long refusé avant copie ; aucun fichier provisoire laissé', async () => {
    const { app, directory, damagedPath, damagedFile } = await workspaceWithDocuments();
    await app.call('workspace.close');
    appendByte(damagedFile);
    await app.call('workspace.open', { directory });
    const big = join(env.root, 'gros.bin');
    writeFileSync(big, Buffer.alloc(5 * 1024 * 1024, 1));
    await expect(app.call('backup.replaceDamagedFile', { path: damagedPath, from: 'file', source: big })).rejects.toMatchObject({ code: 'VALIDATION', details: { mismatch: true } });
    expect(readdirSync(join(directory, 'files'), { recursive: true }).filter((n) => /remplacement|\.tmp/.test(String(n)))).toEqual([]);
  });

  it('relecture : pièce de carte reposée modifiable (retrait possible sous Windows), version de document en lecture seule', async () => {
    const { app, directory } = await workspaceWithDocuments();
    const simple = await app.call('projects.create', { name: 'Simple', methodKey: 'builtin.simple' });
    const card = await app.call('items.create', { projectId: simple.id, typeKey: 'action', title: 'Carte' });
    const source = join(env.root, 'piece2.txt');
    writeFileSync(source, 'Autre pièce');
    await app.call('cardfile.add', { itemId: card.id, sourcePath: source });
    const row = app.requireSession().db.get<{ relative_path: string }>('SELECT relative_path FROM card_files WHERE item_id = ?', card.id)!;
    await app.call('workspace.close');
    rmSync(join(directory, row.relative_path), { force: true });
    await app.call('workspace.open', { directory });
    await app.call('backup.replaceDamagedFile', { path: row.relative_path, from: 'file', source });
    expect(statSync(join(directory, row.relative_path)).mode & 0o200).toBe(0o200);
  });
});
