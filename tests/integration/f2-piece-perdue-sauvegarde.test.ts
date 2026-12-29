/**
 * F2 (audit du 17/12/2026, DATA-R01) — une pièce perdue dont il n'existe aucune copie ne bloque plus toute sauvegarde.
 *
 * Critères d'acceptation essayés sur le backend réel (preuve p5 de l'audit reprise) : avec une pièce absente et aucune
 * sauvegarde, celle qui se fait est incomplète et nomme la pièce (D-1032) ; « Je n'ai aucune copie » la déclare perdue (Journal) ;
 * la sauvegarde de tout le reste passe ensuite, sans effacer le document ni passer par la corbeille ; cette sauvegarde se
 * contrôle et se restaure sans réclamer la pièce ; une pièce illisible ou remplacée par un lien n'est pas déclarable.
 */
import { appendFileSync, chmodSync, copyFileSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { VaultManager } from '../../src/backend/app/vault';
import { declaredLostFiles, requiredFiles } from '../../src/backend/workspace/integrity';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { versionSurDisque } from '../helpers/magasin';

let env: TestEnv;
beforeEach(() => {
  env = testEnv();
});
afterEach(() => env.cleanup());

const PASSWORD = 'sauvegarde-essai-1';

async function workspaceWithLostPiece(problem: 'missing' | 'altered' = 'missing', withVault = false) {
  const app = withVault ? env.makeApp({ vault: new VaultManager({ settingsDir: env.settingsDir, osStore: new MemorySecretStore(true) }) }) : env.makeApp();
  const directory = join(env.workspacesDir, 'perdue');
  await app.call('workspace.create', { directory, name: 'Témoin F2', password: 'mot-de-passe-essai', rememberOnStation: true });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  const project = await app.call('projects.create', { name: 'Documents', methodKey: NOTE_METHOD_KEY });
  const action = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Travail de six mois', fields: {} });
  const doc = await app.call('documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: writeDocx(join(env.root, 's.docx')), title: 'Compte rendu' });
  const intact = await app.call('documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: writeDocx(join(env.root, 'i.docx'), undefined, 'Autre {{reference}}'), title: 'Intact' });
  const path = app.requireSession().db.get<{ relative_path: string }>('SELECT relative_path FROM document_versions WHERE document_id = ?', doc.item.id)!.relative_path;
  const file = versionSurDisque(app, path);
  await app.call('workspace.close');
  if (problem === 'missing') rmSync(file);
  else {
    chmodSync(file, 0o644);
    appendFileSync(file, 'x');
  }
  await app.call('workspace.open', { directory });
  return { app, directory, project, action, doc, intact, path };
}

describe('F2 : pièce perdue sans copie', () => {
  it('remplacer un fichier est refusé, la pièce et « Fichiers à vérifier » nommés ; après « Je n’ai aucune copie », la sauvegarde se fait, sans corbeille', async () => {
    const { app, directory, doc, intact, action, path } = await workspaceWithLostPiece();
    // Une sauvegarde peut-être entière porte ce nom : une incomplète ne la remplace pas (D-1032).
    writeFileSync(join(env.root, 'a.posbackup'), 'sauvegarde plus ancienne');
    const refused = await app.invoke('backup.create', { destination: join(env.root, 'a.posbackup'), password: PASSWORD } as never);
    expect(refused.ok).toBe(false);
    const message = (refused as { error: { message: string } }).error.message;
    expect(message).toContain('Sauvegarde refusée');
    expect(message).toContain('« Compte rendu »');
    expect(message).toContain('projet « Documents »');
    expect(message).toContain('« Fichiers à vérifier »');
    expect(message).toContain('« Je n’ai aucune copie »');
    expect(message).toContain('un nom de fichier nouveau');
    expect(message).not.toContain('Faites une copie du dossier');
    expect(readFileSync(join(env.root, 'a.posbackup'), 'utf8')).toBe('sauvegarde plus ancienne');

    const list = await app.call('backup.filesToCheck');
    expect(list).toEqual([expect.objectContaining({ path, problem: 'missing', title: 'Compte rendu', declarable: true })]);

    const r = await app.call('backup.declareFileLost', { path });
    expect(r.declared).toMatchObject({ title: 'Compte rendu' });
    expect(r.remaining).toEqual([]);
    expect(await app.call('backup.filesToCheck')).toEqual([]);
    const db = app.requireSession().db;
    expect(declaredLostFiles(db)).toEqual([expect.objectContaining({ table: 'document_versions', path })]);
    const journal = db.all<{ data: string }>("SELECT data FROM events WHERE action = 'file_declared_lost'");
    expect(journal).toHaveLength(1);
    expect(JSON.parse(journal[0]!.data).summary).toContain('« Compte rendu »');

    // Rien n'est effacé : le document et sa version restent, la lecture de la pièce reste refusée.
    expect((await app.call('documents.get', { documentId: doc.item.id })).versions).toHaveLength(1);
    await expect(app.call('documents.viewVersion', { documentId: doc.item.id })).rejects.toBeTruthy();
    expect((await app.call('documents.get', { documentId: intact.item.id })).versions).toHaveLength(1);

    const saved = await app.call('backup.create', { destination: join(env.root, 'b.posbackup'), password: PASSWORD });
    expect(saved.path).toContain('b.posbackup');

    // La sauvegarde se contrôle et se restaure sans réclamer la pièce ; la liste des pièces perdues voyage avec elle.
    const inspected = await app.call('backup.inspect', { path: saved.path, password: PASSWORD });
    expect(inspected.valid).toBe(true);
    await app.call('workspace.close');
    const restoredDir = join(env.workspacesDir, 'restauree');
    const restored = await app.call('backup.restore', { path: saved.path, directory: restoredDir, password: PASSWORD });
    expect(restored.directory).toBe(restoredDir);
    await app.call('workspace.open', { directory: restoredDir });
    expect(await app.call('items.get', { id: action.id })).toMatchObject({ title: 'Travail de six mois' });
    expect(await app.call('backup.filesToCheck')).toEqual([]);
    expect(requiredFiles(app.requireSession().db).some((f) => f.path === path)).toBe(false);
    // L'espace d'origine reste ouvrable, la pièce n'y est plus réclamée.
    await app.call('workspace.close');
    await app.call('workspace.open', { directory });
    expect(await app.call('backup.filesToCheck')).toEqual([]);
  });

  it('pièce modifiée sans copie : déclarable, le fichier modifié reste sur le disque et n’est jamais servi', async () => {
    const { app, doc, path } = await workspaceWithLostPiece('altered');
    expect(await app.call('backup.filesToCheck')).toEqual([expect.objectContaining({ path, problem: 'altered', declarable: true })]);
    await app.call('backup.declareFileLost', { path });
    await app.call('backup.create', { destination: join(env.root, 'c.posbackup'), password: PASSWORD });
    await expect(app.call('documents.viewVersion', { documentId: doc.item.id })).rejects.toBeTruthy();
  });

  it('sauvegarde programmée : faite, dite incomplète, puis entière après la déclaration', async () => {
    const { app, path } = await workspaceWithLostPiece('missing', true);
    const destination = join(env.root, 'programmees');
    mkdirSync(destination);
    await app.call('backup.scheduleSet', { destination, rhythm: { kind: 'daily', time: '12:00' }, keep: null, password: PASSWORD } as never);
    const incomplete = await app.call('backup.scheduleRunNow');
    expect(incomplete.lastError).toBeNull();
    expect(incomplete.lastLeftOut).toEqual([expect.stringContaining('« Compte rendu »')]);
    await app.call('backup.declareFileLost', { path });
    const ok = await app.call('backup.scheduleRunNow');
    expect(ok.lastError).toBeNull();
    expect(ok.lastSuccessAt).not.toBeNull();
    expect(ok.lastLeftOut).toBeUndefined();
  });

  it('pièce remplacée par un lien : non déclarable, refus qui dit quoi faire', async () => {
    const app = env.makeApp();
    const directory = join(env.workspacesDir, 'lien');
    await app.call('workspace.create', { directory, name: 'Lien', password: 'mot-de-passe-essai', rememberOnStation: true });
    await app.call('methods.importDefinition', { definition: noteMethod() });
    const project = await app.call('projects.create', { name: 'P', methodKey: NOTE_METHOD_KEY });
    const doc = await app.call('documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: writeDocx(join(env.root, 's.docx')), title: 'Lié' });
    const path = app.requireSession().db.get<{ relative_path: string }>('SELECT relative_path FROM document_versions WHERE document_id = ?', doc.item.id)!.relative_path;
    // En clair à sa place, comme avant D-500 : le lien y est reconnu.
    const sealed = versionSurDisque(app, path);
    await app.call('workspace.close');
    rmSync(sealed);
    mkdirSync(dirname(join(directory, path)), { recursive: true });
    symlinkSync(join(env.root, 's.docx'), join(directory, path));
    await app.call('workspace.open', { directory });
    expect(await app.call('backup.filesToCheck')).toEqual([expect.objectContaining({ path, problem: 'link', declarable: false })]);
    await expect(app.call('backup.declareFileLost', { path })).rejects.toThrow(/lien ou un dossier/);
  });

  it('chemin absent de la liste : rien n’est déclaré', async () => {
    const { app } = await workspaceWithLostPiece();
    await expect(app.call('backup.declareFileLost', { path: 'files/documents/inconnu.docx' })).rejects.toThrow(/pas dans la liste/);
    expect(declaredLostFiles(app.requireSession().db)).toEqual([]);
  });

  it('pièce remise à sa place : refusée à la déclaration, et une pièce déclarée perdue qui revient est de nouveau exigée', async () => {
    const env2 = env;
    const app = env2.makeApp();
    const directory = join(env2.workspacesDir, 'retour');
    await app.call('workspace.create', { directory, name: 'Retour', password: 'mot-de-passe-essai', rememberOnStation: true });
    await app.call('methods.importDefinition', { definition: noteMethod() });
    const project = await app.call('projects.create', { name: 'P', methodKey: NOTE_METHOD_KEY });
    const doc = await app.call('documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: writeDocx(join(env2.root, 's.docx')), title: 'Revenu' });
    const path = app.requireSession().db.get<{ relative_path: string }>('SELECT relative_path FROM document_versions WHERE document_id = ?', doc.item.id)!.relative_path;
    const file = versionSurDisque(app, path);
    await app.call('workspace.close');
    const kept = join(env2.root, 'copie-gardee');
    copyFileSync(file, kept);
    rmSync(file);
    await app.call('workspace.open', { directory });
    // Remise à sa place avant la déclaration : refus, la pièce sort de la liste.
    copyFileSync(kept, file);
    await expect(app.call('backup.declareFileLost', { path })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await app.call('backup.filesToCheck')).toEqual([]);
    expect(declaredLostFiles(app.requireSession().db)).toEqual([]);
    // Déclarée perdue, puis le fichier d'origine revient : à l'ouverture suivante elle est de nouveau exigée (Journal).
    await app.call('workspace.close');
    rmSync(file, { force: true });
    await app.call('workspace.open', { directory });
    await app.call('backup.declareFileLost', { path });
    await app.call('workspace.close');
    copyFileSync(kept, file);
    await app.call('workspace.open', { directory });
    const db = app.requireSession().db;
    expect(declaredLostFiles(db)).toEqual([]);
    expect(requiredFiles(db).some((f) => f.path === path)).toBe(true);
    expect(db.all<{ action: string }>("SELECT action FROM events WHERE action = 'file_recovered'")).toHaveLength(1);
  });
});
