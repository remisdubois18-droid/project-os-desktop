/**
 * stu-T7 — Éléments de départ créés après le projet, dans un espace réel (Q-STU-4) : chaque méthode prête à l'emploi crée
 * tous ses éléments de départ (phase, valeurs d'exemple, réunion typée), avec les valeurs demandées à la création ; un échec
 * n'annule ni le projet ni les éléments déjà créés ; une méthode sans éléments de départ est inchangée.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { STARTER_MODULE_ID, type MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod_1_0_0 } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { starterFieldsToAsk, starterItems, starterRequest, type StarterRequest } from '../../src/core/studio/starter-items';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

async function workspace(): Promise<BackendApp> {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  return app;
}

/** Même aiguillage que l'assistant de création (`NewProjectWizard.tsx`). */
async function send(app: BackendApp, req: StarterRequest): Promise<{ id: string }> {
  if (req.method === 'meetings.schedule') return (await app.call('meetings.schedule', req.params as never)).meeting;
  return app.call('items.create', req.params as never);
}

describe('stu-T7 : éléments de départ dans un projet réel', () => {
  for (const entry of METHOD_LIBRARY) {
    it(`${entry.definition.name} : tous les éléments de départ se créent, à leur phase, avec les valeurs demandées`, async () => {
      const app = await workspace();
      const def = entry.definition;
      await app.call('methods.importDefinition', { definition: def });
      const project = await app.call('projects.create', { name: 'Départ', methodKey: def.key, fields: { enveloppe_budgetaire: 1000 } as never });
      const items = starterItems(def);
      expect(items.length).toBeGreaterThan(0);
      for (const item of items) {
        const asked = Object.fromEntries(starterFieldsToAsk(def, item).map((f) => [f.key, f.type === 'date' ? '2026-11-04' : 'Alex Durand']));
        const created = await send(app, starterRequest(def, item, project.id, asked));
        const got = await app.call('items.get', { id: created.id });
        expect(got.typeKey).toBe(item.typeKey);
        expect(got.title).toBe(item.title);
        if (typeof item.phase === 'string') expect(got.phase).toBe(item.phase);
        for (const [k, v] of Object.entries(item.fields ?? {})) expect(got.fields[k], `${item.key}.${k}`).toEqual(v);
      }
      const list = await app.call('items.list', { projectId: project.id });
      expect(list.length).toBe(items.length);
    });
  }

  it('échec partiel : une réunion sans sa date obligatoire est refusée ; projet et autres éléments gardés', async () => {
    const app = await workspace();
    const def: MethodDefinition = {
      ...structuredClone(phasesMethod_1_0_0),
      key: 'user.depart',
      version: '1.0.0',
      name: 'Départ',
      modules: {
        ...(phasesMethod_1_0_0.modules ?? {}),
        [STARTER_MODULE_ID]: {
          items: [
            { key: 'note', typeKey: 'livrable', title: 'Note de cadrage', phase: 'cadrage' },
            { key: 'lancement', typeKey: 'reunion', title: 'Lancement' },
            { key: 'choix', typeKey: 'decision', title: 'Choisir le pilotage' },
          ],
        },
      },
    };
    await app.call('methods.importDefinition', { definition: def });
    const project = await app.call('projects.create', { name: 'Partiel', methodKey: 'user.depart' });
    const outcomes: Record<string, string> = {};
    for (const item of starterItems(def)) {
      try {
        await send(app, starterRequest(def, item, project.id)); // aucune valeur demandée : la date de la réunion manque
        outcomes[item.key] = 'créé';
      } catch (e) {
        outcomes[item.key] = (e as Error).message;
      }
    }
    expect(outcomes.note).toBe('créé');
    expect(outcomes.choix).toBe('créé');
    expect(outcomes.lancement).not.toBe('créé');
    expect((await app.call('projects.get', { id: project.id })).project.name).toBe('Partiel');
    expect((await app.call('items.list', { projectId: project.id })).map((i) => i.title).sort()).toEqual(['Choisir le pilotage', 'Note de cadrage']);
  });

  it('méthode sans éléments de départ : rien à proposer', () => {
    expect(starterItems(phasesMethod_1_0_0)).toEqual([]);
  });
});
