/**
 * Partage où la personne peut lire et créer des fichiers, mais ni les renommer ni les retirer (« Lecture » et « Écriture » sans « Modification ») :
 * aucune écriture du logiciel n'y aboutirait. Il est refusé quand la personne le montre. Un antivirus qui tient un instant le fichier témoin ne fait
 * pas refuser un bon dossier.
 */
import { mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:fs', async (o) => (await import('../helpers/partage-coupe')).partageFs(await o()));
vi.mock('node:fs/promises', async (o) => (await import('../helpers/partage-coupe')).partagePromesses(await o()));

import type { BackendApp } from '../../src/backend/app/backend-app';
import { TEAM_FOLDER_CAUSES } from '../../src/backend/modules/team/transport/folder/causes';
import { TEAM_DIR } from '../../src/backend/modules/team/transport/folder/layout';
import { folderWritable } from '../../src/backend/shared/deposit';
import { SHARED_FOLDER_RULES } from '../../src/backend/shared/rules';
import type { Binding } from '../../src/core/contracts/api/documents';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';
import { partage, retablirPartage } from '../helpers/partage-coupe';

const regles = { ...SHARED_FOLDER_RULES };
let env: TestEnv;
let app: BackendApp;
let dossier: string;
const refuse = (code: string, fois = Infinity) => (partage.sansRetrait = { code, fois });
beforeEach(async () => {
  Object.assign(SHARED_FOLDER_RULES, { renameAttempts: 2 });
  env = testEnv();
  app = env.makeApp();
  dossier = join(env.root, 'partage');
  mkdirSync(dossier);
  partage.racine = dossier;
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => {
  Object.assign(SHARED_FOLDER_RULES, regles);
  retablirPartage();
  env.cleanup();
});

it.each(['EPERM', 'EACCES'])('le témoin ne se retire pas (%s) : pas le droit ; le droit rendu, il part et le dossier convient', async (code) => {
  refuse(code);
  expect(await folderWritable({ folder: dossier })).toBe('noRight');
  retablirPartage();
  partage.racine = dossier;
  expect(await folderWritable({ folder: dossier })).toBeNull();
  expect(readdirSync(dossier)).toEqual([]);
});

it.each(['EPERM', 'EACCES', 'EBUSY'])('témoin tenu un instant (%s) : le dossier convient, et rien n’y reste', async (code) => {
  refuse(code, 2);
  expect(await folderWritable({ folder: dossier })).toBeNull();
  expect(readdirSync(dossier)).toEqual([]);
});

it('témoin tenu longtemps par un autre logiciel : ce n’est pas un manque de droit, et il part au contrôle suivant', async () => {
  refuse('EBUSY');
  expect(await folderWritable({ folder: dossier })).toBeNull();
  expect(readdirSync(dossier)).toHaveLength(1);
  refuse('EBUSY', 0);
  expect(await folderWritable({ folder: dossier })).toBeNull();
  expect(readdirSync(dossier)).toEqual([]);
});

it('partage coupé pendant le retrait : muet, pas « sans droit »', async () => {
  refuse('UNKNOWN');
  expect(await folderWritable({ folder: dossier })).toBe('silent');
});

describe('ce que la personne lit', () => {
  it('équipe : refusé quand elle le montre, et rien n’y est commencé', async () => {
    refuse('EPERM');
    expect(await app.call('team.checkPlace', { folderPath: dossier })).toEqual({ state: 'unusable', message: TEAM_FOLDER_CAUSES.noWrite });
    const cree = () => app.call('team.create', { name: 'Équipe', memberName: 'Ana', personId: null, deviceLabel: 'Portable', folderPath: dossier });
    await expect(cree()).rejects.toMatchObject({ details: { cause: 'noWrite' } });
    expect(readdirSync(dossier)).not.toContain(TEAM_DIR);
    refuse('EPERM', 2);
    await cree();
    expect(readdirSync(dossier)).toEqual([TEAM_DIR]);
  }, 60_000);

  it('dossier des documents : refusé quand elle le choisit ; un antivirus ne le fait pas refuser', async () => {
    refuse('EPERM');
    const vu = await app.call('documents.checkFolder', { folderPath: dossier });
    expect(vu).toMatchObject({ status: 'unreachable' });
    expect(vu.message).toMatch(/n’y a pas le droit/);
    await expect(app.call('documents.setFolder', { folderPath: dossier })).rejects.toThrow(/n’y a pas le droit/);
    refuse('EBUSY', 2);
    expect(await app.call('documents.checkFolder', { folderPath: dossier })).toMatchObject({ status: 'reachable', message: null });
    refuse('EPERM', 2);
    await app.call('documents.setFolder', { folderPath: dossier });
    expect(readdirSync(dossier).filter((f) => f.endsWith('.project-os-tmp'))).toEqual([]);
  });

  it('documents déjà rangés là : une production est refusée avant d’écrire ; un antivirus ne l’arrête pas', async () => {
    await app.call('methods.importDefinition', { definition: noteMethod() });
    const projectId = (await app.call('projects.create', { name: 'P', code: 'P', methodKey: NOTE_METHOD_KEY })).id;
    const t = await app.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'texte', 'note.odt'), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
    await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    await app.call('documents.setFolder', { folderPath: dossier });
    const produit = (title: string) => app.call('documents.generate', { projectId, templateId: t.id, title });
    refuse('EPERM', 2);
    await produit('Accepté');
    const avant = readdirSync(dossier, { recursive: true }) as string[];
    expect(avant.filter((f) => f.endsWith('.project-os-tmp'))).toEqual([]);
    refuse('EPERM');
    await expect(produit('Refusé')).rejects.toThrow(/n’y a pas le droit.*Rien n’a été écrit/);
    expect(await app.call('documents.list', { projectId })).toHaveLength(1);
    // Seul le témoin y est de plus : il n'a pas pu être retiré.
    expect((readdirSync(dossier, { recursive: true }) as string[]).filter((f) => !avant.includes(f))).toEqual([expect.stringMatching(/^\.projectos-controle\./)]);
  }, 60_000);
});
