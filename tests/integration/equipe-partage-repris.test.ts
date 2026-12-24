/** Partage arrêté, copie supprimée chez soi, puis projet partagé de nouveau : l'équipe garde le projet, et la personne le retrouve. */
import { expect, it } from 'vitest';
import { admet, ana, equipeAssemblee, membre, ordinateur, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

const projets = async (o: Ordinateur, deleted?: 'only') => (await o.call('projects.list', deleted ? { deleted } : undefined)).map((p) => p.name);

for (const geste of ['à la corbeille', 'effacée', 'renommée puis à la corbeille'] as const) for (const par of ['le même ordinateur', 'un autre ordinateur d’Ana'] as const) {
  it(`copie ${geste}, projet repartagé depuis ${par}`, async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo, true);
    const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.simple' })).id;
    await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Travail' });
    const access = [{ memberId: (await membre(bo)).id, access: { kind: 'owner' as const } }];
    await ana.call('team.shareProject', { projectId: projet, access });
    await tour(ana, bo);
    let autre = ana;
    if (par !== 'le même ordinateur') {
      autre = await ordinateur('Fixe');
      await admet(ana, autre, true, (await membre(ana)).id);
      await tour(ana, autre, bo, autre);
    }
    await bo.call('team.unshareProject', { projectId: projet });
    await tour(bo, ana, autre, bo);

    const rev = () => bo.s.projects.get(projet).rev;
    if (geste.startsWith('renommée')) await bo.call('projects.update', { id: projet, rev: rev(), name: 'Site de Bo' });
    await bo.call('projects.delete', { id: projet, rev: rev() });
    if (geste === 'effacée') await bo.call('trash.purgeProject', { projectId: projet, confirmName: 'Site public' });
    await tour(bo, ana);
    await autre.call('team.shareProject', { projectId: projet, access });
    for (let n = 0; n < 3; n++) await tour(autre, ana, bo);

    expect({ ana: await projets(ana), corbeille: await projets(ana, 'only') }).toMatchObject({ corbeille: [] });
    expect((await projets(ana)).length).toBe(1);
    expect(await ana.fiches(projet)).toEqual(['Travail']);
    if (geste.startsWith('renommée') && autre !== ana) {
      // Ce qu'il a écrit dans sa copie ne peut pas rejoindre un autre partage : elle reste, et la liste des projets partagés le dit.
      expect(await projets(bo, 'only')).toEqual(['Site de Bo']);
      return;
    }
    expect({ bo: (await projets(bo)).length, corbeille: await projets(bo, 'only') }).toEqual({ bo: 1, corbeille: [] });
    expect(await bo.fiches(projet)).toEqual(['Travail']);
    // Le Journal de l'équipe ne dit pas supprimé un projet qui ne l'a jamais été.
    expect(ana.s.db.all("SELECT id FROM events WHERE entity_kind = 'project' AND action = 'deleted'")).toEqual([]);
    await ana.call('projects.update', { id: projet, rev: ana.s.projects.get(projet).rev, name: 'Site refait' });
    await tour(ana, bo);
    expect(await projets(bo)).toEqual(['Site refait']);
  }, 120_000);
}

it('un élément effacé pour de bon dans la copie, restauré par l’équipe, puis partagé avec moins de droits : son lien et la référence du planning reviennent avec lui', async () => {
  const bo = await ordinateur('Bo');
  await admet(ana, bo);
  const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.simple' })).id;
  const [a, b] = [await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Étude' }), await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Pose' })];
  await ana.call('links.create', { projectId: projet, fromId: a.id, toId: b.id, kind: 'depends_on' });
  await ana.call('baselines.capture', { projectId: projet, label: 'Départ' });
  await ana.call('items.delete', { id: a.id, rev: ana.s.items.get(a.id).rev });
  const memberId = (await membre(bo)).id;
  await ana.call('team.shareProject', { projectId: projet, access: [{ memberId, access: { kind: 'owner' } }] });
  await tour(ana, bo);
  await ana.call('team.unshareProject', { projectId: projet });
  await tour(ana, bo);

  await bo.call('trash.purge', { projectId: projet, targets: [{ kind: 'item', id: a.id }] });
  expect(bo.s.db.all('SELECT id FROM links')).toEqual([]);
  await ana.call('items.restore', { id: a.id, rev: ana.s.items.get(a.id).rev });
  const modification = (await ana.equipe()).profiles.find((p) => p.name === 'Modification')!.id;
  await ana.call('team.shareProject', { projectId: projet, access: [{ memberId, access: { kind: 'profile', profileId: modification } }] });
  for (let n = 0; n < 3; n++) await tour(ana, bo);

  expect(await bo.fiches(projet)).toEqual(['Pose', 'Étude']);
  for (const table of ['links', 'project_baselines']) {
    const lignes = (o: Ordinateur) => o.s.db.all(`SELECT * FROM ${table} ORDER BY id`);
    expect(lignes(ana)).toHaveLength(1);
    expect(lignes(bo), table).toEqual(lignes(ana));
  }
}, 60_000);
