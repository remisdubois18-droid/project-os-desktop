/**
 * BAO-12, étape 1 — le bloc `modules.stakeholders` est contrôlé par le module backend (API réelle, SQLite temporaire) :
 * problème nommé à `methods.validate`, refus à la publication et à l'import. Le module n'a
 * ni table ni méthode d'API.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedStakeholders } from '../../src/core/stakeholders';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

async function draftWith(change: (def: MethodDefinition) => void) {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.parties', name: 'Méthode de test parties prenantes' });
  const definition = withRecommendedStakeholders(draft.definition);
  change(definition);
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition });
  return { key: draft.key, version: draft.version, definition };
}
type Block = { types: Record<string, unknown>[] };
const blockOf = (d: MethodDefinition) => d.modules!.stakeholders as Block;

describe('module backend « stakeholders »', () => {
  it('est installé, sans migration ni méthode d’API', () => {
    const m = BACKEND_MODULES.find((x) => x.id === 'stakeholders')!;
    expect(m).toBeDefined();
    expect(m.migrations).toEqual([]);
    expect(m.createHandlers).toBeUndefined();
  });

  it('bloc valide : aucun problème, publication acceptée, projet créé', async () => {
    const d = await draftWith(() => {});
    expect(await app.call('methods.validate', { definition: d.definition })).toEqual({ issues: [] });
    await app.call('methods.publish', { key: d.key, version: d.version });
    const project = await app.call('projects.create', { name: 'Projet', methodKey: d.key });
    const item = await app.call('items.create', { projectId: project.id, typeKey: 'partie_prenante', title: 'Riverains', fields: { influence: 'faible', interet: 'fort' } });
    expect(item.ref).toBe('PP-1');
  });

  it.each([
    ['type absent', (b: Block) => (b.types[0]!.typeKey = 'inconnu'), 'modules.stakeholders.types.0.typeKey', 'Type d’élément inconnu : inconnu.'],
    ['champ absent', (b: Block) => (b.types[0]!.influenceField = 'absent'), 'modules.stakeholders.types.0.influenceField', 'Influence : champ « absent » inconnu dans le type « partie_prenante ».'],
    ['champ de mauvaise sorte', (b: Block) => (b.types[0]!.personField = 'attentes'), 'modules.stakeholders.types.0.personField', 'Personne : le champ « Attentes » doit être de type person (actuellement longtext).'],
  ])('%s : problème nommé à methods.validate, refus à la publication', async (_nom, change, path, message) => {
    const d = await draftWith((def) => void change(blockOf(def)));
    expect(await app.call('methods.validate', { definition: d.definition })).toEqual({ issues: [{ path, message }] });
    await expect(app.call('methods.publish', { key: d.key, version: d.version })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('methods.get', { key: d.key, version: d.version })).status).toBe('draft');
  });

  it('méthode importée avec un bloc invalide : refusée par la barre unique de l’import (SM-04), problème nommé', async () => {
    // Constat : le commentaire de `validateMethodBlock` (types.ts) parle d'avertissements à l'import ; depuis la barre unique,
    // l'import refuse. Un bloc invalide n'arrive plus que par le relais d'un fichier de projet ou le rejeu : l'écran n'emploie
    // qu'un bloc valide (`resolveStakeholdersConfig`, essai unitaire).
    const d = await draftWith(() => {});
    const definition = structuredClone(d.definition);
    definition.key = 'test.importee';
    blockOf(definition).types[0]!.interestField = 'absent';
    await expect(app.call('methods.importDefinition', { definition })).rejects.toMatchObject({
      code: 'VALIDATION',
      details: [{ path: 'modules.stakeholders.types.0.interestField', message: 'Intérêt : champ « absent » inconnu dans le type « partie_prenante ».' }],
    });
    // La même définition, bloc valide, s'importe.
    const valide = structuredClone(d.definition);
    valide.key = 'test.importee';
    expect((await app.call('methods.importDefinition', { definition: valide })).created).toBe(true);
  });
});
