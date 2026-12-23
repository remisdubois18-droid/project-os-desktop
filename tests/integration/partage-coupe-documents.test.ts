/**
 * Dossier des documents coupé (chantier `partage-coupe`, étape 3) : le message dit ce qui se passe, l'ancien contenu reste, le nouvel
 * essai réussit après le retour. Partage simulé par `helpers/partage-coupe` ; les vraies coupures sont dans `tests/reseau/`.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:fs', async (o) => (await import('../helpers/partage-coupe')).partageFs(await o()));
vi.mock('node:fs/promises', async (o) => (await import('../helpers/partage-coupe')).partagePromesses(await o()));

import type { BackendApp } from '../../src/backend/app/backend-app';
import { pendingWritesOf } from '../../src/backend/workspace/pending-writes';
import type { Binding } from '../../src/core/contracts/api/documents';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';
import { partage, retablirPartage } from '../helpers/partage-coupe';
import { zoneMarkIo } from '../../src/backend/util/zone-mark';

const NOTE = join(CORPUS_DIR, 'texte', 'note.odt');
const plateforme = zoneMarkIo.platform;
let env: TestEnv;
let app: BackendApp;
let shared: string;
let projectId: string;
let templateId: string;
const refus = (p: Promise<unknown>): Promise<any> => p.then(() => null, (e) => e);
const fichiers = () => (readdirSync(shared, { recursive: true }) as string[]).filter((f) => /\.[a-z-]+$/i.test(f)).sort();

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  shared = join(env.root, 'partage');
  mkdirSync(shared);
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'P', code: 'P', methodKey: NOTE_METHOD_KEY })).id;
  const t = await app.call('documents.importTemplate', { sourcePath: NOTE, name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  templateId = t.id;
  await app.call('documents.setFolder', { folderPath: shared });
  partage.racine = shared;
});
afterEach(() => {
  zoneMarkIo.platform = plateforme;
  retablirPartage();
  env.cleanup();
});

describe('dossier des documents coupé', () => {
  it('à chaque étape d’une production : « injoignable », jamais « illisible » ni « introuvable » ; base et fichiers d’accord après le retour', async () => {
    partage.appels = [];
    await app.call('documents.generate', { projectId, templateId, title: 'Témoin' });
    const etapes = partage.appels.length;
    expect(etapes).toBeGreaterThan(10);
    let refusees = 0;
    const messages: Record<number, string> = {};
    for (let n = 1; n <= etapes; n += 1) {
      const avant = (await app.call('documents.list', { projectId })).length;
      Object.assign(partage, { appels: [], coupeAu: n, coupe: false });
      const e = await refus(app.call('documents.generate', { projectId, templateId, title: `Coupe ${n}` }));
      Object.assign(partage, { coupeAu: 0, coupe: false });
      await app.call('documents.getFolder', {}); // « Contrôler le dossier » : un refus n'est retenu que quelques secondes sans lui
      const liste = await app.call('documents.list', { projectId });
      if (e !== null) {
        refusees += 1;
        messages[n] = e.message;
        expect(liste, `étape ${n}`).toHaveLength(avant);
      } else expect(liste, `étape ${n}`).toHaveLength(avant + 1);
      for (const d of liste) expect((await app.call('documents.get', { documentId: d.item.id })).versions.every((v) => v.intact), `étape ${n}`).toBe(true);
    }
    expect(Object.fromEntries(Object.entries(messages).filter(([, m]) => !/injoignable/.test(m) || /introuvable|illisible/.test(m)))).toEqual({});
    expect(refusees).toBeGreaterThan(5);
    await app.call('documents.generate', { projectId, templateId, title: 'Après le retour' });
    expect(fichiers().filter((f) => f.endsWith('.project-os-tmp'))).toEqual([]);
  });

  it('un document existant : lu « injoignable » pendant la coupure, intact après', async () => {
    const id = (await app.call('documents.generate', { projectId, templateId, title: 'Doc' })).document.item.id;
    partage.coupe = true;
    expect((await app.call('documents.get', { documentId: id })).workingCopy).toBe('unreachable');
    const e = await refus(app.call('documents.pathToOpen', { documentId: id }));
    expect(e?.message).toMatch(/injoignable/);
    expect(e?.message).not.toMatch(/introuvable/);
    partage.coupe = false;
    const d = await app.call('documents.get', { documentId: id });
    expect(d.workingCopy).not.toBe('unreachable');
    expect(d.versions[0]!.intact).toBe(true);
  });

  it('dossier absent d’un partage qui répond : « introuvable », et un seul fichier retiré n’accuse pas le dossier', async () => {
    const v = (await app.call('documents.generate', { projectId, templateId, title: 'Doc' })).version;
    rmSync(v.absolutePath, { force: true });
    expect(existsSync(v.absolutePath)).toBe(false);
    const e = await refus(app.call('documents.previewFile', { documentId: v.documentId }));
    expect(e?.message).toMatch(/introuvable/);
    expect(e?.message).not.toMatch(/injoignable/);
    expect((await app.call('documents.checkFolder', { folderPath: join(env.root, 'absent') })).message).toMatch(/introuvable/);
    partage.coupe = true;
    const coupe = await app.call('documents.checkFolder', { folderPath: shared });
    expect(coupe).toMatchObject({ status: 'unreachable' });
    expect(coupe.message).not.toMatch(/introuvable/);
  });

  it('copie de travail ouverte par un autre programme : dit, ancien contenu gardé, nouvel essai possible', async () => {
    const doc = (await app.call('documents.generate', { projectId, templateId, title: 'Doc' })).document;
    const copie = doc.workingPath!;
    const ancien = readFileSync(copie);
    partage.tenu = copie;
    const e = await refus(app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: NOTE, note: 'V2' }));
    if (e !== null) expect(e.message).toMatch(/ouvert par un autre programme/);
    expect(readFileSync(copie).equals(ancien)).toBe(true);
    partage.tenu = '';
    await app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: NOTE, note: 'V2' });
    expect(fichiers().filter((f) => f.endsWith('.project-os-tmp'))).toEqual([]);
  });

  it('serveur sans lien physique : document créé, puis une coupure à chaque étape ne laisse rien', async () => {
    partage.sansLien = true;
    partage.appels = [];
    await app.call('documents.generate', { projectId, templateId, title: 'Témoin' });
    const etapes = partage.appels.length;
    const avant = fichiers();
    // La publication est dans la seconde moitié des appels.
    for (let n = Math.floor(etapes / 2); n <= etapes; n += 1) {
      const connus = (await app.call('documents.list', { projectId })).length;
      Object.assign(partage, { appels: [], coupeAu: n, coupe: false });
      const e = await refus(app.call('documents.generate', { projectId, templateId, title: 'Coupe' }));
      Object.assign(partage, { coupeAu: 0, coupe: false });
      await pendingWritesOf(app.requireSession()).settle(true);
      await app.call('documents.getFolder', {});
      const liste = await app.call('documents.list', { projectId });
      expect(liste, `étape ${n}`).toHaveLength(e === null ? connus + 1 : connus);
      expect(fichiers(), `étape ${n}`).toHaveLength(avant.length + (liste.length - 1) * 2);
    }
  });

  it('produire, lire, relever, afficher les vues : seul le programme à part touche au dossier', async () => {
    const doc = (await app.call('documents.generate', { projectId, templateId, title: 'Doc' })).document;
    partage.directs = [];
    const { id } = doc.item;
    await app.call('documents.generate', { projectId, templateId, title: 'Autre' });
    await app.call('documents.importVersion', { documentId: id, sourcePath: NOTE, note: 'V2' });
    await app.call('documents.list', { projectId });
    await app.call('documents.get', { documentId: id });
    await app.call('documents.previewFile', { documentId: id });
    await app.call('documents.syncExternal', { documentId: id });
    await app.call('projects.columnValues', { projectId, keys: ['documents.review'] });
    await app.call('documents.importTemplate', { sourcePath: NOTE, name: 'Autre', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    expect(partage.directs).toEqual([]);
  });

  it('ouvrir un document reçu sous Windows : la marque « venu d’Internet » est écrite sur le fichier, jamais publiée comme un fichier', async () => {
    zoneMarkIo.platform = 'win32';
    const recu = join(env.root, 'reçu.odt');
    copyFileSync(NOTE, recu);
    writeFileSync(`${recu}:Zone.Identifier`, '[ZoneTransfer]\r\nZoneId=3\r\n');
    const doc = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: recu, title: 'Reçu' });
    Object.assign(partage, { appels: [], directs: [] });
    const { path, protectedView } = await app.call('documents.pathToOpen', { documentId: doc.item.id });
    expect(protectedView).toBe(true);
    expect(partage.directs).toEqual([]);
    expect(readFileSync(`${path}:Zone.Identifier`, 'utf8')).toContain('ZoneId=3');
    // Sous Windows, un flux ne se pose ni par un renommage ni par un lien.
    expect(partage.appels.filter((a) => /^(rename|link)/.test(a))).toEqual([]);
  });
});
