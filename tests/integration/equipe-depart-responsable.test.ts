/** D-548 : le seul responsable d'un projet s'en va. Vraie équipe, vrai dossier partagé. */
import { describe, expect, it } from 'vitest';
import type { TeamAccess } from '../../src/core/contracts/team';
import { admet, ana, equipeAssemblee, membre, ordinateur, passage, profil, tour, type Ordinateur } from '../helpers/equipe-assemblee';
import { ServeurEssai } from '../helpers/equipe-serveur';

equipeAssemblee();
const RESPONSABLE = { kind: 'owner' } as const;

/** Bo, seul responsable, a partagé son projet. Ana, administratrice, ne l'a pas reçu. */
async function projetDeBo(...ouvertA: Ordinateur[]): Promise<{ bo: Ordinateur; projet: string }> {
  const bo = await ordinateur('Bo');
  await admet(ana, bo);
  const access: { memberId: string; access: TeamAccess }[] = [];
  for (const o of ouvertA) {
    await admet(ana, o);
    access.push({ memberId: (await membre(o)).id, access: { kind: 'profile', profileId: (await profil('Modification')).id } });
  }
  const projet = (await bo.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.simple' })).id;
  await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Déjà envoyée' });
  await tour(bo);
  await bo.call('team.shareProject', { projectId: projet, access });
  await tour(bo, ana, ...ouvertA, bo);
  return { bo, projet };
}
const ajoute = (o: Ordinateur, projectId: string, title: string) => o.call('items.create', { projectId, typeKey: 'action', title });
const vu = async (o: Ordinateur, id: string) => (await o.equipe()).projects.find((p) => p.id === id)!;
const nomme = async (par: Ordinateur, projectId: string, qui: Ordinateur) => void (await par.call('team.setAccess', { projectId, memberId: (await membre(qui)).id, access: RESPONSABLE }));
const retire = async (par: Ordinateur, qui: Ordinateur) => void (await par.call('team.removeMember', { memberId: (await membre(qui)).id }));

describe('la personne quitte elle-même l’équipe', () => {
  it('son départ arrive aux autres, avec ce qu’elle n’avait pas encore envoyé', async () => {
    const cleo = await ordinateur('Cléo');
    const { bo, projet } = await projetDeBo(cleo);
    await ajoute(bo, projet, 'Juste avant de partir');
    await retire(bo, bo);
    expect((await bo.call('team.exchange')).toSend).toBeGreaterThan(0);
    await tour(bo);
    expect((await bo.call('team.exchange')).toSend).toBe(0);
    await tour(cleo);
    expect(await cleo.fiches(projet)).toEqual(['Déjà envoyée', 'Juste avant de partir']);
    expect((await cleo.equipe()).members.find((m) => m.name === 'Bo')!.devices).toEqual([]);
    expect(await bo.call('team.overview')).toMatchObject({ kind: 'removed' });
  }, 90_000);

  it('par un serveur aussi : elle nomme, part, et tout arrive', async () => {
    const serveur = await new ServeurEssai().demarre();
    try {
      const cleo = await ordinateur('Cléo');
      const { bo, projet } = await projetDeBo(cleo);
      expect((await ana.call('team.movePlace', { serverAddress: await serveur.adresseNeuve() })).problem).toBeNull();
      for (const o of [bo, cleo]) expect((await o.call('team.movePlace', { serverAddress: serveur.adresse() })).problem).toBeNull();
      await ajoute(bo, projet, 'Juste avant de partir');
      await nomme(bo, projet, cleo);
      await retire(bo, bo);
      await tour(bo, ana, cleo);
      expect(await cleo.fiches(projet)).toEqual(['Déjà envoyée', 'Juste avant de partir']);
      expect(await vu(cleo, projet)).toMatchObject({ ownerNames: ['Cléo'] });
    } finally {
      await serveur.retire();
    }
  }, 90_000);

  it('seule à avoir le projet, elle nomme et part aussitôt : tout arrive à qui reprend, même plus tard', async () => {
    const { bo, projet } = await projetDeBo();
    const cleo = await ordinateur('Cléo');
    await admet(ana, cleo);
    await tour(bo);
    await ajoute(bo, projet, 'Juste avant de partir');
    const [elle, lui] = [(await membre(cleo)).id, (await membre(bo)).id];
    expect((await vu(bo, projet)).holderIds).toEqual([lui]);
    await nomme(bo, projet, cleo);
    // La clé part avec la nomination.
    expect((await vu(bo, projet)).holderIds.sort()).toEqual([elle, lui].sort());
    await retire(bo, bo);
    await tour(bo, ana, cleo, ana, cleo);
    expect(await vu(cleo, projet)).toMatchObject({ here: true, ownerIds: [elle], holderIds: [elle] });
    expect(await cleo.fiches(projet)).toEqual(['Déjà envoyée', 'Juste avant de partir']);
    await ajoute(cleo, projet, 'De Cléo');
    await tour(cleo);
    expect((await cleo.call('team.exchange')).toSend).toBe(0);
  }, 90_000);
});

describe('un administrateur, qui n’a pas reçu le projet, la retire', () => {
  it('plusieurs personnes ont le projet : une autre le reprend, reçoit tout, et ses changements arrivent', async () => {
    const cleo = await ordinateur('Cléo');
    const { bo, projet } = await projetDeBo(cleo);
    const dan = await ordinateur('Dan');
    await admet(ana, dan);
    await nomme(ana, projet, dan);
    await retire(ana, bo);
    await tour(ana, cleo, dan, cleo, dan);
    expect(await vu(dan, projet)).toMatchObject({ here: true, ownerNames: ['Dan'] });
    expect(await dan.fiches(projet)).toEqual(['Déjà envoyée']);
    await ajoute(dan, projet, 'De Dan');
    await ajoute(cleo, projet, 'De Cléo');
    await tour(dan, cleo, dan);
    for (const o of [cleo, dan]) expect(await o.fiches(projet), o.nom).toEqual(['De Cléo', 'De Dan', 'Déjà envoyée']);
  }, 90_000);

  it('elle seule a le projet : retirée aussitôt, rien n’arrive à qui reprend ; après l’échange de son ordinateur, tout arrive', async () => {
    const { bo, projet } = await projetDeBo();
    const cleo = await ordinateur('Cléo');
    await admet(ana, cleo);
    const autre = (await bo.call('projects.create', { name: 'Autre projet', code: 'AUT', methodKey: 'builtin.simple' })).id;
    await ajoute(bo, autre, 'Déjà là');
    await bo.call('team.shareProject', { projectId: autre, access: [] });
    await tour(bo, ana);
    const elle = (await membre(cleo)).id;
    await nomme(ana, projet, cleo);
    // La liste le dit : Cléo ne pourrait encore rien lire.
    expect(await vu(ana, projet)).toMatchObject({ memberCount: 2, holderIds: [(await membre(bo)).id] });
    await tour(ana, bo, ana);
    expect((await vu(ana, projet)).holderIds).toContain(elle);
    await nomme(ana, autre, cleo);
    expect((await vu(ana, autre)).holderIds).not.toContain(elle);
    await retire(ana, bo);
    await tour(ana, cleo, ana, cleo);
    expect(await cleo.fiches(projet)).toEqual(['Déjà envoyée']);
    expect(await vu(cleo, autre)).toMatchObject({ here: false, ownerNames: ['Cléo'], holderIds: [] });
  }, 90_000);
});

it('plus aucun responsable : les saisies attendent, la liste le dit, et tout part quand un administrateur en nomme un', async () => {
  const cleo = await ordinateur('Cléo');
  const dan = await ordinateur('Dan');
  const { bo, projet } = await projetDeBo(cleo, dan);
  expect((await vu(cleo, projet)).held).toBeUndefined();
  await retire(bo, bo);
  await tour(bo, cleo);
  await ajoute(cleo, projet, 'De Cléo');
  await tour(cleo, dan, cleo);
  expect(await vu(cleo, projet)).toMatchObject({ here: true, ownerNames: [], held: true });
  expect(await passage(cleo)).toMatchObject({ toSend: 1, problem: null });
  expect(await dan.fiches(projet)).toEqual(['Déjà envoyée']);

  await tour(ana);
  await nomme(ana, projet, cleo);
  await tour(ana, cleo, dan);
  expect(await vu(cleo, projet)).toMatchObject({ ownerNames: ['Cléo'] });
  expect((await vu(cleo, projet)).held).toBeUndefined();
  expect((await cleo.call('team.exchange')).toSend).toBe(0);
  expect(await dan.fiches(projet)).toEqual(['De Cléo', 'Déjà envoyée']);
}, 90_000);
