/**
 * Tranche PIL-B : règle sur laquelle repose l'absence des boutons du pilotage (D-UC08-3). Les écritures du pilotage ont une cible
 * « projet » seule : une permission accordée sur un autre projet, sur un type, sur un objet ou sous une règle (« @moi ») donne
 * `partial` à l'aperçu des droits (`access.myPermissions`) **et** un refus à l'appel. L'écran traite donc `partial` comme un refus
 * certain (`usePilotRights`). Si la grille change cette règle, cet essai le signale (D-PIL-1).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env.cleanup());

/** Écritures du pilotage et un appel minimal pour chacune (le refus d'accès précède toute validation métier). */
const METHODS = [
  'phases.decide',
  'phases.plan',
  'phases.assignRole',
  'projects.close',
  'projects.reopen',
  'projects.archive',
  'projects.unarchive',
  'baselines.capture',
  'finance.setCapacity',
] as const;

describe('PIL-B : écritures du pilotage, cible « projet » seule', () => {
  it('droit sur un autre projet, un type, un objet ou sous une règle : `partial` à l’aperçu et refus à l’appel', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const travaux = await app.call('projects.create', { name: 'Travaux', methodKey: phasesMethod.key, methodVersion: phasesMethod.version });
    const voirie = await app.call('projects.create', { name: 'Voirie', methodKey: phasesMethod.key, methodVersion: phasesMethod.version });
    const action = await app.call('items.create', { projectId: travaux.id, typeKey: 'action', title: 'Commander', fields: { responsable: 'Lou' } });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const reader = await app.call('access.createRole', { name: 'Lecture', fromPreset: 'observateur' });

    const cases: [string, (m: string) => AccessPermission][] = [
      ['autre projet', (m) => ({ grant: { kind: 'capability', method: m }, scope: { kind: 'project', projectId: voirie.id } })],
      ['type', (m) => ({ grant: { kind: 'capability', method: m }, scope: { kind: 'type', typeKey: 'action', projectId: travaux.id } })],
      ['objet', (m) => ({ grant: { kind: 'capability', method: m }, scope: { kind: 'object', objectId: action.id } })],
      ['règle', (m) => ({ grant: { kind: 'capability', method: m }, scope: { kind: 'workspace' }, rule: { op: 'eq', field: 'responsable', value: '@moi' } })],
    ];
    const params = (m: string): unknown => {
      switch (m) {
        case 'phases.decide':
          return { projectId: travaux.id, rev: travaux.rev, phaseKey: phasesMethod.phases[0]!.key, kind: 'approved' };
        case 'phases.plan':
          return { projectId: travaux.id, phaseKey: phasesMethod.phases[0]!.key, plannedEnd: '2099-01-01' };
        case 'phases.assignRole':
          return { projectId: travaux.id, roleKey: 'sponsor', person: 'Lou' };
        case 'projects.close':
          return { id: travaux.id, rev: travaux.rev, kind: 'derogation', comment: 'bilan' };
        case 'projects.reopen':
          return { id: travaux.id, rev: travaux.rev, reason: 'motif' };
        case 'projects.archive':
        case 'projects.unarchive':
          return { id: travaux.id, rev: travaux.rev };
        case 'baselines.capture':
          return { projectId: travaux.id, label: 'Constat' };
        default:
          return { projectId: travaux.id, resource: 'Lou', capacity: 3 };
      }
    };

    let n = 0;
    for (const [label, perm] of cases) {
      const account = await app.call('access.createAccount', { name: `Lou ${++n}` });
      const role = await app.call('access.createRole', { name: `Pilotage (${label})`, permissions: METHODS.map((m) => perm(m)) });
      await app.call('access.assign', { accountId: account.id, roleId: role.id, scope: { kind: 'workspace' } });
      await app.call('access.assign', { accountId: account.id, roleId: reader.id, scope: { kind: 'workspace' } });
      await app.call('access.selectAccount', { accountId: account.id });
      const view = (await app.call('access.myPermissions', { projectId: travaux.id })).capabilities;
      for (const m of METHODS) {
        expect(view.find((c) => c.method === m)?.decision, `${label} : aperçu de ${m}`).toBe('partial');
        await expect(app.call(m as never, params(m) as never), `${label} : appel de ${m}`).rejects.toMatchObject({ code: 'FORBIDDEN' });
      }
      await app.call('access.selectAccount', { accountId: owner.id });
    }
  });
});
