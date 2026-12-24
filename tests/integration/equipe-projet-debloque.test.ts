/** D-548 : un administrateur règle les accès d'un projet de l'équipe que son ordinateur n'a jamais reçu. Vraie équipe, vrai dossier partagé. */
import { readdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { sharedReach } from '../../src/core/team/reach';
import { teamHere } from '../../src/backend/modules/team/rights/port';
import { FolderTransport } from '../../src/backend/modules/team/transport/folder/transport';
import { admet, ana, dossier, equipeAssemblee, membre, ordinateur, parFichier, passage, profil, projetPartage, renomme, soi, tour, type Ordinateur } from '../helpers/equipe-assemblee';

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
const EQUIPE = '.project-os-equipe';
/** Ces chemins du dossier partagé ne sont pas encore arrivés jusqu'ici. Rend de quoi les faire arriver. */
function enChemin(chemins: readonly string[]): () => void {
  expect(chemins.length).toBeGreaterThan(0);
  chemins.forEach((chemin, i) => renameSync(chemin, join(dossier, `en-chemin-${i}`)));
  return () => chemins.forEach((chemin, i) => renameSync(join(dossier, `en-chemin-${i}`), chemin));
}
/** Lots d'un projet, annoncés. */
function lotsDe(projet: string): string[] {
  const equipe = join(dossier, EQUIPE);
  const postes = readdirSync(equipe, { withFileTypes: true }).filter((d) => d.isDirectory());
  return postes.flatMap((d) => readdirSync(join(equipe, d.name)).filter((n) => n.includes(projet)).map((n) => join(equipe, d.name, n)));
}
/** Tout ce qu'un ordinateur a déposé : rien ne dit ici qu'il manque quelque chose, sauf les autres. */
const depotsDe = (o: Ordinateur): string[] => [join(dossier, EQUIPE, soi(o).device_id)];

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

  describe('tant que son ordinateur n’a pas lu tout le projet, il n’y réduit les droits de personne', () => {
    /** Dan a déjà travaillé dans le projet de Bo ; Cléo n'y a pas accès. */
    async function travailDeDan() {
      const { bo, projet } = await projetDeBo();
      const [cleo, dan] = [await ordinateur('Cléo'), await ordinateur('Dan')];
      await admet(ana, cleo);
      await admet(ana, dan);
      await tour(bo, ana);
      const lui = (await membre(dan)).id;
      await bo.call('team.setAccess', { projectId: projet, memberId: lui, access: { kind: 'profile', profileId: (await profil('Modification')).id } });
      await tour(bo, dan, bo, dan);
      await dan.call('items.create', { projectId: projet, typeKey: 'action', title: 'De Dan' });
      await tour(dan, bo, ana, cleo);
      const lecture = { kind: 'profile', profileId: (await profil('Lecture')).id } as const;
      return { bo, cleo, dan, projet, lecture, enLecture: { projectId: projet, memberId: lui, access: lecture } };
    }
    const PAS_LU = { code: 'CONFLICT', message: expect.stringMatching(/^Cet ordinateur n’a pas encore lu tout ce projet partagé\./) };

    for (const [quoi, manque] of [['les lots', (projet: string) => lotsDe(projet)], ['le dossier de Dan', (_: string, dan: Ordinateur) => depotsDe(dan)]] as const) {
      it(`responsable depuis un instant, ${quoi} en chemin : ce qui a déjà été fait reste chez tous`, async () => {
        const { bo, dan, projet, enLecture } = await travailDeDan();
        await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(ana)).id, access: { kind: 'owner' } });
        const arrivent = enChemin(manque(projet, dan));
        await passage(ana);
        await expect(ana.call('team.setAccess', enLecture)).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('n’a pas encore lu tout') });
        arrivent();
        await tour(ana, bo, ana);
        expect(await ana.fiches(projet)).toEqual(['De Dan', 'Écrite avant']);
        await ana.call('team.setAccess', enLecture);
        await tour(ana, bo, dan, ana, bo);
        for (const o of [ana, bo, dan]) expect(await o.fiches(projet), o.nom).toEqual(['De Dan', 'Écrite avant']);
      }, 90_000);

      it(`administrateur depuis un instant, ${quoi} en chemin : de même, et rien d’autre ne l’attend`, async () => {
        const { bo, cleo, dan, projet, lecture, enLecture } = await travailDeDan();
        await ana.call('team.setAdmin', { memberId: (await membre(cleo)).id, admin: true });
        await tour(ana);
        const arrivent = enChemin(manque(projet, dan));
        await passage(cleo);
        expect((await cleo.equipe()).admin).toBe(true);
        await expect(cleo.call('team.setAccess', enLecture)).rejects.toMatchObject(PAS_LU);
        await expect(cleo.call('team.unshareProject', { projectId: projet })).rejects.toMatchObject(PAS_LU);
        const modification = await profil('Modification');
        await expect(cleo.call('team.saveProfile', { profileId: modification.id, name: modification.name, cells: {} })).rejects.toMatchObject(PAS_LU);
        // Donner un droit, ou fermer l'accès, n'écarte rien de ce qui est déjà fait.
        await cleo.call('team.setAccess', { projectId: projet, memberId: (await membre(ana)).id, access: lecture });
        await cleo.call('team.setAccess', { ...enLecture, access: { kind: 'none' } });
        // Fermer puis rendre moins serait une baisse déguisée.
        await expect(cleo.call('team.setAccess', enLecture)).rejects.toMatchObject(PAS_LU);
        // Un responsable ne se retire pas non plus sans avoir tout lu.
        await expect(cleo.call('team.setAccess', { projectId: projet, memberId: (await membre(bo)).id, access: { kind: 'none' } })).rejects.toMatchObject(PAS_LU);
        arrivent();
        await tour(cleo, bo, dan, ana, cleo, bo, ana, dan);
        for (const o of [bo, dan, ana]) expect(await o.fiches(projet), o.nom).toEqual(['De Dan', 'Écrite avant']);
        expect(acces(await bo.call('team.project', { projectId: projet }), enLecture.memberId)).toBe('none');
        // Ce que l'accès fermé ne disait pas encore est complété : aucun trou ne reste.
        for (const o of [ana, bo, cleo]) expect(teamHere(o.s)!.state.openCuts(), o.nom).toEqual([]);
        await cleo.call('team.setAccess', enLecture);
      }, 90_000);
    }
  });

  it('partagé de nouveau avec moins de droits : ce que chacun avait fait compte pareil partout', async () => {
    const { bo, projet } = await projetPartage();
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'De Bo' });
    await tour(bo, ana, bo);
    await ana.call('team.unshareProject', { projectId: projet });
    await tour(ana, bo);
    const lui = (await membre(bo)).id;
    await ana.call('team.shareProject', { projectId: projet, access: [{ memberId: lui, access: { kind: 'profile', profileId: (await profil('Lecture')).id } }] });
    const cleo = await ordinateur('Cléo');
    await admet(ana, cleo);
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(cleo)).id, access: { kind: 'profile', profileId: (await profil('Lecture')).id } });
    await tour(ana, bo, cleo, ana, bo, cleo);
    const etats = (o: Ordinateur) => o.s.db.all<{ n: number }>("SELECT seq AS n, state FROM team_ops WHERE scope LIKE 'project%' AND device_id = ? ORDER BY seq", soi(bo).device_id);
    expect(etats(ana).length).toBeGreaterThan(0);
    for (const o of [bo, cleo]) expect(etats(o), o.nom).toEqual(etats(ana));
    for (const o of [ana, bo, cleo]) expect(await o.fiches(projet), o.nom).toEqual(['De Bo', 'Écrire le cahier des charges']);
  }, 90_000);

  it('ce que les autres ont reçu ne se lit pas : ce qui attend ici part quand même', async () => {
    const { bo, projet } = await projetDeBo();
    const elle = (await membre(ana)).id;
    await ana.call('team.setAccess', { projectId: projet, memberId: elle, access: { kind: 'owner' } });
    const panne = vi.spyOn(FolderTransport.prototype, 'signs').mockRejectedValue(new Error('panne'));
    await passage(ana);
    expect(panne).toHaveBeenCalled();
    panne.mockRestore();
    await passage(bo);
    expect(acces(await bo.call('team.project', { projectId: projet }), elle)).toBe('owner');
  }, 90_000);

  it('le profil d’un projet effacé pour de bon se supprime', async () => {
    const { bo, projet } = await projetPartage();
    await ana.call('projects.delete', { id: projet, rev: (await ana.call('projects.get', { id: projet })).project.rev });
    await tour(ana, bo);
    expect((await ana.equipe()).projects).toMatchObject([{ id: projet, notice: 'trashed' }]);
    await ana.call('trash.purgeProject', { projectId: projet, confirmName: 'Site public' });
    await tour(ana, bo);
    for (const o of [ana, bo]) expect((await o.equipe()).projects, o.nom).toEqual([]);
    const modification = await profil('Modification');
    expect(modification.usedBy).toBe(0);
    await ana.call('team.removeProfile', { profileId: modification.id });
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

  it('distingue deux projets qu’il n’a pas reçus, et ferme ou ouvre un accès même sans responsable', async () => {
    const { bo, projet } = await projetDeBo();
    const cleo = await ordinateur('Cléo');
    await admet(ana, cleo);
    const autre = (await bo.call('projects.create', { name: 'Second projet', code: 'SEC', methodKey: 'builtin.simple' })).id;
    await bo.call('team.shareProject', { projectId: autre, access: [] });
    await tour(bo, ana);
    const { projects } = await ana.equipe();
    expect(projects.map((p) => p.id).sort()).toEqual([projet, autre].sort());
    for (const p of projects) expect(p).toMatchObject({ here: false, notice: 'closed', name: expect.stringMatching(/^Projet partagé par Bo le \d{2}\/\d{2}\/\d{4} à \d{2}:\d{2}$/) });

    await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
    await tour(ana, cleo);
    expect((await ana.equipe()).projects.map((p) => p.ownerIds)).toEqual([[], []]);
    const elle = (await membre(cleo)).id;
    const lecture = { kind: 'profile', profileId: (await profil('Lecture')).id } as const;
    expect(acces(await ana.call('team.setAccess', { projectId: projet, memberId: elle, access: lecture }), elle)).toBe('profile');
    expect(acces(await ana.call('team.setAccess', { projectId: projet, memberId: elle, access: { kind: 'none' } }), elle)).toBe('none');
    // Un responsable en place ne se retire pas sans remplaçant.
    const moi = (await membre(ana)).id;
    await ana.call('team.setAccess', { projectId: projet, memberId: moi, access: { kind: 'owner' } });
    await expect(ana.call('team.setAccess', { projectId: projet, memberId: moi, access: { kind: 'none' } })).rejects.toMatchObject({ code: 'CONFLICT' });
  }, 90_000);

  it('garde à part la copie qu’il tenait déjà : la liste le dit, et elle reste modifiable', async () => {
    const { bo, projet, fiche } = await projetDeBo();
    await parFichier(bo, ana, projet);
    expect((await ana.equipe()).projects).toMatchObject([{ id: projet, name: 'Projet de Bo', here: true, notice: 'copy', ownerNames: ['Bo'] }]);
    // La supprimer ne touche que cet ordinateur : la fenêtre n'annonce personne d'autre.
    expect(sharedReach(await ana.call('team.project', { projectId: projet }), await ana.call('team.overview'))).toBeNull();
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(ana)).id, access: { kind: 'owner' } });
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'De Bo, ensuite' });
    await renomme(ana, fiche, 'Changée à part');
    await tour(ana, bo, ana, bo);
    expect((await ana.equipe()).projects).toMatchObject([{ id: projet, notice: 'copy' }]);
    expect(await ana.fiches(projet)).toEqual(['Changée à part']);
    expect(await bo.fiches(projet)).toEqual(['De Bo, ensuite', 'Écrite avant']);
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
