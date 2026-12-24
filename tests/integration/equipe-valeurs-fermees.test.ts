/** D-544, équipe assemblée : la note d'un temps et le taux d'une personne ne se lisent que par ceux à qui ils sont dus. */
import { cpSync, rmSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { hasard } from '../helpers/hasard';
import { admet, ana, equipeAssemblee, membre, ordinateur, Ordinateur, profil, soi, tour } from '../helpers/equipe-assemblee';

equipeAssemblee();

const LUN = '2026-11-16';
const MAR = '2026-11-17';
const NOTE = 'Panne chez Zéphyrin';
const TAUX = 453.77;

const personnes = async (o: Ordinateur) => (await o.call('people.list', undefined)).people;
const idDe = async (o: Ordinateur, name: string) => (await personnes(o)).find((p) => p.name === name)!.id;
const ajoute = async (o: Ordinateur, name: string) => (await o.call('people.add', { name })).people.find((p) => p.name === name)!.id;
const saisir = (o: Ordinateur, projectId: string, personId: string, itemId: string, day: string, quantity: number, note?: string | null) =>
  o.call('timesheets.setFor', { projectId, personId, entries: [{ itemId, day, quantity, ...(note === undefined ? {} : { note }) }] });
const notes = (o: Ordinateur) => o.s.db.all<{ note: string | null }>('SELECT note FROM timesheets_entries ORDER BY day, person_id').map((r) => r.note);
const taux = async (o: Ordinateur, projectId: string) => (await o.call('resources.project', { projectId })).rates.flatMap((r) => r.entries.map((e) => e.amount));
const fixe = async (o: Ordinateur, projectId: string, personId: string, amount: number | null) => {
  const { unit, currency } = await o.call('resources.project', { projectId });
  return o.call('resources.setRate', { projectId, personId, amount, unit, currency });
};
const acces = async (projectId: string, qui: Ordinateur, nom: string) =>
  ana.call('team.setAccess', { projectId, memberId: (await membre(qui)).id, access: await droit(nom) });
const droit = async (nom: string) =>
  nom === 'Responsable' ? ({ kind: 'owner' } as const) : nom === 'Aucun' ? ({ kind: 'none' } as const) : ({ kind: 'profile', profileId: (await profil(nom)).id } as const);

/** Ce que la base de cet ordinateur garde, toutes tables et tous textes réunis. */
function garde(o: Ordinateur): string {
  const { db } = o.s;
  return db
    .all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")
    .map((t) => JSON.stringify(db.all(`SELECT * FROM "${t.name}"`)))
    .join('\n');
}

/**
 * Un projet d'Ana. Bo change les tâches et note ses heures, Cléo ne fait que lire, Dan gère les temps.
 * `avant` : ce qu'Ana y a déjà mis quand elle le partage.
 */
async function quatre(avant?: (projet: string, item: string) => Promise<unknown>) {
  const bo = await ordinateur('Bo');
  const cleo = await ordinateur('Cléo');
  const dan = await ordinateur('Dan');
  for (const o of [bo, cleo, dan]) await admet(ana, o);
  await ana.call('team.saveProfile', { profileId: null, name: 'Tâches', cells: { taches: 'edit' } });
  await ana.call('team.saveProfile', { profileId: null, name: 'Temps', cells: { temps: 'edit' } });
  await ana.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'exemple.simple_pilotage' })).id;
  const item = (await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Migration', fields: { charge: 10 } })).id;
  await avant?.(projet, item);
  await ana.call('team.shareProject', {
    projectId: projet,
    access: [
      { memberId: (await membre(bo)).id, access: await droit('Tâches') },
      { memberId: (await membre(cleo)).id, access: await droit('Lecture') },
      { memberId: (await membre(dan)).id, access: await droit('Temps') },
    ],
  });
  await tour(ana, bo, cleo, dan);
  return { bo, cleo, dan, projet, item };
}

describe('la note d’un temps', () => {
  it('se lit par la personne et par qui gère les temps ; un autre membre n’en a rien', async () => {
    const { bo, cleo, dan, projet, item } = await quatre();
    await saisir(bo, projet, await idDe(bo, 'Bo'), item, LUN, 2, NOTE);
    await tour(bo, ana, cleo, dan);
    expect([bo, ana, dan].map(notes)).toEqual([[NOTE], [NOTE], [NOTE]]);
    expect(notes(cleo)).toEqual([null]);
    expect(garde(cleo)).not.toContain('Zéphyrin');
    const semaine = await cleo.call('timesheets.week', { projectId: projet, weekOf: LUN, personId: await idDe(cleo, 'Bo') });
    expect(semaine.rows.flatMap((r) => r.cells).map((c) => c.quantity)).toEqual([2]);
  });

  it('écrite par qui gère les temps sur les heures d’un autre, elle lui parvient, à lui seul', async () => {
    const { bo, cleo, dan, projet, item } = await quatre();
    await saisir(bo, projet, await idDe(bo, 'Bo'), item, LUN, 2);
    await tour(bo, dan);
    await saisir(dan, projet, await idDe(dan, 'Bo'), item, LUN, 2, NOTE);
    await tour(dan, bo, cleo, ana);
    expect([bo, ana].map(notes)).toEqual([[NOTE], [NOTE]]);
    expect(garde(cleo)).not.toContain('Zéphyrin');
  });

  it('se change et s’efface ; les heures seules la gardent', async () => {
    const { bo, dan, projet, item } = await quatre();
    const lui = await idDe(bo, 'Bo');
    await saisir(bo, projet, lui, item, LUN, 2, NOTE);
    await tour(bo, ana, dan);
    await saisir(ana, projet, lui, item, LUN, 3);
    await tour(ana, bo, dan);
    expect([ana, bo, dan].map(notes)).toEqual([[NOTE], [NOTE], [NOTE]]);
    await saisir(dan, projet, lui, item, LUN, 3, 'Autre motif');
    await tour(dan, bo, ana);
    expect([ana, bo].map(notes)).toEqual([['Autre motif'], ['Autre motif']]);
    await saisir(bo, projet, lui, item, LUN, 3, null);
    await tour(bo, dan, ana);
    expect([ana, bo, dan].map(notes)).toEqual([[null], [null], [null]]);
  });

  it('un droit perdu la retire de l’ordinateur, un droit rendu la ramène', async () => {
    const { bo, dan, projet, item } = await quatre();
    await saisir(bo, projet, await idDe(bo, 'Bo'), item, LUN, 2, NOTE);
    await tour(bo, ana, dan);
    await acces(projet, dan, 'Lecture');
    await tour(ana, dan);
    expect(notes(dan)).toEqual([null]);
    expect(garde(dan)).not.toContain('Zéphyrin');
    // Une note d'après son départ : la clé qu'il a gardée ne l'ouvre pas.
    await tour(bo);
    await saisir(bo, projet, await idDe(bo, 'Bo'), item, MAR, 1, 'Suite et fin');
    await tour(bo, dan, ana);
    const avec = (o: Ordinateur) => new Set(o.s.db.all<{ sealed: string }>('SELECT sealed FROM sealed_notes').map((r) => r.sealed.slice(0, 36)));
    expect(avec(dan).size).toBe(2);
    expect(dan.s.db.all('SELECT DISTINCT key_id FROM sealed_keys WHERE device_id = ?', soi(dan).device_id)).toHaveLength(1);
    expect(notes(ana)).toEqual([NOTE, 'Suite et fin']);
    await acces(projet, dan, 'Temps');
    await tour(ana, dan);
    expect(notes(dan)).toEqual([NOTE, 'Suite et fin']);
  });

  it('un nouvel ordinateur de la personne la retrouve', async () => {
    const { bo, projet, item } = await quatre();
    await saisir(bo, projet, await idDe(bo, 'Bo'), item, LUN, 2, NOTE);
    await tour(bo, ana);
    const second = await new Ordinateur(ana.env, 'Bo-bis').demarre();
    await admet(ana, second, false, (await membre(bo)).id);
    await tour(ana, bo, second);
    expect(notes(second)).toEqual([NOTE]);
  });

  it('deux notes en même temps : la même partout, et rien à trancher', async () => {
    const { bo, dan, projet, item } = await quatre();
    const lui = await idDe(bo, 'Bo');
    await saisir(bo, projet, lui, item, LUN, 2, 'Une');
    await tour(bo, ana, dan);
    await saisir(bo, projet, lui, item, LUN, 2, 'Deux');
    await saisir(dan, projet, lui, item, LUN, 2, 'Trois');
    await tour(bo, dan, ana, bo, dan);
    expect(new Set([bo, dan, ana].map((o) => notes(o)[0])).size).toBe(1);
    for (const o of [bo, dan, ana]) expect((await o.call('team.review', {})).entries).toEqual([]);
  });

  it('celles d’avant le partage partent fermées ; l’arrêt du partage les laisse à qui les a', async () => {
    const { bo, cleo, projet } = await quatre(async (p, i) => saisir(ana, p, await idDe(ana, 'Ana'), i, LUN, 1, NOTE));
    expect([bo, cleo].map(notes)).toEqual([[null], [null]]);
    for (const o of [bo, cleo]) expect(garde(o)).not.toContain('Zéphyrin');
    await ana.call('team.unshareProject', { projectId: projet });
    await tour(ana, bo, cleo);
    expect(notes(ana)).toEqual([NOTE]);
  });

  it('une fausse clé remise avant la bonne ne prive personne', async () => {
    const { bo, dan, projet, item } = await quatre();
    const lui = await idDe(bo, 'Bo');
    await saisir(bo, projet, lui, item, LUN, 2, NOTE);
    await tour(bo, ana);
    const { key_id: cle } = ana.s.db.get<{ key_id: string }>('SELECT key_id FROM sealed_keys WHERE person_id = ? LIMIT 1', lui)!;
    // Dan triche : sous son nom, une clé fausse pour Ana et pour lui.
    await tour(dan);
    dan.marque();
    for (const pour of [soi(ana).device_id, soi(dan).device_id]) {
      dan.s.tx(() =>
        void dan.s.db.run('INSERT OR REPLACE INTO sealed_keys (project_id, person_id, key_id, device_id, giver_id, wrap) VALUES (?, ?, ?, ?, ?, ?)', projet, lui, cle, pour, soi(dan).device_id, Buffer.alloc(92, 7).toString('base64')),
      );
    }
    await tour(dan, ana);
    await ana.app.call('workspace.close');
    await ana.demarre(false);
    await tour(ana, bo);
    await saisir(bo, projet, lui, item, MAR, 1, 'La suite');
    await tour(bo, ana, dan);
    expect(notes(ana)).toEqual([NOTE, 'La suite']);
  });
});

describe('le taux d’une personne', () => {
  it('celui du projet se voit par ses responsables ; les autres membres n’en ont rien', async () => {
    const { bo, cleo, dan, projet, item } = await quatre();
    const marie = await ajoute(ana, 'Marie');
    await saisir(ana, projet, marie, item, LUN, 2);
    await ajoute(ana, 'Paul');
    await fixe(ana, projet, marie, TAUX);
    await tour(ana, bo, cleo, dan);
    expect(await taux(ana, projet)).toEqual([TAUX]);
    for (const o of [bo, cleo, dan]) {
      const vue = await o.call('resources.project', { projectId: projet });
      expect(vue).toMatchObject({ ratesHidden: true, rates: [] });
      expect(garde(o)).not.toContain(String(TAUX));
      expect((await o.call('finance.budget', { projectId: projet })).outlook!.resources).toMatchObject({ status: 'restricted', total: null, complete: null });
      expect(await o.call('finance.earnedValue', { projectId: projet })).toMatchObject({ status: 'restricted', budgetAtCompletion: null });
      await expect(fixe(o, projet, await idDe(o, 'Marie'), 1)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      expect((await o.call('resources.person', { personId: await idDe(o, 'Marie'), projectId: projet })).rateScope).toBe('hidden');
    }
    await acces(projet, dan, 'Responsable');
    await tour(ana, dan, ana, dan);
    expect(await taux(dan, projet)).toEqual([TAUX]);
    // Rien n'en va dans sa propre liste.
    expect(dan.s.db.all('SELECT * FROM resources_rates')).toEqual([]);
    await fixe(dan, projet, await idDe(dan, 'Marie'), 500);
    await tour(dan, ana, bo);
    expect(await taux(ana, projet)).toEqual([500]);
  });

  it('au partage, ceux de la liste d’Ana pour les personnes du projet seulement', async () => {
    const { bo, projet } = await quatre(async (p, i) => {
      const marie = await ajoute(ana, 'Marie');
      const paul = await ajoute(ana, 'Paul');
      for (const [id, n] of [[marie, TAUX], [paul, 612.34]] as const) await ana.call('resources.setRate', { personId: id, amount: n, currency: '€', unit: 'j' });
      await saisir(ana, p, marie, i, LUN, 1);
    });
    expect(await taux(ana, projet)).toEqual([TAUX]);
    await acces(projet, bo, 'Responsable');
    await tour(ana, bo, ana, bo);
    expect(await taux(bo, projet)).toEqual([TAUX]);
    expect(garde(bo)).not.toContain('612.34');
    // Retiré par l'un, il ne revient pas de la liste de l'autre.
    await fixe(bo, projet, await idDe(bo, 'Marie'), null);
    await tour(bo, ana, bo, ana);
    expect(await taux(ana, projet)).toEqual([]);
    expect(ana.s.db.all('SELECT amount FROM resources_rates ORDER BY amount')).toEqual([{ amount: TAUX }, { amount: 612.34 }]);
  });

  it('un responsable qui ne l’est plus les perd ; un nouveau taux lui reste fermé ; redevenu responsable, il les retrouve', async () => {
    const { dan, projet, item } = await quatre();
    const marie = await ajoute(ana, 'Marie');
    await saisir(ana, projet, marie, item, LUN, 2);
    await fixe(ana, projet, marie, TAUX);
    await acces(projet, dan, 'Responsable');
    await tour(ana, dan, ana, dan);
    expect(await taux(dan, projet)).toEqual([TAUX]);
    await acces(projet, dan, 'Temps');
    await tour(ana, dan);
    expect(garde(dan)).not.toContain(String(TAUX));
    await fixe(ana, projet, marie, 777.01);
    await tour(ana, dan);
    expect(garde(dan)).not.toContain('777.01');
    await acces(projet, dan, 'Responsable');
    await tour(ana, dan, ana, dan);
    expect(await taux(dan, projet)).toEqual([777.01]);
  });

  it('partage arrêté : ils rejoignent la liste de chaque responsable, là où elle n’en dit rien', async () => {
    const { bo, dan, projet, item } = await quatre();
    const marie = await ajoute(ana, 'Marie');
    await saisir(ana, projet, marie, item, LUN, 2);
    await fixe(ana, projet, marie, TAUX);
    await acces(projet, dan, 'Responsable');
    await tour(ana, dan, ana, dan, bo);
    await ana.call('team.unshareProject', { projectId: projet });
    expect(await taux(ana, projet)).toEqual([TAUX]);
    await tour(ana, dan, bo);
    for (const o of [ana, dan]) expect(o.s.db.all('SELECT amount FROM resources_rates')).toEqual([{ amount: TAUX }]);
    expect(garde(bo)).not.toContain(String(TAUX));
  });
});

describe('base et ordinateurs', () => {
  it('base restaurée : l’identité neuve garde ce qu’elle montrait, et relit ce qui a suivi', async () => {
    const { bo, dan, projet, item } = await quatre();
    const [elle, marie] = [await idDe(ana, 'Ana'), await ajoute(ana, 'Marie')];
    await saisir(ana, projet, elle, item, LUN, 1, NOTE);
    await saisir(ana, projet, marie, item, LUN, 1);
    await fixe(ana, projet, marie, TAUX);
    await tour(ana, bo, dan);
    const vieille = `${ana.espace}-vieille`;
    await ana.app.call('workspace.close');
    cpSync(ana.espace, vieille, { recursive: true });
    await ana.demarre(false);
    await saisir(ana, projet, elle, item, MAR, 2, 'Après la copie');
    await tour(ana, dan);
    await ana.app.call('workspace.close');
    rmSync(ana.espace, { recursive: true });
    cpSync(vieille, ana.espace, { recursive: true });
    await ana.demarre(false);
    const ancienne = soi(ana).device_id;
    await tour(ana, ana, bo, dan, ana, dan);
    expect(soi(ana).device_id).not.toBe(ancienne);
    expect(notes(ana).filter((n) => n !== null)).toEqual([NOTE, 'Après la copie']);
    expect(await taux(ana, projet)).toEqual([TAUX]);
    expect(notes(dan)).toEqual(notes(ana));
  });

  it('coffre fermé pendant la saisie : rien ne part en clair, la note part dès qu’il s’ouvre', async () => {
    const { bo, dan, projet, item } = await quatre();
    const lire = bo.coffre.get.bind(bo.coffre);
    const lui = await idDe(bo, 'Bo');
    bo.coffre.get = () => {
      throw new PosError('SECRET_LOCKED' as never, 'verrouillé');
    };
    await saisir(bo, projet, lui, item, LUN, 2, NOTE).catch(() => undefined);
    bo.coffre.get = lire;
    await saisir(bo, projet, lui, item, MAR, 2, 'Le lendemain');
    await tour(bo, bo, dan);
    expect(notes(dan)).toEqual(notes(bo));
    expect(notes(dan)).toContain('Le lendemain');
  });

  it('un accès retiré emporte les notes des autres et les taux ; les siennes restent', async () => {
    const { bo, dan, projet, item } = await quatre();
    await saisir(bo, projet, await idDe(bo, 'Bo'), item, LUN, 2, NOTE);
    await saisir(dan, projet, await idDe(dan, 'Dan'), item, LUN, 2, 'La mienne');
    await tour(bo, dan, ana, dan);
    expect(new Set(notes(dan))).toEqual(new Set([NOTE, 'La mienne']));
    await acces(projet, dan, 'Aucun');
    await tour(ana, dan, dan);
    expect(garde(dan)).not.toContain('Zéphyrin');
    expect(notes(dan)).toContain('La mienne');
  });
});

it('les heures effacées d’une personne retirée emportent ses notes et ses clés chez tous', async () => {
  const { bo, projet, item } = await quatre();
  const marie = await ajoute(ana, 'Marie');
  await saisir(ana, projet, marie, item, LUN, 2, NOTE);
  await fixe(ana, projet, marie, TAUX);
  await tour(ana, bo);
  const ferme = (o: Ordinateur) => ['sealed_notes', 'sealed_keys', 'sealed_rates'].map((t) => o.s.db.all(`SELECT * FROM ${t} WHERE person_id = ?`, marie).length > 0);
  expect(ferme(bo)).toEqual([true, true, true]);
  await ana.call('people.remove', { id: marie });
  await ana.call('timesheets.erasePerson', { projectId: projet, personId: marie });
  await tour(ana, bo);
  for (const o of [ana, bo]) expect(ferme(o)).toEqual([false, false, true]);
});

it.each(process.env.EQUIPE_GRAINE ? [Number(process.env.EQUIPE_GRAINE)] : [1, 2])('au hasard, graine %i : chacun finit par lire exactement ce qui lui est dû', async (graine) => {
  const h = hasard(graine);
  const { bo, cleo, dan, projet, item } = await quatre();
  const marie = await ajoute(ana, 'Marie');
  await saisir(ana, projet, marie, item, LUN, 1);
  await fixe(ana, projet, marie, 100);
  await tour(ana, bo, cleo, dan);
  const tous = [ana, bo, cleo, dan];
  const lui = await idDe(ana, 'Bo');
  const droits = new Map([[bo, 'Tâches'], [dan, 'Temps']]);
  for (let i = 0; i < Number(process.env.EQUIPE_GESTES ?? 40); i += 1) {
    const o = h.parmi(tous)!;
    const quoi = h.nombre(11);
    // Un droit perdu sans le savoir : la saisie est refusée ensuite, chez tous. Le dernier état commun fait foi.
    if (quoi < 5) await o.echange();
    else if (quoi < 8) await saisir(o, projet, h.parmi([lui, marie])!, item, h.parmi([LUN, MAR])!, 1 + h.nombre(4), h.parmi([null, `mot-${i}-secret`, undefined])).catch(() => undefined);
    else if (quoi === 8) await fixe(o, projet, marie, h.parmi([null, 200 + i])!).catch(() => undefined);
    else if (quoi === 10) {
      // Partage arrêté, puis repris ; Ana saisit entre les deux. Ce que les autres n'avaient pas envoyé part avant : leur copie changée ne se suivrait plus.
      await tour(...tous, ana);
      await ana.call('team.unshareProject', { projectId: projet });
      const sue = h.nombre(2) === 0;
      if (sue) await tour(...tous);
      for (const j of [LUN, MAR]) if (h.nombre(2) === 0) await saisir(ana, projet, h.parmi([lui, marie])!, item, j, 1 + h.nombre(4), h.parmi([null, `pause-${i}-secret`, undefined]));
      if (h.nombre(2) === 0) await fixe(ana, projet, marie, h.parmi([null, 600 + i])!);
      const access = await Promise.all([...droits, [cleo, 'Lecture'] as const].map(async ([o2, nom]) => ({ memberId: (await membre(o2)).id, access: await droit(nom) })));
      await ana.call('team.shareProject', { projectId: projet, access });
      // Une copie détachée, changée, resterait à son ordinateur (P7) : chacun la suit de nouveau d'abord.
      if (sue) await tour(...tous);
    } else {
      const qui = h.parmi([bo, dan])!;
      const nom = h.parmi(['Tâches', 'Temps', 'Lecture', 'Responsable'])!;
      await acces(projet, qui, nom).then(() => droits.set(qui, nom), () => undefined);
    }
  }
  for (let i = 0; i < 4; i += 1) await tour(...tous);
  const vrai = ana.s.db.all<{ person_id: string; note: string | null }>('SELECT person_id, day, quantity, note FROM timesheets_entries ORDER BY day, person_id');
  for (const [o, nom] of droits) {
    const lit = (p: string): boolean => nom === 'Temps' || nom === 'Responsable' || (o === bo && p === lui);
    expect(o.s.db.all('SELECT person_id, day, quantity, note FROM timesheets_entries ORDER BY day, person_id'), `${o.nom}, ${nom}`).toEqual(vrai.map((r) => (lit(r.person_id) ? r : { ...r, note: null })));
    expect(o.s.db.all('SELECT person_id, amount FROM resources_project_rates'), `${o.nom}, ${nom}`).toEqual(nom === 'Responsable' ? ana.s.db.all('SELECT person_id, amount FROM resources_project_rates') : []);
  }
  // Ce qui a été fermé s'ouvre chez Ana, et rien n'attend plus nulle part.
  for (const o of tous) expect(o.s.db.all('SELECT * FROM team_shown_notes WHERE due = 1'), o.nom).toEqual([]);
  expect(garde(cleo)).not.toContain('-secret');
}, 60_000 + 1_000 * Number(process.env.EQUIPE_GESTES ?? 40));
