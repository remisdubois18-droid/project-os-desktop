/**
 * FMT-PPTX (UC-28) — écarts de données d'une présentation PowerPoint générée, par l'API réelle du module Documents
 * (SQLite temporaire) : génération (repères posés), modification hors application (simulée sur la copie de travail),
 * écart relu avec sa provenance, report confirmé dans la donnée de référence, écart côté données, valeur retirée,
 * repère abîmé (relecture refusée et dite : jamais d'écart deviné), texte cherchable sans repères.
 * Relance 1 : version sans aucun repère refusée (B1, jamais « valeur retirée » partout), valeur collée depuis une autre
 * présentation refusée (I2), valeur du projet portant des caractères de repère (m2).
 * Le parcours réel avec LibreOffice Impress est dans `fmt-pptx-libreoffice.test.ts`.
 */
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { adapterFor } from '../../src/backend/modules/documents/adapters';
import type { Binding } from '../../src/core/contracts/api/documents';
import { PPTX_MARKER_CHARS, valueMarkers } from '../../src/core/documents/pptx-divergence';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { editZip, readZipPart } from '../fixtures/formats/odf-builder';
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

async function generated(file = 'note.pptx', sourcePath = join(CORPUS_DIR, 'presentation', file)) {
  const t = await app.call('documents.importTemplate', { sourcePath, name: file, methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  const action = await app.call('items.create', { projectId, typeKey: 'action', title: 'Recenser les besoins' });
  const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Présentation de lancement' });
  return { g, documentId: g.document.item.id, path: g.document.workingPath!, actionRef: action.ref, actionId: action.id };
}

const MARK = new RegExp(`[${PPTX_MARKER_CHARS.source.slice(1, -1)}]`, 'u');

describe('écarts d’une présentation .pptx générée', () => {
  it('écart relu après modification hors application, avec provenance ; report confirmé dans la fiche du projet', async () => {
    const { g, documentId, path } = await generated();
    expect(g.version.absolutePath).toMatch(/\.pptx$/);
    const before = await app.call('documents.divergences', { documentId });
    expect(before).toMatchObject({ unavailable: null, divergences: [] });

    editZip(path, (x, name) => (name === 'ppt/slides/slide1.xml' ? x.replace('Moderniser l’intranet', 'Objectif revu en séance') : x));
    expect(await app.call('documents.syncExternal', { projectId })).toEqual([{ documentId, ref: 'N-1', version: 2 }]);
    const div = await app.call('documents.divergences', { documentId });
    expect(div.unavailable).toBeNull();
    expect(div.version).toBe(2);
    expect(div.baseVersion).toBe(1);
    expect(div.divergences).toHaveLength(1);
    expect(div.divergences[0]).toMatchObject({
      key: 'objectif',
      kind: 'document_changed',
      documentValue: 'Objectif revu en séance',
      generatedValue: 'Moderniser l’intranet',
      referenceValue: 'Moderniser l’intranet',
      provenance: 'Champ « Objectif » du projet PRJ « Refonte intranet »',
      applicable: true,
    });
    // Aucune correction silencieuse : la donnée ne change qu'au report confirmé.
    expect((await app.call('projects.get', { id: projectId })).project.fields.objectif).toBe('Moderniser l’intranet');
    const after = await app.call('documents.applyDivergence', { documentId, versionId: div.versionId, key: 'objectif' });
    expect(after.issues).toEqual([]);
    expect((await app.call('projects.get', { id: projectId })).project.fields.objectif).toBe('Objectif revu en séance');
    expect(after.divergences.divergences).toEqual([]);
  });

  it('cellule d’une liste modifiée (tableau de diapositive) et valeur des notes de l’orateur : écarts relus', async () => {
    const { documentId, path, actionRef, actionId } = await generated();
    editZip(path, (x, name) =>
      name === 'ppt/slides/slide2.xml' ? x.replace('Recenser les besoins', 'Recenser et prioriser') : name === 'ppt/notesSlides/notesSlide1.xml' ? x.replace('>N-1<', '>N-1 bis<') : x,
    );
    await app.call('documents.syncExternal', { projectId });
    const div = await app.call('documents.divergences', { documentId });
    expect(div.unavailable).toBeNull();
    const byKey = Object.fromEntries(div.divergences.map((d) => [d.key, d]));
    expect(Object.keys(byKey).sort()).toEqual([`actions[${actionRef}].titre`, 'reference'].sort());
    expect(byKey[`actions[${actionRef}].titre`]).toMatchObject({ kind: 'document_changed', documentValue: 'Recenser et prioriser', itemId: actionId });
    expect(byKey['reference']).toMatchObject({ kind: 'document_changed', documentValue: 'N-1 bis' });
  });

  it('donnée de référence modifiée, document inchangé : écart côté données ; valeur retirée du document avec ses repères : dite retirée', async () => {
    const { documentId, path } = await generated();
    const p = (await app.call('projects.get', { id: projectId })).project;
    await app.call('projects.update', { id: projectId, rev: p.rev, fields: { objectif: 'Objectif du comité' } });
    let div = await app.call('documents.divergences', { documentId });
    expect(div.divergences.map((d) => [d.key, d.kind, d.documentValue, d.referenceValue])).toEqual([['objectif', 'data_changed', 'Moderniser l’intranet', 'Objectif du comité']]);

    // La valeur « Projet » (titre) effacée avec ses repères (sélection de toute la valeur et suppression dans l'éditeur).
    editZip(path, (x, name) => (name === 'ppt/slides/slide1.xml' ? x.replace(/<a:r>(?:(?!<a:r>).)*?<a:t>[\u{E0000}-\u{E007F}]+<\/a:t><\/a:r><a:r>(?:(?!<a:r>).)*?<a:t>Refonte intranet<\/a:t><\/a:r><a:r>(?:(?!<a:r>).)*?<a:t>[\u{E0000}-\u{E007F}]+<\/a:t><\/a:r>/u, '') : x));
    await app.call('documents.syncExternal', { projectId });
    div = await app.call('documents.divergences', { documentId });
    expect(div.unavailable).toBeNull();
    expect(div.divergences.find((d) => d.key === 'projet')).toMatchObject({ kind: 'removed_from_document', documentValue: null });
  });

  it('repère abîmé dans l’éditeur : relecture refusée et dite, aucun écart inventé, aucun report possible', async () => {
    const { documentId, path } = await generated();
    // Fin du repère de l'objectif effacée (la valeur et la suite de la phrase ont été retapées par-dessus).
    editZip(path, (x, name) => (name === 'ppt/slides/slide1.xml' ? x.replace(/(Moderniser l’intranet<\/a:t><\/a:r><a:r>(?:(?!<a:t>).)*<a:t>)[\u{E0000}-\u{E007F}]+/u, '$1') : x));
    await app.call('documents.syncExternal', { projectId });
    const div = await app.call('documents.divergences', { documentId });
    expect(div.divergences).toEqual([]);
    expect(div.unavailable).toMatch(/n’a pas pu être relu/);
    expect(div.unavailable).toMatch(/objectif/);
    expect(div.unavailable).toMatch(/Diapositive 1/);
    await expect(app.call('documents.applyDivergence', { documentId, versionId: div.versionId, key: 'objectif' })).rejects.toThrow();
    // Relance 1 : le repère coupé ne retire pas le texte de la version de la recherche.
    expect(adapterFor(path).read(path).text).toContain('Objectif : Moderniser l’intranet');
  });

  it('texte cherchable sans repère ; aperçu et texte relu identiques au texte visible', async () => {
    const { documentId, path } = await generated();
    expect(readZipPart(path, 'ppt/slides/slide1.xml')).toMatch(MARK);
    const text = adapterFor(path).read(path).text;
    expect(text).toContain('Objectif : Moderniser l’intranet');
    expect(text).not.toMatch(MARK);
    expect((await app.call('documents.search', { projectId, query: 'Moderniser l’intranet' })).map((h) => h.document.item.id)).toContain(documentId);
  });

  it('modèle .potx et diaporama .ppsx : la présentation produite est relue elle aussi', async () => {
    for (const file of ['note.potx', 'note.ppsx']) {
      const { documentId, path } = await generated(file);
      editZip(path, (x, name) => (name === 'ppt/slides/slide1.xml' ? x.replace('Moderniser l’intranet', `Revu ${file}`) : x));
      await app.call('documents.syncExternal', { projectId });
      const div = await app.call('documents.divergences', { documentId });
      expect(div.divergences.find((d) => d.key === 'objectif')).toMatchObject({ kind: 'document_changed', documentValue: `Revu ${file}` });
    }
  });
  it('modèle qui porte d’anciens repères (présentation produite réimportée) : retirés, jamais relus comme des valeurs', async () => {
    const source = join(env.root, 'ancienne.pptx');
    copyFileSync(join(CORPUS_DIR, 'presentation', 'note.pptx'), source);
    const [open, close] = valueMarkers('pos:statut', 'aaaaaaaaaaaa');
    editZip(source, (x, name) => (name === 'ppt/slides/slide1.xml' ? x.replace('<a:t>Objectif : </a:t>', `<a:t>Objectif ${open}ancien statut${close}: </a:t>`) : x));
    const { documentId, path } = await generated('ancienne.pptx', source);
    expect(await app.call('documents.divergences', { documentId })).toMatchObject({ unavailable: null, divergences: [] });
    expect(adapterFor(path).read(path).text).toContain('Objectif ancien statut: Moderniser l’intranet');
  });
  it('effet voisin (B3, reprise des valeurs) : la valeur saisie dans la présentation devient reprenable ; la donnée du projet n’est pas touchée', async () => {
    const { g, documentId, path } = await generated();
    editZip(path, (x, name) => (name === 'ppt/slides/slide1.xml' ? x.replace('Moderniser l’intranet', 'Objectif revu en séance') : x));
    await app.call('documents.syncExternal', { projectId });
    const plan = await app.call('documents.reusePlan', { projectId, templateId: g.document.templateId!, documentId, fromDocumentId: documentId } as never);
    const line = (plan as { slots: { key: string; state: string; value: unknown }[] }).slots.find((l) => l.key === 'objectif');
    expect(line).toMatchObject({ state: 'will', value: 'Objectif revu en séance' });
    expect((await app.call('projects.get', { id: projectId })).project.fields.objectif).toBe('Moderniser l’intranet');
  });

  it('B1 : version sans aucun repère (générée avant FMT-PPTX, ou repères retirés par l’éditeur) : refusée et dite, jamais « valeur retirée »', async () => {
    const { g, documentId, path } = await generated();
    // Tous les repères retirés de toutes les parties (ce que contient une présentation générée avant FMT-PPTX).
    editZip(path, (x) => x.replace(/[\u{E0000}-\u{E007F}]/gu, ''));
    expect(readZipPart(path, 'ppt/slides/slide1.xml')).not.toMatch(MARK);
    await app.call('documents.syncExternal', { projectId });
    const div = await app.call('documents.divergences', { documentId });
    expect(div.divergences).toEqual([]);
    expect(div.unavailable).toMatch(/Aucun repère dans cette présentation/);
    expect(div.unavailable).toMatch(/Régénérez-la/);
    await expect(app.call('documents.applyDivergence', { documentId, versionId: div.versionId, key: 'objectif' })).rejects.toThrow();
    // Reprise des valeurs (B3) : rien à reprendre de ce document, aucune valeur « absente du document d'origine » inventée.
    const plan = await app.call('documents.reusePlan', { projectId, templateId: g.document.templateId!, documentId, fromDocumentId: documentId } as never);
    const line = (plan as { slots: { key: string; state: string; reason?: string }[] }).slots.find((l) => l.key === 'objectif');
    expect(line?.state).not.toBe('will');
    expect(JSON.stringify(plan)).not.toMatch(/n’a plus de valeur/);
    // Le refus ne porte que sur la relecture des valeurs : le texte de la version reste cherchable.
    expect(adapterFor(path).read(path).text).toContain('Objectif : Moderniser l’intranet');
    expect((await app.call('documents.search', { projectId, query: 'Moderniser l’intranet' })).map((h) => h.document.item.id)).toContain(documentId);
  });

  it('I2 : valeur repérée collée depuis une autre présentation générée : relecture refusée et dite, aucune valeur étrangère retenue', async () => {
    const first = await generated();
    const other = await generated();
    const slide = readZipPart(other.path, 'ppt/slides/slide1.xml');
    const triple = /<a:r>(?:(?!<a:r>).)*?<a:t>[\u{E0000}-\u{E007F}]+<\/a:t><\/a:r><a:r>(?:(?!<a:r>).)*?<a:t>Moderniser l’intranet<\/a:t><\/a:r><a:r>(?:(?!<a:r>).)*?<a:t>[\u{E0000}-\u{E007F}]+<\/a:t><\/a:r>/u.exec(slide)![0];
    const pasted = triple.replace('Moderniser l’intranet', 'Objectif d’un autre projet');
    editZip(first.path, (x, name) => (name === 'ppt/slides/slide1.xml' ? x.replace('<a:t>Responsable : </a:t></a:r>', `<a:t>Responsable : </a:t></a:r>${pasted}`) : x));
    await app.call('documents.syncExternal', { projectId });
    const div = await app.call('documents.divergences', { documentId: first.documentId });
    expect(div.divergences).toEqual([]);
    expect(div.unavailable).toMatch(/autre présentation/);
    expect(div.unavailable).toMatch(/objectif/);
    expect(div.unavailable).toMatch(/Diapositive 1/);
  });

  it('m2 : valeur du projet portant des caractères de repère (texte copié d’une présentation) : aucun repère forgé, relecture possible', async () => {
    const [open, close] = valueMarkers('pos:statut', '0123456789ab');
    const p = (await app.call('projects.get', { id: projectId })).project;
    await app.call('projects.update', { id: projectId, rev: p.rev, fields: { objectif: `Objectif ${open}forgé${close} copié` } });
    const { documentId } = await generated();
    const div = await app.call('documents.divergences', { documentId });
    expect(div.unavailable).toBeNull();
    expect(div.divergences.map((d) => d.key)).not.toContain('statut');
    // Limite écrite (fiche, relance 1) : la donnée de référence garde les caractères retirés à la pose ; l'écart de forme
    // est montré, jamais caché, et son report nettoie la donnée.
    expect(div.divergences.map((d) => [d.key, d.kind, d.documentValue])).toEqual([['objectif', 'document_changed', 'Objectif forgé copié']]);
  });
});
