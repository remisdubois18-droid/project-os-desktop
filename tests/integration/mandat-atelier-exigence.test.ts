/**
 * Mandat D-288, tranche atelier-exigence — une réunion propose une exigence, sur l'API réelle (SQLite temporaire) : acceptée
 * seulement si la méthode déclare le rôle « Exigences » ; l'acceptation crée l'exigence avec son extrait ; sans rôle déclaré,
 * le refus d'avant est gardé, et un autre type (cas de test) reste refusé.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';
import { cycleVCopie, methodeRecette } from '../fixtures/bao14/methode';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

async function meetingIn(definition: ReturnType<typeof methodeRecette>) {
  await app.call('methods.importDefinition', { definition });
  const projectId = (await app.call('projects.create', { name: 'Projet fictif', methodKey: definition.key })).id;
  const meeting = (await app.call('meetings.schedule', { projectId, title: 'Atelier de cadrage', date: '2026-12-10' })).meeting;
  return { projectId, meetingId: meeting.id };
}

describe('atelier-exigence — proposer une exigence depuis une réunion', () => {
  it('rôle « Exigences » déclaré : proposition enregistrée, puis exigence créée à l’acceptation, extrait conservé', async () => {
    const { projectId, meetingId } = await meetingIn(methodeRecette());
    const excerpt = 'Sondage « Bilan de l’atelier », question « Un commentaire ? » : « Exporter le registre en CSV »';
    expect(await app.call('meetings.checkProposal', { meetingId, targetTypeKey: 'exigence', title: 'Exporter le registre' })).toEqual([]);
    const p = await app.call('meetings.createProposal', { meetingId, targetTypeKey: 'exigence', title: 'Exporter le registre en CSV', excerpt });
    expect(p.proposal).toMatchObject({ status: 'pending', targetTypeKey: 'exigence', sourceExcerpt: excerpt, sourceId: meetingId });
    const r = await app.call('meetings.acceptProposal', { id: p.proposal.id });
    expect(r.item).toMatchObject({ typeKey: 'exigence', title: 'Exporter le registre en CSV', projectId });
    expect(r.item.ref).toMatch(/^EX-/);
    expect(r.item.origin).toMatchObject({ kind: 'proposal', proposalId: p.proposal.id });
    // Une exigence n'est pas une décision : aucun lien « décidé en ».
    const links = await app.call('links.list', { projectId, itemId: r.item.id });
    expect(links.filter((l) => l.kind === 'decided_in')).toEqual([]);
  });

  it('action et décision : inchangées avec le rôle déclaré', async () => {
    const { meetingId } = await meetingIn(methodeRecette());
    for (const targetTypeKey of ['action', 'decision']) {
      const p = await app.call('meetings.createProposal', { meetingId, targetTypeKey, title: `Proposée : ${targetTypeKey}` });
      expect(p.proposal.status).toBe('pending');
    }
  });

  it('risque et réserve (D-1407) : proposés, acceptés, puis nommés dans le compte rendu', async () => {
    const { meetingId, projectId } = await meetingIn(methodeRecette());
    for (const [targetTypeKey, title] of [['risque', 'Livraison en retard'], ['reserve', 'Porte qui frotte']] as const) {
      const p = await app.call('meetings.createProposal', { meetingId, targetTypeKey, title });
      expect((await app.call('meetings.acceptProposal', { id: p.proposal.id })).item).toMatchObject({ typeKey: targetTypeKey, title, projectId });
    }
    const draft = (await app.call('meetings.generateMinutes', { meetingId })) as unknown;
    expect(JSON.stringify(draft)).toMatch(/\[Risque\] Livraison en retard[\s\S]*\[Réserve[^\]]*\] Porte qui frotte/);
  });

  it('sans rôle déclaré : l’exigence reste refusée (proposition et vérification), rien d’écrit', async () => {
    const { projectId, meetingId } = await meetingIn(cycleVCopie('test.sans_role'));
    await expect(app.call('meetings.createProposal', { meetingId, targetTypeKey: 'exigence', title: 'X' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('meetings.checkProposal', { meetingId, targetTypeKey: 'exigence', title: 'X' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('proposals.list', { projectId })).toEqual([]);
  });

  it('un autre type (cas de test) reste refusé, avec un message qui nomme les natures', async () => {
    const { meetingId } = await meetingIn(methodeRecette());
    await expect(app.call('meetings.createProposal', { meetingId, targetTypeKey: 'cas_test', title: 'X' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringContaining('des actions, des décisions, des exigences, des risques ou des réserves'),
    });
  });
});
