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
 *
 * Reprise après relecture (2026-10-20, AC-3 et MI-1, sondes S3a et S4) : la décision porte sur l'objet, pas sur son
 * projet (LECTEUR DE LA FICHE) ; la charge D8 d'une extrémité de remplacement suit la règle L5-5 / Q-13 — citée à qui lit
 * le projet du lien, comme `portfolio.dependencies` la lui sert, et non citée à un lecteur de l'historique qui ne lit pas
 * la fiche du projet (CHARGE D8). Défauts injectés rendus rouges : décision au niveau du projet de l'objet, charge citée
 * sans décision, charge refusée au lecteur du projet du lien.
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
const readAll: AccessPermission = { grant: READ, scope: WS };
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

describe('SEC E — décision sur l’objet et charge D8 (reprise après relecture, AC-3 et MI-1)', () => {
  it('LECTEUR DE LA FICHE — lit la fiche de Beta (« Lire un projet ») sans lire l’objet amont : résumé neutre', async () => {
    const w = await crossProject();
    await member(w.app, w.owner.id, 'Lou', [group('projects'), group('portfolio'), readProject(w.alpha.id), readType('decision', w.beta.id)]);
    await w.app.call('projects.get', { id: w.beta.id });
    await expect(w.app.call('items.get', { id: w.up.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await summaryOf(w.app, w.alpha.id)).toBe('Création d’un lien');
  }, 60_000);

  /** Alpha dépend d'un objet de Beta absent du poste : lien et extrémité de remplacement (charge D8) posés comme par le point. */
  async function withCharge() {
    const app = await workspace();
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    const down = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action Alpha' });
    const s = app.requireSession();
    s.db.run(`INSERT INTO links (id, project_id, from_id, to_id, kind, created_at, created_by) VALUES ('l-posed', ?, ?, 'objet-de-b', 'depends_on', '2026-10-08T00:00:00Z', 'Point')`, alpha.id, down.id);
    s.db.run(
      `INSERT INTO link_ends (link_id, item_id, project_id, ref, title, state_label, category, deleted, computed_at)
       VALUES ('l-posed', 'objet-de-b', ?, 'B-12', 'Charge SECRET-D8', 'En cours', 'active', 0, '2026-10-08T12:00:00Z')`,
      beta.id,
    );
    s.tx(() => s.record({ projectId: alpha.id, entityKind: 'link', entityId: 'l-posed', action: 'created', data: { fromId: down.id, toId: 'objet-de-b', kind: 'depends_on', toProjectId: beta.id } }));
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect(await summaryOf(app, alpha.id)).toContain('« Charge SECRET-D8 »'); // propriétaire : cité, marqué
    return { app, alpha, beta, owner };
  }

  it('CHARGE D8 — lecteur d’Alpha (projet du lien) : charge citée dans le résumé, comme dans portfolio.dependencies', async () => {
    const w = await withCharge();
    await member(w.app, w.owner.id, 'Lou', [group('portfolio'), readProject(w.alpha.id)]);
    await expect(w.app.call('projects.get', { id: w.beta.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const summary = await summaryOf(w.app, w.alpha.id);
    expect(summary).toContain('B-12 « Charge SECRET-D8 »');
    expect(summary).toMatch(/^Création d’un lien : /);
    const dep = await w.app.call('portfolio.dependencies', { today, projectId: w.alpha.id });
    expect(JSON.stringify(dep)).toContain('Charge SECRET-D8'); // même charge servie par le lien (L5-5)
  }, 60_000);

  it('CHARGE D8 — lecteur de l’historique et des actions d’Alpha qui ne lit pas la fiche d’Alpha : charge non citée (repli neutre)', async () => {
    const w = await withCharge();
    await member(w.app, w.owner.id, 'Tia', [group('portfolio'), readHistory(w.alpha.id), readType('action', w.alpha.id)]);
    // Le filtre d'accès rend le résumé du module tel quel (historique lu) ; l'extrémité aval (action d'Alpha) est lue :
    // seule la décision sur la charge neutralise le résumé.
    expect(await summaryOf(w.app, w.alpha.id)).toBe('Création d’un lien');
    // Contrôle après la lecture sondée : le refus est inscrit à l'historique d'Alpha et en deviendrait la dernière activité.
    await expect(w.app.call('projects.get', { id: w.alpha.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  }, 60_000);

  it('CHARGE D8 — lecteur de tout l’espace : charge citée (résumé égal à celui du propriétaire)', async () => {
    const w = await withCharge();
    const ownerSummary = await summaryOf(w.app, w.alpha.id);
    await member(w.app, w.owner.id, 'Wil', [group('portfolio'), group('history'), readAll]);
    expect(await summaryOf(w.app, w.alpha.id)).toBe(ownerSummary);
  }, 60_000);
});

describe('SEC E — non-régressions : synthèse inchangée pour qui lit tout', () => {
  it('propriétaire en équipe et lecteur de tout l’espace : synthèse égale au mode individuel (résumé compris)', async () => {
    const w = await crossProject();
    expect(await w.app.call('portfolio.overview', { today })).toEqual(w.individual);
    await member(w.app, w.owner.id, 'Tout', [group('projects'), group('portfolio'), group('history'), readAll]);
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
