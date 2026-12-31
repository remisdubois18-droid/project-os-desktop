/** D-539, équipe assemblée : une case d'heures, un reste à faire ou une part tiennent au projet de leur fiche, quoi qu'écrive un autre projet partagé. */
import { expect, it } from 'vitest';
import { teamChangesOf } from '../../src/backend/modules/team/changes/service';
import type { TeamRow, TeamValue } from '../../src/core/contracts/team';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { admet, ana, equipeAssemblee, membre, ordinateur, profil, tour, type Ordinateur } from '../helpers/equipe-assemblee';
import { regles } from '../helpers/postes';

equipeAssemblee();

const LUN = '2026-11-16';
const TABLES = ['timesheets_entries', 'timesheets_remaining', 'resources_assignments'] as const;
const idDe = async (o: Ordinateur, name: string) => (await o.call('people.list', undefined)).people.find((p) => p.name === name)!.id;
const acces = async (nom: 'Aucun' | 'Lecture' | 'Modification') => (nom === 'Aucun' ? ({ kind: 'none' } as const) : ({ kind: 'profile', profileId: (await profil(nom)).id } as const));
const saisir = (o: Ordinateur, projectId: string, personId: string, itemId: string, quantity: number) => o.call('timesheets.setFor', { projectId, personId, entries: [{ itemId, day: LUN, quantity }] });
const cases = (o: Ordinateur) => o.s.db.all<{ project_id: string; quantity: number }>('SELECT project_id, quantity FROM timesheets_entries ORDER BY quantity');
/** Les cases de cet ordinateur, et ce qui y est mis de côté. */
const photo = (o: Ordinateur) => [...TABLES, 'team_aside'].map((t) => [t, o.s.db.all<object>(`SELECT * FROM ${t}`).map((r) => JSON.stringify(r)).sort()]);

/** Un projet d'Ana et deux fiches ; Bo y a la Modification, sauf `deBo`, Cléo la Lecture seule. Cléo partage aussi le sien avec eux. */
async function deuxProjets(deBo: 'Aucun' | 'Modification' = 'Modification') {
  const [bo, cleo] = [await ordinateur('Bo'), await ordinateur('Cléo')];
  for (const o of [bo, cleo]) await admet(ana, o);
  await ana.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'exemple.simple_pilotage' })).id;
  const fiche = async (title: string) => (await ana.call('items.create', { projectId: projet, typeKey: 'action', title, fields: { charge: 10 } })).id;
  const fiches = [await fiche('Migration'), await fiche('Recette')];
  const avec = async (...qui: [Ordinateur, 'Aucun' | 'Lecture' | 'Modification'][]) => Promise.all(qui.map(async ([o, nom]) => ({ memberId: (await membre(o)).id, access: await acces(nom) })));
  await ana.call('team.shareProject', { projectId: projet, access: await avec([bo, deBo], [cleo, 'Lecture']) });
  await tour(ana, bo, cleo);
  const autre = (await cleo.call('projects.create', { name: 'Autre', code: 'AUT', methodKey: 'exemple.simple_pilotage' })).id;
  await cleo.call('team.shareProject', { projectId: autre, access: await avec([ana, 'Modification'], [bo, 'Modification']) });
  await tour(cleo, ana, bo);
  return { bo, cleo, projet, autre, fiches };
}

/** Programme modifié : Cléo écrit, dans les temps de son propre projet, sur les fiches de celui d'Ana. */
function prend(cleo: Ordinateur, autre: string, personne: string, fiches: readonly string[]): void {
  cleo.marque();
  const changes = teamChangesOf(cleo.s) as unknown as { law: unknown; register: { scopes(): { key: string; scope: { kind: string; id?: string } }[] }; writeAll(x: unknown): void };
  const par = { updated_at: '2026-11-16T08:00:00.000Z', updated_by: 'Cléo' };
  const ligne = (table: string, key: string[], cells: Record<string, TeamValue>): TeamRow => ({ table, key, kind: 'insert', cells: Object.entries({ project_id: autre, ...cells, ...par }).map(([column, value]) => ({ column, value })) });
  const rows = fiches.flatMap((item) => [
    ligne('timesheets_entries', [item, personne, LUN], { item_id: item, person_id: personne, day: LUN, quantity: 7, unit: 'j' }),
    ligne('timesheets_remaining', [item], { item_id: item, remaining: 99, unit: 'j' }),
    ligne('resources_assignments', [item, personne], { item_id: item, person_id: personne, percent: 80 }),
  ]);
  const { law } = changes;
  changes.law = regles();
  cleo.triche = true;
  try {
    cleo.s.tx(() => changes.writeAll([{ scope: changes.register.scopes().find((x) => x.scope.kind === 'time' && x.scope.id === autre)!.key, rows, files: [] }]));
  } finally {
    changes.law = law;
  }
}

/** Le lot de Cléo est bien reçu et accepté : c'est la case qui ne se montre pas. */
const recu = (o: Ordinateur, autre: string): void => expect(o.s.db.all("SELECT DISTINCT state FROM team_ops WHERE scope LIKE ?", `time%${autre}%`), o.nom).toEqual([{ state: 'accepted' }]);

/** Chacun montre les vraies cases, et une relecture complète, à la réouverture, ne change rien. */
async function chacunVoit(qui: Ordinateur[], projet: string, quantites: number[]): Promise<void> {
  for (const o of qui) {
    expect(cases(o), o.nom).toEqual(quantites.map((quantity) => ({ project_id: projet, quantity })));
    for (const t of TABLES) expect(o.s.db.all(`SELECT project_id FROM ${t} WHERE project_id <> ?`, projet), `${o.nom}, ${t}`).toEqual([]);
    const avant = photo(o);
    await o.app.call('workspace.close');
    await o.demarre(false);
    await tour(o);
    expect(photo(o), o.nom).toEqual(avant);
  }
}

it('écrite avant la vraie : elle ne se montre pas, et la personne note ses heures', async () => {
  const { bo, cleo, projet, autre, fiches } = await deuxProjets();
  const lui = await idDe(bo, 'Bo');
  prend(cleo, autre, lui, fiches);
  await tour(cleo, bo, ana);
  for (const o of [ana, bo]) recu(o, autre);
  expect([ana, bo].map(cases)).toEqual([[], []]);
  await saisir(bo, projet, lui, fiches[0]!, 2);
  await saisir(ana, projet, lui, fiches[1]!, 3);
  await bo.call('resources.assign', { projectId: projet, itemId: fiches[0]!, parts: [{ personId: lui, percent: 50 }] });
  await tour(bo, ana, cleo, bo, ana);
  await chacunVoit([ana, bo], projet, [2, 3]);
  expect(ana.s.db.all('SELECT percent FROM resources_assignments')).toEqual([{ percent: 50 }]);
});

it('écrite après la vraie : la vraie reste', async () => {
  const { bo, cleo, projet, autre, fiches } = await deuxProjets();
  const lui = await idDe(bo, 'Bo');
  await saisir(bo, projet, lui, fiches[0]!, 2);
  await tour(bo, ana);
  prend(cleo, autre, lui, fiches);
  await tour(cleo, bo, ana);
  for (const o of [ana, bo]) recu(o, autre);
  await chacunVoit([ana, bo], projet, [2]);
});

it('qui n’ouvre que l’autre projet ne sait pas que la case est prise : les deux ordinateurs ne se disent pas différents pour autant', async () => {
  const { bo, cleo, autre, fiches } = await deuxProjets('Aucun');
  prend(cleo, autre, await idDe(ana, 'Bo'), fiches);
  await tour(cleo, ana, bo, ana, bo);
  // Ana, qui a la fiche, cache la case ; Bo la montre. À même marque, ce qu'elle dit compte pareil.
  expect([ana, bo].map((o) => o.s.db.all("SELECT 1 AS x FROM team_aside WHERE tbl = 'timesheets_entries' AND hidden = 1").length)).toEqual([2, 0]);
  // L'ordinateur de Cléo, dont le programme est modifié, est le seul à montrer vraiment autre chose.
  for (const o of [ana, bo]) expect(((await o.call('team.exchange')).differences ?? []).filter((d) => d.memberName !== 'Cléo'), o.nom).toEqual([]);
});

it.each(['saisies avant', 'saisies après'])('la fiche arrive ensuite chez un membre : les heures du projet s’y montrent (%s)', async (quand) => {
  const { bo, cleo, projet, autre, fiches } = await deuxProjets();
  const lui = await idDe(bo, 'Bo');
  await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(bo)).id, access: await acces('Aucun') });
  await tour(ana, bo);
  const neuve = (await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Formation', fields: { charge: 5 } })).id;
  await tour(ana, cleo);
  prend(cleo, autre, lui, [...fiches, neuve]);
  await tour(cleo, bo);
  recu(bo, autre);
  const noter = async () => {
    await saisir(ana, projet, lui, fiches[0]!, 2);
    await saisir(ana, projet, lui, neuve, 3);
    await tour(ana);
  };
  if (quand === 'saisies avant') await noter();
  await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(bo)).id, access: await acces('Modification') });
  await tour(ana, bo);
  if (quand === 'saisies après') await noter();
  await tour(bo);
  await chacunVoit([ana, bo], projet, [2, 3]);
  await saisir(bo, projet, lui, neuve, 4);
  await tour(bo, ana, bo);
  await chacunVoit([ana, bo], projet, [2, 4]);
});
