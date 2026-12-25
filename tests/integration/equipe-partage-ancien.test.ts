/** Un projet dont des fiches ont été supprimées définitivement avant son partage se partage, avec la trace de ces suppressions. */
import { expect, it } from 'vitest';
import { admet, ana, equipeAssemblee, membre, ordinateur, profil, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

const traces = (o: Ordinateur, projet: string) => o.s.db.all('SELECT id, at, by, counts, events FROM trash_purges WHERE project_id = ? ORDER BY id', projet);

it.each([
  { quand: 'avant d’entrer dans l’équipe', geste: 'la corbeille vidée', avant: true, vider: true },
  { quand: 'dans l’équipe, encore privé', geste: 'une fiche effacée', avant: false, vider: false },
])('$geste $quand : le projet se partage, et rien de ce qui a été effacé ne part', async ({ avant, vider }) => {
  const bo = await ordinateur('Bo');
  if (!avant) await admet(ana, bo);
  const projet = (await bo.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.simple' })).id;
  const creer = (title: string) => bo.call('items.create', { projectId: projet, typeKey: 'action', title });
  const jeter = async (title: string, tout: boolean) => {
    const { id, rev } = await creer(title);
    await tour(...(bo.s.db.get('SELECT 1 AS x FROM team_scopes WHERE of_project = ? AND closed_at IS NULL', projet) ? [bo, ana] : []));
    await bo.call('items.delete', { id, rev });
    if (tout) await bo.call('trash.empty', { projectId: projet });
    else await bo.call('trash.purge', { projectId: projet, targets: [{ kind: 'item', id }] });
    return id;
  };
  await jeter('Mot à oublier', vider);
  await creer('Encore là');
  if (avant) await admet(ana, bo);

  const partage = async () => {
    await bo.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(ana)).id, access: { kind: 'profile', profileId: (await profil('Modification')).id } }] });
    await tour(bo, ana);
  };
  await partage();
  expect(await ana.fiches(projet)).toEqual(['Encore là']);
  expect(traces(bo, projet)).toHaveLength(1);
  expect(traces(ana, projet)).toEqual(traces(bo, projet));
  expect(JSON.stringify([ana.s.db.all('SELECT * FROM events'), ana.s.db.all('SELECT * FROM team_rows')])).not.toContain('à oublier');

  // Une suppression faite pendant l'arrêt du partage n'empêche pas de le reprendre ; une autre, faite ensuite, arrive comme avant.
  await bo.call('team.unshareProject', { projectId: projet });
  await tour(bo, ana);
  await jeter('À oublier aussi', vider);
  await partage();
  const autre = await jeter('Jetée ensuite', vider);
  await tour(bo, ana);
  expect(await ana.fiches(projet)).toEqual(['Encore là']);
  expect(ana.s.db.get('SELECT id FROM items WHERE id = ?', autre)).toBeUndefined();
  expect(traces(bo, projet)).toHaveLength(3);
  expect(traces(ana, projet)).toEqual(traces(bo, projet));
}, 90_000);

it.each(['un responsable', 'un membre'])('%s supprime définitivement une fiche dans sa copie pendant l’arrêt : le partage repris par un autre l’atteint encore', async (qui) => {
  const bo = await ordinateur('Bo');
  await admet(ana, bo);
  const projet = (await bo.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.simple' })).id;
  const partage = async () => {
    await bo.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(ana)).id, access: qui === 'un membre' ? { kind: 'profile', profileId: (await profil('Suppression')).id } : { kind: 'owner' } }] });
    await tour(bo, ana, bo);
  };
  await partage();
  await bo.call('team.unshareProject', { projectId: projet });
  await tour(bo, ana);
  const { id, rev } = await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Chez Ana' });
  await ana.call('items.delete', { id, rev });
  await ana.call('trash.empty', { projectId: projet });
  await partage();
  await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Ensuite' });
  await tour(bo, ana, bo);
  for (const o of [ana, bo]) expect(await o.fiches(projet), o.nom).toEqual(['Ensuite']);
  expect(traces(ana, projet)).toEqual(traces(bo, projet));
}, 90_000);
