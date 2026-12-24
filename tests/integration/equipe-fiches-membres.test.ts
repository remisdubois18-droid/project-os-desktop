/** D-539, équipe assemblée : la fiche de chaque membre, sa fiche « moi », les noms et les fusions suivis, les droits sur les temps. */
import { describe, expect, it } from 'vitest';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { admet, ana, equipeAssemblee, membre, ordinateur, profil, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

const LUN = '2026-11-16';
const MAR = '2026-11-17';
const personnes = async (o: Ordinateur) => (await o.call('people.list', undefined)).people;
const idDe = async (o: Ordinateur, name: string) => (await personnes(o)).find((p) => p.name === name)!.id;
const moi = async (o: Ordinateur) => (await personnes(o)).find((p) => p.me)?.name;
const heures = (o: Ordinateur) => o.s.db.all<{ person_id: string; quantity: number }>('SELECT person_id, quantity FROM timesheets_entries ORDER BY day, person_id');
const saisir = (o: Ordinateur, projectId: string, personId: string, itemId: string, day: string, quantity: number) => o.call('timesheets.setFor', { projectId, personId, entries: [{ itemId, day, quantity }] });
const responsable = async (o: Ordinateur, id: string) => (await o.call('items.get', { id })).fields.responsable;

/** Un projet d'Ana, ouvert à Bo avec ce profil. */
async function projetPour(bo: Ordinateur, avec = 'Modification') {
  await ana.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'exemple.simple_pilotage' })).id;
  const item = (await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Migration', fields: { charge: 10 } })).id;
  await ana.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: (await profil(avec)).id } }] });
  await tour(ana, bo);
  return { projet, item };
}

describe('fiche de chaque membre', () => {
  it('créée avec l’équipe et à l’entrée, la même partout, et c’est « moi »', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo);
    await tour(ana, bo);
    expect((await personnes(bo)).map((p) => p.name)).toEqual(['Ana', 'Bo']);
    expect((await personnes(ana)).map((p) => p.id)).toEqual((await personnes(bo)).map((p) => p.id));
    expect([await moi(ana), await moi(bo)]).toEqual(['Ana', 'Bo']);
    for (const o of [ana, bo]) expect((await membre(o)).personId).toBe(await idDe(o, o.nom));
    await expect(ana.call('people.remove', { id: await idDe(ana, 'Bo') })).rejects.toThrow('fiche d’un membre');
    await expect(bo.call('people.setMe', { id: await idDe(bo, 'Ana') })).rejects.toThrow('fiche de membre');
  });

  it('la fiche « moi » d’avant l’équipe s’y fond, avec ses projets personnels, sans que son nom parte', async () => {
    const bo = await ordinateur('Bo');
    const ancienne = (await bo.call('people.add', { name: 'Robert Privé' })).people[0]!.id;
    await bo.call('people.setMe', { id: ancienne });
    await bo.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    const chezLui = (await bo.call('projects.create', { name: 'Chez moi', code: 'MOI', methodKey: 'exemple.simple_pilotage' })).id;
    const tache = (await bo.call('items.create', { projectId: chezLui, typeKey: 'action', title: 'Ranger', fields: { responsable: 'Robert Privé', charge: 2 } })).id;
    await saisir(bo, chezLui, ancienne, tache, LUN, 1);
    await admet(ana, bo);
    await tour(ana, bo, ana);
    expect(await moi(bo)).toBe('Bo');
    expect((await personnes(bo)).map((p) => p.name)).toEqual(['Ana', 'Bo']);
    expect(await responsable(bo, tache)).toBe('Bo');
    expect(heures(bo)).toEqual([{ person_id: await idDe(bo, 'Bo'), quantity: 1 }]);
    expect(JSON.stringify(await personnes(ana))).not.toContain('Robert');
    expect(JSON.stringify(ana.s.db.all('SELECT cells FROM team_rows'))).not.toContain('Robert');
  });
});

describe('noms et fusions suivis', () => {
  it('une fiche renommée par l’équipe l’est aussi dans les projets personnels de chacun', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo);
    await tour(ana, bo);
    const chezLui = (await bo.call('projects.create', { name: 'Chez moi', code: 'MOI', methodKey: 'builtin.simple' })).id;
    const cle = (await bo.call('projects.get', { id: chezLui })).method.definition.objectTypes.find((t) => t.key === 'action')!.roles!.assignee!;
    const tache = (await bo.call('items.create', { projectId: chezLui, typeKey: 'action', title: 'Ranger', fields: { [cle]: 'Ana' } })).id;
    await ana.call('people.rename', { id: await idDe(ana, 'Ana'), name: 'Ana Martin' });
    await tour(ana, bo);
    expect((await bo.call('items.get', { id: tache })).fields[cle]).toBe('Ana Martin');
    expect(await moi(ana)).toBe('Ana Martin');
  });

  it('deux fiches fusionnées par Ana : les temps du projet dont Bo est responsable suivent aussi', async () => {
    const bo = await ordinateur('Bo');
    await bo.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    await admet(ana, bo);
    const projet = (await bo.call('projects.create', { name: 'Projet de Bo', code: 'BO', methodKey: 'exemple.simple_pilotage' })).id;
    const item = (await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Migration', fields: { responsable: 'M. Durand', charge: 10 } })).id;
    await bo.call('people.add', { name: 'Marie Durand' });
    for (const [n, q, j] of [['M. Durand', 1, LUN], ['Marie Durand', 2, LUN], ['M. Durand', 3, MAR]] as const) await saisir(bo, projet, await idDe(bo, n), item, j, q);
    await bo.call('resources.assign', { projectId: projet, itemId: item, parts: [{ personId: await idDe(bo, 'M. Durand'), percent: 40 }] });
    await bo.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(ana)).id, access: { kind: 'profile', profileId: (await profil('Lecture')).id } }] });
    await tour(bo, ana);
    expect(heures(ana)).toHaveLength(3);
    await ana.call('people.merge', { keep: 'Marie Durand', absorb: 'M. Durand', confirmed: true });
    // Ana ne fait que lire ce projet : elle n'y touche pas.
    expect(heures(ana)).toHaveLength(3);
    expect(await responsable(ana, item)).toBe('M. Durand');
    await tour(ana, bo, ana);
    const marie = await idDe(ana, 'Marie Durand');
    for (const o of [ana, bo]) {
      expect(heures(o), o.nom).toEqual([{ person_id: marie, quantity: 3 }, { person_id: marie, quantity: 3 }]);
      expect(await responsable(o, item), o.nom).toBe('Marie Durand');
      expect((await o.call('resources.project', { projectId: projet })).items[0]!.parts, o.nom).toMatchObject([{ name: 'Marie Durand', percent: 40 }]);
      expect((await o.call('team.exchangeNow')).problem).toBeNull();
    }
  });
});

describe('reprise après un retrait (D-278)', () => {
  it('les heures faites restent, le travail prévu attend puis passe à qui reprend', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo);
    const { projet, item } = await projetPour(bo);
    const [lui, elle] = [await idDe(bo, 'Bo'), await idDe(bo, 'Ana')];
    const fait = (await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Déjà fini', fields: { charge: 1, responsable: 'Bo' } })).id;
    await ana.call('resources.assign', { projectId: projet, itemId: item, parts: [{ personId: lui, percent: 50 }, { personId: elle, percent: 20 }] });
    const rev = (await ana.call('items.get', { id: item })).rev;
    await ana.call('items.update', { id: item, rev, fields: { responsable: 'Bo' } });
    await tour(ana, bo);
    await bo.call('timesheets.set', { projectId: projet, entries: [{ itemId: item, day: LUN, quantity: 2 }] });
    await tour(bo, ana);
    expect(await ana.call('resources.leftovers', { projectId: projet })).toEqual([]);
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(bo)).id, access: { kind: 'none' } });
    expect(await ana.call('resources.leftovers', { projectId: projet })).toEqual([{ personId: lui, name: 'Bo', assignments: 1, items: 2 }]);
    await expect(ana.call('resources.takeOver', { projectId: projet, from: elle, to: lui })).rejects.toThrow('n’a pas accès');
    expect(await ana.call('resources.takeOver', { projectId: projet, from: lui, to: elle })).toEqual([]);
    expect([await responsable(ana, item), await responsable(ana, fait)]).toEqual(['Ana', 'Ana']);
    expect((await ana.call('resources.project', { projectId: projet })).items.find((i) => i.itemId === item)!.parts).toEqual([{ personId: elle, name: 'Ana', percent: 70 }]);
    expect(heures(ana)).toEqual([{ person_id: lui, quantity: 2 }]);
    await expect(ana.call('resources.takeOver', { projectId: projet, from: lui, to: elle })).rejects.toThrow('rien à reprendre');
    // Bo ne reçoit plus rien de ce projet.
    await tour(ana, bo);
    expect(await responsable(bo, item)).toBe('Bo');
  });

  it('un projet non partagé ne signale personne', async () => {
    const projet = (await ana.call('projects.create', { name: 'Seule', code: 'SEUL', methodKey: 'builtin.simple' })).id;
    expect(await ana.call('resources.leftovers', { projectId: projet })).toEqual([]);
  });
});

describe('droits', () => {
  it('sans le droit « Temps », saisir est refusé ici, et rien ne part', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo);
    const { projet, item } = await projetPour(bo, 'Lecture');
    await expect(saisir(bo, projet, await idDe(bo, 'Bo'), item, LUN, 1)).rejects.toThrow();
    expect(heures(bo)).toEqual([]);
  });

  it('un membre saisit ses temps et sa capacité, affecte, et Ana les reçoit', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo);
    const { projet, item } = await projetPour(bo);
    const lui = await idDe(bo, 'Bo');
    await bo.call('timesheets.set', { projectId: projet, entries: [{ itemId: item, day: LUN, quantity: 1 }] });
    await bo.call('resources.setCapacity', { personId: lui, unit: 'j', period: 'week', capacity: 3 });
    await bo.call('resources.assign', { projectId: projet, itemId: item, parts: [{ personId: lui, percent: 50 }] });
    await tour(bo, ana);
    expect(heures(ana)).toEqual([{ person_id: lui, quantity: 1 }]);
    expect((await ana.call('resources.capacities', undefined)).map((c) => [c.name, c.capacity])).toEqual([['Bo', 3]]);
    expect((await ana.call('resources.project', { projectId: projet })).items[0]!.parts).toMatchObject([{ name: 'Bo', percent: 50 }]);
  });
});
