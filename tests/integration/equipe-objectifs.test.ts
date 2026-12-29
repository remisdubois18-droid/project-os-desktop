/**
 * D-1170 : objectifs, mesures, gains, périodes interdites et types comptés partagés entre administrateurs, sur l'équipe assemblée (vrais ordinateurs,
 * vraies clés, vrai dossier partagé). Chaque essai dit qui reçoit, qui ne reçoit pas, et ce que devient une saisie faite en même temps.
 */
import { describe, expect, it } from 'vitest';
import { goalStatus, goalValue, withProjectProgress } from '../../src/core/portfolio/goals';
import { admet, ana, equipeAssemblee, membre, ordinateur, profil, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

const JOUR = '2031-03-01';
const TABLES = ['portfolio_goals', 'portfolio_goal_projects', 'portfolio_goal_measures', 'portfolio_goal_gains', 'portfolio_freezes', 'portfolio_freeze_projects', 'portfolio_release_types'];
const but = { programId: null, title: 'Démarches en ligne', owner: '', kind: 'number' as const, unit: '%', start: 0, target: 80, startsOn: null, dueOn: null, gainPlanned: 40_000, gainUnit: '€', projectIds: [] as string[] };
const periode = { title: 'Clôture des comptes', reason: 'Paie', startsOn: '2031-04-01', endsOn: '2031-04-10', projectIds: null as string[] | null };
/** `rev` compte les écritures de chaque ordinateur. */
const etat = (o: Ordinateur) => Object.fromEntries(TABLES.map((t) => [t, o.s.db.all<Record<string, unknown>>(`SELECT * FROM ${t}`).map(({ rev: _rev, ...r }) => JSON.stringify(r)).sort()]));
const lignes = (o: Ordinateur): number => Object.values(etat(o)).reduce((n, l) => n + l.length, 0);
const objectifs = (o: Ordinateur) => o.call('portfolio.goals', undefined);
const objectif = async (o: Ordinateur, id: string) => (await objectifs(o)).find((g) => g.id === id)!;
const periodes = (o: Ordinateur) => o.call('portfolio.freezes', undefined);
const projet = async (o: Ordinateur, name: string) => (await o.call('projects.create', { name, methodKey: 'builtin.simple' })).id;
const nomme = async (qui: Ordinateur, admin: boolean) => ana.call('team.setAdmin', { memberId: (await membre(qui)).id, admin });
const effacer = async (o: Ordinateur, projectId: string): Promise<void> => {
  const { rev, name } = (await o.call('projects.get', { id: projectId })).project;
  await o.call('projects.delete', { id: projectId, rev });
  await o.call('trash.purgeProject', { projectId, confirmName: name });
};
async function deux() {
  const bo = await ordinateur('Bo');
  await admet(ana, bo, true);
  await tour(ana, bo, ana, bo);
  return bo;
}

describe('qui reçoit les objectifs et les périodes', () => {
  it('un administrateur reçoit l’existant, projet qu’il n’a pas compris ; un simple membre, rien', async () => {
    const interne = await projet(ana, 'Refonte interne');
    const g = await ana.call('portfolio.saveGoal', { ...but, projectIds: [interne] });
    await ana.call('portfolio.measureGoal', { id: g.id, on: '2031-02-01', value: 20, note: 'Relevé' });
    await ana.call('portfolio.recordGain', { id: g.id, on: '2031-02-01', amount: 1_500, note: 'Papier' });
    const f = await ana.call('portfolio.saveFreeze', { ...periode, projectIds: [interne] });
    await ana.call('portfolio.setReleaseTypes', { types: [{ key: 'action', counted: true }] });
    const [bo, cleo] = [await ordinateur('Bo'), await ordinateur('Cléo')];
    await admet(ana, bo, true);
    await admet(ana, cleo);
    await tour(ana, bo, cleo, ana, bo, cleo);

    expect(etat(bo)).toEqual(etat(ana));
    expect(await objectif(bo, g.id)).toMatchObject({ title: 'Démarches en ligne', gainPlanned: 40_000, projectIds: [interne], measures: [{ value: 20, note: 'Relevé' }], gains: [{ amount: 1_500, note: 'Papier' }] });
    expect(await periodes(bo)).toMatchObject([{ id: f.id, title: 'Clôture des comptes', projectIds: [interne] }]);
    expect(lignes(cleo)).toBe(0);
    expect(cleo.s.db.get("SELECT 1 AS x FROM team_ops WHERE scope = 'admins'")).toBeUndefined();

    // Bo corrige sans perdre le projet qu'il n'a pas, et son Journal ne casse pas.
    const lu = await objectif(bo, g.id);
    await bo.call('portfolio.saveGoal', { ...but, id: g.id, rev: lu.rev, title: 'Démarches simples', projectIds: [] });
    const p = (await periodes(bo))[0]!;
    await bo.call('portfolio.saveFreeze', { ...periode, id: f.id, rev: p.rev, title: 'Paie', projectIds: [interne] });
    await tour(bo, ana, bo);
    expect(await objectif(ana, g.id)).toMatchObject({ title: 'Démarches simples', projectIds: [] });
    expect(await periodes(ana)).toMatchObject([{ title: 'Paie', projectIds: [interne] }]);
    expect(etat(bo)).toEqual(etat(ana));
    const refait = await objectif(ana, g.id);
    await ana.call('portfolio.saveGoal', { ...but, id: g.id, rev: refait.rev, projectIds: [interne] });
    await tour(ana, bo);
    expect((await objectif(bo, g.id)).projectIds).toEqual([interne]);
    // L'avancement dit qu'un projet lui manque.
    expect(withProjectProgress([{ ...(await objectif(bo, g.id)), source: 'projects' as const }], [], JOUR)).toMatchObject([{ leftOut: 1, measures: [] }]);
  }, 120_000);

  it('qui n’administre plus l’équipe garde sa copie, n’y change rien, et reprend la suite une fois renommé', async () => {
    const bo = await deux();
    const g = await ana.call('portfolio.saveGoal', but);
    const f = await ana.call('portfolio.saveFreeze', periode);
    await ana.call('portfolio.setReleaseTypes', { types: [{ key: 'action', counted: true }] });
    await tour(ana, bo, ana, bo);
    await nomme(bo, false);
    await tour(ana, bo, ana, bo);
    const refus = { code: 'FORBIDDEN', message: expect.stringContaining('administr') };
    await expect(bo.call('portfolio.measureGoal', { id: g.id, on: '2031-02-01', value: 5 })).rejects.toMatchObject(refus);
    await expect(bo.call('portfolio.recordGain', { id: g.id, on: '2031-02-01', amount: 5 })).rejects.toMatchObject(refus);
    await expect(bo.call('portfolio.removeFreeze', { id: f.id, rev: (await periodes(bo))[0]!.rev })).rejects.toMatchObject(refus);
    await expect(bo.call('portfolio.setReleaseTypes', { types: [{ key: 'action', counted: false }] })).rejects.toMatchObject(refus);
    await bo.call('portfolio.saveGoal', { ...but, title: 'Pour moi' });
    await ana.call('portfolio.measureGoal', { id: g.id, on: '2031-02-01', value: 30 });
    await tour(ana, bo, ana, bo);
    expect((await objectif(bo, g.id)).measures).toEqual([]);
    expect(await objectifs(ana)).toHaveLength(1);
    await nomme(bo, true);
    await tour(ana, bo, ana, bo, ana);
    expect(etat(bo)).toEqual(etat(ana));
    expect((await objectifs(ana)).map((x) => x.title).sort()).toEqual(['Démarches en ligne', 'Pour moi']);
    expect((await objectif(bo, g.id)).measures).toMatchObject([{ value: 30 }]);
  }, 120_000);
});

describe('saisies en même temps', () => {
  it('deux jours différents s’ajoutent ; le même jour garde une valeur et « À vérifier » dit l’autre', async () => {
    const bo = await deux();
    const g = await ana.call('portfolio.saveGoal', but);
    await tour(ana, bo);
    await ana.call('portfolio.recordGain', { id: g.id, on: '2031-01-01', amount: 100 });
    await bo.call('portfolio.recordGain', { id: g.id, on: '2031-02-01', amount: 200 });
    await ana.call('portfolio.measureGoal', { id: g.id, on: '2031-02-01', value: 10, note: 'Relevé d’Ana' });
    await bo.call('portfolio.measureGoal', { id: g.id, on: '2031-02-01', value: 30, note: 'Relevé de Bo' });
    await tour(ana, bo, ana, bo);
    expect(etat(bo)).toEqual(etat(ana));
    const lu = await objectif(ana, g.id);
    expect(lu.gains.map((x) => x.amount)).toEqual([100, 200]);
    expect(lu.measures).toHaveLength(1);
    const { entries } = await ana.call('team.review', {});
    expect(entries.map((e) => [e.subject, e.field])).toEqual([['Mesure du 01/02/2031, dans l’objectif « Démarches en ligne »', expect.stringContaining('Mesure')]]);
    const [e] = entries as [(typeof entries)[number]];
    await ana.call('team.settleReview', { id: e.id, mark: e.mark, choice: { kind: 'other', key: e.others[0]!.key } });
    await tour(ana, bo, ana);
    expect((await objectif(bo, g.id)).measures).toEqual((await objectif(ana, g.id)).measures);
    expect((await objectif(ana, g.id)).measures[0]!.value).toBe(lu.measures[0]!.value === 10 ? 30 : 10);
  }, 120_000);

  it('ce que l’un retire, l’autre peut le remettre : mesure et projet cité', async () => {
    const bo = await deux();
    const p = await projet(ana, 'Portail');
    const g = await ana.call('portfolio.saveGoal', { ...but, projectIds: [p] });
    await ana.call('portfolio.measureGoal', { id: g.id, on: '2031-02-01', value: 10 });
    await ana.call('team.shareProject', { projectId: p, access: [{ memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: (await profil('Lecture')).id } }] });
    await tour(ana, bo, ana, bo);
    await ana.call('portfolio.measureGoal', { id: g.id, on: '2031-02-01', value: null });
    await ana.call('portfolio.saveGoal', { ...but, id: g.id, rev: (await objectif(ana, g.id)).rev, projectIds: [] });
    await tour(ana, bo);
    expect(await objectif(bo, g.id)).toMatchObject({ measures: [], projectIds: [] });
    await bo.call('portfolio.measureGoal', { id: g.id, on: '2031-02-01', value: 12 });
    await bo.call('portfolio.saveGoal', { ...but, id: g.id, rev: (await objectif(bo, g.id)).rev, projectIds: [p] });
    await tour(bo, ana, bo);
    for (const o of [ana, bo]) expect(await objectif(o, g.id), o.nom).toMatchObject({ measures: [{ value: 12 }], projectIds: [p] });
    expect(etat(bo)).toEqual(etat(ana));
  }, 120_000);

  it('période supprimée ici, modifiée ou élargie là-bas : elle reste supprimée chez tous, et rien ne reste en attente', async () => {
    const bo = await deux();
    const [p, autre] = [await projet(ana, 'Portail'), await projet(bo, 'Site')];
    const dates = await ana.call('portfolio.saveFreeze', { ...periode, projectIds: [p] });
    const projets = await ana.call('portfolio.saveFreeze', { ...periode, title: 'Inventaire', projectIds: [p] });
    await tour(ana, bo);
    const chezBo = new Map((await periodes(bo)).map((f) => [f.id, f.rev]));
    for (const f of [dates, projets]) await ana.call('portfolio.removeFreeze', { id: f.id, rev: f.rev });
    await bo.call('portfolio.saveFreeze', { ...periode, id: dates.id, rev: chezBo.get(dates.id)!, startsOn: '2031-04-03', endsOn: '2031-04-20', projectIds: [p] });
    await bo.call('portfolio.saveFreeze', { ...periode, title: 'Inventaire', id: projets.id, rev: chezBo.get(projets.id)!, projectIds: [p, autre] });
    await tour(ana, bo, ana, bo);
    expect(etat(bo)).toEqual(etat(ana));
    for (const o of [ana, bo]) {
      expect(await periodes(o), o.nom).toEqual([]);
      expect(await o.call('team.exchange'), o.nom).toMatchObject({ waiting: 0, problem: null });
      expect(o.s.db.all('SELECT 1 FROM team_aside'), o.nom).toEqual([]);
    }
  }, 120_000);

  it('passé au suivi de ses projets ici, mesuré là-bas : revenir à un nombre retrouve la mesure', async () => {
    const bo = await deux();
    const p = await projet(ana, 'Portail');
    const g = await ana.call('portfolio.saveGoal', { ...but, projectIds: [p] });
    await tour(ana, bo);
    await ana.call('portfolio.saveGoal', { ...but, id: g.id, rev: g.rev, source: 'projects', projectIds: [p] });
    await bo.call('portfolio.measureGoal', { id: g.id, on: '2031-02-01', value: 12 });
    await tour(bo, ana, bo);
    expect(await objectif(ana, g.id)).toMatchObject({ source: 'projects', measures: [{ value: 12 }] });
    await ana.call('portfolio.saveGoal', { ...but, id: g.id, rev: (await objectif(ana, g.id)).rev, source: 'measures', projectIds: [p] });
    await ana.call('portfolio.measureGoal', { id: g.id, on: '2031-02-01', value: null });
    await tour(ana, bo);
    for (const o of [ana, bo]) expect(await objectif(o, g.id), o.nom).toMatchObject({ source: 'measures', measures: [] });
  }, 120_000);

  it('passé à « oui ou non » ici, mesuré là-bas : la mesure ne se lit pas « Oui », et le nombre se retrouve', async () => {
    const bo = await deux();
    const g = await ana.call('portfolio.saveGoal', but);
    await tour(ana, bo);
    await ana.call('portfolio.saveGoal', { ...but, id: g.id, rev: g.rev, kind: 'fact' });
    await bo.call('portfolio.measureGoal', { id: g.id, on: '2031-02-01', value: 12 });
    await tour(bo, ana, bo);
    const fait = await objectif(ana, g.id);
    expect(fait).toMatchObject({ kind: 'fact', measures: [{ value: 12 }] });
    expect(goalStatus(fait, '2031-03-01')).toMatchObject({ last: null, progress: null });
    expect(goalValue(fait, 12)).toBe('12');
    await ana.call('portfolio.saveGoal', { ...but, id: g.id, rev: fait.rev });
    await tour(ana, bo);
    for (const o of [ana, bo]) expect(await objectif(o, g.id), o.nom).toMatchObject({ kind: 'number', measures: [{ value: 12 }] });
  }, 120_000);

  it('chacun avait ses objectifs et ses types avant l’équipe : tout se réunit, le type déjà réglé par l’équipe l’emporte', async () => {
    const bo = await ordinateur('Bo');
    await ana.call('portfolio.saveGoal', but);
    await ana.call('portfolio.setReleaseTypes', { types: [{ key: 'action', counted: true }] });
    await bo.call('portfolio.saveGoal', { ...but, title: 'Délai de réponse' });
    await bo.call('portfolio.setReleaseTypes', { types: [{ key: 'action', counted: false }, { key: 'jalon', counted: true }] });
    await admet(ana, bo, true);
    await tour(ana, bo, ana, bo, ana);
    expect(etat(bo)).toEqual(etat(ana));
    expect((await objectifs(ana)).map((g) => g.title).sort()).toEqual(['Délai de réponse', 'Démarches en ligne']);
    expect(ana.s.db.all('SELECT type_key, counted FROM portfolio_release_types ORDER BY type_key')).toEqual([{ type_key: 'action', counted: 1 }, { type_key: 'jalon', counted: 1 }]);
  }, 120_000);
});

it('un projet effacé pour de bon quitte les objectifs et les périodes de tous, sans ouvrir la période à tous les projets', async () => {
  const bo = await deux();
  const secret = await projet(ana, 'Projet secret');
  const g = await ana.call('portfolio.saveGoal', { ...but, projectIds: [secret] });
  await ana.call('portfolio.saveFreeze', { ...periode, projectIds: [secret] });
  await tour(ana, bo, ana, bo);
  expect((await objectif(bo, g.id)).projectIds).toEqual([secret]);
  await effacer(ana, secret);
  await tour(ana, bo, ana, bo);
  for (const o of [ana, bo]) {
    expect((await objectif(o, g.id)).projectIds, o.nom).toEqual([]);
    expect((await periodes(o)).map((f) => f.projectIds), o.nom).toEqual([[]]);
    expect(JSON.stringify(etat(o)).includes(secret), o.nom).toBe(false);
  }
}, 120_000);

it('projet d’avant l’équipe, qu’un autre a seulement retiré d’un objectif : effacé pour de bon, il quitte les autres lignes de tous', async () => {
  const secret = await projet(ana, 'Projet secret');
  const bo = await deux();
  const g = await ana.call('portfolio.saveGoal', { ...but, projectIds: [secret] });
  await ana.call('portfolio.saveFreeze', { ...periode, projectIds: [secret] });
  await tour(ana, bo, ana, bo);
  await bo.call('portfolio.saveGoal', { ...but, id: g.id, rev: (await objectif(bo, g.id)).rev, projectIds: [] });
  await tour(bo, ana, bo);
  await effacer(ana, secret);
  await tour(ana, bo, ana, bo);
  for (const o of [ana, bo]) {
    expect((await periodes(o)).map((f) => f.projectIds), o.nom).toEqual([[]]);
    expect(JSON.stringify(etat(o)).includes(secret), o.nom).toBe(false);
  }
}, 120_000);
