/**
 * Colonnes calculées par un module dans les vues génériques (écarts EC-09, EC-16), par l'API réelle (SQLite
 * temporaire) : niveau de risque identique au registre du module et mis à jour après une modification, signal
 * « à examiner » d'un document validé puis modifié hors application, colonne inconnue sans valeur, vue qui cite une
 * colonne ne concernant aucun de ses types refusée à l'import de la méthode.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import type { MethodDefinition, ViewDef } from '../../src/core/contracts/method';
import { editDocx, setControlText, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

const registre: ViewDef = { key: 'registre', label: 'Registre', kind: 'list', typeKeys: ['risque'], columns: ['ref', 'title', 'risks.level'] };

function withView(def: MethodDefinition, view: ViewDef): MethodDefinition {
  return { ...def, views: [...def.views, view] };
}

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

describe('niveau de risque dans les vues (EC-09)', () => {
  it('même niveau que le registre du module, pour tous les états ; mis à jour après modification ; rien pour les autres objets', async () => {
    const def = withView(pilotageSimpleMethod(), registre);
    await app.call('methods.importDefinition', { definition: def });
    const projectId = (await app.call('projects.create', { name: 'Pilotage', methodKey: def.key })).id;
    const r1 = await app.call('items.create', { projectId, typeKey: 'risque', title: 'Retard fournisseur', fields: { probabilite: 'probable', impact: 'fort' } });
    const r2 = await app.call('items.create', { projectId, typeKey: 'risque', title: 'Absence', fields: { probabilite: 'rare' } });
    const action = await app.call('items.create', { projectId, typeKey: 'action', title: 'Relancer' });

    const values = await app.call('projects.columnValues', { projectId, keys: ['risks.level', 'documents.review', 'inconnu.valeur'] });
    const register = await app.call('risks.register', { projectId, scope: 'all' });
    expect(register.rows.find((r) => r.id === r1.id)!.level?.label).toBe('Élevé');
    expect(values['risks.level']![r1.id]).toMatchObject({ text: 'Élevé', sort: 9, color: register.rows.find((r) => r.id === r1.id)!.level!.color });
    expect(values['risks.level']![r2.id]).toMatchObject({ text: 'Non coté', sort: null });
    expect(values['risks.level']![action.id]).toBeUndefined();
    expect(values['documents.review']).toEqual({});
    expect(values['inconnu.valeur']).toEqual({});

    await app.call('items.update', { id: r1.id, rev: r1.rev, fields: { impact: 'critique' } });
    const after = await app.call('projects.columnValues', { projectId, keys: ['risks.level'] });
    expect(after['risks.level']![r1.id]).toMatchObject({ text: 'Critique', sort: 12 });
  });

  it('clé invalide refusée ; vue qui cite le niveau pour un type non concerné refusée à l’import de la méthode', async () => {
    await expect(app.call('projects.columnValues', { projectId: 'x', keys: ['titre'] })).rejects.toMatchObject({ code: 'VALIDATION' });
    const bad = withView(pilotageSimpleMethod(), { key: 'actions', label: 'Actions', kind: 'list', typeKeys: ['action'], columns: ['title', 'risks.level'] });
    await expect(app.call('methods.importDefinition', { definition: bad })).rejects.toMatchObject({
      code: 'VALIDATION',
      details: expect.arrayContaining([expect.objectContaining({ message: 'La colonne « Niveau de risque » ne concerne aucun type affiché par la vue « Actions ».' })]),
    });
  });
});

describe('document à examiner dans les vues (EC-16)', () => {
  it('document validé puis modifié hors application : « Version 2 à examiner » ; plus rien après revalidation', async () => {
    await app.call('methods.importDefinition', { definition: noteMethod() });
    const projectId = (await app.call('projects.create', { name: 'Refonte', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser' } })).id;
    const imported = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: imported.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
    const t = await app.call('documents.publishTemplateVersion', { versionId: imported.versions[0]!.id });
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Note de lancement' });
    let item = await app.call('items.transition', { id: g.document.item.id, rev: g.document.item.rev, to: 'a_valider' });
    item = await app.call('items.transition', { id: item.id, rev: item.rev, to: 'validee' });
    expect((await app.call('projects.columnValues', { projectId, keys: ['documents.review'] }))['documents.review']).toEqual({});

    editDocx(g.document.workingPath!, (x, name) => (name === 'word/document.xml' ? setControlText(x, 'pos:objectif', 'Retouché après validation') : x));
    await app.call('documents.syncExternal', { documentId: item.id });
    const values = await app.call('projects.columnValues', { projectId, keys: ['documents.review'] });
    expect(values['documents.review']![item.id]).toEqual({
      text: 'Version 2 à examiner',
      sort: 'Version 2 à examiner',
      tone: 'warning',
      color: null,
      detail: 'Version 2 postérieure à la version au statut « Validée ».',
    });

    item = await app.call('items.transition', { id: item.id, rev: item.rev, to: 'brouillon' });
    expect((await app.call('projects.columnValues', { projectId, keys: ['documents.review'] }))['documents.review']).toEqual({});
  });
});
