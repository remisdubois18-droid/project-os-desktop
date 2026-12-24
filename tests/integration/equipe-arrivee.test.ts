/** D-619 : entrer dans une équipe avec un Espace de travail déjà rempli. */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { admet, ana, env, equipeAssemblee, membre, ordinateur, passage, profil, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

const jours = async (o: Ordinateur) => (await o.call('workcal.get')).team;
const avis = async (o: Ordinateur) => (await o.call('team.review', {})).entries;
const capacites = (o: Ordinateur) => o.s.db.all<{ name: string; capacity: number }>('SELECT p.name, c.capacity FROM resources_capacities c JOIN people p ON p.id = c.person_id ORDER BY p.name');
const fermeture = (from: string, to: string, alsaceMoselle = false) => ({ rhythm: null, rhythms: [], closed: [{ from, to, part: 'day' as const }], worked: [], alsaceMoselle, holidaysOff: [] });
/** Fiche « moi » d'avant l'équipe, avec sa capacité. */
async function moi(o: Ordinateur, name: string, capacity: number): Promise<void> {
  const { id } = (await o.call('people.add', { name })).people.find((p) => p.name === name)!;
  await o.call('people.setMe', { id });
  await o.call('resources.setCapacity', { personId: id, unit: 'j', period: 'week', capacity });
}
const partage = async (de: Ordinateur, a: Ordinateur, projectId: string) =>
  de.call('team.shareProject', { projectId, access: [{ memberId: (await membre(a)).id, access: { kind: 'profile', profileId: (await profil('Modification')).id } }] });

describe('jours de travail', () => {
  it.each([false, true])('ceux de l’équipe remplacent ceux d’ici, gardés au Journal et dits une fois (administrateur : %s)', async (admin) => {
    const bo = await ordinateur('Bo');
    await ana.call('workcal.setTeam', fermeture('2027-03-15', '2027-03-19'));
    await bo.call('workcal.setTeam', fermeture('2027-02-15', '2027-02-19', true));
    await admet(ana, bo, admin);
    await tour(ana, bo, ana);
    expect(await jours(bo)).toEqual(await jours(ana));
    expect((await jours(ana)).closed).toEqual([{ from: '2027-03-15', to: '2027-03-19', part: 'day' }]);
    expect(await avis(ana)).toEqual([]);
    const [dit, ...autres] = await avis(bo);
    expect(autres).toEqual([]);
    expect(dit).toMatchObject({ kind: 'moved', subject: 'Jours de travail', actions: ['seen'], message: expect.stringContaining('fermeture du 2027-02-15 au 2027-02-19') });
    expect(bo.s.db.get<{ n: number }>("SELECT count(*) AS n FROM events WHERE action = 'workcal.team_aside'")!.n).toBe(1);
    await bo.call('team.readReview', { entries: [{ id: dit!.id, mark: dit!.mark }] });
    expect(await avis(bo)).toEqual([]);
  });

  it('rien n’est dit à qui n’avait rien réglé, ou la même chose', async () => {
    const [bo, chloe] = [await ordinateur('Bo'), await ordinateur('Chloé')];
    for (const o of [ana, chloe]) await o.call('workcal.setTeam', fermeture('2027-03-15', '2027-03-19'));
    for (const o of [bo, chloe]) await admet(ana, o);
    await tour(ana, bo, chloe);
    for (const o of [bo, chloe]) {
      expect(await jours(o), o.nom).toEqual(await jours(ana));
      expect(await avis(o), o.nom).toEqual([]);
    }
  });
});

describe('capacité réglée pour soi', () => {
  it.each(['Bo', 'Robert'])('elle l’emporte sur celle notée par un autre, partout (fiche « %s »)', async (nom) => {
    const bo = await ordinateur('Bo');
    const noteParAna = (await ana.call('people.add', { name: 'Bo' })).people.find((p) => p.name === 'Bo')!.id;
    await ana.call('resources.setCapacity', { personId: noteParAna, unit: 'j', period: 'week', capacity: 2 });
    await moi(bo, nom, 5);
    await admet(ana, bo);
    await tour(ana, bo, ana, bo);
    for (const o of [ana, bo]) expect(capacites(o), o.nom).toEqual([{ name: 'Bo', capacity: 5 }]);
    // Dite une fois : la changer ensuite ne la fait pas revenir.
    const id = bo.s.db.get<{ id: string }>("SELECT id FROM people WHERE name = 'Bo'")!.id;
    await ana.call('resources.setCapacity', { personId: id, unit: 'j', period: 'week', capacity: 3 });
    await tour(ana, bo, ana);
    for (const o of [ana, bo]) expect(capacites(o), o.nom).toEqual([{ name: 'Bo', capacity: 3 }]);
  });

  it('sans rien de réglé, celle notée par un autre reste', async () => {
    const bo = await ordinateur('Bo');
    const id = (await ana.call('people.add', { name: 'Bo' })).people.find((p) => p.name === 'Bo')!.id;
    await ana.call('resources.setCapacity', { personId: id, unit: 'j', period: 'week', capacity: 2 });
    await admet(ana, bo);
    await tour(ana, bo, ana);
    for (const o of [ana, bo]) expect(capacites(o), o.nom).toEqual([{ name: 'Bo', capacity: 2 }]);
  });
});

describe('projet déjà présent des deux côtés', () => {
  async function recoit(o: Ordinateur, filePath: string, de: string): Promise<void> {
    await o.call('projectfile.recognize', { filePath, name: de });
    const { bodySha256, relay, signature } = await o.call('projectfile.inspect', { filePath });
    const expected = { bodySha256, offerId: relay.offer?.relayId ?? null, motiveRequired: relay.motiveRequired, signerFingerprint: signature.fingerprint! };
    await o.call('projectfile.take', { filePath, expected, ...(relay.motiveRequired ? { motive: 'Reçu avant l’équipe' } : {}) });
  }
  async function remis(until: string | null) {
    const bo = await ordinateur('Bo');
    const depot = join(env.root, 'depot');
    mkdirSync(depot);
    for (const o of [ana, bo]) {
      await o.call('documents.setFolder', { folderPath: depot });
      await o.call('projectfile.createSigner', {});
    }
    const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.simple' })).id;
    await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Écrit par Ana' });
    const { folderPath, fileName } = await ana.call('projectfile.give', { projectId: projet, plain: true, to: 'Bo', until });
    const filePath = join(folderPath, fileName);
    await recoit(bo, filePath, 'Ana');
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Écrit par Bo ensuite' });
    await admet(ana, bo);
    await tour(ana, bo);
    return { bo, projet };
  }
  /** Un projet donné ou prêté demande l'accord de la personne, à chaque geste. */
  async function efface(o: Ordinateur, projectId: string): Promise<void> {
    const daccord = async <T,>(geste: () => Promise<T>): Promise<T> => {
      try {
        return await geste();
      } catch (e) {
        const { token } = (e as { details: { token: string } }).details;
        await o.call('projectfile.confirmLentWrite', { projectId, token });
        return geste();
      }
    };
    const { rev } = (await o.call('projects.get', { id: projectId })).project;
    await daccord(() => o.call('projects.delete', { id: projectId, rev }));
    await daccord(() => o.call('trash.purgeProject', { projectId, confirmName: 'Site public' }));
  }

  it('prêté : ni l’un ni l’autre ne le partage avant le retour', async () => {
    const { bo, projet } = await remis('2027-06-30');
    await expect(partage(ana, bo, projet)).rejects.toThrow('Ce projet est prêté à Bo.');
    await expect(partage(bo, ana, projet)).rejects.toThrow('Ce projet vous est prêté par Ana.');
  });

  it('donné : seul celui qui l’a reçu le partage ; l’autre apprend qu’il voit sa copie, et reçoit celle de l’équipe à sa place', async () => {
    const { bo, projet } = await remis(null);
    await expect(partage(ana, bo, projet)).rejects.toThrow('Ce projet a été donné à Bo');
    await partage(bo, ana, projet);
    await tour(bo, ana);
    expect(await ana.fiches(projet)).toEqual(['Écrit par Ana']);
    expect(await avis(ana)).toMatchObject([{ kind: 'moved', projectId: projet, message: expect.stringContaining('partagé par Bo') }]);
    expect(await avis(bo)).toEqual([]);
    await efface(ana, projet);
    await passage(ana);
    await tour(bo, ana);
    expect(await ana.fiches(projet)).toEqual(['Écrit par Ana', 'Écrit par Bo ensuite']);
    expect(await avis(ana)).toEqual([]);
  });

  it('prêté puis rendu : partagé par qui l’a repris, il arrive chez l’autre une fois sa copie rendue supprimée', async () => {
    const { bo, projet } = await remis('2027-06-30');
    const { folderPath, fileName } = await bo.call('projectfile.handBack', { projectId: projet, plain: true });
    await recoit(ana, join(folderPath, fileName), 'Bo');
    await partage(ana, bo, projet);
    await tour(ana, bo);
    expect(await avis(bo)).toMatchObject([{ kind: 'moved', message: expect.not.stringContaining('dupliquez') }]);
    await efface(bo, projet);
    await tour(ana, bo);
    expect(await bo.fiches(projet)).toEqual(await ana.fiches(projet));
    expect(await avis(bo)).toEqual([]);
  });
});
