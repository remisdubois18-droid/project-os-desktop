/**
 * Un ordinateur a partagé un projet, puis un autre de la même personne le retire (D-533) : un administrateur qui redit ce retrait rend le projet à tous.
 * Rien d'autre ne le rend, et ce qui a suivi le retrait ne revient pas.
 */
import { realpathSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { ScopeKey } from '../../src/backend/modules/team/keys/scope-keys';
import { Membership } from '../../src/backend/modules/team/members/membership';
import { teamPort } from '../../src/backend/modules/team/members/ports';
import { openTeamTransport } from '../../src/backend/modules/team/transport/exchange';
import { teamScopeKey, type TeamAccess, type TeamAct, type TeamScope } from '../../src/core/contracts/team';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { admet, ana, dossier, equipeAssemblee, membre, ordinateur, passage, profil, renomme, soi, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();
const TEAM: TeamScope = { kind: 'team' };
const moi = (o: Ordinateur) => new Membership(o.s, o.coffre);
const etat = (o: Ordinateur) => moi(o).state()!;
const id = (o: Ordinateur) => soi(o).device_id;
const qui = (o: Ordinateur) => moi(o).self()!.member_id;
const cle = (o: Ordinateur) => moi(o).ring().current(etat(o), TEAM)!;
const envoie = (o: Ordinateur) => teamPort(o.s, 'log').send(openTeamTransport(o.s, { folder: dossier, real: realpathSync(dossier) }, { teamId: soi(o).team_id, deviceId: id(o) }), new AbortController().signal);
/** Écrit ces actes et les dépose, sans essai à blanc ni lecture du dossier : cet ordinateur ne dit avoir reçu que ce qu'il tenait déjà. */
async function ecrit(o: Ordinateur, acts: TeamAct[], key: ScopeKey = cle(o)): Promise<void> {
  o.marque();
  const m = moi(o);
  o.s.tx(() => void teamPort(o.s, 'log').write({ method: 'essai', acts, memberId: m.self()!.member_id, identity: m.identity(), key }));
  await envoie(o);
}
const cree = (o: Ordinateur, projectId: string, title: string) => o.call('items.create', { projectId, typeKey: 'action', title });
const projets = (...a: Ordinateur[]) => a.map((o) => etat(o).listProjects().length);
const retire = (cible: Ordinateur, scope?: TeamScope): TeamAct => ({ kind: 'device-remove', deviceId: id(cible), cut: scope ? { [teamScopeKey(scope)]: {} } : {} });

/** Bo a deux ordinateurs. Le premier partage un projet avec Ana et Cy ; le second ne l'apprend que si `recu`. */
async function partage({ recu = false, methodKey = 'builtin.simple' } = {}) {
  const [bo, bo2, cy] = [await ordinateur('Bo'), await ordinateur('Bo2'), await ordinateur('Cy')];
  if (methodKey !== 'builtin.simple') await bo.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  await admet(ana, bo);
  await admet(ana, cy);
  await tour(ana, bo, cy, ana, bo, cy);
  await admet(bo, bo2, false, (await membre(bo)).id);
  await tour(ana, bo, bo2, cy, ana, bo, bo2, cy);
  const modification: TeamAccess = { kind: 'profile', profileId: (await profil('Modification')).id };
  const projet = (await bo.call('projects.create', { name: 'Site', code: 'SITE', methodKey })).id;
  await bo.call('team.shareProject', { projectId: projet, access: [ana, cy].map((o) => ({ memberId: qui(o), access: modification })) });
  const fiche = (await cree(bo, projet, 'De Bo')).id;
  await tour(bo, ana, cy, ...(recu ? [bo2] : []), bo, ana, cy);
  return { bo, bo2, cy, projet, fiche, modification, scope: etat(ana).listProjects()[0]! };
}

it.each(['rien', 'le projet'])('le retrait citait %s : redit par un administrateur, le projet revient chez tous, se lit et s’écrit, et chez qui entre ensuite', async (cite) => {
  const { bo, bo2, cy, projet, scope, modification } = await partage({ methodKey: pilotageSimpleMethod().key });
  await cree(cy, projet, 'De Cy');
  await tour(cy, ana, cy, ana);
  await ecrit(bo2, [retire(bo, cite === 'rien' ? undefined : scope)]);
  await tour(ana, cy, ana, cy);
  await ana.call('team.removeDevice', { deviceId: id(bo2) });
  await tour(ana, cy, ana, cy);
  expect(projets(ana, cy)).toEqual([0, 0]);

  // L'écran d'un administrateur propose de le rendre, et nomme le projet ; celui des autres n'en dit rien.
  const rendre = async (o: Ordinateur) => (await o.equipe()).restorable.map((r) => [r.deviceId, r.projects.map((p) => p.name)]);
  expect(await rendre(ana)).toEqual([[id(bo), ['Site']]]);
  expect(await rendre(cy)).toEqual([]);
  await ana.call('team.removeDevice', { deviceId: id(bo) });
  expect(await rendre(ana)).toEqual([]);
  await tour(ana, cy, ana, cy);
  expect(projets(ana, cy)).toEqual([1, 1]);
  await cree(ana, projet, 'Ajout d’Ana');
  await cree(cy, projet, 'Ajout de Cy');
  const dan = await ordinateur('Dan');
  await admet(ana, dan);
  // Bo n'a plus d'ordinateur : Ana nomme un autre responsable avant d'ouvrir le projet à Dan.
  await ana.call('team.setAccess', { projectId: projet, memberId: qui(cy), access: { kind: 'owner' } });
  await ana.call('team.setAccess', { projectId: projet, memberId: qui(dan), access: modification });
  await tour(ana, cy, dan, ana, cy, dan);
  await cree(dan, projet, 'De Dan');
  await tour(dan, ana, cy, dan, ana, cy);
  for (const o of [ana, cy, dan]) {
    expect(await o.fiches(projet)).toEqual(['Ajout de Cy', 'Ajout d’Ana', 'De Bo', 'De Cy', 'De Dan']);
    expect(await passage(o)).toMatchObject({ problem: null, waiting: 0 });
  }
}, 240_000);

it('un administrateur qui n’a pas accès au projet le rend aussi ; rien ne se redit ensuite sans fin', async () => {
  const { bo, bo2, cy, projet } = await partage();
  const dan = await ordinateur('Dan');
  await admet(ana, dan, true);
  await cree(bo, projet, 'De Bo, ensuite');
  await tour(bo, cy, dan);
  await ecrit(bo2, [retire(bo)]);
  await tour(dan, cy, dan, cy);
  expect(projets(dan, cy)).toEqual([0, 0]);
  await dan.call('team.removeDevice', { deviceId: id(bo) });
  await tour(dan, cy, ana, dan, cy, ana, dan, cy, ana);
  const avant = moi(ana).ops().length;
  await tour(dan, cy, ana, dan, cy, ana);
  expect(moi(ana).ops()).toHaveLength(avant);
  await cree(cy, projet, 'De Cy');
  await tour(cy, ana, cy, ana);
  for (const o of [ana, cy]) expect(await o.fiches(projet)).toEqual(['De Bo', 'De Bo, ensuite', 'De Cy']);
  expect((await dan.equipe()).projects).toMatchObject([{ here: false }]);
}, 240_000);

it.each([true, false])('ce que l’ordinateur retiré écrit après que les administrateurs l’ont appris ne revient pas (partage connu du second : %s)', async (recu) => {
  const { bo, bo2, cy, projet, fiche, scope } = await partage({ recu });
  const dan = await ordinateur('Dan');
  await admet(ana, dan);
  await tour(bo, ana, cy, dan, bo, ana, cy, dan);
  const vieille = cle(bo);
  await ecrit(bo2, [retire(bo)]);
  await tour(ana, cy, dan, ana, cy, dan);
  expect(projets(ana)).toEqual([recu ? 1 : 0]);
  await ecrit(bo, [{ kind: 'project-share', project: scope }, { kind: 'access-set', project: scope, memberId: qui(dan), access: { kind: 'owner' }, cut: {} }], vieille);
  await tour(ana, cy, dan, ana, cy, dan);
  await ana.call('team.removeDevice', { deviceId: id(bo) });
  // Déposée juste après, avant même qu'un autre poste l'apprenne.
  await renomme(bo, fiche, 'Trop tard');
  await envoie(bo);
  for (let i = 0; i < 4; i++) await tour(ana, cy, dan);
  for (const o of [ana, cy, dan]) {
    expect([etat(o).listProjects(), etat(o).accessOf(scope, qui(dan)), etat(o).accessOf(scope, qui(cy)).kind]).toEqual([[scope], { kind: 'none' }, 'profile']);
  }
  for (const o of [ana, cy]) expect(await o.fiches(projet)).toEqual(['De Bo']);
}, 240_000);

it.each([
  ['après que l’administrateur a appris le retrait', false, ['De Bo']],
  ['avant le retrait, et reçu du second ordinateur seulement', true, ['De Bo', 'Ensuite']],
])('une fiche écrite %s : rendue seulement dans le second cas', async (_quand, avant, fiches) => {
  const { bo, bo2, cy, projet } = await partage({ recu: true });
  if (avant) {
    await cree(bo, projet, 'Ensuite');
    await tour(bo, bo2);
  }
  await bo2.call('team.removeDevice', { deviceId: id(bo) });
  await tour(bo2, ana, cy, bo2, ana, cy);
  if (!avant) {
    await cree(bo, projet, 'Ensuite');
    await envoie(bo);
    // Reçue par tous, elle attend chez eux ; le retrait redit ne la rend pas.
    await tour(ana, cy, ana, cy);
  }
  await ana.call('team.removeDevice', { deviceId: id(bo) });
  for (let i = 0; i < 4; i++) await tour(ana, cy, bo2);
  // Ce qui reste écarté l'est à raison : l'écran ne propose plus rien.
  expect((await ana.equipe()).restorable).toEqual([]);
  for (const o of [ana, cy, bo2]) expect(await o.fiches(projet)).toEqual(fiches);
}, 240_000);

it.each([
  ['admis après le retrait', 'un autre, à jour, rend tout'],
  ['éteint pendant ce temps', 'un autre, à jour, rend tout'],
  ['admis après le retrait', 'il répond que rien n’a été volé'],
  ['éteint pendant ce temps', 'il répond que rien n’a été volé'],
])('un administrateur %s ne rend rien d’office et n’efface rien ; %s', async (cas, issue) => {
  const { bo, bo2, cy, projet } = await partage();
  const dan = await ordinateur('Dan');
  if (cas !== 'admis après le retrait') await admet(ana, dan, true);
  await cree(bo, projet, 'Ensuite');
  await tour(bo, ana, cy);
  await ecrit(bo2, [retire(bo)]);
  await tour(ana, cy, ana, cy);
  if (cas === 'admis après le retrait') await admet(ana, dan, true);
  await tour(dan, ana, cy, dan);
  const avant = moi(dan).ops().length;
  await expect(dan.call('team.removeDevice', { deviceId: id(bo) })).rejects.toMatchObject({ code: 'CONFLICT', details: { reason: 'teamBehind' } });
  expect(moi(dan).ops()).toHaveLength(avant);
  expect((await dan.equipe()).restorable).toMatchObject([{ deviceId: id(bo), late: true, projects: [{}] }]);
  expect((await ana.equipe()).restorable).toMatchObject([{ deviceId: id(bo), late: false, projects: [{ name: 'Site' }] }]);
  if (issue === 'un autre, à jour, rend tout') await ana.call('team.removeDevice', { deviceId: id(bo) });
  else await dan.call('team.removeDevice', { deviceId: id(bo), notStolen: true });
  for (let i = 0; i < 3; i++) await tour(ana, dan, cy);
  expect([(await ana.equipe()).restorable, (await dan.equipe()).restorable]).toEqual([[], []]);
  for (const o of [ana, cy]) expect(await o.fiches(projet)).toEqual(['De Bo', 'Ensuite']);
}, 240_000);

it.each([true, false])('seul administrateur, en retard : il répond que rien n’a été volé, et rend ce qu’il a reçu alors, pas la suite (partage connu du second : %s)', async (recu) => {
  const { bo, bo2, cy, projet } = await partage({ recu });
  await cree(bo, projet, 'Ensuite');
  await envoie(bo);
  await ecrit(bo2, [retire(bo)]);
  await tour(ana, cy, ana, cy);
  await expect(ana.call('team.removeDevice', { deviceId: id(bo) })).rejects.toMatchObject({ details: { reason: 'teamBehind' } });
  await expect(bo2.call('team.removeDevice', { deviceId: id(bo), notStolen: true })).rejects.toBeDefined();
  await ana.call('team.removeDevice', { deviceId: id(bo), notStolen: true });
  await cree(bo, projet, 'Après la réponse');
  await envoie(bo);
  for (let i = 0; i < 4; i++) await tour(ana, cy, bo2);
  for (const o of [ana, cy]) expect(await o.fiches(projet)).toEqual(['De Bo', 'Ensuite']);
  // La réponse est dans l'acte signé, une seule fois : aucun poste ne la redit en complétant.
  expect(moi(cy).ops().flatMap((op) => op.acts.filter((act) => act.kind === 'device-remove' && act.notStolen).map(() => op.deviceId))).toEqual([id(ana)]);
  expect(etat(ana).listDevices().find((d) => d.device.id === id(bo))?.removed).toBeTruthy();
}, 240_000);

it('la même réponse vaut pour un ordinateur que la personne avait inscrit elle-même', async () => {
  const { bo, bo2, cy, modification } = await partage({ recu: true });
  const projet = (await bo2.call('projects.create', { name: 'Autre', code: 'AUTRE', methodKey: 'builtin.simple' })).id;
  await bo2.call('team.shareProject', { projectId: projet, access: [ana, cy].map((o) => ({ memberId: qui(o), access: modification })) });
  await tour(bo2, ana, cy, bo2, ana, cy);
  await cree(bo2, projet, 'Ensuite');
  await envoie(bo2);
  await ecrit(bo, [retire(bo2)]);
  await tour(ana, cy, ana, cy);
  expect((await ana.equipe()).restorable).toMatchObject([{ deviceId: id(bo2), late: true }]);
  await ana.call('team.removeDevice', { deviceId: id(bo2), notStolen: true });
  for (let i = 0; i < 4; i++) await tour(ana, cy);
  for (const o of [ana, cy]) expect(await o.fiches(projet)).toEqual(['Ensuite']);
}, 240_000);

it.each(['à jour', 'éteint'])('la personne part, l’administrateur était %s : le projet se ferme aux ordinateurs partis', async (cas) => {
  const { bo, bo2, cy, projet } = await partage({ recu: true });
  await cree(bo, projet, 'Avant');
  await envoie(bo);
  await tour(bo2, cy, ...(cas === 'à jour' ? [ana] : []));
  await bo2.call('team.removeMember', { memberId: qui(bo) });
  await passage(bo2);
  for (let i = 0; i < 3; i++) await tour(ana, cy);
  await cree(bo, projet, 'Après');
  await envoie(bo);
  for (let i = 0; i < 3; i++) await tour(ana, cy);
  for (const o of [ana, cy]) expect(await o.fiches(projet)).toEqual(['Avant', 'De Bo']);
  expect(etat(ana).openCuts().filter((c) => c.deviceId === id(bo))).toEqual([]);
}, 240_000);

it('ce que cite un ordinateur lui-même retiré ne compte pas dans le projet rendu', async () => {
  const { bo, bo2, cy, projet, scope } = await partage({ recu: true });
  const bo3 = await ordinateur('Bo3');
  await admet(bo, bo3, false, qui(bo));
  await tour(bo, bo2, bo3, ana, cy, bo, bo2, bo3, ana, cy);
  const vieille = cle(bo3);
  for (const o of [bo, bo3]) await bo2.call('team.removeDevice', { deviceId: id(o) });
  await tour(bo2, ana, cy, bo2, ana, cy);
  await cree(bo, projet, 'Trop tard');
  await envoie(bo);
  await ecrit(bo3, [{ kind: 'device-remove', deviceId: id(bo), cut: { [teamScopeKey(scope)]: { [id(bo)]: { seq: 999, sha256: 'a'.repeat(64) } } } }], vieille);
  await tour(ana, cy, ana, cy);
  await ana.call('team.removeDevice', { deviceId: id(bo) });
  for (let i = 0; i < 4; i++) await tour(ana, cy, bo2);
  for (const o of [ana, cy, bo2]) expect(await o.fiches(projet)).toEqual(['De Bo']);
}, 240_000);

it.each([true, false])('un partage arrêté par la personne le reste, même rouvert après son retrait (partage et arrêt connus du second : %s)', async (recu) => {
  const { bo, bo2, cy, projet, scope } = await partage({ recu });
  await bo.call('team.unshareProject', { projectId: projet });
  await tour(bo, ana, cy, ...(recu ? [bo2] : []), bo, ana, cy);
  const vieille = cle(bo);
  await ecrit(bo2, [retire(bo)]);
  await tour(ana, cy, ana, cy);
  await ecrit(bo, [{ kind: 'project-share', project: scope }], vieille);
  await tour(ana, cy, ana, cy);
  await ana.call('team.removeDevice', { deviceId: id(bo) });
  for (let i = 0; i < 4; i++) await tour(ana, cy);
  expect(projets(ana, cy)).toEqual([0, 0]);
}, 240_000);

it.each(['le second ordinateur s’en va', 'la personne est retirée'])('un retrait que les postes complètent d’eux-mêmes ne rend rien : %s', async (cas) => {
  const { bo, bo2, cy, projet, scope } = await partage();
  const vieille = cle(bo2);
  await ecrit(bo2, [retire(bo)]);
  await tour(ana, cy, ana, cy);
  if (cas.startsWith('le second')) await ecrit(bo2, [retire(bo2)], vieille);
  else await ana.call('team.removeMember', { memberId: qui(bo) });
  for (let i = 0; i < 4; i++) await tour(ana, cy);
  expect(projets(ana, cy)).toEqual([0, 0]);
  if (!cas.startsWith('le second')) return;
  // Un poste a signé le retrait à la place de Bo : Ana peut encore le redire elle-même.
  expect(moi(ana).ops().some((op) => op.deviceId === id(ana) && op.acts.some((act) => act.kind === 'device-remove' && act.deviceId === id(bo)))).toBe(true);
  await ana.call('team.removeDevice', { deviceId: id(bo) });
  await tour(ana, cy, ana, cy);
  expect([etat(ana).listProjects(), await cy.fiches(projet)]).toEqual([[scope], ['De Bo']]);
}, 240_000);
