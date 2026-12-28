/** D-803 à D-805 avec la vraie application : un projet Scrum passe à la version qui suit les anomalies sans rien perdre ; un registre d'un projet clos se relit. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { resolveAgileConfig } from '../../src/core/agile/config';
import { computeVersions } from '../../src/core/agile/versions';
import type { Item } from '../../src/core/contracts/entities';
import { iterationsCourtes_2_5_0, iterationsCourtes_2_6_0 } from '../../src/core/methods/library';
import type { Atomic, CallFn } from '../../src/renderer/api/atomic';
import { closeSprint } from '../../src/renderer/features/agile/sprint-run';
import { readRegisterLessons } from '../../src/renderer/features/projects/closed-lessons';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Essai' });
});
afterEach(() => env.cleanup());

const make = (projectId: string, typeKey: string, title: string, fields: Record<string, unknown> = {}) => app.call('items.create', { projectId, typeKey, title, fields: fields as Item['fields'] });
const move = async (i: Item, ...states: string[]) => {
  let now = await app.call('items.get', { id: i.id });
  for (const to of states) now = await app.call('items.transition', { id: i.id, rev: now.rev, to });
  return now;
};

it('Scrum 2.5.0 vers 2.6.0 : rien à trancher, tout reste ; une anomalie se range, se reporte et se compte dans sa version', async () => {
  await app.call('methods.importDefinition', { definition: iterationsCourtes_2_5_0 });
  const { id: projectId } = await app.call('projects.create', { name: 'Portail', methodKey: 'pret.iterations_courtes' });
  const s1 = await move(await make(projectId, 'sprint', 'Sprint 1', { objectif_sprint: 'Se connecter', debut: '2027-01-04', fin: '2027-01-15' }), 'en_cours');
  const h = await make(projectId, 'histoire', 'Créer un compte', { estimation: 5, sprint: s1.id });
  await app.call('methods.importDefinition', { definition: iterationsCourtes_2_6_0 });
  const plan = await app.call('projects.migrationPlan', { id: projectId, toVersion: '2.6.0' });
  expect(plan.blocking).toEqual([]);
  await app.call('projects.migrate', { id: projectId, rev: (await app.call('projects.get', { id: projectId })).project.rev, toVersion: '2.6.0' });
  expect(await app.call('items.get', { id: h.id })).toMatchObject({ title: 'Créer un compte', state: h.state, fields: { estimation: 5, sprint: s1.id } });

  const v1 = await make(projectId, 'version_produit', 'Version 1', { date_livraison: '2027-02-01' });
  const s2 = await make(projectId, 'sprint', 'Sprint 2');
  const bug = await make(projectId, 'anomalie', 'Le mot de passe est refusé', { gravite: 'bloquante', estimation: 2, sprint: s1.id, version: v1.id, histoire: h.id });
  expect(bug.ref).toMatch(/AN-1$/);
  const config = resolveAgileConfig(iterationsCourtes_2_6_0).config!;
  const atomic = (await lotOf<CallFn>(app)) as unknown as Atomic<CallFn>;
  await closeSprint(atomic, iterationsCourtes_2_6_0, config, { projectId, sprintId: s1.id, shownIds: [h.id, bug.id], to: 'termine', answers: { fields: { bilan: 'Tenue.' } } as never, destination: { kind: 'sprint', id: s2.id } });
  expect((await app.call('items.get', { id: bug.id })).fields.sprint).toBe(s2.id);
  const versions = async () => computeVersions(iterationsCourtes_2_6_0, config, await app.call('items.list', { projectId }))!;
  expect((await versions()).versions[0]).toMatchObject({ planned: 2, remaining: 2, open: [{ typeKey: 'anomalie', count: 1 }] });
  await move(bug, 'en_correction', 'corrigee', 'verifiee');
  expect((await versions()).versions[0]).toMatchObject({ completed: 2, remaining: 0, open: [] });
});

describe('registre des enseignements', () => {
  it('Méthode simple et par phases : noté dans un projet, relu une fois le projet clos', async () => {
    for (const methodKey of ['builtin.simple', 'builtin.phases']) {
      const { id } = await app.call('projects.create', { name: `Projet ${methodKey}`, methodKey });
      await move(await make(id, 'enseignement', 'Prévenir plus tôt', { description: 'Livraison tardive.', recommandation: 'Appeler la veille.' }), 'partage');
      const reads = {
        projects: () => app.call('projects.list', { status: ['closed' as const, 'archived' as const] }),
        method: async (p: { methodKey: string; methodVersion: string }) => (await app.call('methods.get', { key: p.methodKey, version: p.methodVersion })).definition,
        items: (projectId: string, typeKeys: string[]) => app.call('items.list', { projectId, typeKeys }),
      };
      expect((await readRegisterLessons(methodKey, reads)).lessons).toEqual([]);
      const { method } = await app.call('projects.get', { id });
      const rev = async () => (await app.call('projects.get', { id })).project.rev;
      for (const p of method.definition.phases) {
        const decide = async (kind: 'approved' | 'derogation') => app.call('phases.decide', { projectId: id, rev: await rev(), phaseKey: p.key, kind, comment: 'Essai' });
        await decide('approved').catch(() => decide('derogation'));
      }
      await app.call('projects.close', { id, rev: await rev(), kind: 'approved', comment: 'Fin' });
      expect((await readRegisterLessons(methodKey, reads)).lessons).toMatchObject([{ projectId: id, title: 'Prévenir plus tôt', description: 'Livraison tardive.', advice: [{ label: 'Recommandation', text: 'Appeler la veille.' }] }]);
    }
  });
});
