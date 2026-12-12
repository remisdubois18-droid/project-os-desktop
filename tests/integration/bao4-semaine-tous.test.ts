/**
 * BAO-4 étape 3 (UC-18, D-274) — feuille de la semaine tous projets : ce que le panneau de « Mon travail » lit et écrit, côté serveur.
 * Espace individuel (D-313) : un `timesheets.week` par projet rendu et un seul `workcal.get`, durée écrite au journal de la fiche.
 * Dates écrites en dur (semaine du lundi 16 novembre 2026).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const MON = '2026-11-16';
const WS = { kind: 'workspace' } as const;
let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

describe('BAO-4 étape 3 : mesure à 20 projets actifs (seuil de la fiche, relecture R3-3)', () => {
  it('ouverture du panneau : un `timesheets.week` par projet et un seul `workcal.get` — durée écrite au journal de la fiche', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    await a.call('people.add', { name: 'Claire' });
    for (let p = 0; p < 20; p++) {
      const id = (await a.call('projects.create', { name: `Projet ${p + 1}`, methodKey: 'exemple.simple_pilotage' })).id;
      for (let i = 0; i < 10; i++) await a.call('items.create', { projectId: id, typeKey: 'action', title: `Action ${i + 1}`, fields: { charge: 2 } });
    }
    const t0 = performance.now();
    const projects = (await a.call('projects.list', { status: ['active'] })).filter((p) => p.handedBack === undefined);
    const weeks = [];
    for (const p of projects) weeks.push(await a.call('timesheets.week', { projectId: p.id, weekOf: MON }));
    await a.call('workcal.get');
    const ms = Math.round(performance.now() - t0);
    expect(weeks).toHaveLength(20);
    expect(weeks.every((w) => w.rows.length === 10)).toBe(true);
    console.log(`MESURE BAO-4 étape 3 : 20 projets actifs, 10 éléments chacun — projects.list + 20 timesheets.week + 1 workcal.get : ${ms} ms (serveur seul, espace individuel)`);
  }, 240_000);
});
