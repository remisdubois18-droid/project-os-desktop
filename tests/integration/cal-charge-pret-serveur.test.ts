/**
 * CAL-l, partie 2 (D-183 (3), D-184 QL-5 ; D-136 Q5 (a)) — le **serveur** décide : chez Marie, la charge partagée du projet que Paul lui a prêté se compte
 * avec les jours portés par le prêt (équipe de Paul, Claire absente du 10 au 14 août 2026), cellule à cellule comme l'onglet « Charge » du projet ; la capacité
 * partagée et les jours dits sous chaque nom restent ceux de l'espace de Marie. Vrais modules, deux postes individuels (et Léa), horloges injectées, dates écrites
 * en dur, `TZ=Europe/Paris`. L'attendu est écrit d'après les jours posés par l'essai, jamais recalculé. Chaque essai neuf est marqué « [rouge attendu] » ou
 * « [témoin : vert avant et après] ».
 *
 * Données : l'élément « Poser les cloisons » de Claire, 10 j du vendredi 7 au lundi 10 août 2026. Jours portés (Claire absente la semaine du 10) : 10 et 0 ;
 * jours de l'espace de Marie (lundi à vendredi) : 5 et 5 ; jours du calendrier : 7,5 et 2,5.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import * as workcalRead from '../../src/backend/modules/workcal/read';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';
import { call, relayKit, spaceFingerprint, type RelayKit, type Station } from './f3-montage';
import { pathIn, setDay, sql, takeAt } from './f3-retour-montage';

let kit: RelayKit | undefined;
let env: TestEnv | undefined;
afterEach(() => {
  vi.restoreAllMocks();
  kit?.env.cleanup();
  kit = undefined;
  env?.cleanup();
  env = undefined;
});

const K = (): RelayKit => kit!;
const P = () => K().seed.projectId;
const span = (from: string, to = from) => ({ from, to, part: 'day' as const });
const COPIES = 'workcal_project_copies';
const dbOf = (s: Station) => s.app.requireSession().db;
const NAME = 'Déménagement';

const PHRASE_CARRIED = `Projet emprunté « ${NAME} » : sa charge est répartie avec les jours de travail portés par le prêt, comme dans son onglet « Charge » ; les jours dits sous chaque nom sont ceux de votre espace : ils réduisent la capacité partagée de chaque période, pas la charge de ce projet.`;
const PHRASE_UNREADABLE = `Projet emprunté « ${NAME} » : les jours de travail portés par le prêt ne se lisent pas ; sa charge est répartie en jours du calendrier, jamais avec les jours de votre espace.`;

/** Paul : équipe lundi à vendredi (fermée le mercredi 19), Claire absente du 10 au 14 août, un élément de 10 j du vendredi 7 au lundi 10 août confié à Claire. */
async function paulSetsDays(): Promise<void> {
  const paul = K().paul.app;
  await call(paul, 'workcal.setTeam', { rhythm: null, closed: [span('2026-08-19')], worked: [], alsaceMoselle: false, holidaysOff: [] });
  await call(paul, 'workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [span('2026-08-10', '2026-08-14')], worked: [] });
  await call(paul, 'items.create', { projectId: P(), typeKey: 'action', title: 'Poser les cloisons', fields: { responsable: 'Claire', debut: '2026-08-07', echeance: '2026-08-10', charge: 10 } });
}

async function lentToMarie(): Promise<{ fileName: string }> {
  K().paul.clock.set('2026-08-01T09:00:00.000Z');
  await paulSetsDays();
  const gift = await call(K().paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until: '2026-11-20' });
  setDay(K(), '2026-08-02');
  await takeAt(pathIn(K(), gift), K().marie);
  return gift;
}

const shared = (s: Station, includeClosed = false) => call(s.app, 'portfolio.workload', { period: 'week', includeClosed });
const claireOf = (w: any) => w.groups[0].resources.find((r: any) => r.resource === 'Claire');
const cellsOf = (w: any): [string, number][] => claireOf(w).cells.map((c: any) => [c.period, c.load]);
const ONGLET = (s: Station) => call(s.app, 'finance.workload', { projectId: P() });
const ongletCells = (w: any): [string, number][] => w.resources.find((r: any) => r.resource === 'Claire').cells.map((c: any) => [c.period, c.load]);
const explained = (w: any): string[] => w.explanations.filter((e: string) => e.startsWith('Projet emprunté'));

describe('CAL-l 5 : charge partagée d’un projet emprunté (serveur)', () => {
  it('5.1 chez Marie, la charge partagée du projet emprunté égale son onglet « Charge », cellule à cellule (10 et 0, jamais 5 et 5) ; l’explication est dite ; sous le nom, les jours de l’espace de Marie [rouge attendu]', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await lentToMarie();
    const onglet = await ONGLET(K().marie);
    expect(ongletCells(onglet)).toEqual([['2026-08-03', 10], ['2026-08-10', 0]]);
    const w = await shared(K().marie);
    expect(cellsOf(w)).toEqual([['2026-08-03', 10], ['2026-08-10', 0]]);
    expect(cellsOf(w)).toEqual(ongletCells(onglet));
    expect(explained(w)).toEqual([PHRASE_CARRIED]);
    // Les jours dits sous le nom sont ceux de l'espace de Marie (rien de réglé chez elle), pas les jours portés.
    expect(claireOf(w).days).toEqual({ origin: 'default', person: null });
  });

  it('5.1b QL-5 hors du cas dégénéré : Marie note Claire absente les 13 et 14 août et saisit une capacité ; la charge du projet emprunté reste celle des jours portés (10 et 0, jamais celle de Marie), la capacité et les jours dits sont ceux de l’espace de Marie [rouge attendu]', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await lentToMarie();
    const marie = K().marie.app;
    await call(marie, 'workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [span('2026-08-13', '2026-08-14')], worked: [] });
    await call(marie, 'portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 5 });
    const onglet = await ONGLET(K().marie);
    expect(ongletCells(onglet)).toEqual([['2026-08-03', 10], ['2026-08-10', 0]]);
    const w = await shared(K().marie);
    // Charge : les jours portés et eux seuls (ni l'absence notée par Marie, ni ses jours) ; cellule à cellule comme l'onglet.
    expect(cellsOf(w)).toEqual([['2026-08-03', 10], ['2026-08-10', 0]]);
    expect(cellsOf(w)).toEqual(ongletCells(onglet));
    // Capacité : celle de l'espace de Marie, réduite de ses deux jours d'absence (3 sur 5 la semaine du 10) ; la semaine du 3, période pleine : pas de capacité de cellule.
    expect(claireOf(w).capacity).toBe(5);
    expect(claireOf(w).cells[0].capacity).toBeUndefined();
    expect(claireOf(w).cells[1].capacity).toBe(3);
    // Jours dits sous le nom : la personne de l'espace de Marie.
    expect(claireOf(w).days).toEqual({ origin: 'person', person: 'Claire' });
    expect(explained(w)).toEqual([PHRASE_CARRIED]);
  });

  it('5.2 chez Paul, ses jours : mêmes cellules, aucune phrase de projet emprunté [témoin : vert avant et après]', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await lentToMarie();
    const w = await shared(K().paul);
    expect(cellsOf(w)).toEqual([['2026-08-03', 10], ['2026-08-10', 0]]);
    expect(claireOf(w).days).toEqual({ origin: 'person', person: 'Claire' });
    expect(explained(w)).toEqual([]);
  });

  it('5.3 copie illisible : jours du calendrier pour ce projet seul, avec la phrase ; les autres projets de Marie gardent ses jours [rouge attendu]', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await lentToMarie();
    // Un projet de Marie, avec le même élément pour Claire : il se compte avec les jours de l'espace de Marie (5 et 5).
    const own = await call(K().marie.app, 'projects.create', { name: 'Chez Marie', methodKey: 'exemple.demenagement' });
    await call(K().marie.app, 'items.create', { projectId: own.id, typeKey: 'action', title: 'Cloisons de Marie', fields: { responsable: 'Claire', debut: '2026-08-07', echeance: '2026-08-10', charge: 10 } });
    dbOf(K().marie).exec(`UPDATE ${COPIES} SET data = '{"motif":"congé"}' WHERE kind = 'person'`);
    const w = await shared(K().marie);
    // Déménagement en jours du calendrier (7,5 et 2,5) + Chez Marie en lundi-vendredi (5 et 5).
    expect(cellsOf(w)).toEqual([['2026-08-03', 12.5], ['2026-08-10', 7.5]]);
    expect(claireOf(w).byProject.map((b: any) => [b.projectName, b.total])).toEqual([['Chez Marie', 10], [NAME, 10]]);
    expect(explained(w)).toEqual([PHRASE_UNREADABLE]);
    expect(JSON.stringify(w)).not.toContain('congé');
  });

  it('5.4 après « Rendre » (copie gardée) : toujours les jours portés, comme l’onglet « Charge » [rouge attendu]', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await lentToMarie();
    const back = await call(K().marie.app, 'projectfile.handBack', { projectId: P(), plain: true });
    expect(back.fileName).toBeTruthy();
    expect(sql(K().marie, `SELECT kind FROM ${COPIES} ORDER BY kind`).map((r: any) => r.kind)).toEqual(['person', 'team']);
    const w = await shared(K().marie, true);
    expect(cellsOf(w)).toEqual([['2026-08-03', 10], ['2026-08-10', 0]]);
    expect(explained(w)).toEqual([PHRASE_CARRIED]);
  });

  it('5.5a prêt d’avant la mise à jour (aucune copie) : jours de Marie [témoin : vert avant et après]', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await lentToMarie();
    dbOf(K().marie).exec(`DELETE FROM ${COPIES}`);
    const w = await shared(K().marie);
    expect(cellsOf(w)).toEqual([['2026-08-03', 5], ['2026-08-10', 5]]);
    expect(explained(w)).toEqual([]);
  });

  it('5.5b reprise sans accord (Marie reprend le projet donné à Léa) : les jours propres de Marie, jamais ceux de la copie reçue [témoin : vert avant et après]', async () => {
    kit = await relayKit({ lea: true, start: '2026-08-01T09:00:00.000Z' });
    K().paul.clock.set('2026-08-01T09:00:00.000Z');
    await paulSetsDays();
    const gift = await call(K().paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Léa', until: '2026-11-20' });
    setDay(K(), '2026-08-02');
    expect((await takeAt(pathIn(K(), gift), K().marie, 'Léa est absente')).mode).toBe('created');
    const w = await shared(K().marie);
    expect(cellsOf(w)).toEqual([['2026-08-03', 5], ['2026-08-10', 5]]);
    expect(explained(w)).toEqual([]);
  });

  it('5.6 aucune date de la copie dans la réponse : ni la fermeture du mercredi 19, ni les jours d’absence de Claire, ni motif, ni date d’élément [témoin : vert avant et après]', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await lentToMarie();
    const json = JSON.stringify(await shared(K().marie));
    for (const hidden of ['2026-08-19', '2026-08-11', '2026-08-12', '2026-08-13', '2026-08-14', '2026-08-07']) expect(json, hidden).not.toContain(hidden);
    // Les seules dates de la réponse sont les bornes des deux périodes (semaines du 3 et du 10 août).
    expect([...json.matchAll(/\d{4}-\d{2}-\d{2}/g)].map((m) => m[0]).filter((d) => !['2026-08-03', '2026-08-09', '2026-08-10', '2026-08-16'].includes(d))).toEqual([]);
  });

  it('5.8 lire n’écrit rien : empreinte de l’espace identique après la charge partagée [témoin : vert avant et après]', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await lentToMarie();
    const before = spaceFingerprint(dbOf(K().marie));
    await shared(K().marie);
    await shared(K().marie, true);
    expect(spaceFingerprint(dbOf(K().marie))).toBe(before);
  });

  it('5.9 bornes de lecture, sans mesure de temps : deux projets prêtés et un projet propre → une lecture commune + une par projet prêté, un `carriedStateOf` par projet vu [rouge attendu]', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await lentToMarie();
    // Un second projet prêté par Paul, et un projet propre à Marie.
    const second = await call(K().paul.app, 'projects.create', { name: 'Archives', methodKey: 'exemple.demenagement' });
    await call(K().paul.app, 'items.create', { projectId: second.id, typeKey: 'action', title: 'Trier', fields: { responsable: 'Claire', debut: '2026-08-07', echeance: '2026-08-10', charge: 4 } });
    const gift2 = await call(K().paul.app, 'projectfile.give', { projectId: second.id, plain: true, to: 'Marie', until: '2026-11-20' });
    await takeAt(pathIn(K(), gift2), K().marie);
    const own = await call(K().marie.app, 'projects.create', { name: 'Chez Marie', methodKey: 'exemple.demenagement' });
    await call(K().marie.app, 'items.create', { projectId: own.id, typeKey: 'action', title: 'Cloisons de Marie', fields: { responsable: 'Claire', debut: '2026-08-07', echeance: '2026-08-10', charge: 10 } });
    const calendars = vi.spyOn(workcalRead, 'readCalendars');
    const states = vi.spyOn(workcalRead, 'carriedStateOf');
    const w = await shared(K().marie);
    // Les trois projets sont vus et comptés (le compte n'est pas vide par accident).
    expect(claireOf(w).byProject.map((b: any) => b.projectName).sort()).toEqual(['Archives', 'Chez Marie', NAME]);
    const withProject = calendars.mock.calls.filter((c) => (c[1] as { projectId?: string } | undefined)?.projectId !== undefined);
    const common = calendars.mock.calls.filter((c) => (c[1] as { projectId?: string } | undefined)?.projectId === undefined);
    // Une lecture commune pour l'appel ; une de plus par projet tenu par un prêt (jamais pour le projet propre) ; un `carriedStateOf` par projet vu.
    expect(common).toHaveLength(1);
    expect(withProject.map((c) => (c[1] as { projectId: string }).projectId).sort()).toEqual([P(), second.id].sort());
    expect(calendars).toHaveBeenCalledTimes(3);
    expect(states.mock.calls.map((c) => c[1]).sort()).toEqual([P(), second.id, own.id].sort());
  });
});

/* ------------------------------------------------------------------------------------------------------ 5.7 : en équipe, la copie ne sert jamais */

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readProject = (projectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'project', projectId } });
const readObject = (objectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'object', objectId } });

async function member(app: BackendApp, ownerId: string, name: string, permissions: AccessPermission[]) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await app.call('access.selectAccount', { accountId: acc.id });
  return acc;
}

describe('CAL-l 5.7 : en équipe, une copie restée en base ne sert jamais', () => {
  it('5.7 réponse identique avec ou sans la copie (copie forgée : Claire absente toute la semaine du 10 mars 2031), pour l’administrateur, pour un lecteur de tout Beta et pour un lecteur d’un seul objet qui passe par le recalcul du filtre [témoin : vert avant et après]', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    const alpha = (await app.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id as string;
    const beta = (await app.call('projects.create', { name: 'Beta', methodKey: 'exemple.simple_pilotage' })).id as string;
    // Claire : 6 j du vendredi 7 au mardi 11 mars 2031 dans Beta (vendredi, lundi, mardi : 2 et 4), absente les 13 et 14 mars dans l'espace.
    const cloisons = (await app.call('items.create', { projectId: beta, typeKey: 'action', title: 'Cloisons', fields: { responsable: 'Claire', charge: 6, debut: '2031-03-07', echeance: '2031-03-11' } })).id as string;
    // Un second élément de Claire dans Beta, que le lecteur d’un seul objet ne lit pas : 5 j du lundi 10 au vendredi 14 mars (semaine du 10 : 4 + 5 = 9 pour qui lit tout, 4 pour qui ne lit que « Cloisons »).
    await app.call('items.create', { projectId: beta, typeKey: 'action', title: 'Cachée', fields: { responsable: 'Claire', charge: 5, debut: '2031-03-10', echeance: '2031-03-14' } });
    await app.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Étude', fields: { responsable: 'Eva', charge: 1, echeance: '2031-03-12' } });
    await app.call('workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [span('2031-03-13', '2031-03-14')], worked: [] });
    const owner = (await app.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
    const bea = await member(app, owner.id, 'Bea', [group('portfolio'), readProject(beta)]);
    const asOwner = async () => {
      await app.call('access.selectAccount', { accountId: owner.id });
      return JSON.stringify(await app.call('portfolio.workload', { period: 'week' }));
    };
    const asBea = async () => {
      await app.call('access.selectAccount', { accountId: bea.id });
      return JSON.stringify(await app.call('portfolio.workload', { period: 'week' }));
    };
    // Zoé : lit les groupes « portefeuille » et « projets » et le seul objet « Cloisons » ; ne lit ni « Cachée » ni « Étude » : sa réponse passe par le recalcul du filtre d'accès.
    const zoe = await member(app, owner.id, 'Zoé', [group('portfolio'), group('projects'), readObject(cloisons)]);
    const asZoe = async () => {
      await app.call('access.selectAccount', { accountId: zoe.id });
      return JSON.stringify(await app.call('portfolio.workload', { period: 'week' }));
    };
    const ownerBefore = await asOwner();
    const beaBefore = await asBea();
    const zoeBefore = await asZoe();
    const cellsIn = (json: string) => JSON.parse(json).groups[0].resources.find((r: any) => r.resource === 'Claire').cells.map((c: any) => [c.period, c.load]);
    // Contrôle : sans copie, Claire est comptée avec les jours de l'espace ; l'administrateur et le lecteur de tout Beta lisent « Cachée » (2 puis 9).
    for (const json of [ownerBefore, beaBefore]) expect(cellsIn(json)).toEqual([['2031-03-03', 2], ['2031-03-10', 9]]);
    // Le lecteur d'un seul objet a une réponse qui diffère de celle de l'administrateur (semaine du 10 : 4 contre 9) : le recalcul a bien tourné, et sans « Cachée ».
    expect(cellsIn(zoeBefore)).toEqual([['2031-03-03', 2], ['2031-03-10', 4]]);
    expect(zoeBefore).not.toBe(ownerBefore);
    // La copie forgée est laissée en base (comme après un passage d'un poste individuel à l'équipe) avec le relais « tenu par un prêt » qui la rendrait lisible ailleurs.
    const db = app.requireSession().db;
    db.exec(
      `INSERT INTO project_relays (id, project_id, role, kind, state, offer_id, opened_at) VALUES ('relais-sentinelle', '${beta}', 'holds', 'lend', 'open', 'offre-sentinelle', '2031-03-01T10:00:00.000Z')`,
    );
    const absent = JSON.stringify({ rhythm: null, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [] });
    db.exec(`INSERT INTO ${COPIES} (id, project_id, kind, name, data) VALUES ('copie-equipe', '${beta}', 'team', NULL, '${absent.replace(/'/g, "''")}')`);
    const person = JSON.stringify({ name: 'Claire', rhythm: null, off: [span('2031-03-10', '2031-03-14')], worked: [], rhythms: [], account: null });
    db.exec(`INSERT INTO ${COPIES} (id, project_id, kind, name, data) VALUES ('copie-claire', '${beta}', 'person', 'Claire', '${person.replace(/'/g, "''")}')`);
    expect(await asOwner()).toBe(ownerBefore);
    expect(await asBea()).toBe(beaBefore);
    expect(await asZoe()).toBe(zoeBefore);
  });
});
