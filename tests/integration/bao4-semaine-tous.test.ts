/**
 * BAO-4 étape 3 (UC-18, D-274) — feuille de la semaine tous projets : ce que le panneau de « Mon travail » lit et écrit, côté serveur.
 * **Non-fuite à deux comptes**, en équipe : la suite d'appels du panneau (`access.status`, `access.myPermissions`, `projects.list`, un
 * `timesheets.week` par projet rendu, un `workcal.get`) ne rend rien d'un projet ou d'un élément que le compte ne lit pas, n'inscrit
 * aucun refus, et `timesheets.set` n'écrit que dans le projet visé. `TimesheetWeekRow.inCharge` : la personne **affichée** est en charge.
 * Dates écrites en dur (semaine du lundi 16 novembre 2026).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { ACCESS_PRESETS } from '../../src/core/access';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { TimesheetWeek } from '../../src/core/contracts/api/timesheets';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { UNKNOWN_PROJECT } from '../../src/core/timesheets';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const MON = '2026-11-16';
const TUE = '2026-11-17';
const WS = { kind: 'workspace' } as const;
type Scope = typeof WS | { kind: 'project'; projectId: string } | { kind: 'type'; typeKey: string };

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const refused = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('Un refus était attendu.');
};

/** La méthode d'exemple, où les décisions portent aussi une charge (champ « charge », personne en charge : le décideur). */
function twoLoadTypes(): MethodDefinition {
  const def = structuredClone(pilotageSimpleMethod());
  const charge = def.objectTypes.find((t) => t.key === 'action')!.fields.find((f) => f.key === 'charge')!;
  def.objectTypes.find((t) => t.key === 'decision')!.fields.push(structuredClone(charge));
  const finance = def.modules!.finance as { workload: { types: { typeKey: string; loadField: string; resourceField?: string; endField?: string }[] } };
  finance.workload.types.push({ typeKey: 'decision', loadField: 'charge', resourceField: 'decideur', endField: 'date_decision' });
  return def;
}

async function team() {
  env = testEnv();
  const a: BackendApp = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: twoLoadTypes() });
  const create = async (name: string) => (await a.call('projects.create', { name, methodKey: 'exemple.simple_pilotage' })).id;
  const [alpha, beta] = [await create('Alpha'), await create('Beta')];
  const item = (projectId: string, typeKey: string, title: string, fields: Record<string, string | number>) => a.call('items.create', { projectId, typeKey, title, fields });
  const mine = await item(alpha, 'action', 'Migration', { responsable: 'Anna', charge: 10 });
  const other = await item(alpha, 'action', 'Recette', { responsable: 'Rémi', charge: 4 });
  const decision = await item(alpha, 'decision', 'Choix du socle', { decideur: 'Léo', charge: 2 });
  const elsewhere = await item(beta, 'action', 'Ailleurs', { responsable: 'Anna', charge: 3 });
  const marc = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!.id;
  const preset = (key: string): readonly AccessPermission[] => ACCESS_PRESETS.find((p) => p.key === key)!.permissions;
  const account = async (name: string, roles: readonly [readonly AccessPermission[], Scope][]) => {
    const acc = await a.call('access.createAccount', { name });
    let n = 0;
    for (const [permissions, scope] of roles) {
      const role = await a.call('access.createRole', { name: `Rôle ${++n} de ${name}`, permissions: [...permissions] });
      await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: scope.kind === 'type' ? WS : scope });
    }
    return acc.id;
  };
  const inAlpha = { kind: 'project', projectId: alpha } as const;
  const ids = {
    marc,
    remi: await account('Rémi', [[preset('responsable-projet'), WS]]),
    // Anna : Contributrice d'Alpha seulement.
    anna: await account('Anna', [[preset('contributeur'), inAlpha]]),
    // Léo : lit les seules actions (pas les décisions) et saisit ses temps dans Alpha.
    leo: await account('Léo', [[[{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action' } }, { grant: { kind: 'group', group: 'items', nature: 'write' }, scope: inAlpha }], { kind: 'type', typeKey: 'action' }]]),
    // Olga : Observatrice de tout l'espace.
    olga: await account('Olga', [[preset('observateur'), WS]]),
  };
  let people = (await a.call('people.list')).people;
  for (const name of ['Marc', 'Rémi', 'Anna', 'Léo', 'Olga']) people = (await a.call('people.add', { name })).people;
  const person = (name: string) => people.find((p) => p.name === name)!.id;
  const as = (accountId: string) => a.call('access.selectAccount', { accountId });
  const db = () => a.requireSession().db;
  const denials = () => db().get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'access_denial'")!.n;
  /**
   * La suite d'appels du panneau, sous le compte courant : rien d'autre ne nomme un projet ou un élément. Un projet que
   * `timesheets.week` refuse comme introuvable est omis ; toute autre erreur est levée (l'essai échoue).
   */
  const panel = async (weekOf = MON) => {
    const status = await a.call('access.status');
    await a.call('access.myPermissions', {});
    const projects = (await a.call('projects.list', { status: ['active'] })).filter((p) => p.handedBack === undefined);
    const weeks: TimesheetWeek[] = [];
    for (const p of projects) {
      await a.call('access.myPermissions', { projectId: p.id });
      weeks.push(await a.call('timesheets.week', { projectId: p.id, weekOf }));
    }
    await a.call('workcal.get');
    const total = weeks.flatMap((w) => w.rows.flatMap((r) => r.cells)).reduce((n, c) => n + c.quantity, 0);
    return { account: status.currentAccount?.id ?? null, projects: projects.map((p) => p.name), weeks, total };
  };
  return { a, alpha, beta, mine, other, decision, elsewhere, ids, person, as, db, denials, panel };
}

describe('BAO-4 étape 3 : la semaine de tous ses projets ne montre que ce que le compte lit', () => {
  it('projet non lu : absent de `projects.list`, `timesheets.week` le refuse comme un projet inconnu, ses temps ne sont ni rendus ni comptés ; aucun refus inscrit', async () => {
    const w = await team();
    const anna = w.person('Anna');
    await w.as(w.ids.remi);
    await w.a.call('timesheets.setFor', { projectId: w.alpha, personId: anna, entries: [{ itemId: w.mine.id, day: MON, quantity: 2 }] });
    await w.a.call('timesheets.setFor', { projectId: w.beta, personId: anna, entries: [{ itemId: w.elsewhere.id, day: MON, quantity: 5, note: 'Note Zéphyrin' }] });
    await w.as(w.ids.anna);
    const denials = w.denials();
    const seen = await w.panel();
    expect(seen.projects).toEqual(['Alpha']);
    expect(seen.total).toBe(2);
    expect(JSON.stringify(seen)).not.toContain('Beta');
    expect(JSON.stringify(seen)).not.toContain('Ailleurs');
    expect(JSON.stringify(seen)).not.toContain('Zéphyrin');
    expect(JSON.stringify(seen)).not.toContain(w.beta);
    // Appel direct : même refus, mot pour mot, que pour un identifiant qui n'existe pas.
    const unread = await refused(w.a.call('timesheets.week', { projectId: w.beta, weekOf: MON }));
    const unknown = await refused(w.a.call('timesheets.week', { projectId: '01999999-0000-7000-8000-000000000000', weekOf: MON }));
    expect(unread).toMatchObject({ code: 'NOT_FOUND', message: UNKNOWN_PROJECT });
    expect({ code: unread.code, message: unread.message }).toEqual({ code: unknown.code, message: unknown.message });
    // Non vérifié au moment A, prouvé ici : ce refus du service n'inscrit aucun `access_denial`.
    expect(w.denials()).toBe(denials);
  }, 120_000);

  it('compte limité à un type d’élément : un temps saisi pour lui sur un élément d’un autre type n’est ni rendu ni compté', async () => {
    const w = await team();
    const leo = w.person('Léo');
    await w.as(w.ids.remi);
    await w.a.call('timesheets.setFor', { projectId: w.alpha, personId: leo, entries: [{ itemId: w.mine.id, day: MON, quantity: 1 }, { itemId: w.decision.id, day: TUE, quantity: 7 }] });
    // Rémi lit tout : les deux temps.
    expect((await w.a.call('timesheets.week', { projectId: w.alpha, weekOf: MON, personId: leo })).rows.map((r) => [r.title, r.cells.map((c) => c.quantity)])).toEqual([
      ['Migration', [1]],
      ['Recette', []],
      ['Choix du socle', [7]],
    ]);
    await w.as(w.ids.leo);
    const denials = w.denials();
    const seen = await w.panel();
    // Il lit les actions de tout l'espace (Beta compris) ; dans Alpha, la décision n'est pas rendue.
    expect(seen.weeks.map((x) => [x.projectId, x.rows.map((r) => r.title)])).toEqual([[w.alpha, ['Migration', 'Recette']], [w.beta, ['Ailleurs']]]);
    expect(seen.total).toBe(1);
    expect(JSON.stringify(seen)).not.toContain('Choix du socle');
    expect(JSON.stringify(seen)).not.toContain(w.decision.id);
    // L'élément non lu dont il est pourtant « en charge » (décideur) n'est pas rendu : aucun `inCharge` ne le trahit.
    expect(seen.weeks.flatMap((x) => x.rows).filter((r) => r.inCharge)).toEqual([]);
    expect(w.denials()).toBe(denials);
  }, 120_000);

  it('`inCharge` : vrai pour l’élément dont la personne **affichée** est la ressource, absent ailleurs — jamais celle du compte quand il affiche une autre personne', async () => {
    const w = await team();
    const [anna, remi] = [w.person('Anna'), w.person('Rémi')];
    await w.as(w.ids.anna);
    const own = await w.a.call('timesheets.week', { projectId: w.alpha, weekOf: MON });
    expect(own.person).toMatchObject({ id: anna });
    expect(own.rows.map((r) => [r.title, r.inCharge])).toEqual([['Migration', true], ['Recette', undefined], ['Choix du socle', undefined]]);
    expect(own.rows.filter((r) => 'inCharge' in r).map((r) => r.title)).toEqual(['Migration']);
    await w.as(w.ids.remi);
    const mineAsRemi = await w.a.call('timesheets.week', { projectId: w.alpha, weekOf: MON });
    expect(mineAsRemi.person).toMatchObject({ id: remi });
    expect(mineAsRemi.rows.map((r) => [r.title, r.inCharge])).toEqual([['Migration', undefined], ['Recette', true], ['Choix du socle', undefined]]);
    const annaAsRemi = await w.a.call('timesheets.week', { projectId: w.alpha, weekOf: MON, personId: anna });
    expect(annaAsRemi.rows.map((r) => [r.title, r.inCharge])).toEqual([['Migration', true], ['Recette', undefined], ['Choix du socle', undefined]]);
  }, 120_000);

  it('la suite d’appels du panneau n’inscrit aucun refus, pour chaque compte ; l’historique lu par une Observatrice est identique avant et après', async () => {
    const w = await team();
    await w.as(w.ids.remi);
    await w.a.call('timesheets.setFor', { projectId: w.beta, personId: w.person('Anna'), entries: [{ itemId: w.elsewhere.id, day: MON, quantity: 5 }] });
    await w.as(w.ids.olga);
    const history = async () => JSON.stringify(await w.a.call('history.list', {}));
    const [before, denials] = [await history(), w.denials()];
    const events = () => w.db().all("SELECT * FROM events WHERE action <> 'access.account_selected' ORDER BY seq");
    const stored = events();
    for (const id of [w.ids.olga, w.ids.anna, w.ids.leo, w.ids.remi, w.ids.marc]) {
      await w.as(id);
      expect((await w.panel()).account, id).toBe(id);
    }
    expect(w.denials()).toBe(denials);
    expect(events()).toEqual(stored);
    await w.as(w.ids.olga);
    // Hors les changements de compte de l'essai lui-même, que l'Observatrice lit comme tout événement de l'espace.
    const without = (text: string) => (JSON.parse(text) as { action: string }[]).filter((e) => e.action !== 'access.account_selected');
    expect(without(await history())).toEqual(without(before));
  }, 120_000);

  it('enregistrer Alpha : une ligne au Journal d’Alpha (qui, pour qui ; ni jour ni quantité), aucune ligne ni aucun temps dans Beta', async () => {
    const w = await team();
    const anna = w.person('Anna');
    await w.as(w.ids.anna);
    const lines = (projectId: string) => w.db().all<{ action: string; data: string; actor_name: string }>("SELECT action, data, actor_name FROM events WHERE project_id = ? AND entity_kind = 'timesheet' ORDER BY seq", projectId);
    expect(await w.a.call('timesheets.set', { projectId: w.alpha, entries: [{ itemId: w.mine.id, day: MON, quantity: 1.25 }, { itemId: w.other.id, day: TUE, quantity: 3.5 }], expectedPersonId: anna })).toEqual({ written: 2, removed: 0 });
    const alpha = lines(w.alpha);
    expect(alpha.map((e) => [e.action, e.actor_name])).toEqual([['timesheets.entries_set', 'Anna']]);
    for (const secret of [MON, TUE, '1.25', '1,25', '3.5', '3,5']) expect(JSON.stringify(alpha), secret).not.toContain(secret);
    expect(lines(w.beta)).toEqual([]);
    expect(w.db().all('SELECT project_id FROM timesheets_entries').every((e) => (e as { project_id: string }).project_id === w.alpha)).toBe(true);
    // Le panneau ne saisit jamais pour une autre personne : `timesheets.set` n'a pas de paramètre de personne.
    expect(await refused(w.a.call('timesheets.set', { projectId: w.alpha, personId: w.person('Rémi'), entries: [{ itemId: w.mine.id, day: MON, quantity: 1 }] } as never))).toMatchObject({ code: 'VALIDATION' });
  }, 120_000);
});

describe('BAO-4 étape 3 : mesure à 20 projets actifs (seuil de la fiche, relecture R3-3)', () => {
  it('ouverture du panneau : un `timesheets.week` par projet et un seul `workcal.get` — durée écrite au journal de la fiche', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    await a.call('people.add', { name: 'Claire' });
    for (let p = 0; p < 20; p++) {
      const id = (await a.call('projects.create', { name: `Projet ${p + 1}`, methodKey: 'exemple.simple_pilotage' })).id;
      for (let i = 0; i < 10; i++) await a.call('items.create', { projectId: id, typeKey: 'action', title: `Action ${i + 1}`, fields: { charge: 2 } });
    }
    const t0 = performance.now();
    const projects = (await a.call('projects.list', { status: ['active'] })).filter((p) => p.handedBack === undefined);
    const weeks = [];
    for (const p of projects) weeks.push(await a.call('timesheets.week', { projectId: p.id, weekOf: MON }));
    await a.call('workcal.get');
    const ms = Math.round(performance.now() - t0);
    expect(weeks).toHaveLength(20);
    expect(weeks.every((w) => w.rows.length === 10)).toBe(true);
    console.log(`MESURE BAO-4 étape 3 : 20 projets actifs, 10 éléments chacun — projects.list + 20 timesheets.week + 1 workcal.get : ${ms} ms (serveur seul, espace individuel)`);
  }, 240_000);
});
