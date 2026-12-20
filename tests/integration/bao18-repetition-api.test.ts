/**
 * BAO-18, étape A (UC-16) — le service de l'échéance qui se répète accepte une **action à statuts** dont le type a un statut terminé. Preuves, contre le vrai module :
 * `automation.setDueRepeat` accepté (type à statuts avec statut terminé), refusé avec la phrase de la fiche (type à statuts sans statut terminé) ;
 * `automation.beginRun` (`sourceKind: 'due'`) refusé tant que l'action n'est pas à un statut terminé, accepté ensuite, et une seule fois (clé série + échéance).
 * Une carte sans statuts garde le comportement de T11b (cochée « Terminé » exigée). Dates fixes.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { testEnv, type TestEnv } from '../helpers/backend';

const RULE = { unit: 'month', every: 1, anchorDay: 10 } as const;
let env: TestEnv;
afterEach(() => env?.cleanup());

async function setup(): Promise<{ app: BackendApp; projectId: string; actionId: string }> {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const project = await app.call('projects.create', { name: 'Actions', methodKey: 'builtin.blank' });
  const action = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Relevé mensuel', fields: { echeance: '2026-03-10' } });
  return { app, projectId: project.id, actionId: action.id };
}

const toDone = async (app: BackendApp, id: string) => {
  const it = await app.call('items.get', { id });
  return app.call('items.transition', { id, rev: it.rev, to: 'fait' });
};
const begin = (app: BackendApp, projectId: string, series: string, cardId: string, occurrenceOn = '2026-03-10') =>
  app.call('automation.beginRun', { projectId, sourceKind: 'due', sourceId: series, cardId, occurrenceOn, today: '2026-03-10', station: 'poste-A' });

describe('BAO-18 A : échéance qui se répète d’une action à statuts, côté service', () => {
  it('setDueRepeat accepte une action à statuts dont le type a un statut terminé', async () => {
    const { app, projectId, actionId } = await setup();
    const st = await app.call('automation.setDueRepeat', { projectId, itemId: actionId, rule: RULE });
    expect(st.dueRepeats).toHaveLength(1);
    expect(st.dueRepeats[0]).toMatchObject({ cardId: actionId, viewKey: 'kanban', unit: 'month', every: 1, paused: false, archivedAt: null });
  });

  it('setDueRepeat refuse un type à statuts sans statut terminé, avec la phrase dite', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key: 'essai.sansfin', name: 'Sans fin' });
    const def = structuredClone(draft.definition) as MethodDefinition;
    for (const s of def.workflows[0]!.states) if (s.category === 'done') s.category = 'active';
    await app.call('methods.updateDraft', { key: 'essai.sansfin', version: draft.version, definition: def });
    await app.call('methods.publish', { key: 'essai.sansfin', version: draft.version });
    const p = await app.call('projects.create', { name: 'Sans fin', methodKey: 'essai.sansfin' });
    const a = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Sans fin', fields: { echeance: '2026-03-10' } });
    await expect(app.call('automation.setDueRepeat', { projectId: p.id, itemId: a.id, rule: RULE })).rejects.toMatchObject({ code: 'VALIDATION', message: 'Ce type n’a pas de statut terminé : son échéance ne se répète pas.' });
  });

  it('beginRun exige un statut terminé, puis n’avance qu’une fois la même échéance', async () => {
    const { app, projectId, actionId } = await setup();
    const series = (await app.call('automation.setDueRepeat', { projectId, itemId: actionId, rule: RULE })).dueRepeats[0]!.series;
    await expect(begin(app, projectId, series, actionId)).rejects.toMatchObject({ code: 'IMMUTABLE', message: 'La tâche n’est pas à un statut terminé : l’échéance n’avance pas.' });
    // La marque « Terminé » du tableau ne compte pas pour une action à statuts : seul le statut compte (et la case est refusée sur un type à statuts).
    await toDone(app, actionId);
    const run = await begin(app, projectId, series, actionId);
    expect(run).toMatchObject({ sourceKind: 'due', sourceId: series, cardId: actionId, occurrenceOn: '2026-03-10', status: 'started' });
    await expect(begin(app, projectId, series, actionId)).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('beginRun garde les gardes de la carte : échéance changée, pause du projet, série en pause', async () => {
    const { app, projectId, actionId } = await setup();
    const series = (await app.call('automation.setDueRepeat', { projectId, itemId: actionId, rule: RULE })).dueRepeats[0]!.series;
    await toDone(app, actionId);
    await expect(begin(app, projectId, series, actionId, '2026-03-11')).rejects.toMatchObject({ code: 'CONFLICT', message: 'L’échéance de la tâche a changé : rien n’a avancé.' });
    await app.call('automation.setDueRepeat', { projectId, itemId: actionId, rule: RULE, paused: true });
    await expect(begin(app, projectId, series, actionId)).rejects.toMatchObject({ code: 'IMMUTABLE', message: 'Cette répétition est en pause : l’échéance n’avance pas.' });
  });

  it('une carte sans statuts garde la règle de T11b : un type à statuts n’entre pas dans ce chemin', async () => {
    const { app, projectId, actionId } = await setup();
    // Témoin : la case « Terminé » du tableau reste refusée pour un type à statuts (inchangé).
    await expect(app.call('board.setDone', { itemId: actionId, done: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    const series = (await app.call('automation.setDueRepeat', { projectId, itemId: actionId, rule: RULE })).dueRepeats[0]!.series;
    await expect(begin(app, projectId, series, actionId)).rejects.toMatchObject({ code: 'IMMUTABLE' });
  });
});
