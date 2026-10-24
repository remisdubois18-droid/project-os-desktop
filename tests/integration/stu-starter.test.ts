/**
 * stu-C1 — Le bloc `modules.starter` (éléments de départ) traverse sans perte toutes les étapes d'une méthode sur une
 * installation qui ne le contrôle pas encore (option A : bloc d'un module inconnu, conservé tel quel) : brouillon,
 * copie, publication, nouvelle version, import d'une définition, export puis import d'un pack, migration d'un projet.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { canonicalJson } from '../../src/core/domain/canonical';
import { STARTER_MODULE_ID } from '../../src/core/contracts/method';
import { starterBlockIssues } from '../../src/core/studio/starter-items';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'source'), name: 'Source' });
});
afterEach(() => env.cleanup());

const STARTER = {
  items: [
    { typeKey: 'livrable', title: 'Rédiger la note de cadrage', phase: 'cadrage' },
    { typeKey: 'action', title: 'Recenser les parties prenantes', checked: false, fields: { priorite: 'haute' } },
  ],
  // Propriété d'une version future : conservée aussi.
  affichage: 'liste',
};

describe('stu-C1 : bloc modules.starter conservé partout', () => {
  it('brouillon, publication, copie, nouvelle version, migration : le bloc reste identique', async () => {
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: '1.0.0' }, key: 'user.depart', name: 'Avec départ' });
    const definition = { ...draft.definition, modules: { ...(draft.definition.modules ?? {}), [STARTER_MODULE_ID]: STARTER } };
    expect(starterBlockIssues(definition)).toEqual([]);
    expect((await app.call('methods.validate', { definition })).issues).toEqual([]);
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition });
    const published = await app.call('methods.publish', { key: draft.key, version: draft.version });
    expect(published.definition.modules?.[STARTER_MODULE_ID]).toEqual(STARTER);

    const copy = await app.call('methods.createDraft', { from: { key: published.key, version: published.version }, key: 'user.depart_copie', name: 'Copie' });
    expect(copy.definition.modules?.[STARTER_MODULE_ID]).toEqual(STARTER);
    const next = await app.call('methods.createDraft', { from: { key: published.key, version: published.version } });
    expect(next.version).toBe('1.1.0');
    expect(next.definition.modules?.[STARTER_MODULE_ID]).toEqual(STARTER);
    await app.call('methods.publish', { key: next.key, version: next.version });

    // Un projet créé sur 1.0.0 passe à 1.1.0 : la migration ignore le bloc, rien n'est créé ni perdu.
    const project = await app.call('projects.create', { name: 'P', methodKey: published.key, methodVersion: '1.0.0' });
    expect(await app.call('items.list', { projectId: project.id })).toEqual([]);
    const plan = await app.call('projects.migrationPlan', { id: project.id, toVersion: '1.1.0' });
    expect(plan.blocking).toEqual([]);
    const migrated = await app.call('projects.migrate', { id: project.id, rev: project.rev, toVersion: '1.1.0' });
    expect(migrated.project.methodVersion).toBe('1.1.0');
    expect(await app.call('items.list', { projectId: project.id })).toEqual([]);
  });

  it('import d’une définition et aller-retour par un pack : bloc conservé, aucun avertissement', async () => {
    const base = (await app.call('methods.get', { key: 'builtin.phases', version: '1.0.0' })).definition;
    const definition = { ...base, key: 'venue.depart', name: 'Venue avec départ', modules: { [STARTER_MODULE_ID]: STARTER } };
    const imported = await app.call('methods.importDefinition', { definition });
    expect(imported.warnings).toBeUndefined();
    expect(imported.record.definition.modules?.[STARTER_MODULE_ID]).toEqual(STARTER);

    const file = join(env.root, 'depart.json');
    await app.call('studio.exportPack', { key: 'venue.depart', version: '1.0.0', path: file });
    await app.call('workspace.close');
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'cible'), name: 'Cible' });
    const preview = await app.call('studio.readPack', { path: file });
    const again = await app.call('studio.importPack', { path: file, checksum: preview.checksum });
    expect(again.created).toBe(true);
    expect(canonicalJson(again.record.definition.modules?.[STARTER_MODULE_ID])).toBe(canonicalJson(STARTER));
  });
});
