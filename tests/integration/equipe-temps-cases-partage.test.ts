/** Cases de temps, équipe assemblée (D-539) : la case tient au projet de sa fiche, à l'arrivée comme après un arrêt et une reprise du partage. */
import { expect, it } from 'vitest';
import { teamChangesOf } from '../../src/backend/modules/team/changes/service';
import type { TeamRow, TeamValue } from '../../src/core/contracts/team';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { admet, ana, equipeAssemblee, membre, ordinateur, profil, tour, type Ordinateur } from '../helpers/equipe-assemblee';
import { regles } from '../helpers/postes';

equipeAssemblee();
const [LUN, MAR] = ['2026-11-16', '2026-11-17'];
const idDe = async (o: Ordinateur, name: string) => (await o.call('people.list', undefined)).people.find((p) => p.name === name)!.id;
const modif = async () => ({ kind: 'profile', profileId: (await profil('Modification')).id }) as const;
const heures = (o: Ordinateur, projet: string) => o.s.db.all<{ day: string; quantity: number }>('SELECT day, quantity FROM timesheets_entries WHERE project_id = ? ORDER BY day', projet).map((r) => `${r.day} ${r.quantity}`);
function prend(o: Ordinateur, autre: string, personne: string, item: string, day: string): void {
  o.marque();
  const changes = teamChangesOf(o.s) as unknown as { law: unknown; register: { scopes(): { key: string; scope: { kind: string; id?: string } }[] }; writeAll(x: unknown): void };
  const cells: Record<string, TeamValue> = { project_id: autre, item_id: item, person_id: personne, day, quantity: 7, unit: 'j', updated_at: '2026-11-16T08:00:00.000Z', updated_by: o.nom };
  const row: TeamRow = { table: 'timesheets_entries', key: [item, personne, day], kind: 'insert', cells: Object.entries(cells).map(([column, value]) => ({ column, value })) };
  const { law } = changes;
  changes.law = regles();
  o.triche = true;
  try {
    o.s.tx(() => changes.writeAll([{ scope: changes.register.scopes().find((x) => x.scope.kind === 'time' && x.scope.id === autre)!.key, rows: [row], files: [] }]));
  } finally {
    changes.law = law;
  }
}

it('Dan arrive dans l’équipe et reçoit les trois projets : ses heures affichées sont celles d’Ana ; l’arrêt puis la reprise du partage n’en effacent aucune', async () => {
  const [cleo, dan] = [await ordinateur('Cléo'), await ordinateur('Dan')];
  for (const o of [cleo, dan]) await admet(ana, o);
  await ana.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  await tour(ana, cleo, dan);
  const siens: string[] = [];
  for (const code of ['DEUX', 'TROIS']) siens.push((await cleo.call('projects.create', { name: code, code, methodKey: 'exemple.simple_pilotage' })).id);
  await new Promise((r) => setTimeout(r, 5));
  const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'exemple.simple_pilotage' })).id;
  const item = (await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Migration', fields: { charge: 10 } })).id;
  const elle = await idDe(ana, 'Ana');
  await ana.call('timesheets.setFor', { projectId: projet, personId: elle, entries: [{ itemId: item, day: LUN, quantity: 2 }, { itemId: item, day: MAR, quantity: 3 }] });
  const pour = async (...qui: Ordinateur[]) => Promise.all(qui.map(async (o) => ({ memberId: (await membre(o)).id, access: await modif() })));
  await ana.call('team.shareProject', { projectId: projet, access: await pour(cleo, dan) });
  for (const id of siens) await cleo.call('team.shareProject', { projectId: id, access: await pour(ana, dan) });
  await tour(ana, cleo);
  // Dan est absent. Cléo, avec un programme modifié, écrit dans ses deux projets sur la fiche d'Ana.
  prend(cleo, siens[0]!, elle, item, LUN);
  prend(cleo, siens[0]!, elle, item, MAR);
  prend(cleo, siens[1]!, elle, item, MAR);
  await tour(cleo, ana);
  expect(heures(ana, projet)).toEqual([`${LUN} 2`, `${MAR} 3`]);
  await tour(dan, dan);
  const vues = heures(dan, projet);
  await dan.app.call('workspace.close');
  await dan.demarre(false);
  await tour(dan);
  const rouvert = heures(dan, projet);
  await ana.call('team.unshareProject' as never, { projectId: projet } as never);
  await tour(ana, dan);
  await ana.call('team.shareProject', { projectId: projet, access: await pour(cleo, dan) });
  await tour(ana, dan, ana, dan, ana);
  const juste = [`${LUN} 2`, `${MAR} 3`];
  expect({ vues, rouvert, anaApres: heures(ana, projet), danApres: heures(dan, projet) }).toEqual({ vues: juste, rouvert: juste, anaApres: juste, danApres: juste });
});

it('Cléo arrête puis reprend le partage de son projet : Dan, en Lecture, le retrouve malgré la fausse case', async () => {
  const [cleo, dan] = [await ordinateur('Cléo'), await ordinateur('Dan')];
  for (const o of [cleo, dan]) await admet(ana, o);
  await ana.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  await tour(ana, cleo, dan);
  const acces = async (o: Ordinateur, nom: string) => ({ memberId: (await membre(o)).id, access: { kind: 'profile' as const, profileId: (await profil(nom)).id } });
  const autre = (await cleo.call('projects.create', { name: 'Autre', code: 'AUT', methodKey: 'exemple.simple_pilotage' })).id;
  await cleo.call('team.shareProject', { projectId: autre, access: [await acces(dan, 'Lecture')] });
  const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'exemple.simple_pilotage' })).id;
  const item = (await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Migration', fields: { charge: 10 } })).id;
  await ana.call('team.shareProject', { projectId: projet, access: [await acces(cleo, 'Lecture')] });
  await tour(cleo, ana, cleo, dan);
  prend(cleo, autre, await idDe(ana, 'Ana'), item, LUN);
  await tour(cleo, ana, dan);
  expect(heures(dan, autre)).toEqual([`${LUN} 7`]);
  await cleo.call('team.unshareProject', { projectId: autre });
  await tour(cleo, ana, dan);
  await ana.call('team.setAccess', { projectId: projet, ...(await acces(dan, 'Modification')) });
  await tour(ana, dan, cleo);
  expect(dan.s.db.get('SELECT 1 AS x FROM items WHERE id = ?', item)).toBeDefined();
  await cleo.call('team.shareProject', { projectId: autre, access: [await acces(dan, 'Lecture')] });
  await cleo.call('items.create', { projectId: autre, typeKey: 'action', title: 'Après la reprise', fields: { charge: 1 } });
  await tour(cleo, dan, ana, dan, cleo, dan);
  expect({ fiches: await dan.fiches(autre), suivi: teamChangesOf(dan.s).register.scopes().some((x) => x.scope.kind === 'project' && x.project === autre) }).toEqual({ fiches: ['Après la reprise'], suivi: true });
});
