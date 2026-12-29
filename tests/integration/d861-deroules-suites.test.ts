/** D-861, D-862 : un passage de statut qui pose la date, et un projet d'arrivée partagé où la personne n'écrit pas les déroulés. */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { simpleMethod } from '../../src/core/methods/builtin';
import { localDay, localInstant } from '../../src/core/reminders/personal';
import type { CopyCall } from '../../src/renderer/features/projects/project-copy/project-copy-run';
import { performTransfer } from '../../src/renderer/features/projects/transfer/transfer-run';
import { testEnv, type TestEnv } from '../helpers/backend';
import { equipe, partout } from '../helpers/equipe-droits';
import { lotOf } from '../helpers/lot-ecran';
import { fermerPostes } from '../helpers/postes';

let env: TestEnv | null = null;
afterEach(() => {
  env?.cleanup();
  env = null;
  fermerPostes();
});

const deroule = (app: BackendApp, projectId: string, itemId: string) => app.call('runsheet.create', { projectId, title: 'Bascule', startAt: localInstant('2031-03-10', '20:30')!, itemId, steps: [{ title: 'Couper', offsetMin: 0, durationMin: 10 }] });
const jours = async (app: BackendApp, projectId: string) => (await app.call('runsheet.list', { projectId })).map((r) => localDay(new Date(r.startAt)));

/** La méthode simple, où terminer une action écrit son échéance. */
const quiDate = ((): MethodDefinition => {
  const d = structuredClone(simpleMethod) as MethodDefinition;
  const flow = d.workflows.find((w) => w.key === d.objectTypes.find((t) => t.key === 'action')!.workflow)!;
  flow.transitions = flow.states.map((s) => ({ from: '*', to: s.key, ...(s.category === 'done' ? { set: [{ field: 'echeance', to: 'today' }] } : {}) })) as never;
  return { ...d, key: 'test.date', name: 'Qui date' };
})();

describe('un passage de statut qui pose la date', () => {
  const ouvrir = async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Déroulés' });
    await app.call('methods.importDefinition', { definition: quiDate });
    const projet = (await app.call('projects.create', { name: 'Ici', methodKey: 'test.date' })).id;
    const a = await app.call('items.create', { projectId: projet, typeKey: 'action', title: 'Basculer', fields: { echeance: '2031-03-10' } });
    return { app, projet, a };
  };
  it('annulé, il rend la date de l’élément et celle du déroulé', async () => {
    const { app, projet, a } = await ouvrir();
    await deroule(app, projet, a.id);
    const fini = await app.call('items.transition', { id: a.id, rev: a.rev, to: 'terminee' });
    expect(await jours(app, projet)).not.toEqual(['2031-03-10']);
    await app.call('items.undoTransition', { id: a.id, rev: fini.rev });
    expect([(await app.call('items.get', { id: a.id })).fields.echeance, await jours(app, projet)]).toEqual(['2031-03-10', ['2031-03-10']]);
  });
  it('rejoué par un déplacement, il ne change pas le jour du déroulé', async () => {
    const { app, projet, a } = await ouvrir();
    const fini = await app.call('items.transition', { id: a.id, rev: a.rev, to: 'terminee' });
    await deroule(app, projet, fini.id);
    const la = (await app.call('projects.create', { name: 'Là-bas', methodKey: 'test.date' })).id;
    await performTransfer(app.call.bind(app) as unknown as CopyCall, await lotOf<CopyCall>(app), projet, la, { mode: 'move', itemIds: [a.id], types: { action: 'action' } });
    expect(await jours(app, la)).toEqual(['2031-03-10']);
  });
});

describe('vers un projet partagé, sans le droit d’écrire ses déroulés', () => {
  it('la tâche part, le déroulé ne suit pas, et le plan le compte avant', async () => {
    const { pilotage: _p, ...sansPilotage } = partout('edit') as Record<string, 'edit'>;
    const { b, projet } = await equipe(sansPilotage as never);
    const app = b.app;
    const ici = (await app.call('projects.create', { name: 'À moi', methodKey: 'builtin.simple' })).id;
    const a = await app.call('items.create', { projectId: ici, typeKey: 'action', title: 'Basculer', fields: {} });
    await deroule(app, ici, a.id);
    const fait = await performTransfer(app.call.bind(app) as unknown as CopyCall, await lotOf<CopyCall>(app), ici, projet, { mode: 'move', itemIds: [a.id], types: { action: 'action' } });
    expect([fait.made.map((i) => i.title), await jours(app, projet), await jours(app, ici)]).toEqual([['Basculer'], [], ['2031-03-10']]);
    expect(fait.plan).toMatchObject({ runsheetsRefused: 1, runsheetsStay: 0 });
  });
});
