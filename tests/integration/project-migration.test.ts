import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

describe('migration de méthode (UC-14)', () => {
  it('présente l’impact, migre après acceptation, puis permet le retour arrière', async () => {
    const p = await app.call('projects.create', { name: 'Ancien', methodKey: 'builtin.simple', methodVersion: '1.0.0' });
    const ok = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Correcte', fields: { debut: '2026-10-01', echeance: '2026-10-05' } });
    const bad = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Dates inversées', fields: { debut: '2026-10-09', echeance: '2026-10-02' } });

    const plan = await app.call('projects.migrationPlan', { id: p.id, toVersion: '1.2.0' });
    expect(plan).toMatchObject({ fromVersion: '1.0.0', toVersion: '1.2.0', blocking: [], stateMappings: [], dataLoss: [] });
    expect(plan.fields).toContainEqual({ typeKey: 'action', fieldKey: 'duree', label: 'Durée (jours calendaires)', change: 'added', affectedItems: 0 });
    expect(plan.ruleViolations).toEqual([{ itemId: bad.id, ref: bad.ref, messages: ['L’échéance ne peut pas précéder la date de début.'] }]);
    // Rien n'a changé tant que la migration n'est pas acceptée.
    expect((await app.call('projects.get', { id: p.id })).project.methodVersion).toBe('1.0.0');

    const { project, migration } = await app.call('projects.migrate', { id: p.id, rev: p.rev, toVersion: '1.2.0' });
    expect(project.methodVersion).toBe('1.2.0');
    expect(migration).toMatchObject({ fromVersion: '1.0.0', toVersion: '1.2.0', revertible: true });
    expect((await app.call('items.get', { id: ok.id })).fields.duree).toBe(5);
    const itemHistory = await app.call('history.list', { entityId: ok.id, limit: 1 });
    expect(itemHistory[0]).toMatchObject({ action: 'migrated', changes: [{ field: 'fields.duree', before: null, after: 5 }] });

    const reverted = await app.call('projects.revertMigration', { id: p.id, rev: project.rev, migrationId: migration.id });
    expect(reverted.methodVersion).toBe('1.0.0');
    expect((await app.call('items.get', { id: ok.id })).fields.duree).toBeUndefined();
    const list = await app.call('projects.migrations', { id: p.id });
    expect(list[0]).toMatchObject({ revertible: false, revertedBy: 'Testeur' });
  });

  it('une ligne d’équipe au Journal du projet n’empêche pas le retour arrière (D-548)', async () => {
    const p = await app.call('projects.create', { name: 'P', methodKey: 'builtin.simple', methodVersion: '1.1.0' });
    await app.call('projects.migrate', { id: p.id, rev: p.rev, toVersion: '1.2.0' });
    const s = app.requireSession();
    s.tx(() => s.record({ projectId: p.id, entityKind: 'team', entityId: 'team', action: 'access_give', data: { summary: 'Ana a donné un accès' } }));
    expect((await app.call('projects.migrations', { id: p.id }))[0]!.revertible).toBe(true);
  });

  it('refuse le retour arrière après une modification du projet', async () => {
    const p = await app.call('projects.create', { name: 'P', methodKey: 'builtin.simple', methodVersion: '1.1.0' });
    const { project, migration } = await app.call('projects.migrate', { id: p.id, rev: p.rev, toVersion: '1.2.0' });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Après migration' });
    expect((await app.call('projects.migrations', { id: p.id }))[0]!.revertible).toBe(false);
    await expect(app.call('projects.revertMigration', { id: p.id, rev: project.rev, migrationId: migration.id })).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('exige les correspondances d’états et la confirmation des pertes de valeurs', async () => {
    const v1 = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.2.0' }, key: 'org.evol', name: 'Évolutive' });
    await app.call('methods.publish', { key: v1.key, version: v1.version });
    const p = await app.call('projects.create', { name: 'Évolution', methodKey: 'org.evol' });
    const a = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'A', fields: { priorite: 'haute', description: 'texte important' } });
    await app.call('items.transition', { id: a.id, rev: a.rev, to: 'bloquee' });

    const v2 = await app.call('methods.createDraft', { from: { key: 'org.evol', version: '1.0.0' } });
    const def: MethodDefinition = structuredClone(v2.definition);
    const action = def.objectTypes.find((t) => t.key === 'action')!;
    action.fields = action.fields.filter((f) => f.key !== 'description');
    action.fields.find((f) => f.key === 'priorite')!.options = [
      { key: 'basse', label: 'Basse' },
      { key: 'normale', label: 'Normale' },
    ];
    action.roles = { ...action.roles, description: undefined };
    delete action.roles.description;
    const wf = def.workflows.find((w) => w.key === 'action')!;
    wf.states = wf.states.filter((s) => s.key !== 'bloquee');
    action.rules = action.rules?.map((r) =>
      r.key === 'responsable_si_en_cours' ? { ...r, condition: { op: 'any', conditions: [{ op: 'neq', field: 'state', value: 'en_cours' }, { op: 'filled', field: 'responsable' }] } } : r,
    );
    await app.call('methods.updateDraft', { key: v2.key, version: v2.version, definition: def });
    await app.call('methods.publish', { key: v2.key, version: v2.version });

    const plan = await app.call('projects.migrationPlan', { id: p.id, toVersion: '1.1.0' });
    expect(plan.stateMappings).toEqual([
      expect.objectContaining({ typeKey: 'action', fromState: 'bloquee', fromLabel: 'Bloquée', itemCount: 1, suggested: '' }),
    ]);
    expect(plan.dataLoss.map((d) => [d.ref, d.field, d.value]).sort()).toEqual([
      ['A-1', 'description', 'texte important'],
      ['A-1', 'priorite', 'haute'],
    ]);
    expect(plan.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ fieldKey: 'description', change: 'removed', affectedItems: 1 }),
        expect.objectContaining({ fieldKey: 'priorite', change: 'options_removed', affectedItems: 1 }),
      ]),
    );

    const project = (await app.call('projects.get', { id: p.id })).project;
    await expect(app.call('projects.migrate', { id: p.id, rev: project.rev, toVersion: '1.1.0' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(
      app.call('projects.migrate', { id: p.id, rev: project.rev, toVersion: '1.1.0', stateMappings: { action: { bloquee: 'a_faire' } } }),
    ).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('confirmez explicitement') });
    const done = await app.call('projects.migrate', {
      id: p.id,
      rev: project.rev,
      toVersion: '1.1.0',
      stateMappings: { action: { bloquee: 'a_faire' } },
      acceptDataLoss: true,
    });
    const migrated = await app.call('items.get', { id: a.id });
    expect(migrated.state).toBe('a_faire');
    expect(migrated.fields.description).toBeUndefined();
    expect(migrated.fields.priorite).toBeUndefined();
    const [ev] = await app.call('history.list', { entityId: a.id, limit: 1 });
    expect(ev!.data).toMatchObject({ dropped: expect.arrayContaining([{ field: 'description', value: 'texte important' }]) });
    expect(done.project.methodVersion).toBe('1.1.0');
  });

  it('bloque la migration si un type utilisé disparaît', async () => {
    const v1 = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.2.0' }, key: 'org.sans_decisions', name: 'X' });
    await app.call('methods.publish', { key: v1.key, version: v1.version });
    const p = await app.call('projects.create', { name: 'P', methodKey: 'org.sans_decisions' });
    await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: 'D' });
    const v2 = await app.call('methods.createDraft', { from: { key: 'org.sans_decisions', version: '1.0.0' } });
    const def: MethodDefinition = structuredClone(v2.definition);
    def.objectTypes = def.objectTypes.filter((t) => t.key !== 'decision');
    def.workflows = def.workflows.filter((w) => w.key !== 'decision');
    def.views = def.views.filter((v) => !v.typeKeys.includes('decision'));
    await app.call('methods.updateDraft', { key: v2.key, version: v2.version, definition: def });
    await app.call('methods.publish', { key: v2.key, version: v2.version });
    const plan = await app.call('projects.migrationPlan', { id: p.id, toVersion: '1.1.0' });
    expect(plan.blocking).toEqual(['Le type « Décision » n’existe plus dans la version 1.1.0 alors que 1 élément l’utilise.']);
    await expect(app.call('projects.migrate', { id: p.id, rev: p.rev, toVersion: '1.1.0', acceptDataLoss: true })).rejects.toMatchObject({
      code: 'VALIDATION',
    });
  });

  it('signale sans bloquer un type qui perd un usage utilisé, puis le trace (EC-22)', async () => {
    const v1 = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'org.usages', name: 'Usages' });
    await app.call('methods.publish', { key: v1.key, version: v1.version });
    const p = await app.call('projects.create', { name: 'Usages', methodKey: 'org.usages' });
    const kept = await app.call('items.create', { projectId: p.id, typeKey: 'reunion', title: 'Point d’étape', fields: { date_reunion: '2026-10-01' } });
    const removed = await app.call('items.create', { projectId: p.id, typeKey: 'reunion', title: 'Point annulé', fields: { date_reunion: '2026-10-02' } });
    await app.call('items.delete', { id: removed.id, rev: removed.rev });

    const v2 = await app.call('methods.createDraft', { from: { key: 'org.usages', version: '1.0.0' } });
    const def: MethodDefinition = structuredClone(v2.definition);
    def.objectTypes = def.objectTypes.map((t) => (t.key === 'reunion' ? { ...t, traits: [] } : t));
    await app.call('methods.updateDraft', { key: v2.key, version: v2.version, definition: def });
    await app.call('methods.publish', { key: v2.key, version: v2.version });

    const plan = await app.call('projects.migrationPlan', { id: p.id, toVersion: '1.1.0' });
    expect(plan.lostTraits).toEqual([{ typeKey: 'reunion', label: 'Réunion', trait: 'meeting', itemCount: 2 }]);
    expect(plan).toMatchObject({ blocking: [], dataLoss: [] });

    // Aucune confirmation de perte n'est exigée : rien n'est supprimé.
    const { project } = await app.call('projects.migrate', { id: p.id, rev: p.rev, toVersion: '1.1.0' });
    expect(project.methodVersion).toBe('1.1.0');
    expect(await app.call('items.get', { id: kept.id })).toMatchObject({ title: 'Point d’étape', fields: { date_reunion: '2026-10-01' }, deletedAt: null });
    const [ev] = await app.call('history.list', { entityId: p.id, limit: 1 });
    expect(ev).toMatchObject({ action: 'migrated', data: { lostTraits: [{ typeKey: 'reunion', trait: 'meeting', itemCount: 2 }] } });
  });
});
