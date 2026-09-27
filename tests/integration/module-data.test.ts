/**
 * Écart EC-21 (réponse D-8) : `projects.get` dit quels modules ont des données pour le projet, pour que l'onglet d'un
 * module reste accessible quand la méthode ne le configure plus (ex. documents d'un type qui a perdu le trait
 * `document` après une migration de méthode).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { documentsSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

describe('données de module par projet (EC-21)', () => {
  it('documents : faux sans document, vrai après un import, encore vrai quand la méthode ne gère plus de document', async () => {
    const def = documentsSimpleMethod();
    await app.call('methods.importDefinition', { definition: def });
    const project = await app.call('projects.create', { name: 'Archives', methodKey: def.key, methodVersion: def.version });
    // Assertions ciblées sur le module Documents : d'autres modules peuvent déclarer leurs données (réponse J-4).
    expect((await app.call('projects.get', { id: project.id })).moduleData.documents).toBe(false);

    const src = writeDocx(join(env.root, 'note.docx'));
    await app.call('documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: src, title: 'Note existante' });
    expect((await app.call('projects.get', { id: project.id })).moduleData.documents).toBe(true);

    // Nouvelle version : le type « Document » perd son trait ; le projet y migre explicitement.
    const next: MethodDefinition = {
      ...def,
      version: '1.1.0',
      objectTypes: def.objectTypes.map((t) => (t.key === 'document' ? { ...t, traits: t.traits.filter((x) => x !== 'document') } : t)),
    };
    await app.call('methods.importDefinition', { definition: next });
    const { project: migrated } = await app.call('projects.migrate', { id: project.id, rev: (await app.call('projects.get', { id: project.id })).project.rev, toVersion: '1.1.0' });
    const detail = await app.call('projects.get', { id: migrated.id });
    expect(detail.method.definition.objectTypes.some((t) => t.traits.includes('document'))).toBe(false);
    expect(detail.moduleData.documents).toBe(true);
    // Les documents restent consultables par l'API du module.
    expect((await app.call('documents.list', { projectId: project.id })).map((d) => d.item.title)).toEqual(['Note existante']);
  });
});
