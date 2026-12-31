/** Deux ordinateurs qui ont reçu les mêmes envois montrent la même chose, ou l'écran le dit (D-1360) ; la version de chacun (D-1361). */
import { describe, expect, it } from 'vitest';
import { mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { SAME_TIMES, type SameSelf, type SameView } from '../../src/backend/modules/team/changes/same-view';
import { teamExchangeOf } from '../../src/backend/modules/team/transport/exchange';
import type { TeamScope } from '../../src/core/contracts/team';
import { ana, env, equipeAssemblee, portee, projetPartage, soi, tour, type Ordinateur } from '../helpers/equipe-assemblee';
import { fiches } from '../helpers/equipe-lots';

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

/** L'intérieur de la comparaison, pour y jouer un programme modifié ou un geste au milieu du calcul. */
const dedans = (o: Ordinateur) =>
  teamExchangeOf(o.s, o.app.settings).same as unknown as {
    prints: Map<string, { mark: string; tables: Record<string, string> }[]>;
    self(): SameSelf;
    print(self: SameSelf, scope: TeamScope, local: <T>(f: () => T) => Promise<T>): Promise<boolean>;
  } & Pick<SameView, 'readAgain' | 'soon'>;

describe('ce qui ne doit ni bloquer ni tromper', () => {
  it('une fiche aux noms de tables inventés ne casse rien, et ne laisse que ce que Project OS connaît', async () => {
    const { bo, projet } = await projetPartage();
    await tour(ana, bo, ana);
    await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Autre' });
    await tour(ana, bo);
    const faux = { constructor: '0'.repeat(16), toString: '1'.repeat(16), items: '2'.repeat(16), 'table inconnue': '3'.repeat(16) };
    for (const p of dedans(bo).prints.get(portee(bo))!) p.tables = faux;
    dedans(bo).soon();
    await tour(bo, ana);
    const [ecart] = await ecarts(ana);
    expect(ecart!.what).toContain('Tâche ou fiche');
    expect(ecart!.what.every((w) => typeof w === 'string' && w !== 'Ligne du projet')).toBe(true);
    expect(ana.s.db.get<{ value: string }>("SELECT value FROM workspace_meta WHERE key = 'equipe_ecarts'")!.value).not.toMatch(/constructor|toString|inconnue/);
  });

  it('relu sans pouvoir comparer : c’est dit, jusqu’au passage de l’autre ordinateur', async () => {
    const { bo, projet, fiche } = await projetPartage();
    await tour(ana, bo, ana);
    derange(bo, fiche);
    await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Autre' });
    await tour(ana, bo);
    expect((await ecarts(bo)).map((d) => d.step)).toEqual(['found']);
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'De Bo, pas encore lue par Ana' });
    expect((await bo.call('team.readAgain')).differences).toMatchObject([{ step: 'reread' }]);
    await tour(ana, bo);
    expect(await ecarts(bo)).toEqual([]);
  });

  it('relu ici alors que l’autre se trompe : l’écart reste, et l’écran le sait', async () => {
    const { bo, projet, fiche } = await projetPartage();
    await tour(ana, bo, ana);
    derange(bo, fiche);
    await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Autre' });
    await tour(ana, bo, ana);
    expect((await ana.call('team.readAgain')).differences).toMatchObject([{ step: 'still' }]);
    await tour(bo, ana);
    expect((await ecarts(ana)).map((d) => d.step)).toEqual(['still']);
    await bo.call('team.readAgain');
    await tour(ana);
    expect(await ecarts(ana)).toEqual([]);
  });

  it('« même contenu » ne se dit que si tout ce qui est partagé a été comparé', async () => {
    const { bo, projet, fiche } = await projetPartage();
    await tour(ana, bo, ana);
    const chezBo = async () => (await ana.call('team.health', { measure: false })).devices.find((d) => !d.here)!;
    expect((await chezBo()).comparedAt).not.toBeNull();
    derange(bo, fiche);
    await ana.call('workspace.close');
    await ana.demarre(false);
    // La part de l'équipe se compare encore ; celle du projet, non : Bo n'a pas reçu la fiche.
    await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Autre' });
    await tour(ana);
    expect(await chezBo()).toMatchObject({ comparedAt: null, differs: false });
  });

  it('une relecture demandée pendant le calcul le fait reprendre', async () => {
    const { bo } = await projetPartage();
    await tour(ana, bo, ana);
    const ici = dedans(bo);
    const cle = portee(bo);
    const scope = ici.self().scopes.find((x) => x.kind === 'project')!;
    ici.prints.delete(cle);
    let n = 0;
    const calcule = await ici.print(ici.self(), scope, async (f) => {
      if (++n === 4) ici.readAgain(new Set([cle]));
      return f();
    });
    expect([calcule, ici.prints.has(cle)]).toEqual([false, false]);
    expect(await ici.print(ici.self(), scope, async (f) => f())).toBe(true);
  });

  it('l’équipe change de dossier, puis un ordinateur change de version : la nouvelle se lit', async () => {
    const { bo } = await projetPartage();
    await tour(ana, bo, ana);
    const neuf = join(env.root, 'partage-neuf');
    mkdirSync(neuf);
    for (const o of [ana, bo]) expect((await o.call('team.movePlace', { folderPath: neuf, ...(o === ana ? { restart: true } : {}) })).problem).toBeNull();
    // Chacun ne dépose que sa propre fiche à la nouvelle place.
    const [noms, id] = [fiches(), (o: Ordinateur) => soi(o).device_id];
    const deposes = readdirSync(neuf, { recursive: true }).map(String).filter((f) => [...noms].some((nom) => f.includes(nom)));
    expect([ana, bo].map((o) => deposes.filter((f) => f.includes(id(o))).length)).toEqual([1, 1]);
    await bo.call('workspace.close');
    bo.version = '0.0.1';
    await bo.demarre(false);
    await tour(bo, ana);
    expect((await ana.call('team.health', { measure: false })).devices.find((d) => d.id === id(bo))).toMatchObject({ version: '0.0.1' });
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
