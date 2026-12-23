/**
 * Changement du dossier des documents (chantier `partage-coupe`, ordre 4) : la copie est menée par le programme à part, jamais par la partie
 * locale. Un serveur qui se tait arrête le changement en le disant ; pendant la copie, les documents se lisent et rien ne s'y enregistre.
 */
import { mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:fs', async (o) => (await import('../helpers/partage-coupe')).partageFs(await o()));
vi.mock('node:fs/promises', async (o) => (await import('../helpers/partage-coupe')).partagePromesses(await o()));

import type { BackendApp } from '../../src/backend/app/backend-app';
import { sharedFolders } from '../../src/backend/shared/folders';
import { POSIX_MOUNTS } from '../../src/backend/shared/location';
import { SHARED_FOLDER_RULES } from '../../src/backend/shared/rules';
import { launchHere } from '../../src/backend/shared/runner';
import type { Binding } from '../../src/core/contracts/api/documents';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';
import { partage, retablirPartage } from '../helpers/partage-coupe';
import { PartageMuet } from '../helpers/partage-muet';

/** Deux serveurs : chacun son emplacement. */
const SERVEURS = /^.*\/partage\/[^/]+/;
const regles = { ...SHARED_FOLDER_RULES };
let env: TestEnv;
let app: BackendApp;
let projectId: string;
let templateId: string;
let [a, b]: [string, string] = ['', ''];
const refus = (p: Promise<unknown>): Promise<any> => p.then(() => null, (e) => e);
const regler = (folderPath: string | null) => app.call('documents.setFolder', { folderPath });
const regle = async () => (await app.call('documents.getFolder', {})).folder;
const produire = (title: string) => app.call('documents.generate', { projectId, templateId, title });
const fichiers = (dir: string) => (readdirSync(dir, { recursive: true }) as string[]).filter((f) => /\.odt$/.test(f)).sort();

beforeEach(async () => {
  POSIX_MOUNTS.unshift(SERVEURS);
  env = testEnv();
  app = env.makeApp();
  partage.racine = join(env.root, 'partage');
  [a, b] = [join(partage.racine, 'a'), join(partage.racine, 'b')];
  mkdirSync(a, { recursive: true });
  mkdirSync(b);
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'P', code: 'P', methodKey: NOTE_METHOD_KEY })).id;
  const t = await app.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'texte', 'note.odt'), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  templateId = t.id;
  await produire('Premier');
});
afterEach(() => {
  POSIX_MOUNTS.splice(POSIX_MOUNTS.indexOf(SERVEURS), 1);
  Object.assign(SHARED_FOLDER_RULES, regles);
  retablirPartage();
  env.cleanup();
  sharedFolders.useProgram(launchHere);
});

describe('changement du dossier des documents', () => {
  it('vers un partage, d’un partage à un autre, puis retour dans l’Espace : la partie locale ne touche à aucun des deux', async () => {
    Error.stackTraceLimit = 40;
    partage.directs = [];
    const aller = await regler(a);
    expect(aller).toMatchObject({ folder: a, missing: 0 });
    expect(aller.copied).toBeGreaterThan(1);
    await produire('Second');
    partage.directs = [];
    expect(await regler(b)).toMatchObject({ folder: b, missing: 0 });
    expect(await regler(null)).toMatchObject({ folder: null, missing: 0 });
    expect(partage.directs).toEqual([]);
    expect(fichiers(b)).toEqual(fichiers(a));
    for (const d of await app.call('documents.list', { projectId })) expect((await app.call('documents.get', { documentId: d.item.id })).versions.every((v) => v.intact)).toBe(true);
  });

  it.each([
    ['le dossier en usage', () => a],
    ['le nouveau dossier', () => b],
  ])('%s se tait pendant la copie : dit, réglage gardé, puis le même changement réussit', async (_, qui) => {
    await regler(a);
    Object.assign(SHARED_FOLDER_RULES, { chunkMs: 200, probeMs: 200, unreachableForMs: 0 });
    const muet = new PartageMuet(qui());
    sharedFolders.useProgram(muet.launch);
    muet.muetA = 'copyDocuments';
    const e = await refus(regler(b));
    // Sous Windows, les deux dossiers de l'essai sont sur le même disque : les deux se taisent, et le premier est nommé.
    expect(e?.message).toBe(`Le dossier des documents « ${process.platform === 'win32' ? a : qui()} » est injoignable : il ne répond plus (serveur ou lecteur réseau coupé ?). Le réglage n’a pas été modifié. Rétablissez l’accès, puis réessayez.`);
    muet.muetA = null;
    muet.retour();
    expect(await regle()).toBe(a);
    await produire('Après');
    expect(await regler(b)).toMatchObject({ folder: b, missing: 0 });
  });

  it('dossier en usage déjà muet : refusé avant de rien copier', async () => {
    await regler(a);
    const muet = new PartageMuet(a);
    Object.assign(SHARED_FOLDER_RULES, { chunkMs: 200, probeMs: 200 });
    sharedFolders.useProgram(muet.launch);
    muet.muet = true;
    const e = await refus(regler(b));
    expect(e?.message).toMatch(/« .*[\\/]a » est injoignable/);
    expect(muet.gestes).not.toContain('copyDocuments');
    expect(fichiers(b)).toEqual([]);
  });

  it('pendant la copie : les documents se lisent, un enregistrement et un second changement sont refusés tout de suite', async () => {
    await regler(a);
    const lent = new PartageMuet(b);
    sharedFolders.useProgram(lent.launch);
    lent.delaiMs = 150;
    let fini = false;
    const change = regler(b).finally(() => (fini = true));
    await vi.waitFor(() => expect(lent.gestes).toContain('copyDocuments'));
    const [doc] = await app.call('documents.list', { projectId });
    expect((await app.call('documents.get', { documentId: doc!.item.id })).workingCopy).toBe('unchanged');
    expect((await refus(produire('Trop tôt')))?.message).toBe('Les documents sont en cours de copie vers un autre dossier : rien n’a été enregistré. Réessayez dès que le changement est fini.');
    expect((await refus(regler(null)))?.message).toMatch(/déjà en cours/);
    expect(fini).toBe(false);
    expect(await change).toMatchObject({ folder: b, missing: 0 });
    await produire('Ensuite');
    expect(await app.call('documents.list', { projectId })).toHaveLength(2);
  });
});
