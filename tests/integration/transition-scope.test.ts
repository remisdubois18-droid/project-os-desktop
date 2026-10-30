/**
 * Transition limitée à certains types d'un workflow partagé (écart EC-11), par l'API réelle : proposée et autorisée
 * pour le type visé, refusée avec explication pour les autres ; méthode sans portée inchangée.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

const definition = (typeKeys?: string[]): MethodDefinition => ({
  format: 'project-os/method',
  formatVersion: 1,
  key: typeKeys ? 'test.portee' : 'test.sans_portee',
  version: '1.0.0',
  name: typeKeys ? 'Portée limitée' : 'Sans portée',
  description: '',
  projectFields: [],
  objectTypes: [
    { key: 'action', label: 'Action', pluralLabel: 'Actions', refPrefix: 'A', traits: ['action'], fields: [{ key: 'responsable', label: 'Responsable', type: 'person' }], workflow: 'suivi' },
    { key: 'decision', label: 'Décision', pluralLabel: 'Décisions', refPrefix: 'D', traits: ['decision'], fields: [{ key: 'motif', label: 'Motif', type: 'text' }], workflow: 'suivi' },
  ],
  workflows: [
    {
      key: 'suivi',
      label: 'Suivi',
      initial: 'a_faire',
      states: [
        { key: 'a_faire', label: 'À faire', category: 'todo' },
        { key: 'termine', label: 'Terminé', category: 'done' },
        { key: 'abandonne', label: 'Abandonné', category: 'cancelled' },
      ],
      transitions: [
        { from: ['a_faire'], to: 'termine', conditions: [{ op: 'filled', field: 'responsable' }], ...(typeKeys ? { typeKeys } : {}) },
        { from: ['a_faire'], to: 'abandonne' },
      ],
    },
  ],
  phases: [],
  views: [{ key: 'liste', label: 'Liste', kind: 'list', typeKeys: ['action', 'decision'] }],
});

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

describe('transition limitée à certains types (EC-11)', () => {
  it('proposée et franchie pour le type visé ; ni proposée ni permise pour l’autre type, avec explication', async () => {
    await app.call('methods.importDefinition', { definition: definition(['action']) });
    const projectId = (await app.call('projects.create', { name: 'P', methodKey: 'test.portee' })).id;
    const action = await app.call('items.create', { projectId, typeKey: 'action', title: 'Préparer', fields: { responsable: 'Alice' } });
    const decision = await app.call('items.create', { projectId, typeKey: 'decision', title: 'Choisir' });

    expect((await app.call('items.availableTransitions', { id: action.id })).map((o) => o.to)).toEqual(['termine', 'abandonne']);
    expect((await app.call('items.availableTransitions', { id: decision.id })).map((o) => o.to)).toEqual(['abandonne']);
    await expect(app.call('items.transition', { id: decision.id, rev: decision.rev, to: 'termine' })).rejects.toMatchObject({
      code: 'TRANSITION_BLOCKED',
      message: 'Le passage de « À faire » à « Terminé » n’est pas prévu pour ce type d’élément.',
    });
    expect((await app.call('items.transition', { id: action.id, rev: action.rev, to: 'termine' })).state).toBe('termine');
    expect((await app.call('items.transition', { id: decision.id, rev: decision.rev, to: 'abandonne' })).state).toBe('abandonne');
  });

  it('méthode sans portée : la transition vaut pour les deux types (comportement inchangé)', async () => {
    await app.call('methods.importDefinition', { definition: definition() });
    const projectId = (await app.call('projects.create', { name: 'P', methodKey: 'test.sans_portee' })).id;
    const decision = await app.call('items.create', { projectId, typeKey: 'decision', title: 'Choisir' });
    const options = await app.call('items.availableTransitions', { id: decision.id });
    expect(options.map((o) => [o.to, o.allowed])).toEqual([
      ['termine', false],
      ['abandonne', true],
    ]);
  });
});
