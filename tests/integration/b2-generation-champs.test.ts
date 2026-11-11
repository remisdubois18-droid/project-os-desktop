/**
 * B2 (UC-25) — génération avec les valeurs des champs du document, API réelle (base temporaire) : un type « Document »
 * à champ obligatoire rend la génération impossible sans `fields` ; avec `fields`, tout passe par le contrôle du noyau.
 */
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import { p, readPart, writeDocx } from '../fixtures/documents/docx-builder';
import { CHAMPS_BINDINGS, champsMethod, NOTE_METHOD_KEY } from '../fixtures/modeles-champs/method';
import { writeChampsDocx } from '../fixtures/modeles-champs/docx';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let templateId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: champsMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte', code: 'PRJ', methodKey: NOTE_METHOD_KEY })).id;
  const t = await app.call('documents.importTemplate', { sourcePath: writeChampsDocx(join(env.root, 'Note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: CHAMPS_BINDINGS });
  templateId = (await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id })).id;
});
afterEach(() => env.cleanup());

const valid = { nature: 'decision', confidentiel: false, montant: 0, echeance: '2026-12-01', redacteur: 'Camille' };

describe('generate avec les valeurs des champs', () => {
  it('(a) caractérisation : sans fields, un champ obligatoire refuse la création (VALIDATION fields.nature)', async () => {
    await expect(app.call('documents.generate', { projectId, templateId, title: 'Sans valeurs' })).rejects.toMatchObject({
      code: 'VALIDATION',
      details: expect.arrayContaining([expect.objectContaining({ path: 'fields.nature' })]),
    });
  });

  it('(b) avec fields valides : document créé, valeurs dans l’élément et dans le fichier, aucune valeur absente', async () => {
    const g = await app.call('documents.generate', { projectId, templateId, title: 'Note 1', fields: valid });
    expect(g.document.item.fields).toMatchObject({ nature: 'decision', confidentiel: false, montant: 0, echeance: '2026-12-01' });
    expect(g.report.missing).toEqual([]);
    const xml = readPart(g.version.absolutePath);
    expect(xml).toContain('Décision');
    expect(xml).toContain('Camille');
    expect(xml).toContain('Refonte');
  });

  it('(c) valeur hors bornes, option inconnue, champ calculé fourni : VALIDATION, aucun document, aucun fichier, référence non consommée', async () => {
    const before = await app.call('items.list', { projectId });
    const docsDir = join(env.workspacesDir, 'ws', 'files', 'documents');
    const filesBefore = existsSync(docsDir) ? readdirSync(docsDir).sort() : [];
    for (const bad of [{ ...valid, montant: 5000 }, { ...valid, nature: 'autre' }, { ...valid, double: 3 }]) {
      await expect(app.call('documents.generate', { projectId, templateId, title: 'Refus', fields: bad })).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    expect(await app.call('items.list', { projectId })).toEqual(before);
    expect(existsSync(docsDir) ? readdirSync(docsDir).sort() : []).toEqual(filesBefore);
    const next = await app.call('documents.generate', { projectId, templateId, title: 'Premier', fields: valid });
    expect(next.document.item.ref).toBe('N-1');
  });

  it('(c bis) référence à un élément d’un autre projet : refusée par le serveur sous le champ, aucun document créé', async () => {
    const autre = await app.call('projects.create', { name: 'Autre', code: 'AUT', methodKey: NOTE_METHOD_KEY });
    const ailleurs = await app.call('items.create', { projectId: autre.id, typeKey: 'action', title: 'Ailleurs' });
    const ici = await app.call('items.create', { projectId, typeKey: 'action', title: 'Ici' });
    const before = await app.call('items.list', { projectId });
    await expect(app.call('documents.generate', { projectId, templateId, title: 'Réf', fields: { ...valid, action_liee: ailleurs.id } })).rejects.toMatchObject({
      code: 'VALIDATION',
      details: expect.arrayContaining([expect.objectContaining({ path: 'fields.action_liee' })]),
    });
    expect(await app.call('items.list', { projectId })).toEqual(before);
    const ok = await app.call('documents.generate', { projectId, templateId, title: 'Réf', fields: { ...valid, action_liee: ici.id } });
    expect(ok.document.item.fields.action_liee).toBe(ici.id);
  });

  it('(d) régénération avec documentId : fields est ignoré (constaté, dit en Limites)', async () => {
    const g = await app.call('documents.generate', { projectId, templateId, title: 'Note 1', fields: valid });
    const again = await app.call('documents.generate', { projectId, templateId, documentId: g.document.item.id, fields: { ...valid, nature: 'info' } });
    const item = await app.call('items.get', { id: g.document.item.id });
    expect(again.version.version).toBe(2);
    expect(item.fields.nature).toBe('decision');
  });
});


/* ------------------------------------------------------------------ Étape 4 : les deux marches à suivre, gestes exécutés */

describe('marche à suivre affichée par le panneau des champs (gestes exécutés de bout en bout)', () => {
  it('méthode de l’espace : nouvelle version, champ rendu obligatoire, publication, projet passé à cette version — sans copie', async () => {
    // Le modèle publié exige déjà « nature ». « Échéance » devient obligatoire dans une nouvelle version de la même méthode.
    const draft = await app.call('methods.createDraft', { from: { key: NOTE_METHOD_KEY, version: '1.0.0' } });
    expect(draft).toMatchObject({ key: NOTE_METHOD_KEY, version: '1.1.0', status: 'draft' });
    const def = structuredClone(draft.definition);
    def.objectTypes.find((t) => t.key === 'note')!.fields.find((f) => f.key === 'echeance')!.required = true;
    await app.call('methods.updateDraft', { key: NOTE_METHOD_KEY, version: '1.1.0', definition: def });
    await app.call('methods.publish', { key: NOTE_METHOD_KEY, version: '1.1.0' });
    const project = await app.call('projects.get', { id: projectId });
    await app.call('projects.migrate', { id: projectId, rev: project.project.rev, toVersion: '1.1.0' });
    // Les réglages suivent la version du projet : sans l’échéance, la génération est refusée ; avec, elle réussit.
    await expect(app.call('documents.generate', { projectId, templateId, title: 'Sans échéance', fields: { nature: 'info', confidentiel: true } })).rejects.toMatchObject({
      code: 'VALIDATION',
      details: expect.arrayContaining([expect.objectContaining({ path: 'fields.echeance' })]),
    });
    const ok = await app.call('documents.generate', { projectId, templateId, title: 'Avec échéance', fields: { nature: 'info', confidentiel: true, echeance: '2026-12-01' } });
    expect(ok.document.item.fields.echeance).toBe('2026-12-01');
    // Le modèle publié garde sa version validée (1.0.0) : ce que le panneau montrerait pour lui.
    const detail = await app.call('documents.getTemplate', { templateId });
    expect(detail.versions[0]!.validatedMethodVersion).toBe('1.0.0');
  });

  it('méthode fournie : copie de la méthode, champ obligatoire dans la copie, publication, projet passé à la copie, modèle copié vers la copie, liens à refaire', async () => {
    const methods = await app.call('methods.list');
    const builtin = methods.filter((m) => m.key === 'builtin.simple').sort((a, b) => a.version.localeCompare(b.version, undefined, { numeric: true })).at(-1)!;
    const simple = await app.call('projects.create', { name: 'Gamma', code: 'GAM', methodKey: 'builtin.simple' });
    const slotsBody = [p('Projet : {{projet}}'), p('Rédacteur : {{redacteur}}'), p('Échéance : {{echeance}}'), '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>'].join('');
    const catalog = await app.call('documents.sources', { methodKey: 'builtin.simple', typeKey: 'document' });
    const link = (slot: string, source: string): Binding => ({ slot, kind: 'scalar', source, label: catalog.scalars.find((x) => x.source === source)!.label }) as Binding;
    const bindings: Binding[] = [link('projet', 'project.name'), link('redacteur', 'doc.fields.redacteur'), link('echeance', 'doc.fields.echeance')];
    const original = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Doc.docx'), slotsBody, 'x'), name: 'Document simple', methodKey: 'builtin.simple', typeKey: 'document' });
    await app.call('documents.setBindings', { versionId: original.versions[0]!.id, bindings });
    await app.call('documents.publishTemplateVersion', { versionId: original.versions[0]!.id });
    // « La copier dans Méthodes » : la copie reçoit un autre nom et une autre clé.
    const copy = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: builtin.version }, name: 'Projet simple (documents exigés)' });
    expect(copy.key).not.toBe('builtin.simple');
    expect(copy.key.startsWith('builtin.')).toBe(false);
    const def = structuredClone(copy.definition);
    def.objectTypes.find((t) => t.key === 'document')!.fields.find((f) => f.key === 'redacteur')!.required = true;
    await app.call('methods.updateDraft', { key: copy.key, version: copy.version, definition: def });
    await app.call('methods.publish', { key: copy.key, version: copy.version });
    // « Passer les projets à la copie » (projects.migrate avec toKey).
    await app.call('projects.migrate', { id: simple.id, rev: simple.rev, toVersion: copy.version, toKey: copy.key });
    // SM-19 (ARB-E-06) : le modèle de la méthode d’origine sert le projet passé à la copie (assertion d’avant : génération refusée).
    await expect(app.call('documents.generate', { projectId: simple.id, templateId: original.id, title: 'Ancien', fields: { redacteur: 'Camille' } })).resolves.toBeDefined();
    // « Copier les modèles vers la copie » : les liens ne sont pas repris, il faut les refaire.
    const moved = await app.call('documents.copyTemplate', { templateId: original.id, name: 'Document simple (copie)', methodKey: copy.key, typeKey: 'document' });
    expect(moved.versions[0]!.bindings).toEqual([]);
    await app.call('documents.setBindings', { versionId: moved.versions[0]!.id, bindings });
    await app.call('documents.publishTemplateVersion', { versionId: moved.versions[0]!.id });
    await expect(app.call('documents.generate', { projectId: simple.id, templateId: moved.id, title: 'Sans rédacteur' })).rejects.toMatchObject({
      code: 'VALIDATION',
      details: expect.arrayContaining([expect.objectContaining({ path: 'fields.redacteur' })]),
    });
    const ok = await app.call('documents.generate', { projectId: simple.id, templateId: moved.id, title: 'Avec rédacteur', fields: { redacteur: 'Camille' } });
    expect(ok.document.item.fields.redacteur).toBe('Camille');
  });
});
