/** D-789 en équipe : deux ordinateurs qui agissent sans s'être vus finissent avec le même déroulé, et une seule décision. */
import { afterEach, describe, expect, it } from 'vitest';
import type { Runsheet } from '../../src/core/runsheets/model';
import { runsheetState } from '../../src/core/runsheets/model';
import { echanger, fermerPostes, memeEtat, partage, type Poste } from '../helpers/postes';

afterEach(fermerPostes);

async function lance() {
  const { postes, scope, projet } = await partage('Ana', 'Bo');
  const [ana, bo] = postes as [Poste, Poste];
  const { id } = await ana.app.call('runsheet.create', { projectId: projet, title: 'Bascule', startAt: '2026-12-28T21:00:00.000Z' });
  const gate = (await ana.app.call('runsheet.addStep', { id, track: 'main', kind: 'gate', title: 'On continue ?', offsetMin: 0, durationMin: 5 })).steps[0]!.id;
  await ana.app.call('runsheet.addStep', { id, track: 'back', kind: 'step', title: 'Remettre', offsetMin: 0, durationMin: 5 });
  await ana.app.call('runsheet.start', { id });
  echanger(postes);
  const apres = async (): Promise<Runsheet> => {
    echanger(postes);
    memeEtat(postes, scope);
    const [chezAna, chezBo] = await Promise.all([ana, bo].map(async (p) => (await p.app.call('runsheet.list', { projectId: projet }))[0]!));
    // `rev` compte les écritures de chaque ordinateur : il n'est pas partagé.
    const sansRev = (r: Runsheet | undefined) => r && { ...r, rev: 0, steps: r.steps.map((s) => ({ ...s, rev: 0 })) };
    expect(sansRev(chezBo)).toEqual(sansRev(chezAna));
    return chezAna!;
  };
  return { ana, bo, id, gate, apres };
}

describe('déroulé à deux ordinateurs', () => {
  it.each(['ana', 'bo'] as const)('décisions contraires prises en même temps (%s revient en arrière) : l’état suit la décision gardée', async (qui) => {
    const e = await lance();
    const [recule, continue_] = qui === 'ana' ? [e.ana, e.bo] : [e.bo, e.ana];
    await recule.app.call('runsheet.decide', { id: e.id, stepId: e.gate, decision: 'back' });
    await continue_.app.call('runsheet.decide', { id: e.id, stepId: e.gate, decision: 'continue' });
    const r = await e.apres();
    const { decision, endedAt } = r.steps.find((s) => s.id === e.gate)!;
    expect(r.backAt).toBe(decision === 'back' ? endedAt : null);
  });

  it.each(['decide', 'goBack'] as const)('retour en arrière ici (%s), déroulé terminé là-bas : les deux restent', async (geste) => {
    const e = await lance();
    if (geste === 'decide') await e.ana.app.call('runsheet.decide', { id: e.id, stepId: e.gate, decision: 'back' });
    else await e.ana.app.call('runsheet.goBack', { id: e.id });
    await e.bo.app.call('runsheet.close', { id: e.id });
    expect(runsheetState(await e.apres())).toBe('rolled_back');
  });

  it('une étape ajoutée à un déroulé supprimé ailleurs disparaît avec lui', async () => {
    const e = await lance();
    await e.ana.app.call('runsheet.remove', { id: e.id });
    await e.bo.app.call('runsheet.addStep', { id: e.id, track: 'main', kind: 'step', title: 'Vérifier', offsetMin: 5, durationMin: 5 });
    expect(await e.apres()).toBeUndefined();
    for (const p of [e.ana, e.bo]) expect(p.s.db.all('SELECT id FROM runsheet_steps')).toEqual([]);
  });
});
