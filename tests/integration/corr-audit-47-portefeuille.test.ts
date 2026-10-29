/**
 * CORR-AUDIT-47, point 1 — le principe vaut pour les anciens genres à résumé : un point ajouté à l'ordre du jour d'une
 * réunion que le compte ne lit pas n'apparaît pas, par son titre, dans `lastActivity.summary` du portefeuille.
 * Les quatre genres nouveaux (pièce, étiquette, commentaire, placement) sont dans `sec-portfolio-activite.test.ts`.
 */
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };

it('réunion non lue : le titre du point d’ordre du jour n’est cité ni à Tia, ni à personne qui ne lit pas la réunion', async () => {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const lue = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action lue' });
  const copil = (await app.call('meetings.schedule', { projectId: alpha.id, title: 'Copil', date: '2026-10-10' })).meeting;
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  const acc = await app.call('access.createAccount', { name: 'Tia' });
  const role = await app.call('access.createRole', {
    name: 'Rôle Tia',
    permissions: [
      { grant: { kind: 'group', group: 'portfolio', nature: 'read' }, scope: WS },
      { grant: { kind: 'group', group: 'history', nature: 'read' }, scope: { kind: 'project', projectId: alpha.id } },
      { grant: { kind: 'capability', method: 'projects.get' }, scope: { kind: 'project', projectId: alpha.id } },
      { grant: READ, scope: { kind: 'object', objectId: lue.id } },
    ],
  });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await app.call('meetings.addAgendaPoint', { meetingId: copil.id, title: 'Licenciement SECRET-ORDRE' });
  const summaryOf = async () => (await app.call('portfolio.overview', { today: '2026-10-20' })).rows.find((r) => r.projectId === alpha.id)!.lastActivity?.summary;
  expect(await summaryOf()).toContain('SECRET-ORDRE'); // le propriétaire lit tout
  await app.call('access.selectAccount', { accountId: acc.id });
  expect(await summaryOf()).not.toContain('SECRET-ORDRE');
  // Contrôle après la lecture : le refus est inscrit à l'historique et deviendrait la dernière activité.
  await expect(app.call('items.get', { id: copil.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  void owner;
}, 60_000);
