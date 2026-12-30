/** Deux ordinateurs qui ont reçu les mêmes envois montrent la même chose, ou l'écran le dit (D-1360) ; la version de chacun (D-1361). */
import { describe, expect, it } from 'vitest';
import { SAME_TIMES } from '../../src/backend/modules/team/changes/same-view';
import { ana, equipeAssemblee, projetPartage, soi, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

const ecarts = async (o: Ordinateur) => (await o.call('team.exchange')).differences ?? [];
/** Ce qu'un ordinateur montre change sans qu'aucun envoi ne le dise : c'est ce qu'aucune règle ne doit permettre, et que la comparaison cherche. */
const derange = (o: Ordinateur, fiche: string): void => {
  o.s.db.run('UPDATE items SET title = ? WHERE id = ?', 'Titre resté en arrière', fiche);
  o.s.db.run('DELETE FROM temp.team_touched');
};

describe('comparaison entre ordinateurs', () => {
  it('rien à dire tant qu’ils montrent la même chose', async () => {
    const { bo, projet } = await projetPartage();
    await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'D’Ana' });
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'De Bo' });
    await tour(ana, bo, ana, bo);
    expect([await ecarts(ana), await ecarts(bo)]).toEqual([[], []]);
    const vue = await ana.call('team.health', { measure: false });
    expect(vue.devices.find((d) => !d.here)).toMatchObject({ differs: false, comparedAt: expect.any(String) });
  });

  it('un écart se dit des deux côtés, et une relecture le répare', async () => {
    const { bo, projet, fiche } = await projetPartage();
    await tour(ana, bo, ana);
    derange(bo, fiche);
    // Un envoi de plus : chacun refait son empreinte.
    await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Autre' });
    await tour(ana, bo, ana);
    expect(await ecarts(bo)).toMatchObject([{ deviceId: soi(ana).device_id, label: 'Portable', memberName: 'Ana', projectName: 'Site public', what: ['Tâche ou fiche'] }]);
    expect(await ecarts(ana)).toMatchObject([{ deviceId: soi(bo).device_id, label: 'Poste Bo', memberName: 'Bo' }]);
    expect((await ana.call('team.health', { measure: false })).devices[0]).toMatchObject({ id: soi(bo).device_id, differs: true });
    const apres = await bo.call('team.readAgain');
    expect(apres.differences).toBeUndefined();
    expect((await bo.call('items.get', { id: fiche })).title).toBe('Écrire le cahier des charges');
    await tour(ana);
    expect(await ecarts(ana)).toEqual([]);
  });

  it('l’écart reste dit après une fermeture, jusqu’à une comparaison égale', async () => {
    const { bo, projet, fiche } = await projetPartage();
    await tour(ana, bo, ana);
    derange(bo, fiche);
    await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Autre' });
    await tour(ana, bo);
    await bo.call('workspace.close');
    await bo.demarre(false);
    expect(await ecarts(bo)).toHaveLength(1);
    // Relire chez Ana, qui n'a rien de faux, ne change rien.
    await ana.echange();
    expect((await ana.call('team.readAgain')).differences).toHaveLength(1);
    await bo.call('team.readAgain');
    await tour(ana);
    expect([await ecarts(ana), await ecarts(bo)]).toEqual([[], []]);
  });
});

it('entre deux passages, la fiche n’est ni refaite ni redéposée', async () => {
  const { bo } = await projetPartage();
  expect(SAME_TIMES.everyMs).toBeGreaterThanOrEqual(60_000);
  await tour(bo);
  const avant = bo.s.db.get<{ n: number }>('SELECT total_changes() AS n')!.n;
  await tour(bo);
  expect(bo.s.db.get<{ n: number }>('SELECT total_changes() AS n')!.n - avant).toBeLessThan(50);
});
