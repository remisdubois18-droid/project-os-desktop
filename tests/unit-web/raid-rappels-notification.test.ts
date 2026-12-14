/**
 * BAO-11, relance 1 de l'étape 4 (M1) — déclencheur de la notification de bureau : `boundedCounts` recopie le sixième nombre
 * facultatif `modules`, la somme « rien à signaler » le compte. Un poste où seules des revues de risques sont dues notifie ;
 * un objet à cinq nombres reste rendu tel quel (aucune clé `modules` ajoutée).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReminderCounts } from '../../src/core/contracts/api/shell';
import { REMINDER_COUNT_MAX } from '../../src/core/contracts/api/shell';
import { computeReminders } from '../../src/core/reminders/compute';
import { item, raidMethod } from '../fixtures/raid/projet';

type Mod = typeof import('../../src/renderer/shell/launch-reminder');
let mod: Mod;
beforeEach(async () => {
  vi.resetModules();
  mod = await import('../../src/renderer/shell/launch-reminder');
});

const ZERO: ReminderCounts = { overdue: 0, soon: 0, milestones: 0, meetings: 0, decisions: 0 };
const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};
async function run(counts: ReminderCounts): Promise<ReminderCounts[]> {
  const calls: ReminderCounts[] = [];
  const stop = mod.startLaunchReminder({
    load: async () => counts,
    notify: async (c) => (calls.push(c), { shown: true }),
    settings: async () => ({ frequency: 'launch', hour: 9 }),
    hour: () => 10,
    say: () => undefined,
    today: () => '2026-11-19',
    every: () => () => undefined,
  });
  await flush();
  stop();
  return calls;
}

describe('`boundedCounts`', () => {
  it('recopie `modules`, borné comme les autres', () => {
    expect(mod.boundedCounts({ ...ZERO, modules: 2 })).toStrictEqual({ ...ZERO, modules: 2 });
    expect(mod.boundedCounts({ ...ZERO, modules: REMINDER_COUNT_MAX + 5 })).toStrictEqual({ ...ZERO, modules: REMINDER_COUNT_MAX });
    expect(mod.boundedCounts({ ...ZERO, modules: -3 })).toStrictEqual({ ...ZERO, modules: 0 });
  });

  it('cinq nombres : rendu tel quel, sans clé `modules`', () => {
    expect(mod.boundedCounts({ ...ZERO, overdue: 1 })).toStrictEqual({ ...ZERO, overdue: 1 });
  });
});

describe('déclencheur', () => {
  it('seules des échéances de modules sont dues : la notification part, avec le nombre', async () => {
    expect(await run({ ...ZERO, modules: 2 })).toStrictEqual([{ ...ZERO, modules: 2 }]);
  });

  it('rien à signaler, `modules` nul ou absent : aucun appel', async () => {
    expect(await run({ ...ZERO, modules: 0 })).toEqual([]);
    vi.resetModules();
    mod = await import('../../src/renderer/shell/launch-reminder');
    expect(await run(ZERO)).toEqual([]);
  });

  it('les nombres du centre (`computeReminders().counts`) suffisent : un projet où seule une revue est due notifie', async () => {
    const reminders = computeReminders(
      [
        {
          id: 'p1',
          name: 'Chantier école',
          definition: raidMethod({ riskReviews: [{ typeKey: 'risque', nextReviewField: 'prochaine_revue' }] }),
          items: [item('risque', 'RQ-1', 'Retard de livraison', 'identifie', { prochaine_revue: '2026-11-18' })],
        },
      ],
      '2026-11-19',
    );
    expect(reminders.counts).toEqual({ ...ZERO, modules: 1 });
    expect(await run(reminders.counts)).toStrictEqual([{ ...ZERO, modules: 1 }]);
  });
});
