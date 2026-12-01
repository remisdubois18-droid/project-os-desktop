/**
 * EQUIPE-DROITS, étape 1b, relance 1, point 3 (demande 1b-D1 ; décision 2 de la coordination, D-274 ; UC-08, UC-18) : **jamais un total
 * partiel présenté comme complet**. `finance.earnedValue` ne calcule que pour un compte qui lit **chaque élément** du projet : une
 * décision entière sur « Lister les objets » (`items.list`) **et** sur « Lire un objet » (`items.get`). Depuis 1b, `items.list` ne rend
 * que les éléments lus : sans la seconde exigence, Wil (liste tout, ne lit que les actions) recevait une valeur acquise faite des seules
 * actions, sans la ligne du budget, présentée comme celle du projet.
 * Monde et cas chiffré : ceux de `bao24-valeur-acquise.test.ts` (méthode d'exemple, charge au mois), réduits.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const METHOD: MethodDefinition = (() => {
  const m = structuredClone(pilotageSimpleMethod());
  m.key = 'exemple.equipe_droits_1b_va';
  m.name = 'Méthode simple — valeur acquise (EQUIPE-DROITS 1b)';
  const finance = m.modules!.finance as { budget: { types: { dateField?: string }[] }; workload: { period: string } };
  finance.workload.period = 'month';
  finance.budget.types[0]!.dateField = 'date_commande';
  return m;
})();

const WS = { kind: 'workspace' } as const;
const END_MARCH = '2026-03-31';
const capability = (method: string, scope: AccessPermission['scope'] = WS): AccessPermission => ({ grant: { kind: 'capability', method }, scope });
/** Lectures que la valeur acquise fait sous les droits du compte, hors des éléments (compte « aux capacités une à une » de BAO-24). */
const OTHER_READS = ['projects.get', 'finance.earnedValue', 'finance.config', 'finance.budget', 'resources.project', 'resources.setRate'].map((m) => capability(m));

async function team() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  await a.call('methods.importDefinition', { definition: METHOD });
  const alpha = await a.call('projects.create', { name: 'Travaux', methodKey: METHOD.key, fields: {} });
  const people = new Map<string, string>();
  for (const name of ['Claire', 'Paul']) for (const p of (await a.call('people.add', { name })).people) people.set(p.name, p.id);
  const action = (title: string, fields: Record<string, unknown>) => a.call('items.create', { projectId: alpha.id, typeKey: 'action', title, fields } as never);
  const t1 = await action('Migration', { responsable: 'Claire', charge: 6, debut: '2026-01-05', echeance: '2026-03-27' });
  await action('Recette', { responsable: 'Paul', charge: 4, debut: '2026-03-03', echeance: '2026-04-30' });
  await a.call('timesheets.setFor', { projectId: alpha.id, personId: people.get('Claire')!, entries: [{ itemId: t1.id, day: '2026-01-30', quantity: 2 }] });
  await a.call('items.create', {
    projectId: alpha.id,
    typeKey: 'ligne_budgetaire',
    title: 'LIGNE-SECRETE',
    fields: { montant_prevu: 1000, montant_realise: 400, date_commande: '2026-02-15' },
  } as never);
  for (const name of ['Claire', 'Paul']) await a.call('resources.setRate', { personId: people.get(name)!, amount: 500, currency: '€', unit: 'j' });
  const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Admin' })).currentAccount!;
  const member = async (name: string, permissions: AccessPermission[]) => {
    await a.call('access.selectAccount', { accountId: admin.id });
    const acc = await a.call('access.createAccount', { name });
    const r = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await a.call('access.assign', { accountId: acc.id, roleId: r.id, scope: WS });
    await a.call('access.selectAccount', { accountId: acc.id });
    return acc;
  };
  return { a, alpha, admin, member };
}

const denials = (a: BackendApp) => a.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'")!.n;
/** Méthodes appelées par l'API pendant un appel (appels imbriqués compris). */
async function calledDuring<T>(a: BackendApp, run: () => Promise<T>): Promise<{ result: T; called: string[] }> {
  const called: string[] = [];
  const real = a.call.bind(a);
  (a as { call: unknown }).call = (method: string, params: unknown) => {
    called.push(method);
    return (real as (m: string, p: unknown) => Promise<unknown>)(method, params);
  };
  try {
    return { result: await run(), called };
  } finally {
    (a as { call: unknown }).call = real;
  }
}

describe('relance 1 de 1b, point 3 : la valeur acquise d’un lecteur partiel n’est pas calculée', () => {
  it('Wil liste tous les éléments de « Travaux » mais ne lit que les actions : « lecture partielle », aucun chiffre, aucune lecture du projet, aucun refus inscrit', async () => {
    const t = await team();
    await t.member('Wil', [capability('items.list'), capability('items.get', { kind: 'type', typeKey: 'action' }), ...OTHER_READS]);
    // Témoins : sa liste est entière en droit, mais ne rend que les actions ; « Lire un objet » n'est que partiel.
    const mine = await t.a.call('access.myPermissions', { projectId: t.alpha.id });
    const decision = (method: string) => mine.capabilities.find((c) => c.method === method)?.decision;
    expect(decision('items.list')).toBe('granted');
    expect(['always', 'granted']).not.toContain(decision('items.get'));
    expect((await t.a.call('items.list', { projectId: t.alpha.id })).map((i) => i.title).sort()).toEqual(['Migration', 'Recette']);

    const before = denials(t.a);
    const { result: s, called } = await calledDuring(t.a, () => t.a.call('finance.earnedValue', { projectId: t.alpha.id, asOf: END_MARCH }));
    expect(s).toMatchObject({ status: 'partial_read', peopleReason: null, message: 'Valeur acquise non calculée : lecture partielle du projet.' });
    expect(s).toMatchObject({ plannedValue: null, earnedValue: null, actualCost: null, budgetAtCompletion: null, linesCounted: false });
    expect(JSON.stringify(s)).not.toMatch(/LIGNE-SECRETE|Migration|Recette/);
    // Décidé dans l'aperçu des droits, avant toute lecture du projet.
    expect(called).toEqual(['finance.earnedValue', 'access.myPermissions']);
    expect(denials(t.a)).toBe(before);
  }, 60_000);

  it('garde : le compte qui liste et lit chaque élément (capacités une à une) reçoit les chiffres, ligne du budget comprise', async () => {
    const t = await team();
    await t.member('Léa', [capability('items.list'), capability('items.get'), ...OTHER_READS]);
    const before = denials(t.a);
    const s = await t.a.call('finance.earnedValue', { projectId: t.alpha.id, asOf: END_MARCH });
    expect(s).toMatchObject({ status: 'shown', peopleReason: 'counted', linesCounted: true });
    // Budget à l'achèvement : 3 000 (Migration) + 2 000 (Recette) + 1 000 (ligne du budget).
    expect(s.budgetAtCompletion).toBe(6000);
    expect(denials(t.a)).toBe(before);
  }, 60_000);
});
