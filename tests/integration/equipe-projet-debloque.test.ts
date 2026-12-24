/** D-548 : un administrateur règle les accès d'un projet de l'équipe que son ordinateur n'a jamais reçu. Vraie équipe, vrai dossier partagé. */
import { describe, expect, it } from 'vitest';
import { admet, ana, equipeAssemblee, membre, ordinateur, profil, renomme, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

/** Bo partage son projet sans l'ouvrir à personne : Ana, administratrice, en voit la ligne et rien d'autre. */
async function projetDeBo(): Promise<{ bo: Ordinateur; projet: string; fiche: string }> {
  const bo = await ordinateur('Bo');
  await admet(ana, bo);
  const projet = (await bo.call('projects.create', { name: 'Projet de Bo', code: 'PBO', methodKey: 'builtin.simple' })).id;
  const fiche = (await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Écrite avant' })).id;
  await bo.call('team.shareProject', { projectId: projet, access: [] });
  await tour(bo, ana, bo, ana);
  return { bo, projet, fiche };
}
const acces = (vue: { access: { memberId: string; access: { kind: string } }[] }, id: string) => vue.access.find((a) => a.memberId === id)?.access.kind;

describe('un administrateur sans accès au projet', () => {
  it('lit qui y a accès, puis se nomme responsable : le projet et ses fiches arrivent, et ses changements repartent', async () => {
    const { bo, projet, fiche } = await projetDeBo();
    const [moi, lui] = [(await membre(ana)).id, (await membre(bo)).id];
    const avant = await ana.call('team.project', { projectId: projet });
    expect(avant).toMatchObject({ shared: true, mine: null, canManage: true, canNameOwners: true });
    expect([acces(avant, moi), acces(avant, lui)]).toEqual(['none', 'owner']);

    const apres = await ana.call('team.setAccess', { projectId: projet, memberId: moi, access: { kind: 'owner' } });
    expect([acces(apres, moi), acces(apres, lui)]).toEqual(['owner', 'owner']);
    await tour(ana, bo, ana);
    expect((await ana.equipe()).projects).toMatchObject([{ id: projet, name: 'Projet de Bo', here: true, ownerNames: ['Ana', 'Bo'] }]);
    expect(await ana.fiches(projet)).toEqual(['Écrite avant']);
    // Cela se voit chez l'autre responsable.
    expect((await bo.equipe()).projects[0]!.ownerNames).toEqual(['Ana', 'Bo']);
    await renomme(ana, fiche, 'Reprise par Ana');
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Écrite ensuite' });
    await tour(ana, bo, ana);
    for (const o of [ana, bo]) expect(await o.fiches(projet), o.nom).toEqual(['Reprise par Ana', 'Écrite ensuite']);
  }, 90_000);

  it('l’ouvre à une autre personne et change un accès, sans le recevoir lui-même', async () => {
    const { bo, projet } = await projetDeBo();
    const cleo = await ordinateur('Cléo');
    await admet(ana, cleo);
    await tour(bo, ana);
    const elle = (await membre(cleo)).id;
    const vue = await ana.call('team.setAccess', { projectId: projet, memberId: elle, access: { kind: 'profile', profileId: (await profil('Lecture')).id } });
    expect(acces(vue, elle)).toBe('profile');
    await tour(ana, bo, cleo, bo, cleo);
    expect(await cleo.fiches(projet)).toEqual(['Écrite avant']);
    expect((await ana.equipe()).projects).toMatchObject([{ id: projet, here: false }]);
    await ana.call('team.setAccess', { projectId: projet, memberId: elle, access: { kind: 'none' } });
    await tour(ana, bo, cleo);
    expect((await cleo.equipe()).projects).toEqual([]);
  }, 90_000);

  it('débloque un projet dont le seul responsable est parti : il se nomme, et tout circule de nouveau', async () => {
    const { bo, projet } = await projetDeBo();
    const cleo = await ordinateur('Cléo');
    await admet(ana, cleo);
    await tour(bo, ana);
    const modification = { kind: 'profile', profileId: (await profil('Modification')).id } as const;
    await bo.call('team.setAccess', { projectId: projet, memberId: (await membre(cleo)).id, access: modification });
    await tour(bo, ana, cleo, bo, cleo);
    expect(await cleo.fiches(projet)).toEqual(['Écrite avant']);
    await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
    await tour(ana, cleo, ana, cleo);
    expect((await ana.equipe()).projects).toMatchObject([{ id: projet, ownerNames: [] }]);

    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(ana)).id, access: { kind: 'owner' } });
    await tour(ana, cleo, ana, cleo, ana);
    expect((await cleo.equipe()).projects).toMatchObject([{ id: projet, ownerNames: ['Ana'] }]);
    await cleo.call('items.create', { projectId: projet, typeKey: 'action', title: 'De Cléo, après le départ' });
    await tour(cleo, ana);
    expect(await ana.fiches(projet)).toEqual(['De Cléo, après le départ', 'Écrite avant']);
    await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'D’Ana, ensuite' });
    await tour(ana, cleo);
    expect(await cleo.fiches(projet)).toEqual(await ana.fiches(projet));
    expect((await ana.call('team.exchange')).toSend + (await cleo.call('team.exchange')).toSend).toBe(0);
  }, 90_000);

  it('arrête le partage : la réponse le dit, le projet quitte la liste et reste chez Bo', async () => {
    const { bo, projet } = await projetDeBo();
    expect(await ana.call('team.unshareProject', { projectId: projet })).toMatchObject({ projectId: projet, shared: false, canManage: false });
    // L'écran encore ouvert relit une fois : il n'y a rien à lui refuser.
    expect(await ana.call('team.project', { projectId: projet })).toMatchObject({ shared: false, canManage: false });
    await tour(ana, bo);
    for (const o of [ana, bo]) expect((await o.equipe()).projects, o.nom).toEqual([]);
    expect(await bo.fiches(projet)).toEqual(['Écrite avant']);
    await renomme(bo, (await bo.call('items.list', { projectId: projet }))[0]!.id, 'Toujours à Bo');
    expect((await bo.call('team.project', { projectId: projet })).canManage).toBe(true);
  }, 90_000);

  it('un membre sans accès, lui, ne voit ni ne règle rien', async () => {
    const { bo, projet } = await projetDeBo();
    const cleo = await ordinateur('Cléo');
    await admet(ana, cleo);
    await tour(bo, ana, cleo);
    const elle = (await membre(cleo)).id;
    expect((await cleo.equipe()).projects).toEqual([]);
    await expect(cleo.call('team.project', { projectId: projet })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(cleo.call('team.setAccess', { projectId: projet, memberId: elle, access: { kind: 'owner' } })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(cleo.call('team.unshareProject', { projectId: projet })).rejects.toMatchObject({ code: 'CONFLICT' });
  }, 90_000);
});
