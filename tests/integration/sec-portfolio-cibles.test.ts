/**
 * Chantier SEC, correctif D — `portfolio.targets` : la décision de lecture précède la limite.
 *
 * Constat (sondes du chantier SEC, `docs/chantiers/SEC-fuites-modules.md`, 2026-10-20) : le module coupait la liste des
 * candidats à `limit` (50 par défaut) **avant** le filtre d'accès. Un compte qui ne lit pas certains objets recevait
 * moins de cibles lisibles qu'il n'en existe et, en faisant varier `limit` ou `query`, apprenait combien d'objets
 * illisibles précèdent le premier qu'il lit, et si un objet illisible (ou un projet illisible) porte un texte donné.
 *
 * Règle vérifiée : la réponse d'un compte est celle qu'il recevrait si les objets qu'il ne lit pas n'existaient pas —
 * les cibles lisibles du mode individuel, dans leur ordre, coupées à `limit`. Non-régressions : mode individuel,
 * propriétaire et lecteur de tout l'espace en équipe rendent exactement la liste d'avant (`toEqual`).
 *
 * Chaque chemin de décision est exercé — raccourci « type » (Ivo), décision objet par objet sous règle « @moi » et portée
 * « objet » (DÉCISION PAR OBJET), projets dont le compte lit des objets sans « Lire un projet » (PROJET SANS FICHE), y
 * compris le projet demandé lui-même (PROJET DEMANDÉ SANS FICHE). Défauts injectés rendus rouges : décision objet
 * toujours refusée, décision au type seulement, projets non lus gardés dans le parcours, projet demandé gardé sans
 * « Lire un projet ».
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { accessService } from '../../src/backend/modules/access';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { DependencyTarget } from '../../src/core/contracts/api/portfolio';
import type { Actor } from '../../src/core/contracts/entities';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const WRITE: AccessPermission['grant'] = { kind: 'nature', nature: 'write' };
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readType = (typeKey: string): AccessPermission => ({ grant: READ, scope: { kind: 'type', typeKey } });
const readProject = (projectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'project', projectId } });
const readObject = (objectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'object', objectId } });
/** Lecture de tout l'espace, sous la règle « responsable = @moi » : décision objet par objet (aucun raccourci). */
const mine = { grant: READ, scope: WS, rule: { op: 'eq', field: 'responsable', value: '@moi' } } as AccessPermission;
const profileOf = (app: BackendApp): Actor => (app as unknown as { profile: () => Actor }).profile();

async function member(app: BackendApp, ownerId: string, name: string, permissions: AccessPermission[]) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await app.call('access.selectAccount', { accountId: acc.id });
  return acc;
}
async function workspace() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  return app;
}
const ids = (l: DependencyTarget[]) => l.map((t) => t.itemId);

/**
 * Projet « Beta » : `nHidden` actions (illisibles pour Ivo, type `action` trié avant `decision`) puis deux décisions
 * lisibles. Ivo lit le type `decision` (et l'écrit), rien d'autre parmi les objets.
 */
async function setup(nHidden: number, extraHidden: string[] = []) {
  const app = await workspace();
  const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
  const hidden: string[] = [];
  for (let i = 0; i < nHidden; i++) hidden.push((await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: `Action cachée ${i}` })).id);
  for (const title of extraHidden) hidden.push((await app.call('items.create', { projectId: beta.id, typeKey: 'action', title })).id);
  const r1 = await app.call('items.create', { projectId: beta.id, typeKey: 'decision', title: 'Décision lisible 1' });
  const r2 = await app.call('items.create', { projectId: beta.id, typeKey: 'decision', title: 'Décision lisible 2' });
  const targets = (extra: { limit?: number; query?: string } = {}) => app.call('portfolio.targets', { projectId: beta.id, ...extra });
  // Mode individuel, sans limite effective : liste complète du module, ordre de référence.
  const full = await targets({ limit: 200 });
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  await member(app, owner.id, 'Ivo', [group('projects'), group('portfolio'), readType('decision'), { grant: WRITE, scope: { kind: 'type', typeKey: 'decision' } }]);
  for (const h of hidden.slice(0, 1)) await expect(app.call('items.get', { id: h })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  await app.call('items.get', { id: r1.id });
  const readable = new Set([r1.id, r2.id]);
  /** Ce que le compte devrait recevoir si les objets illisibles n'existaient pas. */
  const expected = (limit: number, list: DependencyTarget[] = full) => list.filter((t) => readable.has(t.itemId)).slice(0, limit);
  return { app, beta, hidden, r1, r2, targets, full, readable, expected, owner };
}

describe('SEC D — portfolio.targets : la limite compte les seules cibles lisibles', () => {
  it('LIMITE — 60 objets illisibles avant 2 lisibles : la limite par défaut (50) rend les 2 cibles lisibles', async () => {
    const s = await setup(60);
    expect(s.full).toHaveLength(62);
    expect(await s.targets()).toEqual(s.expected(50));
    expect(await s.targets({ limit: 100 })).toEqual(s.expected(100)); // limite passée par l'écran (DependenciesTab.tsx)
  }, 120_000);

  it('POSITION — 3 objets illisibles avant les lisibles : le nombre rendu pour limit = 1..5 ne dépend pas d’eux', async () => {
    const s = await setup(3);
    const counts: number[] = [];
    for (let l = 1; l <= 5; l++) counts.push((await s.targets({ limit: l })).length);
    expect(counts).toEqual([1, 2, 2, 2, 2]);
    expect(await s.targets({ limit: 5 })).toEqual(s.expected(5));
  }, 120_000);

  it('CONTENU (via query + limit) — un objet illisible titré « SECRET-CIBLE » ne masque pas un leurre lisible qui correspond aussi', async () => {
    const s = await setup(0, ['Action SECRET-CIBLE']);
    // Le compte (écriture du type `decision`) crée lui-même un leurre lisible portant le texte à sonder, et un témoin.
    const leurre = await s.app.call('items.create', { projectId: s.beta.id, typeKey: 'decision', title: 'Décision secret-cible leurre' });
    const temoin = await s.app.call('items.create', { projectId: s.beta.id, typeKey: 'decision', title: 'Décision absent-xyz leurre' });
    expect(ids(await s.targets({ query: 'absent-xyz', limit: 1 }))).toEqual([temoin.id]);
    // Sans fuite, la réponse est le leurre (seul objet lisible qui correspond) ; vide = un objet illisible correspond.
    expect(ids(await s.targets({ query: 'secret-cible', limit: 1 }))).toEqual([leurre.id]);
  }, 120_000);

  it('PROJET ILLISIBLE — les objets d’un projet que le compte ne lit pas n’évincent pas ceux d’un projet lisible', async () => {
    const app = await workspace();
    const zeta = await app.call('projects.create', { name: 'Zeta', methodKey: 'builtin.simple' });
    const kappa = await app.call('projects.create', { name: 'Kappa SECRET-PROJET', methodKey: 'builtin.simple' });
    const mu = await app.call('projects.create', { name: 'Mu', methodKey: 'builtin.simple' });
    for (let i = 0; i < 55; i++) await app.call('items.create', { projectId: kappa.id, typeKey: 'action', title: `Kappa ${i}` });
    const m1 = await app.call('items.create', { projectId: mu.id, typeKey: 'action', title: 'Mu lisible' });
    const targets = (extra: { limit?: number; query?: string } = {}) => app.call('portfolio.targets', { projectId: zeta.id, ...extra });
    const full = await targets({ limit: 200 });
    expect(full).toHaveLength(56);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(app, owner.id, 'Ivo', [group('portfolio'), readProject(zeta.id), readProject(mu.id)]);
    await expect(app.call('projects.get', { id: kappa.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await targets()).toEqual(full.filter((t) => t.itemId === m1.id));
    // Le nom d'un projet illisible n'est pas sondable par `query` (texte comparé : référence, titre, projet, type).
    expect(await targets({ query: 'secret-projet', limit: 1 })).toEqual([]);
    expect(await targets({ query: 'mu', limit: 1 })).toEqual(full.filter((t) => t.itemId === m1.id));
  }, 120_000);

  it('ÉQUIVALENCE — compte partiel sur deux projets : liste du mode individuel filtrée aux objets lus puis coupée, pour limit 1..5 et 50 ; filtre d’accès sans effet', async () => {
    const app = await workspace();
    const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    const gamma = await app.call('projects.create', { name: 'Gamma', methodKey: 'builtin.simple' });
    for (let i = 0; i < 4; i++) await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: `Beta action ${i}` });
    for (let i = 0; i < 2; i++) await app.call('items.create', { projectId: beta.id, typeKey: 'decision', title: `Beta décision ${i}` });
    for (let i = 0; i < 3; i++) await app.call('items.create', { projectId: gamma.id, typeKey: 'action', title: `Gamma action ${i}` });
    for (let i = 0; i < 2; i++) await app.call('items.create', { projectId: gamma.id, typeKey: 'decision', title: `Gamma décision ${i}` });
    const full = await app.call('portfolio.targets', { projectId: beta.id, limit: 200 });
    expect(full).toHaveLength(11);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(app, owner.id, 'Ivo', [group('projects'), group('portfolio'), readType('decision')]);
    const readable = full.filter((t) => t.typeLabel !== full[0]!.typeLabel); // les décisions (le premier est une action)
    expect(readable).toHaveLength(4);
    for (const limit of [1, 2, 3, 4, 5, 50]) {
      const seen = await app.call('portfolio.targets', { projectId: beta.id, limit });
      expect(seen, `limit ${limit}`).toEqual(readable.slice(0, limit));
      // Le filtre d'accès (gardé) n'a plus rien à retirer.
      expect(accessService(app.requireSession()).filterResult('portfolio.targets', seen, profileOf(app))).toEqual(seen);
    }
    expect(await app.call('portfolio.targets', { projectId: beta.id })).toEqual(readable);
  }, 120_000);
});

describe('SEC D — chemins de décision', () => {
  it('DÉCISION PAR OBJET — règle « @moi » : la limite compte les seules cibles lues sous la règle (limit 1..3) ; filtre d’accès sans effet', async () => {
    const app = await workspace();
    const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    for (let i = 0; i < 4; i++) await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: `Zoé ${i}`, fields: { responsable: 'Zoé' } });
    const l1 = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Lou 1', fields: { responsable: 'Lou' } });
    const l2 = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Lou 2', fields: { responsable: 'Lou' } });
    const full = await app.call('portfolio.targets', { projectId: beta.id, limit: 200 });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(app, owner.id, 'Lou', [group('projects'), group('portfolio'), mine]);
    // Ni le type ni le projet ne sont lus sans condition : seule la décision objet par objet accorde les objets de Lou.
    await expect(app.call('items.get', { id: full[0]!.itemId })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await app.call('items.get', { id: l1.id });
    const readable = full.filter((t) => t.itemId === l1.id || t.itemId === l2.id);
    expect(readable).toHaveLength(2);
    for (const limit of [1, 2, 3]) {
      const seen = await app.call('portfolio.targets', { projectId: beta.id, limit });
      expect(ids(seen), `limit ${limit}`).toEqual(ids(readable.slice(0, limit)));
      expect(accessService(app.requireSession()).filterResult('portfolio.targets', seen, profileOf(app))).toEqual(seen);
    }
  }, 60_000);

  it('DÉCISION PAR OBJET — portée « objet » : l’unique objet lu est rendu avec limit 1, après trois objets illisibles du même type', async () => {
    const app = await workspace();
    const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    for (let i = 0; i < 3; i++) await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: `Caché ${i}` });
    const o = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Objet lu' });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(app, owner.id, 'Obi', [group('projects'), group('portfolio'), readObject(o.id)]);
    expect(ids(await app.call('portfolio.targets', { projectId: beta.id, limit: 1 }))).toEqual([o.id]);
    expect(ids(await app.call('portfolio.targets', { projectId: beta.id }))).toEqual([o.id]);
  }, 60_000);

  it('PROJET SANS FICHE — objets d’un projet lus par type, sans « Lire un projet » : ils ne comptent pas vers la limite', async () => {
    const app = await workspace();
    // Projets parcourus par nom après le projet demandé : Alpha (non lu) précède Gamma (lu).
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    const gamma = await app.call('projects.create', { name: 'Gamma', methodKey: 'builtin.simple' });
    const b = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Beta action' });
    for (let i = 0; i < 3; i++) await app.call('items.create', { projectId: alpha.id, typeKey: 'decision', title: `Alpha décision ${i}` });
    const g = await app.call('items.create', { projectId: gamma.id, typeKey: 'action', title: 'Gamma action' });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(app, owner.id, 'Tia', [group('portfolio'), readType('decision'), readProject(beta.id), readProject(gamma.id)]);
    await expect(app.call('projects.get', { id: alpha.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(ids(await app.call('portfolio.targets', { projectId: beta.id, limit: 2 }))).toEqual([b.id, g.id]);
    expect(ids(await app.call('portfolio.targets', { projectId: beta.id }))).toEqual([b.id, g.id]);
  }, 60_000);

  it('PROJET DEMANDÉ SANS FICHE — le projet demandé, dont le compte lit des objets par type sans « Lire un projet », est écarté comme les autres : réponse égale à la liste sans lui', async () => {
    const app = await workspace();
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    for (let i = 0; i < 3; i++) await app.call('items.create', { projectId: alpha.id, typeKey: 'decision', title: `Alpha décision ${i}` });
    const b1 = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Beta action 1' });
    const b2 = await app.call('items.create', { projectId: beta.id, typeKey: 'decision', title: 'Beta décision 2' });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(app, owner.id, 'Tia', [group('portfolio'), readType('decision'), readProject(beta.id)]);
    // Liste sans Alpha, dans l'ordre de référence (projet demandé d'abord : ici écarté, reste Beta).
    const without = [b1.id, b2.id];
    for (const limit of [1, 2, 3]) expect([limit, ids(await app.call('portfolio.targets', { projectId: alpha.id, limit }))]).toEqual([limit, without.slice(0, limit)]);
    expect(ids(await app.call('portfolio.targets', { projectId: alpha.id }))).toEqual(without);
    expect(ids(await app.call('portfolio.targets', { projectId: alpha.id, query: 'Alpha', limit: 1 }))).toEqual([]);
    // Contrôle après les appels sondés : la fiche d'Alpha n'est pas lue, ses décisions le sont (par type).
    await expect(app.call('projects.get', { id: alpha.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  }, 60_000);
});

describe('SEC D — non-régressions : réponse inchangée pour qui lit tout', () => {
  async function world() {
    const app = await workspace();
    const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const created: { id: string; projectId: string; typeKey: string }[] = [];
    for (let i = 0; i < 30; i++) created.push(await app.call('items.create', { projectId: beta.id, typeKey: i % 2 ? 'decision' : 'action', title: `Beta ${i}` }));
    for (let i = 0; i < 30; i++) created.push(await app.call('items.create', { projectId: alpha.id, typeKey: i % 3 ? 'action' : 'decision', title: `Alpha ${i}` }));
    const calls = [{}, { limit: 1 }, { limit: 7 }, { limit: 200 }, { query: 'alpha 1' }, { query: 'beta', limit: 3 }, { fromId: created[0]!.id, limit: 200 }];
    const run = () => Promise.all(calls.map((c) => app.call('portfolio.targets', { projectId: beta.id, ...c })));
    return { app, beta, alpha, created, run };
  }

  it('mode individuel : liste de référence (projet demandé d’abord, puis par nom ; type puis numéro), coupée à la limite', async () => {
    const w = await world();
    const all = await w.app.call('portfolio.targets', { projectId: w.beta.id, limit: 200 });
    expect(all).toHaveLength(60);
    // Ordre de référence reconstruit des objets créés : Beta (actions puis décisions), puis Alpha (actions puis décisions).
    const order = (projectId: string, types: string[]) =>
      types.flatMap((t) => w.created.filter((c) => c.projectId === projectId && c.typeKey === t).map((c) => c.id));
    expect(ids(all)).toEqual([...order(w.beta.id, ['action', 'decision']), ...order(w.alpha.id, ['action', 'decision'])]);
    expect(await w.app.call('portfolio.targets', { projectId: w.beta.id })).toEqual(all.slice(0, 50));
    expect(await w.app.call('portfolio.targets', { projectId: w.beta.id, limit: 7 })).toEqual(all.slice(0, 7));
    const q = await w.app.call('portfolio.targets', { projectId: w.beta.id, query: 'alpha 1', limit: 200 });
    expect(q).toEqual(all.filter((t) => /^Alpha 1/.test(t.title)));
  }, 120_000);

  it('équipe : le propriétaire et un lecteur de tout l’espace reçoivent exactement la réponse du mode individuel', async () => {
    const w = await world();
    const individual = await w.run();
    const owner = (await w.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect(await w.run()).toEqual(individual);
    await member(w.app, owner.id, 'Tout', [group('projects'), group('portfolio'), { grant: READ, scope: WS }]);
    expect(await w.run()).toEqual(individual);
    await w.app.call('access.selectAccount', { accountId: owner.id });
    expect(await w.run()).toEqual(individual);
  }, 120_000);
});
