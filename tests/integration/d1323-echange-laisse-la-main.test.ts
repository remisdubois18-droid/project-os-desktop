/** Un gros échange d'équipe laisse passer les gestes de la personne (D-1323), à l'envoi comme à la réception. */
import { expect, it, vi } from 'vitest';
import { EXCHANGE_TIMES } from '../../src/backend/modules/team/transport/exchange';
import { admet, ana, equipeAssemblee, membre, ordinateur, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();
const N = 200;

/** Plus grand nombre d'enregistrements faits d'affilée pendant l'échange, sans qu'un geste de la personne puisse passer. */
async function daffilee(o: Ordinateur): Promise<{ enregistrements: number; pire: number }> {
  const session = o.app.requireSession();
  const tx = session.tx.bind(session);
  const compte = { enregistrements: 0, pire: 0 };
  let suite = 0;
  const espion = vi.spyOn(session, 'tx').mockImplementation((fn) => {
    if (!session.db.inTransaction) {
      if (suite === 0) setImmediate(() => (suite = 0));
      suite += 1;
      compte.enregistrements += 1;
      compte.pire = Math.max(compte.pire, suite);
    }
    return tx(fn);
  });
  await o.echange().finally(() => espion.mockRestore());
  return compte;
}

it('deux cents changements partent et arrivent, et l’application répond entre deux', async () => {
  const bo = await ordinateur('Bo');
  await admet(ana, bo);
  const { id: projectId } = await ana.call('projects.create', { name: 'Refonte', code: 'RF', methodKey: 'builtin.simple' });
  const modification = (await ana.equipe()).profiles.find((p) => p.name === 'Modification')!.id;
  await ana.call('team.shareProject', { projectId, access: [{ memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: modification } }] });
  await ana.echange();
  await bo.echange();
  for (let i = 0; i < N; i += 1) await ana.call('items.create', { projectId, typeKey: 'action', title: `Tâche ${i}` });
  const avant = EXCHANGE_TIMES.workMs;
  // Une part de travail aussitôt finie : chaque entrée dans la base rend la main.
  EXCHANGE_TIMES.workMs = 0;
  try {
    // Sans rendre la main : 7 d'affilée à l'envoi, 9 à la réception.
    for (const o of [ana, bo]) {
      const { enregistrements, pire } = await daffilee(o);
      expect(enregistrements).toBeGreaterThan(5);
      expect(pire).toBeLessThanOrEqual(3);
    }
  } finally {
    EXCHANGE_TIMES.workMs = avant;
  }
  const titres = async (o: Ordinateur) => ((await o.call('items.list', { projectId })) as { title: string }[]).map((i) => i.title).sort();
  expect(await titres(bo)).toHaveLength(N);
  expect(await titres(bo)).toEqual(await titres(ana));
}, 120_000);
