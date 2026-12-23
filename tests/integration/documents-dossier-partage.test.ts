/**
 * P4B (UC-25, UC-27, RC-18) — « Dossier des documents » : documents rangés dans un dossier partagé de l'entreprise,
 * réglage du poste (hors espace). Backend réel sur dossiers temporaires ; le « deuxième poste » est une autre application
 * (autres réglages) sur une copie de l'espace, qui pointe le même dossier partagé.
 */
import { cpSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { AppSettingsStore } from '../../src/backend/app/settings';
import type { Binding } from '../../src/core/contracts/api/documents';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { canShowItemInFolder } from '../../src/main/shell-handlers';
import { testEnv, type TestEnv } from '../helpers/backend';
import { existsSync, readFileSync } from '../../src/backend/util/fs';
import { surDisque } from '../helpers/magasin';

let env: TestEnv;
let app: BackendApp;
let dir: string;
let shared: string;
let projectId: string;
let templateId: string;

const localDocuments = (workspace = dir) => join(workspace, 'files', 'documents');
const codeOf = async (p: Promise<unknown>) => {
  try {
    await p;
    return 'OK';
  } catch (e) {
    return `${(e as { code?: string }).code}: ${(e as Error).message}`;
  }
};

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  dir = join(env.workspacesDir, 'ws');
  shared = join(env.root, 'partage');
  mkdirSync(shared, { recursive: true });
  await app.call('workspace.create', { password: 'essai-chiffrement', rememberOnStation: true, directory: dir, name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'P', code: 'P', methodKey: NOTE_METHOD_KEY })).id;
  const t = await app.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'texte', 'note.odt'), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  templateId = t.id;
});
afterEach(() => env.cleanup());

describe('réglage du dossier', () => {
  it('par défaut les documents sont dans l’espace ; le dossier est refusé dans l’espace, relatif, ou introuvable', async () => {
    expect(await app.call('documents.getFolder', {})).toEqual({ folder: null, status: 'none', message: null, notInBackups: 0 });
    expect(await codeOf(app.call('documents.setFolder', { folderPath: join(dir, 'files') }))).toMatch(/^VALIDATION: .*en dehors du dossier de l’Espace de travail/);
    expect(await codeOf(app.call('documents.setFolder', { folderPath: 'relatif/partage' }))).toMatch(/^VALIDATION: .*chemin complet/);
    expect(await codeOf(app.call('documents.setFolder', { folderPath: join(env.root, 'absent') }))).toMatch(/^VALIDATION: .*injoignable.*introuvable/);
    expect((await app.call('documents.checkFolder', { folderPath: join(env.root, 'absent') })).status).toBe('unreachable');
    expect(await codeOf(app.call('documents.checkFolder', { folderPath: 'relatif' }))).toMatch(/^VALIDATION: .*chemin complet/);
    expect((await app.call('documents.checkFolder', { folderPath: shared })).status).toBe('reachable');
    expect((await app.call('documents.getFolder', {})).folder).toBeNull();
  });

  it('un dossier qui contient déjà autre chose est refusé', async () => {
    writeFileSync(join(shared, 'budget-2026.xlsx'), 'autre chose');
    expect(await codeOf(app.call('documents.setFolder', { folderPath: shared }))).toMatch(/^VALIDATION: .*d’autres éléments.*budget-2026\.xlsx/);
    expect((await app.call('documents.getFolder', {})).folder).toBeNull();
  });
});

describe('génération, version et relecture dans le dossier partagé', () => {
  it('range tous les fichiers sous le dossier réglé, rien dans l’espace, et les relit', async () => {
    const set = await app.call('documents.setFolder', { folderPath: shared });
    expect(set).toMatchObject({ folder: shared, status: 'reachable', missing: 0 });
    expect(set.copied).toBeGreaterThan(0); // fichier du modèle déjà publié
    // Le réglage est celui du poste, hors espace : jamais dans la base de l’espace.
    const settings = new AppSettingsStore(env.settingsDir).get();
    expect(Object.values(settings.documentsFolders)).toEqual([shared]);

    const g = await app.call('documents.generate', { projectId, templateId, title: 'Doc' });
    const id = g.document.item.id;
    expect(g.version.absolutePath.startsWith(shared)).toBe(true);
    expect(existsSync(g.version.absolutePath)).toBe(true);
    expect(g.document.workingPath!.startsWith(shared)).toBe(true);
    expect(existsSync(join(localDocuments(), id))).toBe(false);
    expect(existsSync(localDocuments())).toBe(false); // le modèle d'avant le réglage reste dans le magasin chiffré de l'espace

    // Nouvelle version (import) puis relecture : empreintes conformes, aperçu lisible, ouverture dans le dossier réglé.
    const source = join(CORPUS_DIR, 'texte', 'note.odt');
    const withV2 = await app.call('documents.importVersion', { documentId: id, sourcePath: source, note: 'V2' });
    expect(withV2.versions.map((v) => v.version)).toEqual([1, 2]);
    for (const v of withV2.versions) {
      expect(v.absolutePath.startsWith(shared)).toBe(true);
      expect(v.intact).toBe(true);
    }
    expect((await app.call('documents.pathToOpen', { documentId: id })).path.startsWith(shared)).toBe(true);
    expect((await app.call('documents.previewFile', { documentId: id })).paragraphs.length).toBeGreaterThan(0);
    expect((await app.call('documents.getFolder', {})).notInBackups).toBe(2); // 2 versions ; le modèle d'avant le réglage est aussi dans l'espace
  });

  it('copie vérifiée des documents existants, sans rien écraser ni supprimer', async () => {
    const g = await app.call('documents.generate', { projectId, templateId, title: 'Avant' });
    const before = g.version.absolutePath;
    const bytes = readFileSync(before);
    const set = await app.call('documents.setFolder', { folderPath: shared });
    expect(set.copied).toBeGreaterThanOrEqual(2); // version + copie de travail (et modèle)
    expect(set.missing).toBe(0);
    const moved = (await app.call('documents.get', { documentId: g.document.item.id })).versions[0]!;
    // En clair dans le dossier commun, que d'autres postes lisent ; ce poste-ci lit toujours son contenu gardé.
    expect(readFileSync(join(shared, ...moved.relativePath.split('/').slice(2)))).toEqual(bytes);
    expect(readFileSync(moved.absolutePath)).toEqual(bytes);
    expect(moved.intact).toBe(true);
    // Les anciennes copies restent (limite écrite) ; un second réglage identique ne copie plus rien.
    expect(existsSync(before)).toBe(true);
    expect(await app.call('documents.setFolder', { folderPath: shared })).toMatchObject({ copied: 0 });
  });

  it('refuse sans rien copier si un fichier différent existe déjà dans le dossier choisi', async () => {
    const g = await app.call('documents.generate', { projectId, templateId, title: 'Conflit' });
    const rel = g.version.relativePath.slice('files/documents/'.length);
    mkdirSync(join(shared, ...rel.split('/').slice(0, -1)), { recursive: true });
    writeFileSync(join(shared, ...rel.split('/')), 'contenu différent');
    expect(await codeOf(app.call('documents.setFolder', { folderPath: shared }))).toMatch(/^CONFLICT: .*contenu différent/);
    expect(readFileSync(join(shared, ...rel.split('/')), 'utf8')).toBe('contenu différent');
    expect((await app.call('documents.getFolder', {})).folder).toBeNull();
    expect(readdirSync(shared).length).toBe(1);
  });

  it('retour dans l’espace : les fichiers sont rapatriés, ou le retour est refusé s’il en manque', async () => {
    await app.call('documents.setFolder', { folderPath: shared });
    const g = await app.call('documents.generate', { projectId, templateId, title: 'Retour' });
    const back = await app.call('documents.setFolder', { folderPath: null });
    expect(back).toMatchObject({ folder: null, status: 'none' });
    expect(back.copied).toBeGreaterThan(0);
    const v = (await app.call('documents.get', { documentId: g.document.item.id })).versions[0]!;
    expect(v.absolutePath.startsWith(dir)).toBe(true);
    expect(v.intact).toBe(true);
    // Avec un fichier manquant dans le dossier, le retour est refusé (l’espace ne s’ouvrirait plus).
    await app.call('documents.setFolder', { folderPath: shared });
    // Fichier manquant ici ET dans l'espace (l'ancienne copie locale est retirée aussi) : retour refusé.
    const rel = g.version.relativePath.slice('files/documents/'.length).split('/');
    rmSync(join(shared, ...rel), { force: true });
    rmSync(join(localDocuments(), ...rel), { force: true });
    expect(await codeOf(app.call('documents.setFolder', { folderPath: null }))).toMatch(/^VALIDATION: .*introuvable/);
    expect((await app.call('documents.getFolder', {})).folder).toBe(shared);
  });
});

describe('dossier injoignable', () => {
  it('l’espace s’ouvre, l’écriture est refusée et rien n’est replié dans l’espace local', async () => {
    await app.call('documents.setFolder', { folderPath: shared });
    const g = await app.call('documents.generate', { projectId, templateId, title: 'Avant coupure' });
    await app.call('workspace.close', {});
    const away = `${shared}-coupe`;
    renameSync(shared, away);

    // Ouverture : le contrôle des fichiers conservés ne bloque pas, le dossier est signalé injoignable.
    await app.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: dir });
    const state = await app.call('documents.getFolder', {});
    expect(state).toMatchObject({ folder: shared, status: 'unreachable' });
    expect(state.message).toMatch(/injoignable/);
    expect((await app.call('documents.get', { documentId: g.document.item.id })).versions[0]!.intact).toBe(false);

    const refused = await codeOf(app.call('documents.generate', { projectId, templateId, title: 'Pendant coupure' }));
    expect(refused).toMatch(/^NOT_FOUND: .*injoignable/);
    expect(await codeOf(app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: writeDocx(join(env.root, 's.docx')), title: 'Import' }))).toMatch(/injoignable/);
    expect(existsSync(localDocuments())).toBe(false);
    expect(existsSync(shared)).toBe(false);
    expect(await app.call('documents.list', { projectId })).toHaveLength(1);

    // Rétabli : l’écriture reprend (au plus après le délai de mémoire du refus, contrôlé de nouveau par le réglage).
    renameSync(away, shared);
    expect((await app.call('documents.checkFolder', {})).status).toBe('reachable');
    const again = await app.call('documents.generate', { projectId, templateId, title: 'Après coupure' });
    expect(again.version.absolutePath.startsWith(shared)).toBe(true);
  });

  it('sans réglage, un fichier de document manquant dans l’espace : l’espace s’ouvre et le nomme dans « Fichiers à vérifier » (D-372)', async () => {
    const g = await app.call('documents.generate', { projectId, templateId, title: 'Local' });
    const file = surDisque(app, g.version.absolutePath);
    await app.call('workspace.close', {});
    rmSync(file);
    expect(await codeOf(app.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: dir }))).toBe('OK');
    const toCheck = await app.call('backup.filesToCheck');
    expect(toCheck).toHaveLength(1);
    expect(toCheck[0]).toMatchObject({ problem: 'missing', title: 'Local' });
  });
});

describe('deux postes sur le même dossier', () => {
  it('le réalignement a déjà servi les fichiers : le 2ᵉ poste règle le dossier, rien n’est écrasé, la copie locale subsiste', async () => {
    const g = await app.call('documents.generate', { projectId, templateId, title: 'Partagé' });
    const id = g.document.item.id;
    await app.call('documents.setFolder', { folderPath: shared });
    const workspaceId = (await app.call('workspace.current'))!.id;
    await app.call('workspace.close', {});

    // Poste B : copie de l’espace avec ses fichiers locaux (ce qu’un réalignement sert), autres réglages.
    const dirB = join(env.root, 'poste-b', 'ws');
    cpSync(dir, dirB, { recursive: true, filter: (src) => !src.endsWith('.project-os.lock') });
    mkdirSync(join(dirB, 'files', 'documents'), { recursive: true });
    // Fichiers déjà copiés avec l'espace gardés tels quels (`force: false`) : sous Windows, une version en lecture seule ne se
    // réécrit pas (EIO, accès refusé) ; sous Linux, même contenu.
    cpSync(join(shared), localDocuments(dirB), { recursive: true, force: false });
    const appB = env.makeApp({ settingsDir: join(env.root, 'reglages-b') });
    await appB.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: dirB });
    expect(await appB.call('documents.getFolder', {})).toMatchObject({ folder: null, status: 'none' });
    const set = await appB.call('documents.setFolder', { folderPath: shared });
    expect(set.copied).toBe(0);
    expect(set.alreadyThere).toBeGreaterThan(0);
    expect(set.missing).toBe(0);
    expect(new AppSettingsStore(join(env.root, 'reglages-b')).get().documentsFolders[workspaceId]).toBe(shared);
    // La copie locale inutilisée subsiste ; le poste B a aussi la version dans son magasin.
    expect(readdirSync(localDocuments(dirB))).toContain(id);
    const v = (await appB.call('documents.get', { documentId: id })).versions[0]!;
    expect(existsSync(join(shared, ...v.relativePath.split('/').slice(2)))).toBe(true);
    expect(v.intact).toBe(true);
    appB.dispose();
  });

  it('ouverture sans aucun fichier local : possible avec le réglage du poste, refusée sans lui', async () => {
    await app.call('documents.setFolder', { folderPath: shared });
    const g = await app.call('documents.generate', { projectId, templateId, title: 'Sans local' });
    const workspaceId = (await app.call('workspace.current'))!.id;
    await app.call('workspace.close', {});
    const dirB = join(env.root, 'poste-b', 'ws');
    cpSync(dir, dirB, { recursive: true, filter: (src) => !src.endsWith('.project-os.lock') });
    expect(existsSync(localDocuments(dirB))).toBe(false); // aucun fichier de document, seulement l'ancien modèle, chiffré

    const without = env.makeApp({ settingsDir: join(env.root, 'reglages-sans') });
    expect(await codeOf(without.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: dirB }))).toMatch(/^WORKSPACE_INVALID: .*absent/);
    without.dispose();

    new AppSettingsStore(join(env.root, 'reglages-b')).update((s) => {
      s.documentsFolders[workspaceId] = shared;
    });
    const appB = env.makeApp({ settingsDir: join(env.root, 'reglages-b') });
    await appB.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: dirB });
    const v = (await appB.call('documents.get', { documentId: g.document.item.id })).versions[0]!;
    expect(v.intact).toBe(true);
    expect((await appB.call('documents.previewFile', { documentId: g.document.item.id })).paragraphs.length).toBeGreaterThan(0);
    appB.dispose();
  });
});

describe('ouverture et affichage dans l’Explorateur', () => {
  it('les fichiers du dossier réglé s’ouvrent comme ceux de l’espace ; rien d’autre', () => {
    const file = join(shared, 'doc', 'versions', 'v1.docx');
    mkdirSync(join(shared, 'doc', 'versions'), { recursive: true });
    writeFileSync(file, 'x');
    expect(canShowItemInFolder(file, dir)).toBe(false);
    expect(canShowItemInFolder(file, dir, undefined, shared)).toBe(true);
    expect(canShowItemInFolder(join(env.root, 'ailleurs.txt'), dir, undefined, shared)).toBe(false);
    expect(canShowItemInFolder(join(shared, '..', 'ailleurs.txt'), dir, undefined, shared)).toBe(false);
  });
});
