/**
 * B2 (UC-25) — génération avec les valeurs des champs du document, API réelle (base temporaire) : un type « Document »
 * à champ obligatoire rend la génération impossible sans `fields` ; avec `fields`, tout passe par le contrôle du noyau.
 */
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { readPart } from '../fixtures/documents/docx-builder';
import { CHAMPS_BINDINGS, champsMethod, NOTE_METHOD_KEY, writeChampsDocx } from '../fixtures/modeles-champs/method';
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

  it('(d) régénération avec documentId : fields est ignoré (constaté, dit en Limites)', async () => {
    const g = await app.call('documents.generate', { projectId, templateId, title: 'Note 1', fields: valid });
    const again = await app.call('documents.generate', { projectId, templateId, documentId: g.document.item.id, fields: { ...valid, nature: 'info' } });
    const item = await app.call('items.get', { id: g.document.item.id });
    expect(again.version.version).toBe(2);
    expect(item.fields.nature).toBe('decision');
  });
});
