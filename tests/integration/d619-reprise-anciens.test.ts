/**
 * D-619 : ce qu'une version plus ancienne a laissé dans un Espace de travail reste utilisable.
 * 1) Un brouillon de modèle à parties sous condition se relit et se publie. 2) Une valeur calculée hors de ses limites ne ferme plus la fiche.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { rmSync } from 'node:fs';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { surDisque } from '../helpers/magasin';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());
const db = () => app.requireSession().db;

describe('brouillon de modèle importé par une version plus ancienne', () => {
  const OLD = JSON.stringify(['Le repère « {{si objectif}} » n’est pas compris.']);
  const BINDINGS = [{ slot: 'objectif', kind: 'scalar', source: 'project.fields.objectif', label: 'Objectif' }] as unknown as Binding[];
  const imported = async (body: string) => {
    await app.call('methods.importDefinition', { definition: noteMethod() });
    const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'ancien.docx'), body, 'En-tête'), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    const v = t.versions[0]!;
    await app.call('documents.setBindings', { versionId: v.id, bindings: BINDINGS });
    db().run('UPDATE document_template_versions SET problems = ?, slots = ? WHERE id = ?', OLD, '[]', v.id);
    return { templateId: t.id, v };
  };
  const stored = (id: string) => db().get<{ problems: string; slots: string }>('SELECT problems, slots FROM document_template_versions WHERE id = ?', id)!;

  it('relu avec les repères d’aujourd’hui, publié, et la lecture juste enregistrée', async () => {
    const { templateId, v } = await imported(p('{{si objectif}}') + p('{{objectif}}') + p('{{fin si}}'));
    const seen = (await app.call('documents.getTemplate', { templateId })).versions[0]!;
    expect(seen.problems).toEqual([]);
    expect(seen.slots.map((s) => s.slot)).toEqual(['objectif']);
    expect(stored(v.id).problems).toBe(OLD); // une lecture n'écrit rien
    await app.call('documents.publishTemplateVersion', { versionId: v.id });
    expect(JSON.parse(stored(v.id).problems)).toEqual([]);
    expect(JSON.parse(stored(v.id).slots)).toHaveLength(1);
  });

  it('un vrai défaut du fichier reste refusé ; un fichier absent garde la lecture d’avant', async () => {
    const { templateId, v } = await imported(p('{{si objectif}}') + p('{{objectif}}'));
    expect((await app.call('documents.getTemplate', { templateId })).versions[0]!.problems).toEqual([expect.stringContaining('n’est pas fermée')]);
    await expect(app.call('documents.publishTemplateVersion', { versionId: v.id })).rejects.toMatchObject({ code: 'VALIDATION' });
    const other = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'absent.docx'), p('{{si objectif}}') + p('Autre') + p('{{fin si}}'), 'En-tête'), name: 'Absent', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    db().run('UPDATE document_template_versions SET problems = ? WHERE id = ?', OLD, other.versions[0]!.id);
    rmSync(surDisque(app, other.versions[0]!.absolutePath), { force: true });
    expect((await app.call('documents.getTemplate', { templateId: other.id })).versions[0]!.problems).toEqual(JSON.parse(OLD));
  });
});

describe('valeur calculée hors des limites de son champ', () => {
  const long = 'é'.repeat(300);
  /** Deux versions d'une méthode : la seconde ajoute un texte et un nombre calculés. */
  async function setup() {
    const v1 = structuredClone(pilotageSimpleMethod()) as MethodDefinition;
    Object.assign(v1, { key: 'essai.calcul', version: '1.0.0', name: 'Calcul' });
    const type = v1.objectTypes[0]!;
    type.fields.push({ key: 'aa', label: 'Première', type: 'text' }, { key: 'bb', label: 'Seconde', type: 'text' }, { key: 'depense', label: 'Dépense', type: 'number' });
    const v2 = structuredClone(v1);
    v2.version = '1.1.0';
    v2.objectTypes[0]!.fields.push(
      { key: 'ensemble', label: 'Ensemble', type: 'text', formula: { op: 'concat', args: [{ field: 'aa' }, { field: 'bb' }] } },
      { key: 'reste', label: 'Reste', type: 'number', min: 0, formula: { op: 'sub', args: [{ value: 100 }, { field: 'depense' }] } },
    );
    v2.objectTypes[0]!.rules = [...(v2.objectTypes[0]!.rules ?? []), { key: 'reste_bas', severity: 'error', message: 'Dépense bien trop haute.', condition: { op: 'not', condition: { op: 'lt', field: 'reste', value: -1000 } } }];
    for (const definition of [v1, v2]) await app.call('methods.importDefinition', { definition });
    const project = await app.call('projects.create', { name: 'Calculs', methodKey: v1.key, methodVersion: '1.0.0' });
    const create = (title: string, fields: Record<string, string | number>) => app.call('items.create', { projectId: project.id, typeKey: type.key, title, fields });
    return { project, typeKey: type.key, create };
  }

  it('changement de version : laissée vide, annoncée, retour possible', async () => {
    const { project, create } = await setup();
    const text = await create('Texte', { aa: long, bb: long });
    const number = await create('Nombre', { depense: 250 });
    const plan = await app.call('projects.migrationPlan', { id: project.id, toVersion: '1.1.0' });
    expect(plan.dataLoss).toEqual([expect.objectContaining({ itemId: text.id, field: 'ensemble' }), expect.objectContaining({ itemId: number.id, field: 'reste', value: -150 })]);
    const moved = await app.call('projects.migrate', { id: project.id, rev: project.rev, toVersion: '1.1.0', acceptDataLoss: true });
    expect((await app.call('items.get', { id: text.id })).fields).not.toHaveProperty('ensemble');
    expect((await app.call('items.get', { id: number.id })).fields).not.toHaveProperty('reste');
    // Comme une ancienne version l'aurait enregistré.
    db().run('UPDATE items SET fields = ? WHERE id = ?', JSON.stringify({ ...text.fields, ensemble: long + long }), text.id);
    const [migration] = await app.call('projects.migrations', { id: project.id });
    await app.call('projects.revertMigration', { id: project.id, rev: moved.project.rev, migrationId: migration!.id });
    expect((await app.call('items.get', { id: text.id })).fields).toEqual(text.fields);
  });

  it('déjà enregistrée par une ancienne version : fiche lisible, modifiable, exportable ; une valeur saisie abîmée ferme toujours la fiche', async () => {
    const { project, create } = await setup();
    const text = await create('Texte', { aa: long, bb: long });
    await app.call('projects.migrate', { id: project.id, rev: project.rev, toVersion: '1.1.0', acceptDataLoss: true });
    db().run('UPDATE items SET fields = ? WHERE id = ?', JSON.stringify({ aa: long, bb: long, ensemble: long + long }), text.id);
    const read = await app.call('items.get', { id: text.id });
    expect(read.fields).toEqual({ aa: long, bb: long });
    expect(app.requireSession().items.list({ projectId: project.id })).toHaveLength(1); // lecture stricte : exports, décisions
    const saved = await app.call('items.update', { id: text.id, rev: read.rev, fields: { depense: 10 } });
    expect(saved.fields).toEqual({ aa: long, bb: long, depense: 10, reste: 90 });
    // Un calcul laissé vide compte toujours pour les contrôles de la méthode.
    const number = await app.call('items.create', { projectId: project.id, typeKey: read.typeKey, title: 'Nombre', fields: { depense: 10 } });
    db().run('UPDATE items SET fields = ? WHERE id = ?', JSON.stringify({ depense: 250, reste: -150 }), number.id);
    await expect(app.call('items.update', { id: number.id, rev: number.rev, fields: { depense: 5000 } })).rejects.toMatchObject({ code: 'VALIDATION', details: [{ message: 'Dépense bien trop haute.' }] });
    const fixed = await app.call('items.update', { id: text.id, rev: saved.rev, fields: { aa: 'un' } });
    expect(fixed.fields.ensemble).toBe(`un${long}`);
    db().run('UPDATE items SET fields = ? WHERE id = ?', JSON.stringify({ aa: long + long, ensemble: long + long }), text.id);
    await expect(app.call('items.get', { id: text.id })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
  });

  it('écriture nouvelle : refusée avec le nom du champ, rien n’est enregistré', async () => {
    const { project, create, typeKey } = await setup();
    const kept = await create('Gardé', { aa: 'un', depense: 10 });
    await app.call('projects.migrate', { id: project.id, rev: project.rev, toVersion: '1.1.0', acceptDataLoss: true });
    const refusal = { code: 'VALIDATION', details: [{ path: 'fields.ensemble', message: expect.stringMatching(/« Ensemble » dépasse 500 caractères\. Cette valeur est calculée/) as unknown }] };
    await expect(app.call('items.create', { projectId: project.id, typeKey, title: 'Trop long', fields: { aa: long, bb: long } })).rejects.toMatchObject(refusal);
    const read = await app.call('items.get', { id: kept.id });
    await expect(app.call('items.update', { id: kept.id, rev: read.rev, fields: { aa: long, bb: long } })).rejects.toMatchObject(refusal);
    expect(await app.call('items.get', { id: kept.id })).toEqual(read);
    expect(await app.call('items.list', { projectId: project.id })).toHaveLength(1);
  });
});
