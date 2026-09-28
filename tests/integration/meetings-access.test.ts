/**
 * Cible d'accès des identifiants propres au module Réunions (écart EC-43, réponse K-3) : un compte limité à un projet
 * agit sur les points d'ordre du jour, participants, pièces et propositions des réunions de ce projet seulement ;
 * ailleurs, refus expliqué ; identifiant inconnu : règle prudente (espace). Mode individuel inchangé.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;

async function forbidden(p: Promise<unknown>): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect((e as PosError).code).toBe('FORBIDDEN');
    return e as PosError;
  }
  throw new Error('Refus attendu');
}

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
  const prepare = async (projectId: string) => {
    const m = await app.call('meetings.schedule', { projectId, title: 'Copil', date: '2026-10-10' });
    const point = await app.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, title: 'Point' });
    const participant = await app.call('meetings.addParticipant', { meetingId: m.meeting.id, name: 'Camille' });
    return { meetingId: m.meeting.id, pointId: point.id, participantId: participant.id };
  };
  return { app, alpha, beta, a: await prepare(alpha.id), b: await prepare(beta.id) };
}

describe('réunions : cible d’accès des identifiants du module (EC-43)', () => {
  it('mode individuel : rien ne change', async () => {
    const { app, b } = await setup();
    await app.call('meetings.updateAgendaPoint', { id: b.pointId, title: 'Libre' });
    await app.call('meetings.removeParticipant', { id: b.participantId });
  });

  it('compte limité au projet Alpha : points et participants d’Alpha permis, ceux de Bêta refusés, inconnu refusé', async () => {
    const { app, alpha, beta, a, b } = await setup();
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const acc = await app.call('access.createAccount', { name: 'Ana' });
    const permissions: AccessPermission[] = [{ grant: { kind: 'group', group: 'meetings' }, scope: WS }];
    const role = await app.call('access.createRole', { name: 'Réunions', permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });
    await app.call('access.selectAccount', { accountId: acc.id });

    expect((await app.call('meetings.updateAgendaPoint', { id: a.pointId, title: 'Relu' })).title).toBe('Relu');
    await app.call('meetings.moveAgendaPoint', { id: a.pointId, direction: 'up' });
    await app.call('meetings.removeParticipant', { id: a.participantId });

    await forbidden(app.call('meetings.updateAgendaPoint', { id: b.pointId, title: 'Non' }));
    await forbidden(app.call('meetings.removeParticipant', { id: b.participantId }));
    await forbidden(app.call('meetings.removeAgendaPoint', { id: '01990000-0000-7000-8000-00000000000c' }));

    // Le propriétaire (administrateur de l'espace) garde tout.
    await app.call('access.selectAccount', { accountId: owner.id });
    // La cible résolue est le projet de la réunion (Bêta), pas l'espace : le refus est tracé dans l'historique de Bêta.
    // (Preuve indépendante du texte du refus, qui peut masquer un projet invisible au compte : réponse K-10.)
    const betaHistory = await app.call('history.list', { projectId: beta.id });
    expect(betaHistory.some((ev) => ev.action === 'access.denied' && ev.entityId === 'meetings.updateAgendaPoint')).toBe(true);
    await app.call('meetings.removeAgendaPoint', { id: b.pointId });
  });
});
