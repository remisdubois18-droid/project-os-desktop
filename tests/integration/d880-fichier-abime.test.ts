/** D-880 (fichier abîmé) et D-881 (reprendre une version) : aucune version n'est effacée, et la version en cours reste lisible. */
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding, DocumentDetail } from '../../src/core/contracts/api/documents';
import { editDocx, readPart, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } })).id;
});
afterEach(() => env.cleanup());

const docx = (header: string) => readFileSync(writeDocx(join(env.root, 'source.docx'), undefined, header));
const get = (d: DocumentDetail) => app.call('documents.get', { documentId: d.item.id });
const versions = async (d: DocumentDetail) => (await get(d)).versions.map((v) => [v.version, v.source, v.note]);
const working = (d: DocumentDetail) => readFileSync(d.workingPath!);
const relire = (d: DocumentDetail, keepDamaged?: boolean) => app.call('documents.syncExternal', { documentId: d.item.id, ...(keepDamaged ? { keepDamaged } : {}) });
const auto = () => app.call('documents.syncExternal', { projectId, automatic: true });
const nouveau = (header = 'Premier') => {
  writeDocx(join(env.root, 'Note.docx'), undefined, header);
  return app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: join(env.root, 'Note.docx'), title: 'Note' });
};
const resume = async (d: DocumentDetail, number: number) => {
  const { versions: all } = await get(d);
  return app.call('documents.resumeVersion', { documentId: d.item.id, versionId: all[number - 1]!.id, currentId: all.at(-1)!.id });
};
async function modele() {
  const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Modèle.docx')), name: 'Modèle', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  return app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
}
/** Document dont le fichier vient d'être coupé en deux. */
async function abime() {
  const d = await nouveau();
  const juste = working(d);
  const casse = juste.subarray(0, juste.length / 2);
  writeFileSync(d.workingPath!, casse);
  return { d, juste, casse };
}

describe('D-880 : un fichier abîmé ne devient pas la version en cours', () => {
  it('le relevé automatique le laisse où il est, sans version ni erreur, et l’écran le dit', async () => {
    const { d, casse } = await abime();
    expect(await auto()).toEqual([]);
    expect(working(d)).toEqual(casse);
    expect((await get(d)).workingCopy).toBe('damaged');
    expect((await app.call('documents.list', { projectId }))[0]!.workingCopy).toBe('damaged');
    expect(await versions(d)).toHaveLength(1);
  });

  it('une demande explicite est refusée ; « Enregistrer quand même » le garde comme version', async () => {
    const { d, casse } = await abime();
    await expect(relire(d)).rejects.toMatchObject({ code: 'CONFLICT', details: { damagedCopy: true } });
    expect(await versions(d)).toHaveLength(1);
    expect(await relire(d, true)).toMatchObject([{ version: 2 }]);
    expect(await versions(d)).toEqual([[1, 'imported', null], [2, 'external', 'Fichier abîmé, gardé tel quel']]);
    expect(working(d)).toEqual(casse);
    expect((await get(d)).workingCopy).toBe('unchanged');
    // La personne l'a voulu : la suite ne refuse plus rien.
    writeFileSync(d.workingPath!, 'encore autre chose');
    expect(await relire(d)).toMatchObject([{ version: 3 }]);
  });

  it('le fichier fini d’arriver est relevé comme une modification ordinaire', async () => {
    const { d } = await abime();
    await auto();
    writeFileSync(d.workingPath!, docx('Arrivé en entier'));
    expect(await auto()).toMatchObject([{ version: 2 }]);
  });

  it('« Rétablir » garde le fichier abîmé, puis remet la version d’avant', async () => {
    const { d, juste, casse } = await abime();
    const after = await resume(d, 1);
    expect(after.workingCopy).toBe('unchanged');
    expect(working(d)).toEqual(juste);
    expect(await versions(d)).toEqual([[1, 'imported', null], [2, 'external', 'Fichier abîmé, gardé tel quel'], [3, 'imported', 'Reprise de la version 1']]);
    const kept = await app.call('documents.pathToOpen', { documentId: d.item.id, versionId: after.versions[1]!.id });
    expect(readFileSync(kept.path)).toEqual(casse);
  });

  it('une génération ou un import gardent d’abord le fichier abîmé', async () => {
    const t = await modele();
    const { d } = await abime();
    await app.call('documents.generate', { projectId, templateId: t.id, documentId: d.item.id });
    expect((await versions(d)).map((v) => v[1])).toEqual(['imported', 'external', 'generated']);
    writeFileSync(d.workingPath!, '');
    await app.call('documents.importVersion', { documentId: d.item.id, sourcePath: writeDocx(join(env.root, 'suite.docx')) });
    expect((await versions(d)).map((v) => v[1])).toEqual(['imported', 'external', 'generated', 'external', 'imported']);
    expect((await get(d)).workingCopy).toBe('unchanged');
  });

  it('archiver est refusé : la version en cours deviendrait le fichier abîmé', async () => {
    const { d } = await abime();
    await expect(app.call('documents.setArchived', { documentId: d.item.id, archived: true })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect((await get(d)).archived).toBe(false);
    expect(await versions(d)).toHaveLength(1);
  });

  it('un fichier qui se lit de nouveau n’est jamais remplacé par « Rétablir »', async () => {
    const { d } = await abime();
    // Fabriqué une seule fois : le fichier porte son heure de fabrication.
    const entier = docx('Arrivé en entier');
    writeFileSync(d.workingPath!, entier);
    await expect(resume(d, 1)).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await versions(d)).toHaveLength(1);
    expect(working(d)).toEqual(entier);
  });

  it('ses valeurs ne se reprennent pas tant qu’il n’est pas rétabli', async () => {
    const t = await modele();
    const { document: d } = await app.call('documents.generate', { projectId, templateId: t.id, documentId: (await nouveau()).item.id });
    const plan = () => app.call('documents.reusePlan', { projectId, templateId: t.id, fromDocumentId: d.item.id, documentId: d.item.id });
    await expect(plan()).resolves.toMatchObject({ mode: 'previous' });
    writeFileSync(d.workingPath!, working(d).subarray(0, 900));
    await expect(plan()).rejects.toMatchObject({ code: 'CONFLICT', details: { damagedCopy: true } });
  });

  it('un document protégé par un mot de passe n’est pas abîmé : il est relevé comme avant', async () => {
    const d = await nouveau();
    writeFileSync(d.workingPath!, Buffer.concat([Buffer.from('d0cf11e0a1b11ae1', 'hex'), Buffer.alloc(4000, 3)]));
    expect((await get(d)).workingCopy).toBe('modified');
    expect(await auto()).toMatchObject([{ version: 2 }]);
  });
});

describe('D-881 : reprendre une version', () => {
  async function deux() {
    const d = await nouveau('Premier');
    const premier = working(d);
    writeFileSync(d.workingPath!, docx('Deuxième'));
    await relire(d);
    return { d, premier };
  }

  it('le contenu repris devient une version nouvelle ; les autres restent, la recherche le trouve', async () => {
    const { d, premier } = await deux();
    const after = await resume(d, 1);
    expect(after.currentVersion).toBe(3);
    expect(working(d)).toEqual(premier);
    expect(after.versions[2]).toMatchObject({ source: 'imported', note: 'Reprise de la version 1', resumedFrom: after.versions[0]!.id, intact: true });
    expect(after.versions.map((v) => v.intact)).toEqual([true, true, true]);
    expect(after.versions[2]!.sha256).toBe(after.versions[0]!.sha256);
  });

  it('une modification pas encore enregistrée est gardée d’abord', async () => {
    const { d, premier } = await deux();
    writeFileSync(d.workingPath!, docx('Troisième'));
    await resume(d, 1);
    expect((await versions(d)).map((v) => v[1])).toEqual(['imported', 'external', 'external', 'imported']);
    expect(working(d)).toEqual(premier);
  });

  it('refus : une version arrivée depuis, la version en cours elle-même, une version d’un autre document', async () => {
    const { d } = await deux();
    const { versions: all } = await get(d);
    await expect(app.call('documents.resumeVersion', { documentId: d.item.id, versionId: all[0]!.id, currentId: all[0]!.id })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(resume(d, 2)).rejects.toMatchObject({ code: 'VALIDATION' });
    const autre = await nouveau('Autre');
    await expect(app.call('documents.resumeVersion', { documentId: d.item.id, versionId: autre.versions[0]!.id, currentId: all[1]!.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(await versions(d)).toHaveLength(2);
  });

  it('refus dans un document archivé', async () => {
    const { d } = await deux();
    await app.call('documents.setArchived', { documentId: d.item.id, archived: true });
    await expect(resume(d, 1)).rejects.toMatchObject({ code: expect.any(String) });
    expect(await versions(d)).toHaveLength(2);
  });

  it('les écarts d’une version reprise se comparent aux données de sa génération, pas à la plus récente', async () => {
    const t = await modele();
    const g = await app.call('documents.generate', { projectId, templateId: t.id, documentId: (await nouveau()).item.id });
    const d = g.document;
    await app.call('projects.update', { id: projectId, rev: (await app.call('projects.get', { id: projectId })).project.rev, fields: { objectif: 'Autre objectif' } });
    await app.call('documents.generate', { projectId, templateId: t.id, documentId: d.item.id });
    expect((await app.call('documents.divergences', { documentId: d.item.id })).baseVersion).toBe(3);
    await resume(d, 2);
    const report = await app.call('documents.divergences', { documentId: d.item.id });
    expect(report).toMatchObject({ version: 4, baseVersion: 2 });
    expect(report.divergences.map((x) => x.key)).toEqual(['objectif']);
    // Une reprise de reprise remonte au même départ.
    const copie = join(env.root, 'retouche.docx');
    copyFileSync(d.workingPath!, copie);
    editDocx(copie, (xml) => xml.replace('Généré le', 'Écrit le'));
    writeFileSync(d.workingPath!, readFileSync(copie));
    await relire(d);
    // La retouche suit la version reprise : l'objectif, que personne n'a touché dans le fichier, ne se reporte pas dans le projet.
    const retouche = await app.call('documents.divergences', { documentId: d.item.id });
    expect(retouche).toMatchObject({ version: 5, baseVersion: 2 });
    expect(retouche.divergences.map((x) => [x.key, x.kind, x.applicable])).toEqual([['objectif', 'data_changed', false]]);
    await resume(d, 4);
    expect((await app.call('documents.divergences', { documentId: d.item.id })).baseVersion).toBe(2);
    expect(readPart(d.workingPath!)).toContain('Généré le');
  });
});
