/**
 * BAO-27 étapes 2 à 5 (D-259, « Sans motif, sur un poste ») — demande d'absence en espace individuel : ni demande ni validation,
 * rien ne change ; la seule personne écrit toujours ses jours directement (`workcal.setPerson`). (Les essais des demandes et
 * validations entre comptes d'un même poste ont été retirés avec le mode équipe, D-313.)
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { WorkcalPart } from '../../src/core/contracts/api/workcal';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const span = (from: string, to: string = from, part: WorkcalPart = 'day') => ({ from, to, part });
/** Semaine du lundi 10 au vendredi 14 mars 2031. */
const WEEK = span('2031-03-10', '2031-03-14');

describe('BAO-27 étape 2 : demander', () => {
  it('espace individuel : ni demande ni validation, rien ne change', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'solo'), name: 'Seul' });
    expect(await a.call('workcal.leaves')).toEqual({ team: false, accountId: null, admin: false, hasManager: false, requests: [] });
    await expect(a.call('workcal.leaveRequest', WEEK)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('espace d’équipe') });
    await expect(a.call('workcal.leaveDecide', { id: 'x', rev: 1, decision: 'approve' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(a.call('workcal.leaveWithdraw', { id: 'x', rev: 1 })).rejects.toMatchObject({ code: 'VALIDATION' });
    // La seule personne écrit toujours ses jours directement.
    await a.call('workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [WEEK], worked: [] });
  }, 60_000);
});
