/** Plusieurs projets ouverts d'un seul geste à une personne (« Ses projets… »), et la liste qui dit vrai. Vraie équipe, vrai dossier partagé. */
import { describe, expect, it } from 'vitest';
import { admet, ana, equipeAssemblee, membre, ordinateur, profil, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

const projet = async (o: Ordinateur, name: string): Promise<string> => {
  const { id } = await o.call('projects.create', { name, methodKey: 'builtin.simple' });
  await o.call('items.create', { projectId: id, typeKey: 'action', title: `Fiche de ${name}` });
  return id;
};

describe('plusieurs projets d’un seul geste', () => {
  it('une personne qui vient d’entrer reçoit tous ses projets au passage suivant', async () => {
    const ids: string[] = [];
    for (const nom of ['Accueil', 'Archives', 'Site public']) ids.push(await projet(ana, nom));
    for (const projectId of ids) await ana.call('team.shareProject', { projectId, access: [] });
    const bo = await ordinateur('Bo');
    await admet(ana, bo);
    expect((await bo.equipe()).projects).toEqual([]);
    const lui = (await membre(bo)).id;
    const lecture = { kind: 'profile', profileId: (await profil('Lecture')).id } as const;
    const vue = await ana.call('team.setMemberAccess', { memberId: lui, access: ids.map((projectId) => ({ projectId, access: lecture })) });
    // La réponse est l'équipe relue : l'accès de chacun y est.
    expect(vue.kind === 'active' && vue.projects.map((p) => p.access.find((a) => a.memberId === lui)?.access)).toEqual([lecture, lecture, lecture]);
    await tour(ana, bo);
    expect((await bo.equipe()).projects.map((p) => [p.name, p.here, p.canManage])).toEqual([['Accueil', true, false], ['Archives', true, false], ['Site public', true, false]]);
    expect(await bo.fiches(ids[1]!)).toEqual(['Fiche de Archives']);
  }, 90_000);

  it('un administrateur ouvre un projet qu’il n’a pas reçu : la personne le reçoit de qui le tient', async () => {
    const [bo, cy] = [await ordinateur('Bo'), await ordinateur('Cy')];
    await admet(ana, bo);
    await admet(ana, cy);
    const id = await projet(bo, 'Projet de Bo');
    await bo.call('team.shareProject', { projectId: id, access: [] });
    await tour(bo, ana, bo, ana);
    expect((await ana.equipe()).projects).toMatchObject([{ id, here: false, canManage: true, canNameOwners: true }]);
    await ana.call('team.setMemberAccess', { memberId: (await membre(cy)).id, access: [{ projectId: id, access: { kind: 'profile', profileId: (await profil('Lecture')).id } }] });
    await tour(ana, bo, cy, bo, cy);
    expect(await cy.fiches(id)).toEqual(['Fiche de Projet de Bo']);
    expect((await ana.equipe()).projects).toMatchObject([{ id, here: false }]);
  }, 90_000);
});

describe('un même projet partagé par deux ordinateurs', () => {
  it('la liste et la fenêtre des accès parlent du même partage, celui que la personne règle', async () => {
    const bo = await ordinateur('Bo');
    // Deux administrateurs : chacun voit les deux partages. L'un des deux ordinateurs passe forcément après l'autre dans l'ordre des identifiants.
    await admet(ana, bo, true);
    const id = await projet(ana, 'Site public');
    await ana.call('team.shareProject', { projectId: id, access: [{ memberId: (await membre(bo)).id, access: { kind: 'owner' } }] });
    await tour(ana, bo);
    await ana.call('team.unshareProject', { projectId: id });
    await tour(ana, bo);
    // Chacun a gardé sa copie, et la partage sans savoir que l'autre le fait aussi.
    for (const o of [ana, bo]) await o.call('team.shareProject', { projectId: id, access: [] });
    await tour(ana, bo, ana);
    for (const o of [ana, bo]) {
      const liste = (await o.equipe()).projects;
      expect(liste, o.nom).toMatchObject([{ id, ownerNames: [o.nom], canManage: true, canNameOwners: true }]);
      expect(liste[0]!.access, o.nom).toEqual((await o.call('team.project', { projectId: id })).access);
    }
  }, 90_000);
});
