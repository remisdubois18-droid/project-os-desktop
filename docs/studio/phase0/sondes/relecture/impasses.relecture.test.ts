/* Relecture adversariale : autres impasses de clôture que P1 (lecture seule du dépôt ; espace temporaire). */
import { join } from 'node:path';
import { testEnv, type TestEnv } from '/home/user/project-os-desktop/tests/helpers/backend';
import type { BackendApp } from '/home/user/project-os-desktop/src/backend/app/backend-app';
import type { MethodDefinition } from '/home/user/project-os-desktop/src/core/contracts/method';
import { phasesMethod } from '/home/user/project-os-desktop/src/core/methods/builtin/phases';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

async function setup(mutate: (d: MethodDefinition) => void, passAll: boolean) {
  const copy = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: phasesMethod.version } });
  const d0 = structuredClone(copy.definition) as MethodDefinition;
  d0.closure = { ...(d0.closure ?? { checks: [] }), derogable: false };
  await app.call('methods.updateDraft', { key: copy.key, version: copy.version, definition: d0 });
  await app.call('methods.publish', { key: copy.key, version: copy.version });
  const p = await app.call('projects.create', { name: 'P', methodKey: copy.key });
  const rev = async () => (await app.call('projects.get', { id: p.id })).project.rev;
  let o = await app.call('phases.overview', { projectId: p.id });
  const steps = passAll ? 3 : 1;
  for (let i = 0; i < steps; i++) {
    await app.call('phases.decide', { projectId: p.id, rev: await rev(), phaseKey: o.current!, kind: o.canApprove ? 'approved' : 'derogation', comment: 'x' });
    o = await app.call('phases.overview', { projectId: p.id });
  }
  const v2 = await app.call('methods.createDraft', { from: { key: copy.key, version: copy.version } });
  const def = structuredClone(v2.definition) as MethodDefinition;
  mutate(def);
  await app.call('methods.updateDraft', { key: v2.key, version: v2.version, definition: def });
  await app.call('methods.publish', { key: v2.key, version: v2.version });
  const plan = await app.call('projects.migrationPlan', { id: p.id, toVersion: v2.version });
  await app.call('projects.migrate', { id: p.id, rev: await rev(), toVersion: v2.version });
  o = await app.call('phases.overview', { projectId: p.id });
  const c = await app.call('projects.closureOverview', { id: p.id });
  return { p, plan, o, c, rev };
}

describe('impasses de clôture hors P1', () => {
  it('R1 toutes les phases passées, puis une version ajoute une phase À LA FIN', async () => {
    const { plan, o, c } = await setup((d) => d.phases.push({ key: 'bilan', label: 'Bilan' }), true);
    console.log('R1 blocking=', JSON.stringify(plan.blocking), 'phases=', JSON.stringify(o.phases.map((x) => [x.key, x.status])), 'courante=', o.current, 'clôture=', JSON.stringify({ phasesComplete: c.phasesComplete, canClose: c.canClose }));
  });
  it('R2 phases réordonnées : une phase « à venir » passe AVANT la phase courante', async () => {
    const { plan, o, c } = await setup((d) => {
      const clo = d.phases.findIndex((x) => x.key === 'cloture');
      const [ph] = d.phases.splice(clo, 1);
      d.phases.splice(0, 0, ph!);
    }, false);
    console.log('R2 blocking=', JSON.stringify(plan.blocking), 'phases=', JSON.stringify(o.phases.map((x) => [x.key, x.status])), 'courante=', o.current, 'clôture=', JSON.stringify({ phasesComplete: c.phasesComplete, canClose: c.canClose }));
  });
});
