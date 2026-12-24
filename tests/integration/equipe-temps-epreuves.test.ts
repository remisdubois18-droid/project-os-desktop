/** D-539, équipe assemblée : temps et fiches quand les gestes se croisent, ou quand un membre écrit lui-même sa base. */
import { describe, expect, it } from 'vitest';
import { TimesheetsService } from '../../src/backend/modules/timesheets/service';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { admet, ana, equipeAssemblee, membre, ordinateur, profil, soi, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

const LUN = '2026-11-16';
const MAR = '2026-11-17';
const DIM = '2026-11-22';
const personnes = async (o: Ordinateur) => (await o.call('people.list', undefined)).people;
const idDe = async (o: Ordinateur, name: string) => (await personnes(o)).find((p) => p.name === name)!.id;
const ajoute = async (o: Ordinateur, name: string) => (await o.call('people.add', { name })).people.find((p) => p.name === name)!.id;
const heures = (o: Ordinateur) => o.s.db.all<{ quantity: number }>('SELECT quantity FROM timesheets_entries ORDER BY day, person_id').map((r) => r.quantity);
const saisir = (o: Ordinateur, projectId: string, personId: string, itemId: string, day: string, quantity: number) => o.call('timesheets.setFor', { projectId, personId, entries: [{ itemId, day, quantity }] });
const ecrire = (o: Ordinateur, sql: string, ...a: (string | number)[]) => {
  o.marque();
  o.s.tx(() => void o.s.db.run(sql, ...a));
};
const semaine = async (o: Ordinateur, projectId: string, name: string) => ({ projectId, personId: await idDe(o, name), start: LUN, end: DIM });
const retire = async (o: Ordinateur, projectId: string) => ana.call('team.setAccess', { projectId, memberId: (await membre(o)).id, access: { kind: 'none' } });

/** Ana et Bo, en Modification dans un projet d'Ana. */
async function deux() {
  const bo = await ordinateur('Bo');
  await admet(ana, bo);
  await ana.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'exemple.simple_pilotage' })).id;
  const item = (await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Migration', fields: { charge: 10 } })).id;
  await ana.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: (await profil('Modification')).id } }] });
  await tour(ana, bo);
  return { bo, projet, item };
}

describe('heures notées avant d’apprendre un retrait', () => {
  it('comptent aussi quand elles corrigent une période refusée', async () => {
    const { bo, projet, item } = await deux();
    await ana.call('timesheets.setReviewSettings', { projectId: projet, mode: 'visa', period: 'week' });
    await tour(ana, bo);
    await saisir(bo, projet, await idDe(bo, 'Bo'), item, LUN, 2);
    await tour(bo, ana);
    await ana.call('timesheets.refuse', { ...(await semaine(ana, projet, 'Bo')), reason: 'Il manque des heures' });
    await tour(ana, bo);
    await saisir(bo, projet, await idDe(bo, 'Bo'), item, LUN, 5);
    await retire(bo, projet);
    await tour(ana, bo, ana);
    expect(heures(ana)).toEqual([5]);
    expect(ana.s.db.all('SELECT * FROM timesheets_visas')).toEqual([]);
  });

  // Ordinateur volé retiré d'abord : la clé neuve reçue avec ce retrait les ferme. Après : seule reste une clé qu'il tient, et rien ne part.
  it.each([[true, [5]], [false, []]])('ne partent pas sous une clé que tient un ordinateur volé (retiré d’abord : %s)', async (dAbord, attendu) => {
    const { bo, projet, item } = await deux();
    const vole = await ordinateur('Volé');
    await admet(ana, vole, false, (await membre(bo)).id);
    await tour(ana, bo, vole, ana, bo, vole);
    await saisir(bo, projet, await idDe(bo, 'Bo'), item, LUN, 5);
    if (!dAbord) await retire(bo, projet);
    await ana.call('team.removeDevice', { deviceId: soi(vole).device_id });
    if (dAbord) await retire(bo, projet);
    await tour(ana, bo, ana);
    expect(heures(bo)).toEqual([5]);
    expect(heures(ana)).toEqual(attendu);
  });
});

describe('fusions et membres', () => {
  it('une personne fondue dans la fiche d’un membre ne lui donne pas sa capacité, et ne bloque rien', async () => {
    const { bo, projet, item } = await deux();
    await bo.call('resources.setCapacity', { personId: await ajoute(bo, 'Paul'), unit: 'j', period: 'week', capacity: 2 });
    await bo.call('people.merge', { keep: 'Ana', absorb: 'Paul', confirmed: true });
    await bo.call('resources.assign', { projectId: projet, itemId: item, parts: [{ personId: await idDe(bo, 'Bo'), percent: 50 }] });
    await bo.call('resources.setRate', { personId: await idDe(bo, 'Bo'), amount: 1, currency: 'EUR', unit: 'j' });
    await tour(bo, ana);
    expect(await ana.call('resources.capacities', undefined)).toEqual([]);
  });

  it('une fiche fondue ici puis devenue celle d’un membre reprend ses heures et son nom', async () => {
    const { bo, projet, item } = await deux();
    await ana.call('team.setAdmin', { memberId: (await membre(bo)).id, admin: true });
    await saisir(ana, projet, await ajoute(ana, 'Marie'), item, LUN, 1);
    await saisir(ana, projet, await ajoute(ana, 'Durand'), item, LUN, 4);
    await tour(ana, bo);
    await ana.call('people.merge', { keep: 'Marie', absorb: 'Durand', confirmed: true });
    const durand = await ordinateur('Durand');
    await admet(bo, durand);
    await tour(bo, ana);
    expect((await personnes(ana)).map((p) => [p.name, p.aliases.length])).toEqual([['Ana', 0], ['Bo', 0], ['Durand', 0], ['Marie', 0]]);
    for (const [nom, n] of [['Marie', 1], ['Durand', 4]] as const) {
      const vue = await ana.call('timesheets.week', { projectId: projet, weekOf: LUN, personId: await idDe(ana, nom) });
      expect(vue.rows.flatMap((r) => r.cells).map((c) => c.quantity), nom).toEqual([n]);
    }
  });

  it('dans un projet partagé, le coût des heures fondues suit le taux de la personne gardée', async () => {
    const { projet, item } = await deux();
    const marie = await ajoute(ana, 'Marie');
    const { unit, currency } = await ana.call('resources.project', { projectId: projet });
    await saisir(ana, projet, await ajoute(ana, 'Durand'), item, LUN, 2);
    await saisir(ana, projet, marie, item, MAR, 1);
    await ana.call('resources.setRate', { personId: marie, amount: 100, currency, unit });
    await ana.call('people.merge', { keep: 'Marie', absorb: 'Durand', confirmed: true });
    const cout = new TimesheetsService(ana.s).valuedForEarnedValue(projet, { until: '2026-12-31' })!;
    expect(cout.unratedQuantity).toBe(0);
    expect(cout.byItem.get(item)!.map((d) => d.amount)).toEqual([200, 100]);
  });

  it('noter une heure ne change pas le nom que le projet donne à une personne', async () => {
    const { bo, projet, item } = await deux();
    const paul = await ajoute(ana, 'Paul');
    await saisir(ana, projet, paul, item, LUN, 1);
    await tour(ana, bo);
    await ana.call('people.rename', { id: paul, name: 'Paul Ancien' });
    await tour(ana, bo);
    await saisir(bo, projet, paul, item, MAR, 1);
    await tour(bo, ana);
    expect(ana.s.db.all('SELECT name FROM people_cited')).toEqual([{ name: 'Paul Ancien' }]);
  });
});

describe('base écrite à la main par un membre', () => {
  it('un visa ou une capacité illisibles n’empêchent personne de lire ni de saisir', async () => {
    const { bo, projet, item } = await deux();
    await ana.call('timesheets.setReviewSettings', { projectId: projet, mode: 'visa', period: 'week' });
    const elle = await idDe(ana, 'Ana');
    await saisir(ana, projet, elle, item, LUN, 1);
    await saisir(ana, projet, await ajoute(ana, 'Paul'), item, LUN, 1);
    await tour(ana, bo);
    // SQLite accepte ce texte, `JSON.parse` non.
    ecrire(bo, "INSERT INTO timesheets_visas (project_id, person_id, period_start, period_end, state, reason, created_at, created_by, covered) VALUES (?, ?, ?, ?, 'approved', NULL, '2026-12-01T00:00:00.000Z', 'Bo', ?)", projet, elle, LUN, DIM, '{}\u0000x');
    ecrire(bo, 'UPDATE people_cited SET capacities = ?', '[]\u0000x');
    await saisir(bo, projet, await idDe(bo, 'Bo'), item, MAR, 3);
    await tour(bo, ana);
    expect(heures(ana)).toEqual([1, 1, 3]);
    expect((await ana.call('timesheets.reviewSettings', { projectId: projet })).periods!.find((p) => p.personId === elle)).toMatchObject({ changed: true });
    await saisir(ana, projet, elle, item, LUN, 2);
    expect((await ana.call('timesheets.summary', { projectId: projet })).totals.actual).toBe(6);
  });

  it('un nom vide, trop long ou à signes cachés n’entre pas dans la liste des autres', async () => {
    const { bo, projet } = await deux();
    for (const [i, nom] of ['', 'x'.repeat(5000), 'Paul\u0000'].entries()) ecrire(bo, 'INSERT INTO people_cited (project_id, person_id, name) VALUES (?, ?, ?)', projet, `faux-${i}`, nom);
    await tour(bo, ana);
    expect(ana.s.db.all('SELECT person_id FROM people_cited')).toHaveLength(3);
    expect((await personnes(ana)).map((p) => p.name)).toEqual(['Ana', 'Bo']);
  });
});
