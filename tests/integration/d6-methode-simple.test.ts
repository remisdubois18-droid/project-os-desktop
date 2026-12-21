/**
 * Chantier D6 de l'audit du 18/12/2026 (REG-01, D-479), par l'API réelle :
 * - un projet neuf « Méthode simple » prend la 1.15.0 ; la 1.14.0 reste installée, figée ;
 * - un projet resté en 1.14.0 passe en 1.15.0 sans blocage ni perte (types, champs, états, liens identiques), retour possible ;
 * - le bloc `modules.menu` est contrôlé par le noyau à la validation (rubrique, vue ou type inconnus) ;
 * - le réglage « Afficher les outils avancés » s'enregistre dans la portée `tools` du compte, document strict.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { testEnv, type TestEnv } from '../helpers/backend';
import { sampleProcedure } from '../fixtures/schemas/models';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace fictif' });
});
afterEach(() => env.cleanup());

describe('D6 — Méthode simple 1.15.0', () => {
  it('projet neuf en 1.15.0 ; la 1.14.0 reste installée et inchangée', async () => {
    const p = await app.call('projects.create', { name: 'Neuf', methodKey: 'builtin.simple' });
    expect(p.methodVersion).toBe('1.15.0');
    const v14 = await app.call('methods.get', { key: 'builtin.simple', version: '1.14.0' });
    expect(v14.definition.modules?.menu).toBeUndefined();
    const v15 = await app.call('methods.get', { key: 'builtin.simple', version: '1.15.0' });
    expect(v15.definition.modules?.menu).toBeDefined();
  });

  it('1.14.0 → 1.15.0 : plan sans blocage ni perte, données conservées, retour arrière', async () => {
    const p0 = await app.call('projects.create', { name: 'Ancien', methodKey: 'builtin.simple', methodVersion: '1.14.0' });
    const a = await app.call('items.create', { projectId: p0.id, typeKey: 'action', title: 'Préparer la salle', fields: { responsable: 'Camille Exemple', echeance: '2027-02-01' } });
    const h = await app.call('items.create', { projectId: p0.id, typeKey: 'hypothese', title: 'Les données sont reprenables' });
    const pp = await app.call('items.create', { projectId: p0.id, typeKey: 'partie_prenante', title: 'Services techniques', fields: { influence: 'forte', interet: 'fort' } });
    await app.call('items.create', { projectId: p0.id, typeKey: 'mise_en_production', title: 'Bascule', fields: { debut: '2027-03-01' } });
    await app.call('links.create', { projectId: p0.id, fromId: a.id, toId: h.id, kind: 'relates' }).catch(() => undefined);
    const itemsBefore = await app.call('items.list', { projectId: p0.id });
    const linksBefore = await app.call('links.list', { projectId: p0.id });

    const plan = await app.call('projects.migrationPlan', { id: p0.id, toVersion: '1.15.0' });
    expect(plan.blocking).toEqual([]);
    expect(plan.dataLoss).toEqual([]);
    expect(plan.stateMappings).toEqual([]);
    expect(plan.types.filter((t) => t.change !== 'kept')).toEqual([]);
    expect(plan.fields).toEqual([]);

    const { project, migration } = await app.call('projects.migrate', { id: p0.id, rev: p0.rev, toVersion: '1.15.0' });
    expect(project.methodVersion).toBe('1.15.0');
    const strip = (items: typeof itemsBefore) => items.map((i) => ({ id: i.id, ref: i.ref, title: i.title, state: i.state, fields: i.fields }));
    expect(strip(await app.call('items.list', { projectId: p0.id }))).toEqual(strip(itemsBefore));
    expect(await app.call('links.list', { projectId: p0.id })).toEqual(linksBefore);
    expect((await app.call('items.list', { projectId: p0.id })).map((i) => i.id)).toEqual(expect.arrayContaining([pp.id, h.id]));

    const reverted = await app.call('projects.revertMigration', { id: p0.id, rev: project.rev, migrationId: migration.id });
    expect(reverted.methodVersion).toBe('1.14.0');
    expect(strip(await app.call('items.list', { projectId: p0.id }))).toEqual(strip(itemsBefore));
  });

  it('données des rubriques rangées : communications et schémas signalés dans `moduleData` (la rubrique reste au menu)', async () => {
    const p = await app.call('projects.create', { name: 'Sondes', methodKey: 'builtin.simple' });
    const before = (await app.call('projects.get', { id: p.id })).moduleData;
    expect([before.communications, before.surveys, before.imports, before.diagrams]).toEqual([false, false, false, false]);
    await app.call('communications.create', { projectId: p.id, title: 'Info', subject: 'Sujet', body: 'Texte' });
    await app.call('documents.createDiagram', { projectId: p.id, typeKey: 'document', title: 'Procédure', content: sampleProcedure() });
    const after = (await app.call('projects.get', { id: p.id })).moduleData;
    expect([after.communications, after.diagrams, after.surveys, after.imports]).toEqual([true, true, false, false]);
  });

  it('bloc `modules.menu` contrôlé par le noyau', async () => {
    expect((await app.call('methods.validate', { definition: simpleMethod })).issues).toEqual([]);
    const bad = { ...simpleMethod, modules: { ...simpleMethod.modules, menu: { advanced: [{ key: 'view:inconnue' }, { key: 'tab:surveys', types: ['fantome'] }, { key: 'rubrique' }] } } };
    const issues = (await app.call('methods.validate', { definition: bad })).issues;
    expect(issues.map((i) => i.path)).toEqual(expect.arrayContaining(['modules.menu.advanced.2.key']));
    const good = { ...bad, modules: { ...simpleMethod.modules, menu: { advanced: [{ key: 'view:inconnue' }, { key: 'tab:surveys', types: ['fantome'] }] } } };
    expect((await app.call('methods.validate', { definition: good })).issues).toEqual([
      { path: 'modules.menu.advanced.0.key', message: 'Vue inconnue de la méthode : inconnue.' },
      { path: 'modules.menu.advanced.1.types.0', message: 'Type inconnu de la méthode : fantome.' },
    ]);
  });

  it('réglage « Afficher les outils avancés » : portée `tools`, document strict', async () => {
    const data = { format: 'project-os/ui-tools', version: 1, advanced: true } as const;
    await app.call('ui.setPreferences', { scope: 'tools', data });
    const prefs = await app.call('ui.getPreferences');
    expect(prefs.entries.find((e) => e.scope === 'tools')?.data).toEqual(data);
    await expect(app.call('ui.setPreferences', { scope: 'menu', data } as never)).rejects.toBeDefined();
    await expect(app.call('ui.setPreferences', { scope: 'tools', data: { ...data, extra: 1 } } as never)).rejects.toBeDefined();
    await app.call('ui.resetPreferences', { scope: 'tools' });
    expect((await app.call('ui.getPreferences')).entries.find((e) => e.scope === 'tools')).toBeUndefined();
  });
});
