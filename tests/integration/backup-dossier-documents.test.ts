/**
 * P4B (RC-18) — sauvegarde et restauration quand les documents sont dans le « Dossier des documents » du poste : la
 * sauvegarde réussit sans eux et le dit ; la restauration ailleurs exige le réglage du poste (message qui le nomme).
 */
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { readArchiveManifest } from '../../src/backend/modules/backup/archive';
import type { Binding } from '../../src/core/contracts/api/documents';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let dir: string;
let shared: string;
let projectId: string;
let templateId: string;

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
  await app.call('documents.setFolder', { folderPath: shared });
});
afterEach(() => env.cleanup());

describe('sauvegarde avec le dossier des documents réglé', () => {
  it('réussit sans les documents, le dit, puis se restaure dans un autre dossier de ce poste', async () => {
    const g = await app.call('documents.generate', { projectId, templateId, title: 'Doc' });
    const id = g.document.item.id;
    const archive = join(env.root, 'complete.zip');
    const info = await app.call('backup.create', { destination: archive });
    expect(info.summary.files).toBeGreaterThanOrEqual(0);

    // Aucun fichier de document de l’archive : ni version, ni copie de travail ; les chemins non inclus sont notés dans la base.
    const manifest = await readArchiveManifest(archive);
    expect(manifest.entries.filter((e) => e.path.startsWith(`files/documents/${id}/`))).toEqual([]);
    const inspected = await app.call('backup.inspect', { workspacePassword: 'essai-chiffrement', path: archive });
    expect(inspected.valid).toBe(true);
    expect(inspected.checks.join('\n')).toMatch(/\d+ documents? non inclus.*Dossier des documents/s);

    // Restauration ailleurs sur ce poste (même réglage, même identifiant d'espace) : les documents sont relus dans le dossier partagé.
    const restored = join(env.root, 'restauree');
    await app.call('backup.restore', { workspacePassword: 'essai-chiffrement', path: archive, directory: restored });
    expect(existsSync(join(restored, 'files', 'documents', id))).toBe(false);
    await app.call('workspace.close', {});
    await app.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: restored });
    const v = (await app.call('documents.get', { documentId: id })).versions[0]!;
    expect(v.absolutePath.startsWith(shared)).toBe(true);
    expect(v.intact).toBe(true);
  });

  it('refuse la restauration sur un poste sans réglage, en nommant le réglage, sans rien créer', async () => {
    await app.call('documents.generate', { projectId, templateId, title: 'Doc' });
    const archive = join(env.root, 'complete.zip');
    await app.call('backup.create', { destination: archive });
    await app.call('workspace.close', {});

    const other = env.makeApp({ settingsDir: join(env.root, 'reglages-autre-poste') });
    const target = join(env.root, 'restauree-ailleurs');
    const refused = await codeOf(other.call('backup.restore', { workspacePassword: 'essai-chiffrement', path: archive, directory: target }));
    expect(refused).toMatch(/^VALIDATION: .*« Dossier des documents ».*Rien n’a été restauré/);
    expect(existsSync(target)).toBe(false);
    // L'inspection reste possible sans réglage : elle informe seulement.
    expect((await other.call('backup.inspect', { workspacePassword: 'essai-chiffrement', path: archive })).valid).toBe(true);
    other.dispose();
  });

  it('refuse une restauration en copie (nouvel identifiant : le réglage du poste ne la suit pas)', async () => {
    await app.call('documents.generate', { projectId, templateId, title: 'Doc' });
    const archive = join(env.root, 'complete.zip');
    await app.call('backup.create', { destination: archive });
    const target = join(env.root, 'copie');
    expect(await codeOf(app.call('backup.restore', { workspacePassword: 'essai-chiffrement', path: archive, directory: target, copy: { name: 'Copie' } }))).toMatch(/^VALIDATION: .*Restaurez sans créer de copie/);
    expect(existsSync(target)).toBe(false);
  });

  it('les copies locales d’avant le réglage restent dans l’archive ; retour dans l’espace : plus aucune note, restauration complète', async () => {
    const g = await app.call('documents.generate', { projectId, templateId, title: 'Doc' });
    await app.call('documents.setFolder', { folderPath: null });
    const archive = join(env.root, 'locale.zip');
    await app.call('backup.create', { destination: archive });
    const manifest = await readArchiveManifest(archive);
    expect(manifest.entries.some((e) => e.path.startsWith(`files/documents/${g.document.item.id}/`))).toBe(true);
    const other = env.makeApp({ settingsDir: join(env.root, 'reglages-autre-poste') });
    await app.call('workspace.close', {});
    const restored = join(env.root, 'restauree');
    await other.call('backup.restore', { workspacePassword: 'essai-chiffrement', path: archive, directory: restored });
    expect(readdirSync(join(restored, 'files', 'documents'))).toContain(g.document.item.id);
    other.dispose();
  });
});

describe('inspection : prévenir avant la restauration (P4G, point D2 de P4E)', () => {
  it('rend le nombre de documents rangés dans le dossier partagé', async () => {
    await app.call('documents.generate', { projectId, templateId, title: 'Doc 1' });
    await app.call('documents.generate', { projectId, templateId, title: 'Doc 2' });
    const archive = join(env.root, 'partagee.zip');
    await app.call('backup.create', { destination: archive });
    const inspected = await app.call('backup.inspect', { workspacePassword: 'essai-chiffrement', path: archive });
    // Même décompte que la phrase des vérifications (« N documents non inclus ») : celui du service.
    expect(inspected.sharedDocuments).toBeGreaterThan(0);
    expect(inspected.checks.join('\n')).toContain(`${inspected.sharedDocuments} document`);
  });

  it('ne rend aucun document partagé pour une sauvegarde dont les documents sont dans l’archive', async () => {
    await app.call('documents.generate', { projectId, templateId, title: 'Doc' });
    await app.call('documents.setFolder', { folderPath: null });
    const archive = join(env.root, 'locale-inspectee.zip');
    await app.call('backup.create', { destination: archive });
    expect((await app.call('backup.inspect', { workspacePassword: 'essai-chiffrement', path: archive })).sharedDocuments ?? 0).toBe(0);
  });
});

describe('sans dossier réglé, rien ne change', () => {
  it('un fichier de version manquant fait toujours échouer la sauvegarde', async () => {
    const g = await app.call('documents.generate', { projectId, templateId, title: 'Doc' });
    await app.call('documents.setFolder', { folderPath: null });
    const local = (await app.call('documents.get', { documentId: g.document.item.id })).versions[0]!.absolutePath;
    rmSync(local);
    expect(await codeOf(app.call('backup.create', { destination: join(env.root, 'echec.zip') }))).toMatch(/^[A-Z_]+: .*absent/);
  });
});

