/**
 * Relecture du module Réunions, constat 12, par l'API réelle : une proposition dont la réunion est à la corbeille reste en attente. Elle
 * revient avec la réunion restaurée ; rejetée entre-temps depuis l'onglet « Propositions », elle garde son motif dans la réunion.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace fictif' });
});
afterEach(() => env.cleanup());

it('réunion à la corbeille : la proposition se lit, ne s’accepte pas, se rejette ; restaurée, la réunion retrouve les deux', async () => {
  const projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
  const { meeting } = await app.call('meetings.schedule', { projectId, title: 'Point d’équipe', date: '2026-12-17' });
  const propose = async (title: string) => (await app.call('meetings.createProposal', { meetingId: meeting.id, targetTypeKey: 'action', title })).proposal.id;
  const [kept, dropped] = [await propose('Relancer'), await propose('Annuler la salle')];
  const trashed = await app.call('items.delete', { id: meeting.id, rev: (await app.call('items.get', { id: meeting.id })).rev });

  const pending = async () => (await app.call('proposals.list', { projectId, status: ['pending'] })).map((p) => p.id);
  expect(await pending()).toEqual([kept, dropped]);
  // Ce que l'onglet lit pour nommer la réunion.
  expect(await app.call('items.get', { id: meeting.id })).toMatchObject({ ref: 'R-1', title: 'Point d’équipe', deletedAt: expect.any(String) });
  await expect(app.call('proposals.accept', { id: kept })).rejects.toMatchObject({ code: 'VALIDATION' });
  expect(await app.call('items.list', { projectId, typeKeys: ['action'] })).toEqual([]);
  await app.call('proposals.reject', { id: dropped, note: 'Salle déjà libérée' });
  expect(await pending()).toEqual([kept]);

  await app.call('items.restore', { id: meeting.id, rev: trashed.rev });
  const { proposals } = await app.call('meetings.get', { meetingId: meeting.id });
  expect(proposals.map((x) => [x.proposal.id, x.proposal.status, x.proposal.decisionNote])).toEqual([
    [kept, 'pending', null],
    [dropped, 'rejected', 'Salle déjà libérée'],
  ]);
  await expect(app.call('meetings.acceptProposal', { id: kept })).resolves.toMatchObject({ item: { title: 'Relancer' } });
});
