/**
 * Chantier SEC, correctif E (conception §3.E) — `portfolio.overview` : le résumé de la dernière activité d'un projet
 * (`rows[].lastActivity.summary`) ne cite jamais un objet que le compte ne lit pas.
 *
 * Constat (sonde `sec-sonde-totaux`, cas T3, 2026-10-20) : le résumé d'un événement de lien résolvait les extrémités sur
 * tout l'espace, sans décision d'accès ; un compte qui lit tout le projet Alpha et son historique recevait la référence
 * et le titre d'un objet d'un autre projet qu'il ne lit pas. Variante intra-projet (hypothèse de la sonde, vérifiée
 * ici) : un lecteur de l'historique du projet qui ne lit pas chaque objet recevait « Modification : REF « titre » » d'un
 * objet caché. La synthèse étant gardée d'un appel à l'autre (EC-19), le compte fait désormais partie de la clé.
 *
 * Non-régressions : mode individuel, propriétaire et lecteur de tout en équipe reçoivent la même synthèse (`toEqual`,
 * résumé compris).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readProject = (projectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'project', projectId } });
const readType = (typeKey: string, projectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'type', typeKey, projectId } });
const readHistory = (projectId: string): AccessPermission => ({ grant: { kind: 'group', group: 'history', nature: 'read' }, scope: { kind: 'project', projectId } });
const today = '2026-10-20';

async function workspace() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  return app;
}

/** Compte créé par le propriétaire, rôle à ces permissions assigné sur tout l'espace, puis choisi sur le poste. */
async function member(app: BackendApp, ownerId: string, name: string, permissions: AccessPermission[]) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await app.call('access.selectAccount', { accountId: acc.id });
  return acc;
}
const summaryOf = async (app: BackendApp, projectId: string) => (await app.call('portfolio.overview', { today })).rows.find((r) => r.projectId === projectId)!.lastActivity?.summary;

/** Alpha (lu) dépend d'un livrable de Beta : dernier événement d'Alpha = création du lien (données : identifiants seuls). */
async function crossProject() {
  const app = await workspace();
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
  const down = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action Alpha' });
  const up = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Livrable SECRET-UPSTREAM' });
  await app.call('links.create', { projectId: alpha.id, fromId: down.id, toId: up.id, kind: 'depends_on' });
  const individual = await app.call('portfolio.overview', { today });
  const full = individual.rows.find((r) => r.projectId === alpha.id)!.lastActivity!.summary;
  expect(full).toContain('SECRET-UPSTREAM'); // le mode individuel cite les deux extrémités (inchangé)
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  return { app, alpha, beta, down, up, individual, full, owner };
}

describe('SEC E — portfolio.overview : la dernière activité ne cite pas un objet illisible', () => {
  it('T3 — lien vers l’objet d’un autre projet illisible : résumé neutre « Création d’un lien »', async () => {
    const w = await crossProject();
    await member(w.app, w.owner.id, 'Lou', [group('portfolio'), readProject(w.alpha.id)]);
    await expect(w.app.call('items.get', { id: w.up.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    // Lou lit tout Alpha et son historique (ligne rendue telle quelle par le filtre d'accès) : seul le résumé change.
    expect(await summaryOf(w.app, w.alpha.id)).toBe('Création d’un lien');
  }, 60_000);

  it('variante intra-projet — lecteur de l’historique qui ne lit que les actions : la modification d’une décision est résumée « Modification »', async () => {
    const app = await workspace();
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action lue' });
    const dec = await app.call('items.create', { projectId: alpha.id, typeKey: 'decision', title: 'Décision SECRET-INTRA' });
    await app.call('items.update', { id: dec.id, rev: dec.rev, title: 'Décision SECRET-INTRA modifiée' });
    expect(await summaryOf(app, alpha.id)).toBe(`Modification : ${dec.ref} « Décision SECRET-INTRA modifiée »`);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(app, owner.id, 'Tia', [group('portfolio'), readHistory(alpha.id), readType('action', alpha.id)]);
    expect(await summaryOf(app, alpha.id)).toBe('Modification');
    // Contrôle après la lecture sondée : le refus est inscrit à l'historique d'Alpha et en deviendrait la dernière activité.
    await expect(app.call('items.get', { id: dec.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  }, 60_000);

  it('cache par compte — propriétaire, puis Lou, puis propriétaire, sans écriture entre les appels : chacun son résumé', async () => {
    const w = await crossProject();
    const lou = await member(w.app, w.owner.id, 'Lou', [group('portfolio'), readProject(w.alpha.id)]);
    // Le choix d'un compte écrit dans la base (et invaliderait la synthèse gardée) ; un changement de profil du poste,
    // non : deux profils (paramètres de l'application, hors de la base) ont chacun leur compte choisi, puis on alterne.
    const p1 = w.app.profile();
    const p2 = { id: `${p1.id}-2`, name: 'Second profil' };
    const useProfile = (p: { id: string; name: string }) => w.app.settings.update((st) => void (st.profile = p));
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    useProfile(p2);
    await w.app.call('access.selectAccount', { accountId: lou.id });
    const stamp = () => w.app.requireSession().db.get<{ n: number }>('SELECT total_changes() AS n')!.n;
    const before = stamp();
    const as = async (p: { id: string; name: string }) => {
      useProfile(p);
      return summaryOf(w.app, w.alpha.id);
    };
    expect(await as(p1)).toBe(w.full); // propriétaire : aucun résumé masqué servi
    expect(await as(p2)).toBe('Création d’un lien'); // Lou : aucun résumé complet servi
    expect(await as(p1)).toBe(w.full);
    expect(await as(p2)).toBe('Création d’un lien');
    expect(stamp()).toBe(before); // aucune écriture entre les appels : seule la clé de la synthèse gardée les distingue
    useProfile(p1);
  }, 60_000);
});

describe('SEC E — non-régressions : synthèse inchangée pour qui lit tout', () => {
  it('propriétaire en équipe et lecteur de tout l’espace : synthèse égale au mode individuel (résumé compris)', async () => {
    const w = await crossProject();
    expect(await w.app.call('portfolio.overview', { today })).toEqual(w.individual);
    await member(w.app, w.owner.id, 'Tout', [group('projects'), group('portfolio'), group('history'), { grant: READ, scope: WS }]);
    expect(await w.app.call('portfolio.overview', { today })).toEqual(w.individual);
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    expect(await w.app.call('portfolio.overview', { today })).toEqual(w.individual);
  }, 60_000);

  it('mode individuel : résumés d’un objet et d’un lien du même projet inchangés', async () => {
    const app = await workspace();
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const a = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action A' });
    expect(await summaryOf(app, alpha.id)).toBe(`Création : ${a.ref} « Action A »`);
    const b = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action B' });
    await app.call('links.create', { projectId: alpha.id, fromId: a.id, toId: b.id, kind: 'depends_on' });
    expect(await summaryOf(app, alpha.id)).toBe(`Création d’un lien : ${a.ref} « Action A » dépend de ${b.ref} « Action B »`);
  }, 60_000);
});
