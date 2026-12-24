/** Partage arrêté, copie supprimée chez soi, puis projet partagé de nouveau : l'équipe garde le projet, et la personne le retrouve. */
import { expect, it } from 'vitest';
import { admet, ana, equipeAssemblee, membre, ordinateur, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

const projets = async (o: Ordinateur, deleted?: 'only') => (await o.call('projects.list', deleted ? { deleted } : undefined)).map((p) => p.name);

for (const geste of ['à la corbeille', 'effacée', 'renommée puis à la corbeille'] as const) {
  it(`copie ${geste}`, async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo, true);
    const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.simple' })).id;
    await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Travail' });
    const access = [{ memberId: (await membre(bo)).id, access: { kind: 'owner' as const } }];
    await ana.call('team.shareProject', { projectId: projet, access });
    await tour(ana, bo);
    await bo.call('team.unshareProject', { projectId: projet });
    await tour(bo, ana, bo);

    const rev = () => bo.s.projects.get(projet).rev;
    if (geste.startsWith('renommée')) await bo.call('projects.update', { id: projet, rev: rev(), name: 'Site de Bo' });
    await bo.call('projects.delete', { id: projet, rev: rev() });
    if (geste === 'effacée') await bo.call('trash.purgeProject', { projectId: projet, confirmName: 'Site public' });
    await tour(bo, ana);
    await ana.call('team.shareProject', { projectId: projet, access });
    await tour(ana, bo, ana, bo, ana);

    expect({ ana: await projets(ana), corbeille: await projets(ana, 'only') }).toMatchObject({ corbeille: [] });
    expect((await projets(ana)).length).toBe(1);
    expect(await ana.fiches(projet)).toEqual(['Travail']);
    expect({ bo: (await projets(bo)).length, corbeille: await projets(bo, 'only') }).toEqual({ bo: 1, corbeille: [] });
    expect(await bo.fiches(projet)).toEqual(['Travail']);
    expect(await projets(bo)).toEqual(await projets(ana));
  }, 120_000);
}
