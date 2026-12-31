/** D-1480 : des jours de travail réglés depuis une page lue plus tôt ne défont pas ce qu'un collègue a noté entre-temps. */
import { describe, expect, it } from 'vitest';
import type { ApiParams } from '../../src/core/contracts/api';
import { ana, equipeAssemblee, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();
type Personne = ApiParams<'workcal.setPerson'>;
type Equipe = NonNullable<ApiParams<'workcal.setTeam'>['seen']>;
const le = (jour: string) => ({ from: jour, to: jour, part: 'day' as const });
const personne = async (o: Ordinateur, name: string) => {
  const p = (await o.call('workcal.people')).people.find((x) => x.name === name);
  return { rhythms: p?.rhythms ?? [], off: p?.off ?? [], worked: p?.worked ?? [] };
};
const noter = (o: Ordinateur, name: string, days: Omit<Personne, 'account' | 'name'>) => o.call('workcal.setPerson', { account: null, name, ...days });
const equipe = async (o: Ordinateur): Promise<Equipe> => {
  const { rhythm, rhythms = [], closed, worked, alsaceMoselle, holidaysOff } = (await o.call('workcal.get')).team;
  return { rhythm, rhythms, closed, worked, alsaceMoselle, holidaysOff };
};
const jours = async (o: Ordinateur, projet: string) => (await o.call('workcal.get')).projects?.find((p) => p.projectId === projet);
const absences = async (o: Ordinateur, name: string) => (await personne(o, name)).off.map((s) => s.from).sort();

describe('les jours d’une personne', () => {
  it('gardent l’absence notée ailleurs pendant que la page restait ouverte, et ce que la personne retire part bien', async () => {
    const { bo } = await projetPartage();
    await noter(bo, 'Bo', { rhythms: [], off: [le('2027-06-07')], worked: [] });
    await tour(bo, ana);
    const page = await personne(bo, 'Bo');
    // Un administrateur note une absence de Bo, qui arrive pendant que sa page est ouverte.
    await noter(ana, 'Bo', { rhythms: [], off: [le('2027-06-07'), le('2027-06-08')], worked: [] });
    await tour(ana, bo);
    await noter(bo, 'Bo', { rhythms: [], off: [le('2027-06-10')], worked: [], seen: page });
    await tour(bo, ana);
    for (const o of [ana, bo]) expect(await absences(o, 'Bo')).toEqual(['2027-06-08', '2027-06-10']);
  }, 90_000);

  it('la même absence changée des deux côtés : celle de la personne qui enregistre, une seule fois', async () => {
    const du = (from: string, to: string, part: 'day' | 'am' | 'pm' = 'day') => ({ from, to, part });
    const page = { rhythms: [], off: [du('2027-07-05', '2027-07-16'), le('2027-06-07')], worked: [] };
    await noter(ana, 'Ana', page);
    await noter(ana, 'Ana', { ...page, off: [du('2027-07-05', '2027-07-09'), du('2027-06-07', '2027-06-07', 'am'), le('2027-08-02')] });
    await noter(ana, 'Ana', { ...page, off: [du('2027-07-05', '2027-07-20'), du('2027-06-07', '2027-06-07', 'pm')], seen: page });
    expect((await personne(ana, 'Ana')).off).toEqual([du('2027-06-07', '2027-06-07', 'pm'), du('2027-07-05', '2027-07-20'), le('2027-08-02')]);
    // Retirée par la personne, raccourcie par l'autre : ce que l'autre vient de noter reste.
    const apres = await personne(ana, 'Ana');
    await noter(ana, 'Ana', { ...page, off: [du('2027-07-05', '2027-07-12')] });
    await noter(ana, 'Ana', { ...page, off: [], seen: apres });
    expect((await personne(ana, 'Ana')).off).toEqual([du('2027-07-05', '2027-07-12')]);
  });

  it('sans ce qui a été lu, un programme d’avant garde ses valeurs complètes', async () => {
    await noter(ana, 'Ana', { rhythms: [], off: [le('2027-06-07')], worked: [] });
    await noter(ana, 'Ana', { rhythms: [], off: [le('2027-06-08')], worked: [] });
    expect(await absences(ana, 'Ana')).toEqual(['2027-06-08']);
  });
});

describe('les jours de l’équipe et d’un projet', () => {
  it('gardent la fermeture et le réglage des fériés posés entre-temps', async () => {
    const page = await equipe(ana);
    await ana.call('workcal.setTeam', { ...page, closed: [le('2027-05-07')], alsaceMoselle: true });
    await ana.call('workcal.setTeam', { ...page, worked: [le('2027-05-08')], holidaysOff: [{ year: 2027, key: 'lundi-de-pentecote' }], seen: page });
    expect(await equipe(ana)).toMatchObject({ closed: [le('2027-05-07')], worked: [le('2027-05-08')], alsaceMoselle: true, holidaysOff: [{ year: 2027, key: 'lundi-de-pentecote' }] });
  });

  it('un projet garde sa fermeture notée par un collègue ; « Suivre de nouveau l’équipe » retire tout', async () => {
    const { bo, projet } = await projetPartage();
    const vide = { rhythm: null, closed: [], worked: [], openOnClosures: false, openOnHolidays: false, everyone: false };
    await ana.call('workcal.setProject', { projectId: projet, ...vide, closed: [le('2027-06-07')], seen: vide });
    await tour(ana, bo);
    // La fenêtre d'Ana avait été ouverte avant : elle ne connaît pas la fermeture de Bo.
    const page = { ...vide, closed: [le('2027-06-07')] };
    await bo.call('workcal.setProject', { projectId: projet, ...vide, closed: [le('2027-06-07'), le('2027-06-08')], seen: page });
    await tour(bo, ana);
    await ana.call('workcal.setProject', { projectId: projet, ...page, openOnHolidays: true, seen: page });
    await tour(ana, bo);
    for (const o of [ana, bo]) expect((await jours(o, projet))?.days).toMatchObject({ closed: [le('2027-06-07'), le('2027-06-08')], openOnHolidays: true });
    await ana.call('workcal.setProject', { projectId: projet, ...vide });
    expect(await jours(ana, projet)).toBeUndefined();
  }, 90_000);
});
