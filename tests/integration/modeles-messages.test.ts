/** D-624 — modèles de messages de l'Espace de travail : écrits une fois, proposés dans chaque projet, dont la copie reste indépendante. */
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

const text = { title: 'Point du lundi', subject: '{{projet}}', body: 'Bonjour,\n{{retards}}' };

describe('modèles de messages', () => {
  it('se crée, se modifie, s’archive et se restaure', async () => {
    const made = await app.call('communications.createTemplate', text);
    expect(made).toMatchObject({ ...text, archived: false, rev: 1 });
    const changed = await app.call('communications.updateTemplate', { id: made.id, ...text, title: 'Point du mardi', rev: made.rev });
    expect(changed).toMatchObject({ title: 'Point du mardi', rev: 2 });
    await app.call('communications.archiveTemplate', { id: made.id, archived: true });
    expect(await app.call('communications.listTemplates', {})).toEqual([]);
    expect(await app.call('communications.listTemplates', { includeArchived: true })).toMatchObject([{ id: made.id, archived: true }]);
    await app.call('communications.archiveTemplate', { id: made.id, archived: false });
    expect(await app.call('communications.listTemplates', {})).toMatchObject([{ id: made.id, archived: false }]);
  });

  it('refuse un enregistrement parti d’une ancienne version, sans rien changer', async () => {
    const made = await app.call('communications.createTemplate', text);
    await app.call('communications.updateTemplate', { id: made.id, ...text, body: 'Premier', rev: made.rev });
    await expect(app.call('communications.updateTemplate', { id: made.id, ...text, body: 'Second', rev: made.rev })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect((await app.call('communications.listTemplates', {}))[0]!.body).toBe('Premier');
  });

  it('sert dans deux projets ; chaque copie garde son texte quand le modèle change', async () => {
    const [a, b] = await Promise.all(['Alpha', 'Beta'].map((name) => app.call('projects.create', { name, methodKey: 'builtin.simple' })));
    const made = await app.call('communications.createTemplate', text);
    const copies = [];
    for (const p of [a!, b!]) copies.push(await app.call('communications.copyTemplate', { projectId: p.id, templateId: made.id }));
    expect(copies.map((c) => c.projectId)).toEqual([a!.id, b!.id]);
    expect(copies[0]).toMatchObject({ ...text, standardKey: null });
    await app.call('communications.updateTemplate', { id: made.id, ...text, body: 'Nouveau', rev: made.rev });
    expect(await app.call('communications.list', { projectId: a!.id })).toMatchObject([{ body: text.body }]);
  });

  it('un modèle archivé ne se copie plus dans un projet', async () => {
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const made = await app.call('communications.createTemplate', text);
    await app.call('communications.archiveTemplate', { id: made.id, archived: true });
    await expect(app.call('communications.copyTemplate', { projectId: p.id, templateId: made.id })).rejects.toThrow();
    expect(await app.call('communications.list', { projectId: p.id })).toEqual([]);
  });
});
