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
import { starterBlockIssues, starterFieldsToAsk, starterItems } from '../../src/core/studio/starter-items';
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
    { key: 'note_cadrage', typeKey: 'livrable', title: 'Rédiger la note de cadrage', phase: 'cadrage', ordre: 1 },
    { key: 'parties_prenantes', typeKey: 'action', title: 'Recenser les parties prenantes', checked: false, fields: { priorite: 'haute' } },
  ],
  // Propriétés d'une version future (bloc et élément `ordre`) : conservées aussi.
  affichage: 'liste',
};

describe('stu-C1 : bloc modules.starter conservé partout', () => {
  it('brouillon, publication, copie, nouvelle version, migration : le bloc reste identique', async () => {
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: '1.0.0' }, key: 'user.depart', name: 'Avec départ' });
    const definition = { ...draft.definition, modules: { ...(draft.definition.modules ?? {}), [STARTER_MODULE_ID]: STARTER } };
    // À l'écriture, les propriétés futures sont signalées (schéma strict) ; la conservation est l'objet de cet essai.
    expect(starterBlockIssues(definition).map((i) => `${i.path} ${i.message}`).sort()).toEqual([
      'modules.starter Propriété inconnue : affichage (faute de frappe ?).',
      'modules.starter.items[0] Propriété inconnue : ordre (faute de frappe ?).',
    ]);
    expect((await app.call('methods.validate', { definition })).issues).toEqual([]);
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition });
    const published = await app.call('methods.publish', { key: draft.key, version: draft.version });
    expect(published.definition.modules?.[STARTER_MODULE_ID]).toEqual(STARTER);

    const copy = await app.call('methods.createDraft', { from: { key: published.key, version: published.version }, key: 'user.depart_copie', name: 'Copie' });
    expect(copy.definition.modules?.[STARTER_MODULE_ID]).toEqual(STARTER);
    const next = await app.call('methods.createDraft', { from: { key: published.key, version: published.version } });
    expect(next.version).toBe('1.1.0');
    expect(next.definition.modules?.[STARTER_MODULE_ID]).toEqual(STARTER);
    const published11 = await app.call('methods.publish', { key: next.key, version: next.version });
    expect((await app.call('methods.get', { key: published11.key, version: '1.1.0' })).definition.modules?.[STARTER_MODULE_ID]).toEqual(STARTER);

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

  it('oracle : chaque élément d’un bloc déclaré correct se crée vraiment ; un refus du contrôle est le même que celui de la création', async () => {
    const def = (await app.call('methods.get', { key: 'builtin.phases', version: '1.0.0' })).definition;
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: '1.0.0' }, key: 'user.oracle', name: 'Oracle' });
    const custom = structuredClone(draft.definition);
    const action = custom.objectTypes.find((t) => t.key === 'action')!;
    action.fields = action.fields.map((f) => (['responsable', 'debut', 'echeance'].includes(f.key) ? { ...f, required: true } : f));
    action.rules = [...(action.rules ?? []), { key: 'pas_basse', severity: 'error', message: 'Priorité basse interdite', condition: { op: 'neq', field: 'priorite', value: 'basse' } }];
    const block = {
      items: [
        { key: 'note', typeKey: 'livrable', title: 'Rédiger la note de cadrage', phase: 'cadrage', fields: { description: 'Objectifs' } },
        { key: 'recenser', typeKey: 'action', title: 'Recenser les parties prenantes', phase: 'realisation', fields: { priorite: 'haute' } },
        { key: 'mode', typeKey: 'decision', title: 'Choisir le mode de pilotage', phase: null },
        { key: 'lancement', typeKey: 'reunion', title: 'Réunion de lancement', meetingType: 'generique' },
      ],
    };
    const ready = { ...custom, modules: { ...(custom.modules ?? {}), [STARTER_MODULE_ID]: block } };
    expect(starterBlockIssues(ready)).toEqual([]);
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: ready });
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    const project = await app.call('projects.create', { name: 'Oracle', methodKey: 'user.oracle' });

    // Ce que l'écran de création (stu-T7) fera : valeurs demandées fournies, réunion par `meetings.schedule`.
    for (const item of starterItems(ready)) {
      const asked = Object.fromEntries(starterFieldsToAsk(ready, item).map((f) => [f.key, f.type === 'date' ? '2026-11-02' : 'Alex Durand']));
      if (item.typeKey === 'reunion') {
        const { date_reunion, ...rest } = asked;
        await app.call('meetings.schedule', { projectId: project.id, typeKey: item.typeKey, title: item.title, date: date_reunion as string, meetingType: item.meetingType!, fields: rest });
      } else {
        await app.call('items.create', { projectId: project.id, typeKey: item.typeKey, title: item.title, fields: { ...(item.fields ?? {}), ...asked } as never, ...(item.phase !== undefined ? { phase: item.phase } : {}) });
      }
    }
    const created = await app.call('items.list', { projectId: project.id });
    expect(created.map((i) => [i.typeKey, i.title, i.phase]).sort()).toEqual([
      ['action', 'Recenser les parties prenantes', 'realisation'],
      ['decision', 'Choisir le mode de pilotage', null],
      ['livrable', 'Rédiger la note de cadrage', 'cadrage'],
      ['reunion', 'Réunion de lancement', 'cadrage'],
    ]);

    // Refus : même contrôle bloquant des deux côtés.
    const refused = { items: [{ key: 'bas', typeKey: 'action', title: 'Action basse', fields: { priorite: 'basse' } }] };
    const verdict = starterBlockIssues({ ...custom, modules: { [STARTER_MODULE_ID]: refused } });
    expect(verdict.map((i) => i.path)).toEqual(['modules.starter.items[0].rules.pas_basse']);
    const real = app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Action basse', fields: { priorite: 'basse', responsable: 'Alex', debut: '2026-11-02', echeance: '2026-11-03' } });
    await expect(real).rejects.toMatchObject({ code: 'VALIDATION', details: [expect.objectContaining({ path: 'rules.pas_basse' })] });
    expect(def.key).toBe('builtin.phases');
  });
});
