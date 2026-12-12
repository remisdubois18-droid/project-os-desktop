/**
 * BAO-5 étape 2 (UC-21 ; relance D-267) contre le vrai serveur — la charge partagée du portefeuille (`portfolio.workload`) lit les
 * affectations et les restes à faire, comme l'onglet « Charge » de chaque projet. V1 individuelle (D-313) : les cas d'un compte à
 * lecture partielle sont retirés.
 * Le jour du serveur est le vrai jour : les fins sont écrites loin (2031). Nombres écrits en dur.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SharedWorkload } from '../../src/core/contracts/api/portfolio';
import * as portfolioWorkload from '../../src/core/portfolio/workload';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

// Le vrai calcul, enveloppé (aucune réponse simulée).
vi.mock('../../src/core/portfolio/workload', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/core/portfolio/workload')>();
  return { ...real, computeSharedWorkload: vi.fn(real.computeSharedWorkload) };
});
const FAR = '2031-03-14';
let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
  vi.mocked(portfolioWorkload.computeSharedWorkload).mockClear();
});

const totals = (s: SharedWorkload) => s.groups.flatMap((g) => g.resources.map((r) => [r.resource, r.total, r.byProject.map((p) => [p.projectName, p.total])]));

/**
 * Alpha : « Serveurs » 10 j (Marie ; Marie 60 %, Paul 40 %) ; « Migration » 8 j (Paul ; reste réestimé 5 j) ;
 *         « Secret » 4 j (Marie ; Zoé 50 % ; reste réestimé 3 j) — Zoé n'apparaît que par cette part.
 * Beta  : « Recette » 2 j (Paul ; Marie 50 % ; reste réestimé 1 j).
 */
async function seeded() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const method = pilotageSimpleMethod();
  await a.call('methods.importDefinition', { definition: method });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: method.key, fields: {} });
  const beta = await a.call('projects.create', { name: 'Beta', methodKey: method.key, fields: {} });
  const action = (projectId: string, title: string, fields: Record<string, string | number>) => a.call('items.create', { projectId, typeKey: 'action', title, fields });
  const person = async (name: string) => (await a.call('people.add', { name })).people.find((p) => p.name === name)!.id;
  const marie = await person('Marie Durand');
  const paul = await person('Paul Petit');
  const zoe = await person('Zoé Cachée');
  const serveurs = await action(alpha.id, 'Serveurs', { responsable: 'Marie Durand', charge: 10, echeance: FAR });
  const migration = await action(alpha.id, 'Migration', { responsable: 'Paul Petit', charge: 8, echeance: FAR });
  const secret = await action(alpha.id, 'Secret', { responsable: 'Marie Durand', charge: 4, echeance: FAR });
  const recette = await action(beta.id, 'Recette', { responsable: 'Paul Petit', charge: 2, echeance: FAR });
  await a.call('resources.assign', { projectId: alpha.id, itemId: serveurs.id, parts: [{ personId: marie, percent: 60 }, { personId: paul, percent: 40 }] });
  await a.call('resources.assign', { projectId: alpha.id, itemId: secret.id, parts: [{ personId: zoe, percent: 50 }] });
  await a.call('resources.assign', { projectId: beta.id, itemId: recette.id, parts: [{ personId: marie, percent: 50 }] });
  await a.call('timesheets.setRemaining', { projectId: alpha.id, itemId: migration.id, remaining: 5 });
  await a.call('timesheets.setRemaining', { projectId: alpha.id, itemId: secret.id, remaining: 3 });
  await a.call('timesheets.setRemaining', { projectId: beta.id, itemId: recette.id, remaining: 1 });
  return { a, alpha, beta, serveurs, migration, secret, recette };
}
describe('BAO-5 étape 2 — la charge partagée lit les affectations et les restes à faire', () => {
  it('lecteur complet : parts et restes comptés ; par projet, le même total que l’onglet « Charge »', async () => {
    const s = await seeded();
    const shared = await s.a.call('portfolio.workload', { period: 'week' });
    // Marie : 6 (Serveurs) + 1,5 (moitié du reste 3 de Secret) + 0,5 (moitié du reste 1 de Recette).
    // Paul : 4 (Serveurs) + 5 (reste de Migration) + 0,5 (Recette). Zoé : 1,5 (Secret).
    expect(totals(shared)).toEqual([
      ['Marie Durand', 8, [['Alpha', 7.5], ['Beta', 0.5]]],
      ['Paul Petit', 9.5, [['Alpha', 9], ['Beta', 0.5]]],
      ['Zoé Cachée', 1.5, [['Alpha', 1.5]]],
    ]);
    for (const p of [s.alpha, s.beta]) {
      const tab = await s.a.call('finance.workload', { projectId: p.id });
      const fromShared = shared.groups[0]!.resources.flatMap((r) => r.byProject.filter((x) => x.projectId === p.id).map((x) => [r.resource, x.total]));
      expect(fromShared, p.name).toEqual(tab.resources.map((r) => [r.resource, r.total]));
    }
    const text = shared.explanations.join(' ');
    expect(text).toContain('compte pour son reste à faire');
    expect(text).not.toContain('ne sont pas repris ici');
  }, 60_000);
});
