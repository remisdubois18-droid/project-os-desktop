/**
 * BAO-4 étape 1 (UC-18) — droits des temps passés en espace d'équipe. Réponse du propriétaire à la question 1 (2026-11-19, D-260) :
 * seul un compte qui peut modifier les éléments du projet saisit ses temps et réestime ; un Observateur (lecture seule) ne fait que lire.
 * Chacun lit les siens et, s'il écrit dans le projet, saisit les siens ; le Responsable de projet saisit pour une personne de la liste
 * et lit le détail ; les autres comptes ne reçoivent que le total cumulé par élément ; chaque lecture et chaque écriture est décidée par
 * projet et par élément ; un élément ou un projet non lu reçoit le même refus qu'un inconnu ; aucune lecture facultative n'inscrit un
 * refus au Journal.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { ACCESS_PRESETS, buildRules, selectorCovers } from '../../src/core/access';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { UNKNOWN_ITEM, UNKNOWN_PROJECT } from '../../src/core/timesheets';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const RULES = buildRules(API_MODULE_PARAMS);
const WS = { kind: 'workspace' } as const;
const READ = { kind: 'nature', nature: 'read' } as const;
/** Écriture des éléments (groupe « items ») : elle porte aussi les deux droits nommés de la saisie et de la réestimation (D-260, D-261). */
const WRITE_ITEMS = { kind: 'group', group: 'items', nature: 'write' } as const;
/**
 * Le **droit nommé** de la saisie (D-261) : les deux capacités « Saisir ses propres temps passés » et « Réestimer le reste à faire d'un
 * élément dont on a la charge ». Un rôle les porte par leur nom (Valideur, rôle sur mesure) ou par l'écriture des éléments (Contributeur).
 */
const OWN_TIMES: readonly AccessPermission[] = ['timesheets.set', 'timesheets.setRemaining'].map((method) => ({ grant: { kind: 'capability', method }, scope: WS }));
const MON = '2026-11-16';
const TUE = '2026-11-17';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const refused = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string; details?: unknown };
  }
  throw new Error('Un refus était attendu.');
};

/** Le rôle prédéfini « Valideur » seul : la demande D14 est versée (D-261), le préréglage porte les deux droits nommés de la saisie. */
const VALIDEUR = (preset: (key: string) => readonly AccessPermission[]): readonly AccessPermission[] => preset('valideur');

async function team() {
  env = testEnv();
  const a: BackendApp = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'exemple.simple_pilotage' })).id;
  const a1 = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Migration', fields: { responsable: 'Claire', charge: 10 } });
  const a2 = await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Recette', fields: { responsable: 'Paul', charge: 4 } });
  const b1 = await a.call('items.create', { projectId: beta, typeKey: 'action', title: 'Ailleurs', fields: { charge: 2 } });
  const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  const account = async (name: string, permissions: readonly AccessPermission[], scope: { kind: 'workspace' } | { kind: 'project'; projectId: string } = WS) => {
    const acc = await a.call('access.createAccount', { name });
    const role = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions: [...permissions] });
    await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
    return acc.id;
  };
  const preset = (key: string) => ACCESS_PRESETS.find((p) => p.key === key)!.permissions;
  const ids = {
    marc: admin.id,
    paul: await account('Paul', preset('responsable-projet')),
    claire: await account('Claire', preset('contributeur')),
    olga: await account('Olga', preset('observateur')),
    // Véra : le rôle prédéfini « Valideur » (D-261 : il saisit ses propres temps).
    vera: await account('Véra', VALIDEUR(preset)),
    // Compte limité à un autre projet ; compte limité à un type d'élément ; compte limité à un seul élément ; compte sans personne liée.
    // Sophie : Contributrice du seul projet Beta. Théo et Léa écrivent les éléments d'Alpha, mais n'en lisent qu'une partie.
    sophie: await account('Sophie', preset('contributeur'), { kind: 'project', projectId: beta }),
    theo: await account('Théo', [{ grant: READ, scope: { kind: 'type', typeKey: 'action' } }, { grant: WRITE_ITEMS, scope: { kind: 'project', projectId: alpha } }]),
    lea: await account('Léa', [{ grant: READ, scope: { kind: 'object', objectId: a1.id } }, { grant: WRITE_ITEMS, scope: { kind: 'project', projectId: alpha } }]),
    nina: await account('Nina', preset('contributeur')),
  };
  // Liste des personnes : le nom d'un compte actif désigne ce compte (la personne lui est liée). Nina n'y est pas ; Hugo n'a pas de compte.
  let people = (await a.call('people.list')).people;
  for (const name of ['Marc', 'Paul', 'Claire', 'Olga', 'Véra', 'Sophie', 'Théo', 'Léa', 'Hugo']) people = (await a.call('people.add', { name })).people;
  const person = (name: string) => people.find((p) => p.name === name)!.id;
  const as = (accountId: string) => a.call('access.selectAccount', { accountId });
  const denials = () => a.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'access_denial'`)!.n;
  const entries = () => a.requireSession().db.all<{ item_id: string; person_id: string; day: string; quantity: number }>('SELECT item_id, person_id, day, quantity FROM timesheets_entries ORDER BY item_id, person_id, day');
  return { a, alpha, beta, a1, a2, b1, ids, person, as, denials, entries, account, preset };
}

const presetCovers = (key: string, method: string) => ACCESS_PRESETS.find((p) => p.key === key)!.permissions.some((p) => p.scope.kind === 'workspace' && !p.rule && selectorCovers(p.grant, RULES.get(method)!));

describe('BAO-4 : catalogue', () => {
  it('lectures toujours permises avec contrôle de l’appelant ; saisir ses temps et réestimer : droits nommés du groupe « items », portés par l’écriture des éléments ou par leur nom (D-260, D-261) ; « pour une autre personne » : groupe Budget et charge', () => {
    for (const m of ['timesheets.week', 'timesheets.summary']) {
      expect(RULES.get(m), m).toMatchObject({ status: 'always', nature: 'read', group: 'finance', callerChecked: true });
      expect(RULES.get(m)!.always!.length, m).toBeGreaterThan(40);
    }
    // Même groupe (« items ») et même nature que `items.update` ; portée : le projet (une saisie vise plusieurs éléments, le service
    // redécide chacun). Ni « toujours permise », ni règle par défaut.
    const update = RULES.get('items.update')!;
    for (const m of ['timesheets.set', 'timesheets.setRemaining']) {
      expect(RULES.get(m), m).toMatchObject({ status: 'precise', nature: 'write', group: update.group, target: { kind: 'project', param: 'projectId' } });
      expect(RULES.get(m)!.always, m).toBeUndefined();
    }
    expect(update).toMatchObject({ nature: 'write', group: 'items' });
    for (const m of ['timesheets.setFor', 'timesheets.erasePerson']) expect(RULES.get(m), m).toMatchObject({ status: 'precise', nature: 'write', group: 'finance', target: { kind: 'project', param: 'projectId' } });
    // Aucune méthode du module ne relève de la règle par défaut ; deux « toujours permises » seulement (nombre dit à l'orchestrateur, D3).
    // Relance D-264, R-c : `reviewSettings` toujours permise (lecture du réglage), quatre écritures du projet (D3 : une de plus, demande R-c2).
    expect([...RULES.values()].filter((r) => r.module === 'timesheets').map((r) => r.status).sort()).toEqual(['always', 'always', 'always', 'precise', 'precise', 'precise', 'precise', 'precise', 'precise', 'precise', 'precise']);
  });

  it('rôles prédéfinis (D-260, D-261) : Contributeur, Responsable de projet et Administrateur saisissent leurs temps ; l’Observateur lit seulement ; seuls le Responsable et l’Administrateur saisissent pour une autre personne', () => {
    for (const m of ['timesheets.set', 'timesheets.setRemaining']) {
      for (const key of ['administrateur', 'responsable-projet', 'contributeur']) expect(presetCovers(key, m), `${key} ${m}`).toBe(true);
      expect(presetCovers('observateur', m), `observateur ${m}`).toBe(false);
    }
    for (const m of ['timesheets.setFor', 'timesheets.erasePerson']) {
      for (const key of ['administrateur', 'responsable-projet']) expect(presetCovers(key, m), `${key} ${m}`).toBe(true);
      for (const key of ['contributeur', 'valideur', 'observateur']) expect(presetCovers(key, m), `${key} ${m}`).toBe(false);
    }
  });

  it('Demande D14 (D-261) : le rôle prédéfini « Valideur » porte le droit nommé — ses propres temps et son reste à faire, par leur nom, sans l’écriture des éléments', () => {
    for (const m of ['timesheets.set', 'timesheets.setRemaining']) expect(presetCovers('valideur', m), `valideur ${m}`).toBe(true);
    // Toujours aucune modification d'élément, et rien pour une autre personne.
    for (const m of ['items.update', 'items.create', 'timesheets.setFor', 'timesheets.erasePerson']) expect(presetCovers('valideur', m), `valideur ${m}`).toBe(false);
  });
});

describe('BAO-4 : droits en équipe', () => {
  it('chacun saisit et lit les siens ; le Contributeur ne saisit ni ne lit pour une autre personne et ne reçoit que le cumul par élément', async () => {
    const w = await team();
    await w.as(w.ids.paul);
    expect(await w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a1.id, day: MON, quantity: 3 }] })).toEqual({ written: 1, removed: 0 });
    await w.as(w.ids.claire);
    expect(await w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a1.id, day: MON, quantity: 1 }, { itemId: w.a1.id, day: TUE, quantity: 0.5 }] })).toEqual({ written: 2, removed: 0 });
    const who = new Map([[w.person('Claire'), 'Claire'], [w.person('Paul'), 'Paul']]);
    expect(w.entries().map((e) => `${who.get(e.person_id)} ${e.day} ${e.quantity}`).sort()).toEqual([`Claire ${MON} 1`, `Claire ${TUE} 0.5`, `Paul ${MON} 3`]);
    const before = w.denials();
    // Sa semaine : ses cases seulement ; elle ne peut afficher qu'elle-même.
    const week = await w.a.call('timesheets.week', { projectId: w.alpha, weekOf: MON });
    expect(week).toMatchObject({ team: true, canManage: false, self: { name: 'Claire' }, person: { name: 'Claire' }, people: [{ name: 'Claire' }] });
    expect(week.rows.find((r) => r.itemId === w.a1.id)!.cells).toEqual([{ day: MON, quantity: 1 }, { day: TUE, quantity: 0.5 }]);
    // La semaine d'une autre personne, existante ou non : le même refus, rien n'est dit d'elle.
    const other = await refused(w.a.call('timesheets.week', { projectId: w.alpha, weekOf: MON, personId: w.person('Paul') }));
    const nobody = await refused(w.a.call('timesheets.week', { projectId: w.alpha, weekOf: MON, personId: 'personne-inconnue' }));
    expect(other).toMatchObject({ code: 'FORBIDDEN' });
    expect(nobody).toMatchObject({ code: other.code, message: other.message });
    // Le tableau : réalisé cumulé par élément (4,5 = 3 de Paul + 1,5 d'elle), sa part, jamais le détail par personne.
    const s = await w.a.call('timesheets.summary', { projectId: w.alpha });
    expect(s.canManage).toBe(false);
    expect(s.removedPeople).toBeUndefined();
    const row = s.rows.find((r) => r.itemId === w.a1.id)!;
    expect(row).toMatchObject({ actual: 4.5, mine: 1.5, remaining: 5.5 });
    expect(row.byPerson).toBeUndefined();
    const text = JSON.stringify([s, week]);
    expect(text).not.toContain('Paul');
    expect(text).not.toContain(w.person('Paul'));
    expect(text).not.toContain(MON.slice(5) + '","quantity":3');
    // Aucune de ces lectures n'a inscrit de refus au Journal.
    expect(w.denials()).toBe(before);
    // Saisir pour une autre personne : vrai refus du contrôle d'accès (inscrit), rien d'écrit.
    expect(await refused(w.a.call('timesheets.setFor', { projectId: w.alpha, personId: w.person('Paul'), entries: [{ itemId: w.a1.id, day: TUE, quantity: 9 }] }))).toMatchObject({ code: 'FORBIDDEN' });
    expect(await refused(w.a.call('timesheets.erasePerson', { projectId: w.alpha, personId: w.person('Paul') }))).toMatchObject({ code: 'FORBIDDEN' });
    expect(w.entries()).toHaveLength(3);
    expect(w.denials()).toBe(before + 2);
  }, 120_000);

  it('Responsable de projet et Administrateur : saisissent pour une personne de la liste (même sans compte), lisent le détail de toutes', async () => {
    const w = await team();
    await w.as(w.ids.claire);
    await w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a1.id, day: MON, quantity: 1 }] });
    for (const id of [w.ids.paul, w.ids.marc]) {
      await w.as(id);
      await w.a.call('timesheets.setFor', { projectId: w.alpha, personId: w.person('Hugo'), entries: [{ itemId: w.a1.id, day: TUE, quantity: 2 }] });
      const week = await w.a.call('timesheets.week', { projectId: w.alpha, weekOf: MON, personId: w.person('Claire') });
      expect(week).toMatchObject({ canManage: true, person: { name: 'Claire' } });
      expect(week.people.map((p) => p.name)).toEqual(['Claire', 'Hugo', 'Léa', 'Marc', 'Olga', 'Paul', 'Sophie', 'Théo', 'Véra']);
      expect(week.rows.find((r) => r.itemId === w.a1.id)!.cells).toEqual([{ day: MON, quantity: 1 }]);
      const row = (await w.a.call('timesheets.summary', { projectId: w.alpha })).rows.find((r) => r.itemId === w.a1.id)!;
      expect(row.byPerson).toEqual([
        // Étape 2 : le prévu de la personne en charge (aucune affectation : tout le prévu de l'élément).
        { personId: w.person('Claire'), name: 'Claire', actual: 1, planned: 10 },
        { personId: w.person('Hugo'), name: 'Hugo', actual: 2 },
      ]);
    }
    expect(w.denials()).toBe(0);
  }, 120_000);

  it('Observateur (D-260) : lit seulement — saisie et réestimation refusées par le contrôle d’accès, rien d’écrit ; le Contributeur saisit', async () => {
    const w = await team();
    // Le Responsable saisit un temps pour Olga : elle le lit dans sa feuille, sans pouvoir le corriger.
    await w.as(w.ids.paul);
    await w.a.call('timesheets.setFor', { projectId: w.alpha, personId: w.person('Olga'), entries: [{ itemId: w.a2.id, day: MON, quantity: 0.5 }] });
    await w.as(w.ids.olga);
    const week = await w.a.call('timesheets.week', { projectId: w.alpha, weekOf: MON });
    expect(week).toMatchObject({ self: { name: 'Olga' }, person: { name: 'Olga' }, canManage: false });
    expect(week.rows.find((r) => r.itemId === w.a2.id)!.cells).toEqual([{ day: MON, quantity: 0.5 }]);
    // Aucune ligne du tableau ne lui offre la réestimation.
    expect((await w.a.call('timesheets.summary', { projectId: w.alpha })).rows.map((r) => r.canReestimate)).toEqual([false, false]);
    expect(w.denials()).toBe(0);
    // Le refus de référence du contrôle d'accès : celui d'une modification d'élément par ce compte (même groupe, même message).
    const reference = await refused(w.a.call('items.update', { id: w.a2.id, rev: w.a2.rev, title: 'Recette bis' }));
    expect(reference).toMatchObject({ code: 'FORBIDDEN', message: expect.stringContaining('Opération refusée : le compte « Olga » n’a pas la permission') });
    const set = await refused(w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a2.id, day: MON, quantity: 1 }] }));
    const remaining = await refused(w.a.call('timesheets.setRemaining', { projectId: w.alpha, itemId: w.a2.id, remaining: 1 }));
    for (const r of [set, remaining]) {
      // Message du contrôle d'accès (compte, permission, projet, « aucun rôle ») — pas une garde du service (personne liée, personne en charge).
      expect(r).toMatchObject({ code: 'FORBIDDEN', message: expect.stringContaining('Opération refusée : le compte « Olga » n’a pas la permission') });
      expect(r.message).toContain('aucun rôle attribué à ce compte ne l’accorde');
      expect(r.message).not.toContain('rattaché');
      expect(r.message).not.toContain('personne en charge');
    }
    // Refus inscrits au Journal par le contrôle d'accès (une garde du service n'en inscrit pas) ; rien n'est écrit.
    expect(w.denials()).toBe(3);
    expect(w.entries().map((e) => `${e.person_id} ${e.quantity}`)).toEqual([`${w.person('Olga')} 0.5`]);
    expect(w.a.requireSession().db.all('SELECT * FROM timesheets_remaining')).toEqual([]);
    // Une case vidée (retrait) est une écriture comme une autre : refusée de même.
    expect(await refused(w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a2.id, day: MON, quantity: null }] }))).toMatchObject({ code: 'FORBIDDEN' });
    expect(w.entries()).toHaveLength(1);
    // Le Contributeur, lui, saisit ses temps.
    await w.as(w.ids.claire);
    expect(await w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a2.id, day: MON, quantity: 1 }] })).toEqual({ written: 1, removed: 0 });
    expect(w.entries()).toHaveLength(2);
  }, 120_000);

  it('Valideur (D-261) : saisit, corrige et retire ses propres temps, réestime le reste de l’élément dont il a la charge ; refusé pour une autre personne et pour modifier un élément', async () => {
    const w = await team();
    // Un élément dont Véra a la charge (créé par l'administrateur).
    const a3 = await w.a.call('items.create', { projectId: w.alpha, typeKey: 'action', title: 'Visa', fields: { responsable: 'Véra', charge: 3 } });
    await w.as(w.ids.paul);
    await w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a1.id, day: MON, quantity: 3 }] });
    await w.as(w.ids.vera);
    // Ses temps : saisie, correction, retrait — sur un élément dont elle n'a pas la charge aussi (elle le lit).
    expect(await w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: a3.id, day: MON, quantity: 1 }, { itemId: w.a1.id, day: TUE, quantity: 0.5 }] })).toEqual({ written: 2, removed: 0 });
    expect(await w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: a3.id, day: MON, quantity: 2 }, { itemId: w.a1.id, day: TUE, quantity: null }] })).toEqual({ written: 1, removed: 1 });
    const mine = () => w.entries().filter((e) => e.person_id === w.person('Véra')).map((e) => `${e.item_id === a3.id ? 'Visa' : 'autre'} ${e.day} ${e.quantity}`);
    expect(mine()).toEqual([`Visa ${MON} 2`]);
    const week = await w.a.call('timesheets.week', { projectId: w.alpha, weekOf: MON });
    expect(week).toMatchObject({ self: { name: 'Véra' }, person: { name: 'Véra' }, people: [{ name: 'Véra' }], canManage: false });
    // Son reste à faire : l'élément dont elle a la charge, lui seul.
    const s = await w.a.call('timesheets.setRemaining', { projectId: w.alpha, itemId: a3.id, remaining: 4 });
    expect(s.rows.find((r) => r.itemId === a3.id)).toMatchObject({ actual: 2, remaining: 4, canReestimate: true });
    expect(s.rows.filter((r) => r.itemId !== a3.id).map((r) => r.canReestimate)).toEqual([false, false]);
    expect(s.canManage).toBe(false);
    expect(s.rows.find((r) => r.itemId === w.a1.id)!.byPerson).toBeUndefined();
    expect(w.denials()).toBe(0);
    // Le reste d'un élément dont elle n'a pas la charge : garde du service, rien d'écrit.
    expect(await refused(w.a.call('timesheets.setRemaining', { projectId: w.alpha, itemId: w.a1.id, remaining: 1 }))).toMatchObject({ code: 'FORBIDDEN', message: expect.stringContaining('personne en charge') });
    // Pour une autre personne : refus du contrôle d'accès (`timesheets.setFor` inchangé), y compris pour une personne sans compte ;
    // la feuille d'une autre personne ne lui est pas rendue ; une feuille affichée pour une autre personne n'est pas enregistrée.
    for (const other of ['Paul', 'Hugo']) {
      const r = await refused(w.a.call('timesheets.setFor', { projectId: w.alpha, personId: w.person(other), entries: [{ itemId: a3.id, day: MON, quantity: 1 }] }));
      expect(r, other).toMatchObject({ code: 'FORBIDDEN', message: expect.stringContaining('Opération refusée : le compte « Véra » n’a pas la permission') });
    }
    expect(await refused(w.a.call('timesheets.week', { projectId: w.alpha, weekOf: MON, personId: w.person('Paul') }))).toMatchObject({ code: 'FORBIDDEN' });
    expect(await refused(w.a.call('timesheets.set', { projectId: w.alpha, expectedPersonId: w.person('Paul'), entries: [{ itemId: a3.id, day: TUE, quantity: 1 }] }))).toMatchObject({ code: 'CONFLICT' });
    expect(await refused(w.a.call('timesheets.erasePerson', { projectId: w.alpha, personId: w.person('Paul') }))).toMatchObject({ code: 'FORBIDDEN' });
    // Elle ne modifie toujours aucun élément.
    expect(await refused(w.a.call('items.update', { id: a3.id, rev: a3.rev, title: 'Visa bis' }))).toMatchObject({ code: 'FORBIDDEN' });
    // Rien d'écrit pour une autre personne ; les temps de Paul sont intacts ; une seule réestimation.
    expect(mine()).toEqual([`Visa ${MON} 2`]);
    expect(w.entries().filter((e) => e.person_id !== w.person('Véra')).map((e) => `${e.person_id} ${e.quantity}`)).toEqual([`${w.person('Paul')} 3`]);
    expect(w.a.requireSession().db.all<{ item_id: string; remaining: number }>('SELECT item_id, remaining FROM timesheets_remaining')).toEqual([{ item_id: a3.id, remaining: 4 }]);
    // Journal : sa saisie y est dite sans jour ni quantité, comme pour tout compte.
    const lines = w.a.requireSession().db.all<{ data: string }>(`SELECT data FROM events WHERE action = 'timesheets.entries_set' AND entity_id = ? ORDER BY seq`, `${w.alpha}:${w.person('Véra')}`).map((e) => e.data);
    expect(lines).toHaveLength(2);
    for (const l of lines) {
      expect(l).toContain('ses propres temps');
      expect(l).not.toContain(MON);
    }
  }, 120_000);

  it('rôle sur mesure (D-261) : le droit nommé « Saisir ses propres temps passés » seul suffit à saisir les siens, dans le projet de l’attribution seulement ; sans lui, rien', async () => {
    const w = await team();
    const b2 = await w.a.call('items.create', { projectId: w.beta, typeKey: 'action', title: 'Appui', fields: { responsable: 'Ugo', charge: 1 } });
    // Ugo : lectures de l'espace, et le seul droit de saisir ses temps, attribué sur Beta. Il ne tient pas la réestimation.
    const reads = await w.a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: READ, scope: WS }] });
    const ugo = await w.account('Ugo', [OWN_TIMES[0]!], { kind: 'project', projectId: w.beta });
    await w.a.call('access.assign', { accountId: ugo, roleId: reads.id, scope: WS });
    await w.a.call('people.add', { name: 'Ugo' });
    await w.as(ugo);
    expect(await w.a.call('timesheets.set', { projectId: w.beta, entries: [{ itemId: b2.id, day: MON, quantity: 1 }] })).toEqual({ written: 1, removed: 0 });
    // Dans Alpha, qu'il lit : pas de droit de saisie. La réestimation, non accordée : refusée même sur l'élément dont il a la charge.
    for (const p of [w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a1.id, day: MON, quantity: 1 }] }), w.a.call('timesheets.setRemaining', { projectId: w.beta, itemId: b2.id, remaining: 2 })]) {
      expect(await refused(p)).toMatchObject({ code: 'FORBIDDEN', message: expect.stringContaining('Opération refusée : le compte « Ugo » n’a pas la permission') });
    }
    expect((await w.a.call('timesheets.summary', { projectId: w.beta })).rows.map((r) => r.canReestimate)).toEqual([false, false]);
    expect(await refused(w.a.call('timesheets.setFor', { projectId: w.beta, personId: w.person('Paul'), entries: [{ itemId: b2.id, day: MON, quantity: 1 }] }))).toMatchObject({ code: 'FORBIDDEN' });
    expect(w.entries().map((e) => `${e.item_id === b2.id} ${e.quantity}`)).toEqual(['true 1']);
  }, 120_000);

  it('compte sans personne liée : refusé par le service, personne n’est créée', async () => {
    const w = await team();
    await w.as(w.ids.claire);
    await w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a2.id, day: MON, quantity: 0.5 }] });
    await w.as(w.ids.nina);
    const week = await w.a.call('timesheets.week', { projectId: w.alpha, weekOf: MON });
    expect(week).toMatchObject({ self: null, person: null, people: [], canManage: false });
    expect(week.rows.every((r) => r.cells.length === 0)).toBe(true);
    const r = await refused(w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a1.id, day: MON, quantity: 1 }] }));
    expect(r).toMatchObject({ code: 'FORBIDDEN', message: expect.stringContaining('rattaché à aucune personne') });
    expect(w.entries()).toHaveLength(1);
    await w.as(w.ids.marc);
    expect((await w.a.call('people.list')).people.some((p) => p.name === 'Nina')).toBe(false);
    expect(w.denials()).toBe(0);
  }, 120_000);

  it('compte limité à un autre projet : même refus qu’un projet ou un élément inconnu, à la lecture (sans refus inscrit) comme à l’écriture (contrôle d’accès)', async () => {
    const w = await team();
    await w.as(w.ids.paul);
    await w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a1.id, day: MON, quantity: 3 }] });
    await w.as(w.ids.sophie);
    for (const read of [
      (projectId: string) => w.a.call('timesheets.week', { projectId, weekOf: MON }),
      (projectId: string) => w.a.call('timesheets.summary', { projectId }),
    ]) {
      const real = await refused(read(w.alpha));
      const fake = await refused(read('projet-inconnu'));
      expect(real).toMatchObject({ code: 'NOT_FOUND', message: UNKNOWN_PROJECT });
      expect(JSON.stringify(real)).toBe(JSON.stringify(fake));
    }
    for (const write of [
      (itemId: string) => w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId, day: MON, quantity: 1 }] }),
      (itemId: string) => w.a.call('timesheets.setRemaining', { projectId: w.alpha, itemId, remaining: 1 }),
    ]) {
      // Elle n'écrit pas dans Alpha : le contrôle d'accès refuse avant tout regard sur l'élément — existant ou non, même refus.
      const real = await refused(write(w.a1.id));
      const fake = await refused(write('element-inconnu'));
      expect(real).toMatchObject({ code: 'FORBIDDEN' });
      expect(JSON.stringify(real)).toBe(JSON.stringify(fake));
      expect(real.message).not.toContain('Migration');
    }
    // Un élément de son projet, présenté sous l'autre projet : même refus encore.
    expect(await refused(w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.b1.id, day: MON, quantity: 1 }] }))).toMatchObject({ code: 'FORBIDDEN' });
    // Dans son projet, où elle écrit : un élément d'Alpha, ou inconnu, reçoit du service le même refus.
    const elsewhere = await refused(w.a.call('timesheets.set', { projectId: w.beta, entries: [{ itemId: w.a1.id, day: MON, quantity: 1 }] }));
    expect(elsewhere).toMatchObject({ code: 'NOT_FOUND', message: UNKNOWN_ITEM });
    expect(JSON.stringify(elsewhere)).toBe(JSON.stringify(await refused(w.a.call('timesheets.set', { projectId: w.beta, entries: [{ itemId: 'element-inconnu', day: MON, quantity: 1 }] }))));
    expect(w.entries()).toHaveLength(1);
    expect(w.a.requireSession().db.all('SELECT * FROM timesheets_remaining')).toEqual([]);
    // Lectures : aucun refus inscrit. Écritures refusées par le contrôle d'accès : inscrites, une ligne par compte, méthode et projet
    // (un même refus répété n'est pas réinscrit) — donc deux lignes, `timesheets.set` et `timesheets.setRemaining`.
    expect(w.denials()).toBe(2);
    // Dans son projet, elle saisit ses temps.
    expect(await w.a.call('timesheets.set', { projectId: w.beta, entries: [{ itemId: w.b1.id, day: MON, quantity: 1 }] })).toEqual({ written: 1, removed: 0 });
  }, 120_000);

  it('lecture partielle (comptes qui écrivent les éléments du projet) : limité à un type, lit et saisit sur ce type ; limité à un élément, ni ligne ni total des autres', async () => {
    const w = await team();
    await w.as(w.ids.paul);
    await w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a1.id, day: MON, quantity: 3 }, { itemId: w.a2.id, day: MON, quantity: 2 }] });
    // Limité au type « action » (ne lit pas la fiche du projet) : les deux actions, et sa propre saisie.
    await w.as(w.ids.theo);
    expect((await w.a.call('timesheets.week', { projectId: w.alpha, weekOf: MON })).rows.map((r) => r.title)).toEqual(['Migration', 'Recette']);
    expect(await w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a2.id, day: TUE, quantity: 1 }] })).toEqual({ written: 1, removed: 0 });
    expect((await w.a.call('timesheets.summary', { projectId: w.alpha })).totals).toMatchObject({ planned: 14, actual: 6 });
    // Limitée à l'élément « Migration » : une seule ligne, des totaux sans l'autre élément ; saisir sur l'autre : même refus qu'un inconnu.
    await w.as(w.ids.lea);
    const s = await w.a.call('timesheets.summary', { projectId: w.alpha });
    expect(s.rows.map((r) => r.title)).toEqual(['Migration']);
    expect(s.totals).toEqual({ planned: 10, actual: 3, remaining: 7, variance: 0 });
    expect(JSON.stringify(s)).not.toContain('Recette');
    const week = await w.a.call('timesheets.week', { projectId: w.alpha, weekOf: MON });
    expect(week.rows.map((r) => r.title)).toEqual(['Migration']);
    expect(await refused(w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a2.id, day: MON, quantity: 1 }] }))).toMatchObject({ code: 'NOT_FOUND', message: UNKNOWN_ITEM });
    expect(await w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a1.id, day: TUE, quantity: 0.25 }] })).toEqual({ written: 1, removed: 0 });
    expect(w.denials()).toBe(0);
  }, 120_000);

  it('relance 1 : lecture partielle — seuls les éléments lus sont chargés ; un élément non lu dont les valeurs ne se relisent plus ne lève rien et ne dit rien', async () => {
    const w = await team();
    await w.as(w.ids.paul);
    await w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a1.id, day: MON, quantity: 3 }, { itemId: w.a2.id, day: MON, quantity: 2 }] });
    // « Recette » (que Léa ne lit pas) porte des valeurs que la méthode n'admet plus : le chargement ordinaire de l'élément lève une
    // erreur qui porte son identifiant.
    w.a.requireSession().db.run('UPDATE items SET fields = ? WHERE id = ?', JSON.stringify({ charge: { cassé: true } }), w.a2.id);
    expect(await refused(w.a.call('items.get', { id: w.a2.id }))).toMatchObject({ code: 'WORKSPACE_INVALID' });
    await w.as(w.ids.lea);
    const s = await w.a.call('timesheets.summary', { projectId: w.alpha });
    expect(s.rows.map((r) => r.title)).toEqual(['Migration']);
    expect(s.totals).toEqual({ planned: 10, actual: 3, remaining: 7, variance: 0 });
    const week = await w.a.call('timesheets.week', { projectId: w.alpha, weekOf: MON });
    expect(week.rows.map((r) => r.title)).toEqual(['Migration']);
    expect(JSON.stringify([s, week])).not.toContain(w.a2.id);
    // Compte limité au type : il lit « Recette » ; l'erreur d'intégrité de l'élément qu'il lit lui est dite, comme par `items.get`.
    await w.as(w.ids.theo);
    expect(await refused(w.a.call('timesheets.summary', { projectId: w.alpha }))).toMatchObject({ code: 'WORKSPACE_INVALID' });
    expect(w.denials()).toBe(0);
  }, 120_000);

  it('export « sans les noms des autres » : ni le nom de qui a saisi, ni celui de la personne citée au Journal ; l’identifiant de la personne reste', async () => {
    const w = await team();
    await w.as(w.ids.paul);
    await w.a.call('timesheets.setFor', { projectId: w.alpha, personId: w.person('Hugo'), entries: [{ itemId: w.a1.id, day: MON, quantity: 2 }] });
    await w.a.call('timesheets.setRemaining', { projectId: w.alpha, itemId: w.a1.id, remaining: 3 });
    await w.as(w.ids.marc);
    type Dump = { tables: { name: string; rows: Record<string, unknown>[] }[]; events: { action: string; data: { summary?: string } | null }[] };
    const read = async (anonymized: boolean) => {
      const dest = join(env!.root, `export-${anonymized}.json`);
      await w.a.call('backup.exportData', { destination: dest, plain: true, ...(anonymized ? { privacy: { anonymizeOthers: true } } : {}) });
      const doc = JSON.parse(readFileSync(dest, 'utf8')) as Dump;
      const mine = doc.tables.filter((t) => t.name.startsWith('timesheets_'));
      return { rows: mine.flatMap((t) => t.rows), summaries: doc.events.filter((e) => e.action.startsWith('timesheets.')).map((e) => e.data?.summary ?? '') };
    };
    const plain = await read(false);
    expect(plain.rows.map((r) => r.updated_by)).toEqual(['Paul', 'Paul']);
    expect(plain.summaries).toContain('Temps passés de Hugo saisis');
    const anonymous = await read(true);
    expect(anonymous.rows).toHaveLength(2);
    const text = JSON.stringify(anonymous);
    for (const name of ['Paul', 'Hugo']) expect(text, name).not.toContain(name);
    expect(anonymous.rows[0]).toMatchObject({ person_id: w.person('Hugo'), quantity: 2 });
    expect(anonymous.summaries.some((x) => /^Temps passés de Personne \d+ saisis$/.test(x))).toBe(true);
  }, 120_000);

  it('relecture indépendante : garde de la personne affichée ; temps d’une autre unité et personnes retirées jamais tirés de ce que le compte ne lit pas', async () => {
    const w = await team();
    // (1) « Ses propres temps » avec la personne que l'écran affichait : une autre personne, rien n'est écrit.
    await w.as(w.ids.claire);
    const cells = [{ itemId: w.a1.id, day: MON, quantity: 1 }];
    expect(await refused(w.a.call('timesheets.set', { projectId: w.alpha, entries: cells, expectedPersonId: w.person('Paul') }))).toMatchObject({ code: 'CONFLICT' });
    expect(w.entries()).toEqual([]);
    expect(await w.a.call('timesheets.set', { projectId: w.alpha, entries: cells, expectedPersonId: w.person('Claire') })).toEqual({ written: 1, removed: 0 });
    // (2) Temps d'une autre unité : sans le droit de détail, seules ses propres saisies sont comptées.
    await w.as(w.ids.paul);
    await w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.a1.id, day: TUE, quantity: 3 }] });
    await w.a.call('timesheets.setFor', { projectId: w.alpha, personId: w.person('Hugo'), entries: [{ itemId: w.a2.id, day: MON, quantity: 2 }] });
    w.a.requireSession().db.run("UPDATE timesheets_entries SET unit = 'h' WHERE person_id = ?", w.person('Paul'));
    expect(await w.a.call('timesheets.summary', { projectId: w.alpha })).toMatchObject({ otherUnitEntries: 1 });
    await w.as(w.ids.claire);
    const mine = await w.a.call('timesheets.summary', { projectId: w.alpha });
    expect(mine.otherUnitEntries).toBe(0);
    expect(mine.rows.map((r) => r.otherUnitEntries)).toEqual([0, 0]);
    // (3) Droit « saisir pour une autre personne » sur le projet, mais lecture limitée à un élément : ni compte ni effacement des temps
    //     d'une personne retirée (ils portent sur un élément que ce compte ne lit pas).
    await w.as(w.ids.marc);
    await w.a.call('people.remove', { id: w.person('Hugo') });
    const acc = await w.a.call('access.createAccount', { name: 'Rémi' });
    const role = await w.a.call('access.createRole', {
      name: 'Budget sans lecture entière',
      permissions: [
        { grant: READ, scope: { kind: 'object', objectId: w.a1.id } },
        { grant: { kind: 'group', group: 'finance', nature: 'write' }, scope: { kind: 'project', projectId: w.alpha } },
      ],
    });
    await w.a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await w.as(acc.id);
    const partial = await w.a.call('timesheets.summary', { projectId: w.alpha });
    expect(partial.rows.map((r) => r.title)).toEqual(['Migration']);
    expect(partial.removedPeople).toBeUndefined();
    expect(JSON.stringify(partial)).not.toContain(w.person('Hugo'));
    expect(await refused(w.a.call('timesheets.erasePerson', { projectId: w.alpha, personId: w.person('Hugo') }))).toMatchObject({ code: 'FORBIDDEN' });
    expect(w.entries().some((e) => e.person_id === w.person('Hugo'))).toBe(true);
    // Le Responsable de projet, qui lit tout, les voit et les efface.
    await w.as(w.ids.paul);
    expect((await w.a.call('timesheets.summary', { projectId: w.alpha })).removedPeople).toEqual([{ personId: w.person('Hugo'), entries: 1 }]);
    expect((await w.a.call('timesheets.erasePerson', { projectId: w.alpha, personId: w.person('Hugo') })).removedPeople).toEqual([]);
  }, 120_000);

  it('réestimer le reste à faire : la personne en charge de l’élément ou le Responsable de projet ; tout autre compte est refusé', async () => {
    const w = await team();
    await w.as(w.ids.claire);
    // Claire est en charge de « Migration », pas de « Recette ».
    const mine = await w.a.call('timesheets.setRemaining', { projectId: w.alpha, itemId: w.a1.id, remaining: 8 });
    expect(mine.rows.map((r) => [r.title, r.remaining, r.remainingSource, r.canReestimate])).toEqual([
      ['Migration', 8, 'reestimated', true],
      ['Recette', 4, 'computed', false],
    ]);
    expect(mine.rows[0]!.estimate).toMatchObject({ estimatedBy: 'Claire' });
    expect(await refused(w.a.call('timesheets.setRemaining', { projectId: w.alpha, itemId: w.a2.id, remaining: 1 }))).toMatchObject({ code: 'FORBIDDEN', message: expect.stringContaining('personne en charge') });
    expect(w.denials()).toBe(0);
    // Un compte en lecture seule : refus du contrôle d'accès (inscrit), même s'il était « en charge » de l'élément.
    await w.as(w.ids.marc);
    await w.a.call('items.update', { id: w.a2.id, rev: w.a2.rev, fields: { responsable: 'Olga' } });
    await w.as(w.ids.olga);
    expect((await w.a.call('timesheets.summary', { projectId: w.alpha })).rows.map((r) => r.canReestimate)).toEqual([false, false]);
    expect(await refused(w.a.call('timesheets.setRemaining', { projectId: w.alpha, itemId: w.a2.id, remaining: 1 }))).toMatchObject({ code: 'FORBIDDEN', message: expect.stringContaining('Opération refusée') });
    expect(w.denials()).toBe(1);
    await w.as(w.ids.paul);
    const all = await w.a.call('timesheets.setRemaining', { projectId: w.alpha, itemId: w.a1.id, remaining: null });
    expect(all.rows.map((r) => [r.remaining, r.remainingSource, r.canReestimate])).toEqual([[10, 'computed', true], [4, 'computed', true]]);
    expect(w.denials()).toBe(1);
  }, 120_000);
});
