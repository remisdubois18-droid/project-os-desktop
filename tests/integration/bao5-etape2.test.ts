/**
 * BAO-5 étape 2 (UC-21 ; relance D-267) contre le vrai serveur — la charge partagée du portefeuille (`portfolio.workload`) lit les
 * affectations et les restes à faire, comme l'onglet « Charge » de chaque projet, **et un compte à lecture partielle** :
 *   - ne voit rien d'un élément qu'il ne lit pas (ni titre, ni part, ni personne affectée, ni reste) ;
 *   - a la même répartition qu'un lecteur complet sur les éléments qu'il lit (réponse égale à celle de l'Administrateur une fois
 *     l'élément caché supprimé) ;
 *   - garde les parts et les restes d'un projet qu'il lit en entier, même si un autre projet n'est lu qu'en partie.
 * Les entrées du calcul sont observées (le vrai calcul tourne, enveloppé) : rien d'un élément non lu n'y entre.
 * Le jour du serveur est le vrai jour : les fins sont écrites loin (2031). Nombres écrits en dur.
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

const db = (a: BackendApp) => a.requireSession().db;
const denials = (a: BackendApp) => db(a).get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'access_denial'")!.n;
const totals = (s: SharedWorkload) => s.groups.flatMap((g) => g.resources.map((r) => [r.resource, r.total, r.byProject.map((p) => [p.projectName, p.total])]));

/**
 * Alpha : « Serveurs » 10 j (Marie ; Marie 60 %, Paul 40 %) ; « Migration » 8 j (Paul ; reste réestimé 5 j) ;
 *         « Secret » 4 j (Marie ; Zoé 50 % ; reste réestimé 3 j) — Zoé n'apparaît que par cette part.
 * Beta  : « Recette » 2 j (Paul ; Marie 50 % ; reste réestimé 1 j).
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
  const migration = await action(alpha.id, 'Migration', { responsable: 'Paul Petit', charge: 8, echeance: FAR });
  const secret = await action(alpha.id, 'Secret', { responsable: 'Marie Durand', charge: 4, echeance: FAR });
  const recette = await action(beta.id, 'Recette', { responsable: 'Paul Petit', charge: 2, echeance: FAR });
  await a.call('resources.assign', { projectId: alpha.id, itemId: serveurs.id, parts: [{ personId: marie, percent: 60 }, { personId: paul, percent: 40 }] });
  await a.call('resources.assign', { projectId: alpha.id, itemId: secret.id, parts: [{ personId: zoe, percent: 50 }] });
  await a.call('resources.assign', { projectId: beta.id, itemId: recette.id, parts: [{ personId: marie, percent: 50 }] });
  await a.call('timesheets.setRemaining', { projectId: alpha.id, itemId: migration.id, remaining: 5 });
  await a.call('timesheets.setRemaining', { projectId: alpha.id, itemId: secret.id, remaining: 3 });
  await a.call('timesheets.setRemaining', { projectId: beta.id, itemId: recette.id, remaining: 1 });
  const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc Petit' })).currentAccount!;
  const member = async (name: string, permissions: AccessPermission[]) => {
    await a.call('access.selectAccount', { accountId: admin.id });
    const acc = await a.call('access.createAccount', { name });
    const role = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await a.call('access.selectAccount', { accountId: acc.id });
    return acc;
  };
  const as = (accountId: string) => a.call('access.selectAccount', { accountId });
  return { a, alpha, beta, admin, member, as, serveurs, migration, secret, recette };
}
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const object = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });
const wholeProject = (projectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId } });
const BASE = [group('projects'), group('finance'), group('portfolio')];

describe('BAO-5 étape 2 — la charge partagée lit les affectations et les restes à faire', () => {
  it('lecteur complet : parts et restes comptés ; par projet, le même total que l’onglet « Charge »', async () => {
    const s = await seeded();
    const shared = await s.a.call('portfolio.workload', { period: 'week' });
    // Marie : 6 (Serveurs) + 1,5 (moitié du reste 3 de Secret) + 0,5 (moitié du reste 1 de Recette).
    // Paul : 4 (Serveurs) + 5 (reste de Migration) + 0,5 (Recette). Zoé : 1,5 (Secret).
    expect(totals(shared)).toEqual([
      ['Marie Durand', 8, [['Alpha', 7.5], ['Beta', 0.5]]],
      ['Paul Petit', 9.5, [['Alpha', 9], ['Beta', 0.5]]],
      ['Zoé Cachée', 1.5, [['Alpha', 1.5]]],
    ]);
    for (const p of [s.alpha, s.beta]) {
      const tab = await s.a.call('finance.workload', { projectId: p.id });
      const fromShared = shared.groups[0]!.resources.flatMap((r) => r.byProject.filter((x) => x.projectId === p.id).map((x) => [r.resource, x.total]));
      expect(fromShared, p.name).toEqual(tab.resources.map((r) => [r.resource, r.total]));
    }
    const text = shared.explanations.join(' ');
    expect(text).toContain('compte pour son reste à faire');
    expect(text).not.toContain('ne sont pas repris ici');
  }, 60_000);
});

describe('BAO-5 étape 2 — compte à lecture partielle (droits et données personnelles)', () => {
  it('Alpha lu en partie, Beta lu en entier : rien de l’élément non lu ; même répartition que le lecteur complet ; Beta garde ses parts et son reste ; aucun refus inscrit', async () => {
    const s = await seeded();
    const reader = await s.member('Basile Partiel', [...BASE, object(s.serveurs.id), object(s.migration.id), wholeProject(s.beta.id)]);
    await expect(s.a.call('items.get', { id: s.secret.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const before = denials(s.a);
    vi.mocked(portfolioWorkload.computeSharedWorkload).mockClear();
    const seen = await s.a.call('portfolio.workload', { period: 'week' });
    // Sans « Secret » : Marie 6 + 0,5 ; Paul 4 + 5 + 0,5. Zoé n'existe pas pour ce compte.
    expect(totals(seen)).toEqual([
      ['Marie Durand', 6.5, [['Alpha', 6], ['Beta', 0.5]]],
      ['Paul Petit', 9.5, [['Alpha', 9], ['Beta', 0.5]]],
    ]);
    const text = JSON.stringify(seen);
    for (const hidden of ['Secret', 'Zoé', s.secret.id, s.secret.ref]) expect(text, hidden).not.toContain(hidden);
    expect(denials(s.a)).toBe(before);
    // Entrées du calcul : le module, puis le recalcul du contrôle d'accès. Dans les deux, Alpha ne reçoit que les éléments lus, leurs
    // seules affectations et leurs seuls restes ; Beta, lu en entier, reçoit tout.
    const expectedInputs = {
      Alpha: { items: ['Migration', 'Serveurs'], assigned: [s.serveurs.id], remaining: [s.migration.id] },
      Beta: { items: ['Recette'], assigned: [s.recette.id], remaining: [s.recette.id] },
    };
    expect(calls().map(inputsOf)).toEqual([expectedInputs, expectedInputs]);

    // Même réponse qu'un lecteur complet sur les mêmes éléments : l'Administrateur, une fois l'élément caché supprimé.
    await s.as(s.admin.id);
    await s.a.call('items.delete', { id: s.secret.id, rev: (await s.a.call('items.get', { id: s.secret.id })).rev });
    expect(seen).toEqual(await s.a.call('portfolio.workload', { period: 'week' }));
    void reader;
  }, 60_000);

  it('rien de plus qu’avant : sans affectation ni reste dans l’espace, la réponse du compte à lecture partielle est celle d’avant l’étape 2 (charge saisie des seuls éléments lus)', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    const method = pilotageSimpleMethod();
    await a.call('methods.importDefinition', { definition: method });
    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: method.key, fields: {} });
    const lu = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Serveurs', fields: { responsable: 'Marie Durand', charge: 10, echeance: FAR } });
    await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Secret', fields: { responsable: 'Zoé Cachée', charge: 4, echeance: FAR } });
    await a.call('access.enableTeam', { confirm: true, accountName: 'Marc Petit' });
    const acc = await a.call('access.createAccount', { name: 'Basile Partiel' });
    const role = await a.call('access.createRole', { name: 'Rôle de Basile', permissions: [...BASE, object(lu.id)] });
    await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await a.call('access.selectAccount', { accountId: acc.id });
    const seen = await a.call('portfolio.workload', { period: 'week' });
    expect(totals(seen)).toEqual([['Marie Durand', 10, [['Alpha', 10]]]]);
    expect(JSON.stringify(seen)).not.toContain('Secret');
    expect(JSON.stringify(seen)).not.toContain('Zoé');
    expect(calls().map(inputsOf)).toEqual([{ Alpha: { items: ['Serveurs'], assigned: [], remaining: [] } }, { Alpha: { items: ['Serveurs'], assigned: [], remaining: [] } }]);
  }, 60_000);

  it('un élément lu dont une part va à une personne : la part est rendue comme dans l’onglet « Charge » du même compte (même règle, mêmes nombres)', async () => {
    const s = await seeded();
    await s.member('Basile Partiel', [...BASE, object(s.serveurs.id), object(s.migration.id), wholeProject(s.beta.id)]);
    const shared = await s.a.call('portfolio.workload', { period: 'week' });
    for (const p of [s.alpha, s.beta]) {
      const tab = await s.a.call('finance.workload', { projectId: p.id });
      const fromShared = shared.groups[0]!.resources.flatMap((r) => r.byProject.filter((x) => x.projectId === p.id).map((x) => [r.resource, x.total]));
      expect(fromShared, p.name).toEqual(tab.resources.map((r) => [r.resource, r.total]));
    }
  }, 60_000);
});
