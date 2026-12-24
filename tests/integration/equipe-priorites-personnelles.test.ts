/** Entrer dans une équipe ne change ni la note ni le rang de ses projets gardés pour soi, et ses propres critères restent à soi (D-543). */
import { expect, it } from 'vitest';
import { admet, ana, equipeAssemblee, membre, ordinateur, profil, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

const critere = async (o: Ordinateur, name: string, weight: number) => (await o.call('portfolio.saveCriterion', { name, weight, direction: 'higher_better', position: 1 })).id;
const lignes = async (o: Ordinateur) => (await o.call('portfolio.priorities', {})).rows.map((r) => ({ code: r.code, etat: r.state, score: r.score, rang: r.rank })).sort((a, b) => (String(a.code) < String(b.code) ? -1 : 1));
const noms = async (o: Ordinateur) => (await o.call('portfolio.priorities', {})).criteria.map((c) => c.name).sort();
const projet = async (o: Ordinateur, code: string) => (await o.call('projects.create', { name: `Projet ${code}`, code, methodKey: 'builtin.simple' })).id;

it('ses projets gardent leur rang ; un critère de l’équipe y compte une fois noté ; un projet partagé suit ceux de l’équipe', async () => {
  const bo = await ordinateur('Bo');
  const deAna = await critere(ana, 'Critère d’Ana', 9);
  const deBo = await critere(bo, 'Critère de Bo', 5);
  const [un, deux] = [await projet(bo, 'UN'), await projet(bo, 'DEUX')];
  await bo.call('portfolio.setScore', { projectId: un, criterionId: deBo, score: 5 });
  await bo.call('portfolio.setScore', { projectId: deux, criterionId: deBo, score: 2 });
  const demande = await bo.call('portfolio.createRequest', { title: 'Toiture' });
  await bo.call('portfolio.setRequestScore', { id: demande.id, criterionId: deBo, score: 3 });
  const avant = await lignes(bo);
  expect(avant).toEqual([{ code: 'DEUX', etat: 'complete', score: 25, rang: 2 }, { code: 'UN', etat: 'complete', score: 100, rang: 1 }]);

  await admet(ana, bo);
  expect(await noms(bo)).toEqual(['Critère de Bo', 'Critère d’Ana']);
  expect(await lignes(bo)).toEqual(avant);
  expect((await bo.call('portfolio.requests')).requests[0]!.score).toBe(50);
  expect((await bo.call('portfolio.priorities', {})).rules.at(-1)).toContain('critère d’un collègue');

  // Noté, le critère de l'équipe compte pour ce projet, et pour lui seul.
  await bo.call('portfolio.setScore', { projectId: un, criterionId: deAna, score: 1 });
  expect(await lignes(bo)).toMatchObject([{ code: 'DEUX', score: 25 }, { code: 'UN', etat: 'complete', score: expect.closeTo(35.7, 1) }]);
  await bo.call('portfolio.setScore', { projectId: un, criterionId: deAna, score: null });

  // Un projet partagé attend les notes de l'équipe, pas celles des critères de Bo.
  const commun = await projet(ana, 'COMMUN');
  await ana.call('team.shareProject', { projectId: commun, access: [{ memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: (await profil('Modification')).id } }] });
  await tour(ana, bo);
  expect((await lignes(bo)).find((l) => l.code === 'COMMUN')).toMatchObject({ etat: 'incomplete' });
  await bo.call('portfolio.setScore', { projectId: commun, criterionId: deAna, score: 5 });
  expect((await lignes(bo)).find((l) => l.code === 'COMMUN')).toMatchObject({ etat: 'complete', score: 100 });
}, 120_000);

it('un membre change, ajoute et met de côté ses propres critères ; ceux de l’équipe restent aux administrateurs', async () => {
  const bo = await ordinateur('Bo');
  const deAna = await critere(ana, 'Critère d’Ana', 9);
  const deBo = await critere(bo, 'Critère de Bo', 5);
  await admet(ana, bo);
  await bo.call('portfolio.saveCriterion', { id: deBo, name: 'Critère de Bo', weight: 6, direction: 'higher_better', position: 1 });
  await critere(bo, 'Autre à Bo', 2);
  await bo.call('portfolio.archiveCriterion', { id: deBo, archived: true });
  await expect(bo.call('portfolio.archiveCriterion', { id: deAna, archived: true })).rejects.toThrow('administrateurs');
  await expect(bo.call('portfolio.saveCriterion', { id: deAna, name: 'Pris', weight: 1, direction: 'higher_better', position: 1 })).rejects.toThrow('administrateurs');
  await tour(bo, ana);
  expect(await noms(ana)).toEqual(['Critère d’Ana']);
  expect((await bo.call('team.exchange')).toSend).toBe(0);

  // Le nouveau critère d'une administratrice, lui, arrive.
  await critere(ana, 'Délai', 3);
  await tour(ana, bo);
  expect(await noms(bo)).toContain('Délai');
}, 120_000);

it.each(['Critère de Bo', 'Critère d’Ana'])('qui administre l’équipe et lui donne son critère « %s » garde le rang de ses projets', async (nom) => {
  const bo = await ordinateur('Bo');
  await critere(ana, 'Critère d’Ana', 9);
  await critere(ana, 'Délai', 3);
  const deBo = await critere(bo, nom, 5);
  const [un, deux] = [await projet(bo, 'UN'), await projet(bo, 'DEUX')];
  await bo.call('portfolio.setScore', { projectId: un, criterionId: deBo, score: 5 });
  await bo.call('portfolio.setScore', { projectId: deux, criterionId: deBo, score: 2 });
  const demande = await bo.call('portfolio.createRequest', { title: 'Toiture' });
  await bo.call('portfolio.setRequestScore', { id: demande.id, criterionId: deBo, score: 3 });
  const avant = await lignes(bo);
  await admet(ana, bo, true);
  await tour(ana, bo, ana, bo);
  expect(await lignes(bo)).toEqual(avant);
  // La demande partagée se lit pareil des deux côtés.
  const lue = async (o: Ordinateur) => (await o.call('portfolio.requests')).requests.map(({ score, rated, total }) => ({ score, rated, total }));
  expect(await lue(ana)).toEqual(await lue(bo));
  expect(await lue(ana)).toEqual([{ score: null, rated: 1, total: nom === 'Critère de Bo' ? 3 : 2 }]);
}, 120_000);
