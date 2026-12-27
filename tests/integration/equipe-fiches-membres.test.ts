/** D-539, équipe assemblée : la fiche de chaque membre, sa fiche « moi », les noms et les fusions suivis, les droits sur les temps. */
import { describe, expect, it } from 'vitest';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { admet, ana, equipeAssemblee, membre, ordinateur, profil, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

const LUN = '2026-11-16';
const personnes = async (o: Ordinateur) => (await o.call('people.list', undefined)).people;
const idDe = async (o: Ordinateur, name: string) => (await personnes(o)).find((p) => p.name === name)!.id;
const moi = async (o: Ordinateur) => (await personnes(o)).find((p) => p.me)?.name;
const heures = (o: Ordinateur) => o.s.db.all<{ person_id: string; quantity: number }>('SELECT person_id, quantity FROM timesheets_entries ORDER BY day, person_id');
const saisir = (o: Ordinateur, projectId: string, personId: string, itemId: string, day: string, quantity: number, note?: string) =>
  o.call('timesheets.setFor', { projectId, personId, entries: [{ itemId, day, quantity, ...(note === undefined ? {} : { note }) }] });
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

  it('qui entre l’apprend sans redémarrer : un avis part quand sa fiche devient « moi »', async () => {
    const bo = await ordinateur('Bo');
    const lus: (string | undefined)[] = [];
    // Comme l'écran, qui relit la liste des personnes à chaque avis sur l'espace.
    bo.s.onChange((avis) => {
      if (avis.some((a) => a.entityKind === 'workspace')) lus.push(bo.s.db.get<{ name: string }>('SELECT name FROM people WHERE me = 1')?.name);
    });
    await admet(ana, bo);
    await tour(ana, bo);
    expect(await moi(bo)).toBe('Bo');
    expect(lus.at(-1)).toBe('Bo');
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

describe('profil à pourvoir (D-728)', () => {
  it('un membre arrivé sous le nom d’un profil est une personne, chez chacun ; ni la mention ni les compétences ne partent', async () => {
    const [bo, chloe] = [await ordinateur('Bo'), await ordinateur('Chloé')];
    await admet(ana, bo);
    await tour(ana, bo);
    for (const o of [ana, bo]) await o.call('people.ensureProfile', { name: 'Chloé' });
    const testeur = (await ana.call('people.ensureProfile', { name: 'Testeur' })).people.find((p) => p.name === 'Testeur')!.id;
    await ana.call('people.setSkills', { id: testeur, skills: ['Soudure'] });
    await admet(ana, chloe);
    await tour(ana, bo, chloe, ana, bo);
    for (const o of [ana, bo, chloe]) expect((await personnes(o)).find((p) => p.name === 'Chloé')!.profile).toBeUndefined();
    expect((await personnes(ana)).find((p) => p.name === 'Testeur')).toMatchObject({ profile: true, skills: ['Soudure'] });
    for (const t of ['team_rows', 'team_ops']) expect(JSON.stringify(ana.s.db.all(`SELECT * FROM ${t}`)), t).not.toContain('Soudure');
  });
});

describe('noms et fusions', () => {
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

  it('une fusion reste dans la liste de qui la fait : les heures y sont réunies, sans être réécrites ni comptées deux fois', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo);
    const { projet, item } = await projetPour(bo);
    const marie = (await ana.call('people.add', { name: 'Marie' })).people.find((p) => p.name === 'Marie')!.id;
    await saisir(ana, projet, marie, item, LUN, 1.5, 'Réunion');
    await ana.call('people.add', { name: 'M. Durand' });
    await saisir(ana, projet, await idDe(ana, 'M. Durand'), item, LUN, 2, 'Le matin');
    await tour(ana, bo);
    // Les deux fusionnent, chacun dans son sens.
    await ana.call('people.merge', { keep: 'Marie', absorb: 'M. Durand', confirmed: true });
    await bo.call('people.merge', { keep: 'M. Durand', absorb: 'Marie', confirmed: true });
    await tour(ana, bo, ana);
    for (const [o, nom] of [[ana, 'Marie'], [bo, 'M. Durand']] as const) {
      expect((await personnes(o)).map((p) => p.name), o.nom).toEqual(['Ana', 'Bo', nom]);
      expect(heures(o).map((h) => h.quantity).sort(), o.nom).toEqual([1.5, 2]);
      const bilan = await o.call('timesheets.summary', { projectId: projet });
      expect(bilan.totals.actual).toBe(3.5);
      expect(bilan.removedPeople).toEqual([]);
      expect(bilan.rows.find((r) => r.itemId === item)!.byPerson!.filter((p) => p.actual > 0)).toMatchObject([{ name: nom, actual: 3.5 }]);
      const semaine = await o.call('timesheets.week', { projectId: projet, weekOf: LUN, personId: await idDe(o, nom) });
      expect(semaine.rows.find((r) => r.itemId === item)!.cells).toMatchObject([{ day: LUN, quantity: 3.5 }]);
    }
    // Changer la case réunit ses lignes en une seule.
    await saisir(ana, projet, await idDe(ana, 'Marie'), item, LUN, 3);
    await tour(ana, bo);
    for (const o of [ana, bo]) expect(heures(o).map((h) => h.quantity), o.nom).toEqual([3]);
    expect(ana.s.db.get('SELECT note FROM timesheets_entries')).toEqual({ note: 'Réunion ; Le matin' });
    // Défaite, la fusion rend sa fiche à l'autre nom, encore cité dans le projet.
    await bo.call('people.unmerge', { id: await idDe(bo, 'M. Durand'), alias: 'Marie' });
    expect(await idDe(bo, 'Marie')).toBe(await idDe(ana, 'Marie'));
  });

  it('qui n’a pas le projet n’en reçoit ni les noms ni les capacités', async () => {
    const [bo, chloe] = [await ordinateur('Bo'), await ordinateur('Chloé')];
    for (const o of [bo, chloe]) await admet(ana, o);
    const { projet, item } = await projetPour(bo);
    const id = (await ana.call('people.add', { name: 'Paul Externe' })).people.find((p) => p.name === 'Paul Externe')!.id;
    await ana.call('resources.setCapacity', { personId: id, unit: 'j', period: 'week', capacity: 2 });
    await saisir(ana, projet, id, item, LUN, 1);
    await tour(ana, bo, chloe, ana, bo, chloe);
    expect((await personnes(bo)).map((p) => p.name)).toContain('Paul Externe');
    expect((await bo.call('resources.capacities', undefined)).map((c) => [c.name, c.capacity])).toEqual([['Paul Externe', 2]]);
    expect((await personnes(chloe)).map((p) => p.name)).toEqual(['Ana', 'Bo', 'Chloé']);
    expect(JSON.stringify(['team_rows', 'team_ops', 'resources_capacities'].map((t) => chloe.s.db.all(`SELECT * FROM ${t}`)))).not.toMatch(/Paul|"capacity"/);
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

  it('la fiche d’un membre ne se change que par lui ou par un administrateur, et un visa se signe de son auteur', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo);
    const { projet, item } = await projetPour(bo);
    await expect(bo.call('people.rename', { id: await idDe(bo, 'Ana'), name: 'Autre' })).rejects.toThrow('par cette personne, ou par un administrateur');
    await expect(bo.call('resources.setCapacity', { personId: await idDe(bo, 'Ana'), unit: 'j', period: 'week', capacity: 1 })).rejects.toThrow('par cette personne, ou par un administrateur');
    await expect(bo.call('people.merge', { keep: 'Autre', absorb: 'Ana', confirmed: true })).rejects.toThrow('fiche d’un membre');
    const paul = (await bo.call('people.add', { name: 'Paul' })).people.find((p) => p.name === 'Paul')!.id;
    await saisir(bo, projet, paul, item, LUN, 1);
    const semaine = { projectId: projet, personId: await idDe(bo, 'Paul'), start: LUN, end: '2026-11-22' };
    await bo.call('timesheets.setReviewSettings', { projectId: projet, mode: 'visa', period: 'week' });
    await bo.call('timesheets.approve', semaine);
    await tour(bo, ana, bo);
    expect(() => bo.s.tx(() => void bo.s.db.run("UPDATE timesheets_visas SET created_by = 'Ana'"))).toThrow('autre membre');
    // Un autre peut changer la décision, en son nom.
    await ana.call('timesheets.unapprove', semaine);
    await ana.call('timesheets.refuse', { ...semaine, reason: 'À revoir' });
    await tour(ana, bo);
    expect(bo.s.db.all('SELECT state, created_by FROM timesheets_visas')).toEqual([{ state: 'refused', created_by: 'Ana' }]);
    await bo.call('timesheets.approve', semaine);
    await tour(bo, ana);
    expect(ana.s.db.all('SELECT state, created_by FROM timesheets_visas')).toEqual([{ state: 'approved', created_by: 'Bo' }]);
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
