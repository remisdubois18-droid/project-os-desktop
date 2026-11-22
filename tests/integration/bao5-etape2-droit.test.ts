/**
 * BAO-5 étape 2, relance 1 (réserve R1 de la relecture de niveau 3 ; D-267, question 6) contre le vrai serveur — la charge partagée du
 * portefeuille (`portfolio.workload`) **n'utilise les affectations d'un projet que si le compte lit « Budget et charge » de ce projet**
 * (`resources.project`, la même décision que la feuille de temps pour le prévu des autres). Sans ce droit sur un projet :
 *   - la charge de ce projet se répartit comme avant l'étape 2 (charge entière à la personne du champ) ;
 *   - ni nom ni part d'une personne affectée n'apparaît ;
 *   - changer les parts ne change pas la réponse du compte (oracle).
 * Chaque projet suit sa règle. Le reste à faire, lui, reste lu (il l'était déjà par `timesheets.summary`).
 * Les entrées du calcul sont observées (le vrai calcul tourne, enveloppé). Fins écrites loin (2031). Nombres écrits en dur.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { SharedWorkload } from '../../src/core/contracts/api/portfolio';
import * as portfolioWorkload from '../../src/core/portfolio/workload';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

// Le vrai calcul, enveloppé pour lire ses entrées (aucune réponse simulée).
vi.mock('../../src/core/portfolio/workload', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/core/portfolio/workload')>();
  return { ...real, computeSharedWorkload: vi.fn(real.computeSharedWorkload) };
});
const calls = () => vi.mocked(portfolioWorkload.computeSharedWorkload).mock.calls;
/** Ce que chaque projet d'un appel du calcul a reçu : éléments, éléments affectés, éléments à reste connu. */
const inputsOf = (call: Parameters<typeof portfolioWorkload.computeSharedWorkload>) =>
  Object.fromEntries(call[0].map((p) => [p.project.name, { items: p.items.map((i) => i.title).sort(), assigned: [...(p.assignments?.keys() ?? [])].sort(), remaining: [...(p.remaining?.keys() ?? [])].sort() }]));

const FAR = '2031-03-14';
const WS = { kind: 'workspace' } as const;
let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
  vi.mocked(portfolioWorkload.computeSharedWorkload).mockClear();
});

const denials = (a: BackendApp) => a.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'access_denial'")!.n;
const totals = (s: SharedWorkload) => s.groups.flatMap((g) => g.resources.map((r) => [r.resource, r.total, r.byProject.map((p) => [p.projectName, p.total])]));

/**
 * Alpha : « Serveurs » 10 j (Marie ; Marie 60 %, Paul 40 %) ; « Secret » 4 j (Marie ; Zoé 50 %) — Zoé n'apparaît que par cette part.
 * Beta  : « Recette » 2 j (Paul ; Marie 50 %) ; « Annexe » 3 j (Paul, sans affectation).
 * Aucun reste à faire : sans affectation lue, la réponse est celle d'avant l'étape 2.
 */
async function seeded() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const method = pilotageSimpleMethod();
  await a.call('methods.importDefinition', { definition: method });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: method.key, fields: {} });
  const beta = await a.call('projects.create', { name: 'Beta', methodKey: method.key, fields: {} });
  const action = (projectId: string, title: string, fields: Record<string, string | number>) => a.call('items.create', { projectId, typeKey: 'action', title, fields });
  const person = async (name: string) => (await a.call('people.add', { name })).people.find((p) => p.name === name)!.id;
  const marie = await person('Marie Durand');
  const paul = await person('Paul Petit');
  const zoe = await person('Zoé Cachée');
  const serveurs = await action(alpha.id, 'Serveurs', { responsable: 'Marie Durand', charge: 10, echeance: FAR });
  const secret = await action(alpha.id, 'Secret', { responsable: 'Marie Durand', charge: 4, echeance: FAR });
  const recette = await action(beta.id, 'Recette', { responsable: 'Paul Petit', charge: 2, echeance: FAR });
  const annexe = await action(beta.id, 'Annexe', { responsable: 'Paul Petit', charge: 3, echeance: FAR });
  await a.call('resources.assign', { projectId: alpha.id, itemId: serveurs.id, parts: [{ personId: marie, percent: 60 }, { personId: paul, percent: 40 }] });
  await a.call('resources.assign', { projectId: alpha.id, itemId: secret.id, parts: [{ personId: zoe, percent: 50 }] });
  await a.call('resources.assign', { projectId: beta.id, itemId: recette.id, parts: [{ personId: marie, percent: 50 }] });
  const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc Petit' })).currentAccount!;
  const as = (accountId: string) => a.call('access.selectAccount', { accountId });
  const member = async (name: string, permissions: AccessPermission[]) => {
    await as(admin.id);
    const acc = await a.call('access.createAccount', { name });
    const role = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await as(acc.id);
    return acc;
  };
  /** L'Administrateur fait un geste, puis le compte revient. */
  const byAdmin = async (backTo: string, f: () => Promise<unknown>) => {
    await as(admin.id);
    await f();
    await as(backTo);
  };
  const workload = () => a.call('portfolio.workload', { period: 'week' });
  return { a, alpha, beta, admin, member, as, byAdmin, workload, serveurs, secret, recette, annexe, marie, paul, zoe };
}
const group = (g: string, scope: AccessPermission['scope'] = WS): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope });
const object = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });
const inProject = (projectId: string) => ({ kind: 'project', projectId }) as const;
/** Le rôle sur mesure de la réserve R1 : il lit les projets, les éléments et le portefeuille, pas « Budget et charge ». */
const SANS_BUDGET = [group('projects'), group('items'), group('portfolio')];

describe('BAO-5 étape 2, relance 1 — sans « Budget et charge » sur un projet, la charge partagée n’utilise pas ses affectations', () => {
  it('rôle sur mesure sans le droit : charge entière à la personne du champ, aucun nom ni part d’une personne affectée, aucun refus inscrit', async () => {
    const s = await seeded();
    await s.member('Rose Sans Budget', SANS_BUDGET);
    await expect(s.a.call('resources.project', { projectId: s.alpha.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(s.a.call('finance.workload', { projectId: s.alpha.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const before = denials(s.a);
    vi.mocked(portfolioWorkload.computeSharedWorkload).mockClear();
    const seen = await s.workload();
    // Comme avant l'étape 2 : Marie 10 + 4 (Alpha), Paul 2 + 3 (Beta). Zoé n'existe pas pour ce compte.
    expect(totals(seen)).toEqual([
      ['Marie Durand', 14, [['Alpha', 14]]],
      ['Paul Petit', 5, [['Beta', 5]]],
    ]);
    expect(JSON.stringify(seen)).not.toContain('Zoé');
    expect(denials(s.a)).toBe(before);
    // Entrées du calcul : aucune affectation n'y entre, pour aucun projet.
    expect(calls().length).toBeGreaterThan(0);
    for (const call of calls()) {
      expect(inputsOf(call)).toEqual({ Alpha: { items: ['Secret', 'Serveurs'], assigned: [], remaining: [] }, Beta: { items: ['Annexe', 'Recette'], assigned: [], remaining: [] } });
    }
  }, 60_000);

  it('oracle : l’Administrateur change les parts des projets sans droit, la réponse du compte ne change pas', async () => {
    const s = await seeded();
    const acc = await s.member('Rose Sans Budget', SANS_BUDGET);
    const seen = await s.workload();
    await s.byAdmin(acc.id, () => s.a.call('resources.assign', { projectId: s.alpha.id, itemId: s.serveurs.id, parts: [{ personId: s.zoe, percent: 100 }] }));
    expect(await s.workload()).toEqual(seen);
    await s.byAdmin(acc.id, () => s.a.call('resources.assign', { projectId: s.alpha.id, itemId: s.secret.id, parts: [] }));
    await s.byAdmin(acc.id, () => s.a.call('resources.assign', { projectId: s.beta.id, itemId: s.annexe.id, parts: [{ personId: s.zoe, percent: 30 }, { personId: s.marie, percent: 70 }] }));
    expect(await s.workload()).toEqual(seen);
    // Et la réponse est celle de l'Administrateur une fois toutes les affectations retirées (« comme si elles n'existaient pas »).
    await s.as(s.admin.id);
    for (const [projectId, itemId] of [[s.alpha.id, s.serveurs.id], [s.beta.id, s.recette.id], [s.beta.id, s.annexe.id]] as const) {
      await s.a.call('resources.assign', { projectId, itemId, parts: [] });
    }
    expect(await s.workload()).toEqual(seen);
  }, 60_000);

  it('un compte qui a « Budget et charge » garde ses parts', async () => {
    const s = await seeded();
    await s.member('Luc Avec Budget', [...SANS_BUDGET, group('finance')]);
    await expect(s.a.call('resources.project', { projectId: s.alpha.id })).resolves.toBeDefined();
    // Serveurs : Marie 6, Paul 4. Secret : Zoé 2, le reste (2) à Marie. Recette : Marie 1, Paul 1. Annexe : Paul 3.
    expect(totals(await s.workload())).toEqual([
      ['Marie Durand', 9, [['Alpha', 8], ['Beta', 1]]],
      ['Paul Petit', 8, [['Alpha', 4], ['Beta', 4]]],
      ['Zoé Cachée', 2, [['Alpha', 2]]],
    ]);
  }, 60_000);

  it('deux projets, le droit sur Beta seulement : Beta garde ses parts, Alpha n’en a aucune ; l’oracle vaut pour Alpha seul', async () => {
    const s = await seeded();
    const acc = await s.member('Nina Beta', [...SANS_BUDGET, group('finance', inProject(s.beta.id))]);
    await expect(s.a.call('resources.project', { projectId: s.alpha.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(s.a.call('resources.project', { projectId: s.beta.id })).resolves.toBeDefined();
    const before = denials(s.a);
    vi.mocked(portfolioWorkload.computeSharedWorkload).mockClear();
    const seen = await s.workload();
    // Alpha comme avant l'étape 2 : Marie 14. Beta par part : Marie 1, Paul 1 + 3.
    expect(totals(seen)).toEqual([
      ['Marie Durand', 15, [['Alpha', 14], ['Beta', 1]]],
      ['Paul Petit', 4, [['Beta', 4]]],
    ]);
    expect(JSON.stringify(seen)).not.toContain('Zoé');
    expect(denials(s.a)).toBe(before);
    for (const call of calls()) {
      expect(inputsOf(call)).toEqual({ Alpha: { items: ['Secret', 'Serveurs'], assigned: [], remaining: [] }, Beta: { items: ['Annexe', 'Recette'], assigned: [s.recette.id], remaining: [] } });
    }
    await s.byAdmin(acc.id, () => s.a.call('resources.assign', { projectId: s.alpha.id, itemId: s.serveurs.id, parts: [{ personId: s.zoe, percent: 100 }] }));
    expect(await s.workload()).toEqual(seen);
    // Beta, lui, suit ses parts : Recette passe à Marie 100 %.
    await s.byAdmin(acc.id, () => s.a.call('resources.assign', { projectId: s.beta.id, itemId: s.recette.id, parts: [{ personId: s.marie, percent: 100 }] }));
    expect(totals(await s.workload())).toEqual([
      ['Marie Durand', 16, [['Alpha', 14], ['Beta', 2]]],
      ['Paul Petit', 3, [['Beta', 3]]],
    ]);
  }, 60_000);
});

describe('BAO-5 étape 2, relance 1 — même règle dans le recalcul du contrôle d’accès (lecture partielle)', () => {
  it('Alpha lu en partie sans le droit, Beta lu en entier avec le droit : Alpha sans part, Beta par part ; l’oracle vaut pour Alpha', async () => {
    const s = await seeded();
    const acc = await s.member('Basile Partiel', [group('projects'), group('portfolio'), object(s.serveurs.id), { grant: { kind: 'nature', nature: 'read' }, scope: inProject(s.beta.id) }]);
    await expect(s.a.call('items.get', { id: s.secret.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(s.a.call('resources.project', { projectId: s.alpha.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(s.a.call('resources.project', { projectId: s.beta.id })).resolves.toBeDefined();
    const before = denials(s.a);
    vi.mocked(portfolioWorkload.computeSharedWorkload).mockClear();
    const seen = await s.workload();
    // Alpha : Serveurs seul, charge entière à Marie (10). Beta : Marie 1, Paul 1 + 3.
    expect(totals(seen)).toEqual([
      ['Marie Durand', 11, [['Alpha', 10], ['Beta', 1]]],
      ['Paul Petit', 4, [['Beta', 4]]],
    ]);
    const text = JSON.stringify(seen);
    for (const hidden of ['Secret', 'Zoé', s.secret.id]) expect(text, hidden).not.toContain(hidden);
    expect(denials(s.a)).toBe(before);
    // Le module, puis le recalcul du contrôle d'accès : les mêmes entrées.
    const expected = { Alpha: { items: ['Serveurs'], assigned: [], remaining: [] }, Beta: { items: ['Annexe', 'Recette'], assigned: [s.recette.id], remaining: [] } };
    expect(calls().map(inputsOf)).toEqual([expected, expected]);
    await s.byAdmin(acc.id, () => s.a.call('resources.assign', { projectId: s.alpha.id, itemId: s.serveurs.id, parts: [{ personId: s.zoe, percent: 100 }] }));
    expect(await s.workload()).toEqual(seen);
  }, 60_000);

  it('Alpha lu en entier sans le droit, Beta lu en partie sans le droit : le recalcul ne rend aucune part, ni pour l’un ni pour l’autre', async () => {
    const s = await seeded();
    const acc = await s.member('Chloé Mixte', [group('projects'), group('portfolio'), group('items', inProject(s.alpha.id)), object(s.recette.id)]);
    await expect(s.a.call('items.get', { id: s.annexe.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    vi.mocked(portfolioWorkload.computeSharedWorkload).mockClear();
    const seen = await s.workload();
    // Alpha : Marie 10 + 4. Beta : Recette seule, charge entière à Paul (2).
    expect(totals(seen)).toEqual([
      ['Marie Durand', 14, [['Alpha', 14]]],
      ['Paul Petit', 2, [['Beta', 2]]],
    ]);
    expect(JSON.stringify(seen)).not.toContain('Zoé');
    const expected = { Alpha: { items: ['Secret', 'Serveurs'], assigned: [], remaining: [] }, Beta: { items: ['Recette'], assigned: [], remaining: [] } };
    expect(calls().map(inputsOf)).toEqual([expected, expected]);
    await s.byAdmin(acc.id, () => s.a.call('resources.assign', { projectId: s.alpha.id, itemId: s.secret.id, parts: [{ personId: s.zoe, percent: 100 }] }));
    await s.byAdmin(acc.id, () => s.a.call('resources.assign', { projectId: s.beta.id, itemId: s.recette.id, parts: [{ personId: s.zoe, percent: 100 }] }));
    expect(await s.workload()).toEqual(seen);
  }, 60_000);
});

describe('BAO-5 étape 2, relance 1 — le reste à faire reste lu sans « Budget et charge »', () => {
  it('un reste réestimé compte toujours, à la personne du champ, sans aucune part', async () => {
    const s = await seeded();
    const acc = await s.member('Rose Sans Budget', SANS_BUDGET);
    await s.byAdmin(acc.id, () => s.a.call('timesheets.setRemaining', { projectId: s.alpha.id, itemId: s.secret.id, remaining: 3 }));
    vi.mocked(portfolioWorkload.computeSharedWorkload).mockClear();
    const seen = await s.workload();
    // Secret compte pour son reste (3) : Marie 10 + 3. Aucune part de Zoé.
    expect(totals(seen)).toEqual([
      ['Marie Durand', 13, [['Alpha', 13]]],
      ['Paul Petit', 5, [['Beta', 5]]],
    ]);
    expect(JSON.stringify(seen)).not.toContain('Zoé');
    for (const call of calls()) expect(inputsOf(call).Alpha).toEqual({ items: ['Secret', 'Serveurs'], assigned: [], remaining: [s.secret.id] });
  }, 60_000);
});
