/** D-539 : temps, affectations, capacités et fiches de personnes entre plusieurs ordinateurs, sans clés ni droits (`helpers/postes.ts`). */
import { afterEach, describe, expect, it } from 'vitest';
import { teamScopeKey, type TeamScope } from '../../src/core/contracts/team';
import { cardIdOf } from '../../src/backend/modules/team/changes/people-cards';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { creer, echanger, effacer, etat, fermerPostes, lire, memeEtat, postes, suivre, supprimer, type Poste } from '../helpers/postes';

afterEach(fermerPostes);

const LUN = '2026-11-16';
const MAR = '2026-11-17';
const MER = '2026-11-18';
const JEU = '2026-11-19';

const fiche = async (p: Poste, name: string): Promise<string> => (await p.app.call('people.add', { name })).people.find((x) => x.name === name)!.id;
const noms = async (p: Poste): Promise<string[]> => (await p.app.call('people.list', undefined)).people.map((x) => x.name);
const idDe = async (p: Poste, name: string): Promise<string> => (await p.app.call('people.list', undefined)).people.find((x) => x.name === name)!.id;
const temps = (p: Poste) => p.s.db.all<{ item_id: string; person_id: string; day: string; quantity: number; note: string | null }>('SELECT item_id, person_id, day, quantity, note FROM timesheets_entries ORDER BY day, person_id');
const saisir = (p: Poste, projectId: string, personId: string, itemId: string, day: string, quantity: number | null, note?: string) =>
  p.app.call('timesheets.setFor', { projectId, personId, entries: [{ itemId, day, quantity, ...(note === undefined ? {} : { note }) }] });
const visas = (p: Poste) => p.s.db.all<{ period_start: string; period_end: string; state: string }>('SELECT period_start, period_end, state FROM timesheets_visas ORDER BY period_start');

/** Un projet dont la méthode porte une charge, avec les temps de Marie, partagé par le premier poste. */
async function monter(...qui: string[]) {
  const liste = await postes(...qui);
  const [a, ...autres] = liste as [Poste, ...Poste[]];
  await a.app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const projet = (await a.app.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'exemple.simple_pilotage' })).id;
  const item = (await creer(a, projet, 'Migration')).id;
  const marie = await fiche(a, 'Marie');
  await fiche(a, 'Voisin privé');
  await saisir(a, projet, marie, item, LUN, 1.5, 'Réunion tendue');
  await a.app.call('resources.setCapacity', { personId: marie, unit: 'j', period: 'week', capacity: 4 });
  await a.app.call('resources.setRate', { personId: marie, amount: 453.77, currency: 'EUR', unit: 'j' });
  await a.app.call('resources.assign', { projectId: projet, itemId: item, parts: [{ personId: marie, percent: 60 }] });
  const scope = a.changes.shareProject(projet);
  const time: TeamScope = { ...(scope as { id: string; by: string }), kind: 'time' };
  suivre(autres, scope);
  echanger(liste);
  const pareil = (): void => {
    for (const s of [scope, time, { kind: 'team' as const }]) memeEtat(liste, s);
  };
  return { liste, a, b: autres[0]!, c: autres[1]!, projet, item, scope, time, pareil };
}

describe('ce qui part avec un projet partagé', () => {
  it('temps, affectations, capacité et fiche des personnes citées ; ni note, ni taux, ni le reste de la liste', async () => {
    const { a, b, projet, pareil } = await monter('Ana', 'Bao');
    pareil();
    const marie = await idDe(b, 'Marie');
    expect(marie).toBe(await idDe(a, 'Marie'));
    expect(marie).toBe(cardIdOf('', 'Marie'));
    expect(temps(b)).toMatchObject([{ person_id: marie, quantity: 1.5, note: null }]);
    expect(temps(a)).toMatchObject([{ note: 'Réunion tendue' }]);
    expect(await noms(b)).not.toContain('Voisin privé');
    expect(b.s.db.all('SELECT * FROM resources_rates')).toEqual([]);
    expect(a.s.db.all('SELECT person_id, amount FROM resources_rates')).toEqual([{ person_id: marie, amount: 453.77 }]);
    expect((await b.app.call('resources.capacities', undefined)).map((c) => [c.name, c.capacity])).toEqual([['Marie', 4]]);
    expect((await b.app.call('resources.project', { projectId: projet })).items[0]!.parts).toMatchObject([{ name: 'Marie', percent: 60 }]);
    const lots = JSON.stringify([a, b].flatMap((p) => p.s.db.all('SELECT cells, key FROM team_rows')));
    for (const secret of ['Réunion tendue', 'Voisin privé', '453.77']) expect(lots).not.toContain(secret);
  });

  it('les temps restent hors de la portée du projet', async () => {
    const { a, scope, time } = await monter('Ana', 'Bao');
    const de = (s: TeamScope) => a.s.db.all<{ tbl: string }>('SELECT DISTINCT tbl FROM team_rows WHERE scope = ? ORDER BY tbl', teamScopeKey(s)).map((r) => r.tbl);
    expect(de(time)).toEqual(['people_cited', 'resources_assignments', 'timesheets_entries']);
    expect(de(scope).filter((t) => /^(timesheets|resources|people)/.test(t))).toEqual([]);
    expect(de({ kind: 'team' }).filter((t) => t !== 'method_versions')).toEqual([]);
  });

  it('chacun saisit de son côté : tout se réunit, et la note d’ici reste ici', async () => {
    const { a, b, projet, item, pareil } = await monter('Ana', 'Bao');
    const marie = await idDe(a, 'Marie');
    await saisir(a, projet, marie, item, MAR, 1);
    await saisir(b, projet, marie, item, MER, 2, 'Note de Bao');
    await saisir(b, projet, marie, item, LUN, 3);
    await b.app.call('timesheets.setRemaining', { projectId: projet, itemId: item, remaining: 7 });
    echanger([a, b]);
    pareil();
    expect(temps(a).map((t) => [t.day, t.quantity, t.note])).toEqual([[LUN, 3, 'Réunion tendue'], [MAR, 1, null], [MER, 2, null]]);
    expect((await a.app.call('timesheets.summary', { projectId: projet })).totals.actual).toBe(6);
    await saisir(a, projet, marie, item, LUN, null);
    echanger([a, b]);
    pareil();
    expect(temps(b)).toHaveLength(2);
  });

  it('un projet personnel ne part pas, et une personne ajoutée pour lui non plus', async () => {
    const { a, b, pareil } = await monter('Ana', 'Bao');
    const prive = (await b.app.call('projects.create', { name: 'Privé', code: 'PRIVE', methodKey: 'exemple.simple_pilotage' })).id;
    const tache = (await creer(b, prive, 'Chez moi')).id;
    await saisir(b, prive, await fiche(b, 'Cousine'), tache, LUN, 1);
    await saisir(b, prive, await idDe(b, 'Marie'), tache, LUN, 1);
    echanger([a, b]);
    pareil();
    expect(temps(a)).toHaveLength(1);
    expect(await noms(a)).not.toContain('Cousine');
  });
});

describe('fiches de personnes', () => {
  it('la même personne ajoutée de deux côtés à la fois ne fait qu’une fiche', async () => {
    const { a, b, c, projet, item, pareil } = await monter('Ana', 'Bao', 'Chloé');
    for (const p of [b, c]) await saisir(p, projet, await fiche(p, 'Paul Petit'), item, p === b ? MAR : MER, 1);
    echanger([a, b, c]);
    pareil();
    for (const p of [a, b, c]) {
      expect((await noms(p)).filter((n) => n.startsWith('Paul'))).toEqual(['Paul Petit']);
      expect(temps(p).filter((t) => t.day !== LUN).map((t) => t.person_id)).toEqual(Array(2).fill(await idDe(p, 'Paul Petit')));
    }
  });

  it('une fiche d’ici laisse la place à celle de l’équipe, avec ses temps et son taux ; « moi » garde la sienne', async () => {
    const [a, b] = (await postes('Ana', 'Bao')) as [Poste, Poste];
    for (const p of [a, b]) await p.app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    const prive = (await b.app.call('projects.create', { name: 'Privé', code: 'PRIVE', methodKey: 'exemple.simple_pilotage' })).id;
    const tache = (await creer(b, prive, 'Chez moi')).id;
    const ancienne = await fiche(b, 'Marie');
    await saisir(b, prive, ancienne, tache, LUN, 2, 'À moi');
    await b.app.call('resources.setRate', { personId: ancienne, amount: 300, currency: 'EUR', unit: 'j' });
    await b.app.call('resources.assign', { projectId: prive, itemId: tache, parts: [{ personId: ancienne, percent: 50 }] });

    const projet = (await a.app.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'exemple.simple_pilotage' })).id;
    const item = (await creer(a, projet, 'Migration')).id;
    await saisir(a, projet, await fiche(a, 'Marie'), item, MAR, 1);
    suivre([b], a.changes.shareProject(projet));
    echanger([a, b]);

    const marie = await idDe(b, 'Marie');
    expect(marie).not.toBe(ancienne);
    expect((await b.app.call('people.list', undefined)).people).toMatchObject([{ id: marie, me: false }]);
    expect(temps(b).map((t) => [t.day, t.person_id, t.quantity, t.note])).toEqual([[LUN, marie, 2, 'À moi'], [MAR, marie, 1, null]]);
    expect(b.s.db.all('SELECT person_id, amount FROM resources_rates')).toEqual([{ person_id: marie, amount: 300 }]);
    expect((await b.app.call('resources.project', { projectId: prive })).items[0]!.parts).toMatchObject([{ personId: marie, percent: 50 }]);
    expect(temps(a)).toHaveLength(1);

    // Paul, ici, c'est « moi » : le Paul cité par Ana n'a pas ses heures.
    const paul = await fiche(b, 'Paul');
    await b.app.call('people.setMe', { id: paul });
    await saisir(a, projet, await fiche(a, 'Paul'), item, MER, 1);
    echanger([a, b]);
    expect(await noms(b)).toEqual(['Marie', 'Paul', 'Paul (2)']);
    expect(await idDe(b, 'Paul')).toBe(paul);
  });

  it('renommer une personne citée ailleurs ne change pas la liste des autres : le nouveau nom s’y lit comme une autre écriture', async () => {
    const { a, b, pareil } = await monter('Ana', 'Bao');
    await b.app.call('people.rename', { id: await idDe(b, 'Marie'), name: 'Marie Dupont' });
    echanger([a, b]);
    pareil();
    const chezAna = (await a.app.call('people.list', undefined)).people.find((p) => p.name === 'Marie')!;
    expect(chezAna.aliases.map((x) => x.name)).toEqual(['Marie Dupont']);
    // Qui arrive ensuite reçoit le nom d'aujourd'hui.
    expect(b.s.db.all('SELECT name FROM people_cited')).toEqual([{ name: 'Marie Dupont' }]);
  });

  it('une capacité changée suit dans la liste des autres, et n’écrase pas celle qu’ils n’ont pas reçue', async () => {
    const { a, b, pareil } = await monter('Ana', 'Bao');
    const marie = await idDe(b, 'Marie');
    const capacite = async (p: Poste) => (await p.app.call('resources.capacities', undefined)).filter((c) => c.name === 'Marie').map((c) => [c.period, c.capacity]);
    await b.app.call('resources.setCapacity', { personId: marie, unit: 'j', period: 'month', capacity: 15 });
    await b.app.call('resources.setCapacity', { personId: marie, unit: 'j', period: 'week', capacity: 2 });
    echanger([a, b]);
    pareil();
    for (const p of [a, b]) expect((await capacite(p)).sort(), p.nom).toEqual([['month', 15], ['week', 2]]);
    await b.app.call('resources.setCapacity', { personId: marie, unit: 'j', period: 'week', capacity: null });
    echanger([a, b]);
    pareil();
    expect(await capacite(a)).toEqual([['month', 15]]);
  });
});

describe('suppressions', () => {
  it('les temps d’une fiche effacée pour de bon partent, même saisis ailleurs sans le savoir', async () => {
    const { a, b, projet, item, scope, time, pareil } = await monter('Ana', 'Bao');
    const marie = await idDe(b, 'Marie');
    const gardee = (await creer(a, projet, 'Gardée')).id;
    echanger([a, b]);
    await supprimer(a, item);
    await effacer(a, projet, item);
    await saisir(b, projet, marie, item, JEU, 2);
    await saisir(b, projet, marie, gardee, JEU, 1);
    echanger([a, b]);
    pareil();
    for (const p of [a, b]) {
      expect(temps(p).map((t) => t.item_id)).toEqual([gardee]);
      expect(p.s.db.all('SELECT * FROM resources_assignments')).toEqual([]);
    }
    // Ménage : les quantités quittent aussi le registre.
    const rapport = (autre: Poste, s: TeamScope) => ({ deposited: 99, others: [{ deviceId: autre.deviceId, received: autre.changes.register.received(teamScopeKey(s)), made: autre.changes.register.received(teamScopeKey(s))[autre.deviceId] ?? 0, teamMade: autre.changes.register.received('team')[autre.deviceId] ?? 0 }] });
    for (const s of [scope, time]) expect(a.changes.tidy(teamScopeKey(s), rapport(b, s))).toBe(true);
    const restes = a.s.db.all<{ cells: string }>("SELECT cells FROM team_rows WHERE tbl = 'timesheets_entries' AND instr(key, ?) > 0", item);
    expect(restes.length).toBeGreaterThan(0);
    for (const r of restes) expect(r.cells).not.toMatch(/"quantity","value":\d/);
    pareil();
  });

  it('un projet effacé pour de bon emporte ses temps partout', async () => {
    const { a, b, projet } = await monter('Ana', 'Bao');
    await a.app.call('projects.delete', { id: projet, rev: a.s.projects.get(projet).rev });
    await a.app.call('trash.purgeProject', { projectId: projet, confirmName: 'Site public' });
    echanger([a, b]);
    for (const p of [a, b]) for (const t of ['timesheets_entries', 'resources_assignments']) expect(p.s.db.all(`SELECT * FROM ${t}`), p.nom).toEqual([]);
  });

  it('retirer une personne de sa liste garde ses heures, sans nom, et ne la retire pas ailleurs', async () => {
    const { a, b, projet, pareil } = await monter('Ana', 'Bao');
    await a.app.call('people.remove', { id: await idDe(a, 'Marie') });
    echanger([a, b]);
    pareil();
    expect((await a.app.call('timesheets.summary', { projectId: projet })).removedPeople).toMatchObject([{ entries: 1 }]);
    // La liste de Bao est la sienne.
    expect(await noms(b)).toContain('Marie');
    expect(temps(b)).toHaveLength(1);
  });
});

describe('visas et affectations', () => {
  it('deux visas posés en même temps sur des périodes qui se chevauchent : le premier vaut, l’autre revient s’il est retiré', async () => {
    const { a, b, projet, pareil } = await monter('Ana', 'Bao');
    const marie = await idDe(a, 'Marie');
    await a.app.call('timesheets.setReviewSettings', { projectId: projet, mode: 'visa', period: 'week' });
    echanger([a, b]);
    await a.app.call('timesheets.approve', { projectId: projet, personId: marie, start: LUN, end: '2026-11-22' });
    await b.app.call('timesheets.setReviewSettings', { projectId: projet, mode: 'visa', period: 'month' });
    await b.app.call('timesheets.approve', { projectId: projet, personId: marie, start: '2026-11-01', end: '2026-11-30' });
    echanger([a, b]);
    pareil();
    expect(visas(a)).toMatchObject([{ period_start: LUN }]);
    await a.app.call('timesheets.unapprove', { projectId: projet, personId: marie, start: LUN, end: '2026-11-22' });
    echanger([a, b]);
    pareil();
  });

  it('un visa posé pendant que la personne corrigeait ses temps ne vaut plus, et se repose', async () => {
    const { a, b, projet, item, pareil } = await monter('Ana', 'Bao');
    const marie = await idDe(a, 'Marie');
    const semaine = { projectId: projet, personId: marie, start: LUN, end: '2026-11-22' };
    await a.app.call('timesheets.setReviewSettings', { projectId: projet, mode: 'visa', period: 'week' });
    echanger([a, b]);
    await a.app.call('timesheets.approve', semaine);
    await saisir(b, projet, marie, item, LUN, 3);
    echanger([a, b]);
    pareil();
    for (const p of [a, b]) {
      expect((await p.app.call('timesheets.reviewSettings', { projectId: projet })).periods, p.nom).toMatchObject([{ state: 'approved', changed: true, quantity: 3 }]);
      expect((await p.app.call('timesheets.week', { projectId: projet, weekOf: LUN, personId: marie })).review!.locks, p.nom).toEqual([]);
      expect((await p.app.call('timesheets.summary', { projectId: projet })).notReviewed, p.nom).toBe(3);
    }
    const [ligne] = (await a.app.call('timesheets.approve', semaine)).periods!;
    expect(ligne).not.toHaveProperty('changed');
    echanger([a, b]);
    pareil();
    await expect(saisir(b, projet, marie, item, LUN, 2)).rejects.toThrow('Période visée');
    // Le visa ne dit rien des quantités : une fiche effacée pour de bon n'y laisse que son identifiant.
    expect(a.s.db.get<{ covered: string }>('SELECT covered FROM timesheets_visas')!.covered).toMatch(/^\{"[0-9a-f-]{36}":"[0-9a-f]{16}"\}$/);
    await supprimer(a, item);
    await effacer(a, projet, item);
    echanger([a, b]);
    pareil();
    for (const p of [a, b]) expect((await p.app.call('timesheets.reviewSettings', { projectId: projet })).periods, p.nom).not.toMatchObject([{ changed: true }]);
  });

  it('deux répartitions faites en même temps se réunissent personne par personne', async () => {
    const { a, b, projet, item, pareil } = await monter('Ana', 'Bao');
    const marie = await idDe(a, 'Marie');
    await a.app.call('resources.assign', { projectId: projet, itemId: item, parts: [{ personId: marie, percent: 60 }, { personId: await fiche(a, 'Paul'), percent: 20 }] });
    await b.app.call('resources.assign', { projectId: projet, itemId: item, parts: [{ personId: marie, percent: 50 }] });
    echanger([a, b]);
    pareil();
    expect(a.s.db.all('SELECT percent FROM resources_assignments ORDER BY percent')).toEqual([{ percent: 20 }, { percent: 50 }]);
  });
});

it('l’état des temps n’est pas vide', async () => {
  const { b, time, item } = await monter('Ana', 'Bao');
  expect(Object.keys(etat(b, time))).toEqual(['people_cited', 'resources_assignments', 'timesheets_entries']);
  expect(lire(b, item).title).toBe('Migration');
});
