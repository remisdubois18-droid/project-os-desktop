import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

describe('méthodes fournies et choix de méthode (UC-04)', () => {
  it('installe les méthodes fournies, publiées et immuables', async () => {
    const list = await app.call('methods.list');
    expect(list.map((m) => `${m.key}@${m.version}:${m.status}`).sort()).toEqual([
      'builtin.blank@1.0.0:published',
      'builtin.phases@1.0.0:published',
      'builtin.phases@1.1.0:published',
      'builtin.simple@1.0.0:published',
      'builtin.simple@1.1.0:published',
      'builtin.simple@1.2.0:published',
      'builtin.simple@1.3.0:published',
      'builtin.simple@1.4.0:published',
    ]);
    const db = app.requireSession().db;
    expect(() => db.run(`UPDATE method_versions SET definition = '{}' WHERE method_key = 'builtin.simple'`)).toThrow(/IMMUTABLE/);
    expect(() => db.run(`DELETE FROM method_versions WHERE method_key = 'builtin.simple'`)).toThrow(/IMMUTABLE/);
  });

  it('associe la méthode et sa version au projet ; la méthode vierge reste utilisable', async () => {
    const p = await app.call('projects.create', { name: 'Minimal', methodKey: 'builtin.blank' });
    expect([p.methodKey, p.methodVersion]).toEqual(['builtin.blank', '1.0.0']);
    const a = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Première action' });
    const done = await app.call('items.transition', { id: a.id, rev: a.rev, to: 'fait' });
    expect(done.state).toBe('fait');
    const detail = await app.call('projects.get', { id: p.id });
    expect(detail.method.name).toBe('Méthode vierge');
  });

  it('refuse un projet sur une méthode inconnue ou en brouillon', async () => {
    await expect(app.call('projects.create', { name: 'X', methodKey: 'inexistante' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const draft = await app.call('methods.createDraft', { name: 'Ma méthode' });
    await expect(app.call('projects.create', { name: 'X', methodKey: draft.key, methodVersion: draft.version })).rejects.toMatchObject({
      code: 'VALIDATION',
    });
  });
});

describe('brouillons et publication versionnée (socle UC-13/UC-14)', () => {
  it('copie une méthode fournie, la publie, puis crée une version 1.1 sans toucher aux projets existants', async () => {
    const copy = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.0.0' } });
    expect(copy.key).toBe('user.methode_simple_copie');
    expect(copy.status).toBe('draft');
    const published = await app.call('methods.publish', { key: copy.key, version: copy.version });
    expect(published.status).toBe('published');
    const project = await app.call('projects.create', { name: 'Sur copie', methodKey: copy.key });
    expect(project.methodVersion).toBe('1.0.0');

    const v11 = await app.call('methods.createDraft', { from: { key: copy.key, version: '1.0.0' } });
    expect(v11.version).toBe('1.1.0');
    const def = structuredClone(v11.definition);
    def.objectTypes[0]!.fields.push({ key: 'charge', label: 'Charge (j)', type: 'number', min: 0 });
    await app.call('methods.updateDraft', { key: v11.key, version: v11.version, definition: def });
    await app.call('methods.publish', { key: v11.key, version: v11.version });

    // Le projet existant reste sur 1.0.0 : le nouveau champ n'y existe pas.
    const again = await app.call('projects.get', { id: project.id });
    expect(again.project.methodVersion).toBe('1.0.0');
    await expect(
      app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'x', fields: { charge: 2 } }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
    // Un nouveau projet prend la dernière version publiée.
    const p2 = await app.call('projects.create', { name: 'Nouveau', methodKey: copy.key });
    expect(p2.methodVersion).toBe('1.1.0');
    await expect(app.call('items.create', { projectId: p2.id, typeKey: 'action', title: 'x', fields: { charge: 2 } })).resolves.toBeTruthy();
  });

  it('refuse de publier une méthode incohérente et explique les erreurs', async () => {
    const draft = await app.call('methods.createDraft', { name: 'Incohérente' });
    const def = structuredClone(draft.definition);
    def.objectTypes.push({
      key: 'tache',
      label: 'Tâche',
      pluralLabel: 'Tâches',
      refPrefix: 'T',
      traits: ['action'],
      fields: [{ key: 'niveau', label: 'Niveau', type: 'enum' }],
      workflow: 'absent',
    });
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    const err = await app.call('methods.publish', { key: draft.key, version: draft.version }).catch((e) => e);
    expect(err.code).toBe('VALIDATION');
    const messages = (err.details as { message: string }[]).map((i) => i.message);
    expect(messages).toContain('Le champ « Niveau » doit proposer au moins une option.');
    expect(messages).toContain('Workflow inconnu pour « Tâche » : absent.');
  });

  it('interdit de modifier une version publiée et de réserver le préfixe builtin', async () => {
    const draft = await app.call('methods.createDraft', { name: 'M' });
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    await expect(app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: draft.definition })).rejects.toMatchObject({
      code: 'IMMUTABLE',
    });
    await expect(app.call('methods.createDraft', { key: 'builtin.pirate' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('import de méthode sans remplacement silencieux (socle UC-13)', () => {
  it('importe une version absente, ignore une version identique, refuse une version divergente', async () => {
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.0.0' }, key: 'org.partagee', name: 'Partagée' });
    const published = await app.call('methods.publish', { key: draft.key, version: draft.version });

    // Autre espace : import d'une version absente puis réimport identique.
    const other = env.makeApp();
    await other.call('workspace.create', { directory: join(env.workspacesDir, 'autre'), name: 'Autre' });
    const first = await other.call('methods.importDefinition', { definition: published.definition });
    expect(first.created).toBe(true);
    expect(first.record).toMatchObject({ key: 'org.partagee', version: '1.0.0', status: 'published', origin: 'imported' });
    const again = await other.call('methods.importDefinition', { definition: published.definition });
    expect(again.created).toBe(false);

    // Même clé et version mais contenu différent : refus explicite.
    const altered = structuredClone(published.definition);
    altered.description = 'Contenu modifié ailleurs';
    await expect(other.call('methods.importDefinition', { definition: altered })).rejects.toMatchObject({ code: 'CONFLICT' });
    const unchanged = await other.call('methods.get', { key: 'org.partagee', version: '1.0.0' });
    expect(unchanged.definition.description).toBe(published.definition.description);
  });

  it('refuse une définition invalide ou usurpant une méthode fournie', async () => {
    await expect(app.call('methods.importDefinition', { definition: { format: 'autre' } })).rejects.toMatchObject({ code: 'VALIDATION' });
    const builtin = await app.call('methods.get', { key: 'builtin.simple', version: '1.0.0' });
    const fake = { ...structuredClone(builtin.definition), version: '9.0.0' };
    await expect(app.call('methods.importDefinition', { definition: fake })).rejects.toMatchObject({ code: 'VALIDATION' });
    // Réimporter la méthode fournie identique est sans effet.
    await expect(app.call('methods.importDefinition', { definition: builtin.definition })).resolves.toMatchObject({ created: false });
  });
});
