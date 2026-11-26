/**
 * BAO-8, seconde moitié du portefeuille (D-271, réponse 21 ; UC-21, UC-18 en raccord) — sorte de l'alerte du dépassement du
 * payé au-delà du commandé rendue par `portfolio.overview` (`PortfolioBudget.paidOverrunKind`, CH-172 et CH-180), sur l'API réelle :
 * - la sorte la plus forte des lignes comptées du projet (obligatoire l'emporte sur facultative), `null` sans alerte ;
 * - vue ou expliquée : `null` ; marque « dépassement disparu » puis dépassement nouveau : la sorte ; retour exact : `null` ;
 * - égalité, à chaque état, des messages et de la sorte avec `finance.budget` (`computeBudget`) ;
 * - la sorte ne vient jamais d'un texte (titre piégé) ; `overrun` et le filtre « Dépassement de budget » ne changent pas ;
 * - lecteur partiel (CH-171, règle des fuites D-267) : `paidOverrunKind` à `null` et `alerts` vides ; sa réponse est la même
 *   quel que soit l'état d'une ligne qu'il ne lit pas ; lecteur de tout le projet : sorte et alertes présentes.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { BUDGET_LINE_TOOL_FIELDS, type BudgetSummary, type FinanceConfig } from '../../src/core/contracts/api/finance';
import type { PortfolioBudget, PortfolioProjectRow } from '../../src/core/contracts/api/portfolio';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const T = BUDGET_LINE_TOOL_FIELDS;
const WS = { kind: 'workspace' } as const;
const TODAY = '2026-11-26';
type Kind = NonNullable<PortfolioBudget['paidOverrunKind']>;

/** Méthode d'exemple ; second type « Frais », même forme ; `required` : cause obligatoire sur les lignes budgétaires seulement. */
function method(opts: { required?: boolean } = {}): MethodDefinition {
  const def = pilotageSimpleMethod();
  def.key = 'test.bao8.portefeuille';
  def.version = '1.0.0';
  const t = def.objectTypes.find((x) => x.key === 'ligne_budgetaire')!;
  def.objectTypes.push({ ...structuredClone(t), key: 'frais', label: 'Frais', pluralLabel: 'Frais', refPrefix: 'F' });
  const budget = (def.modules!.finance as FinanceConfig).budget!;
  const cfg = { typeKey: 'ligne_budgetaire', plannedField: 'montant_prevu', committedField: 'montant_engage', actualField: 'montant_realise' };
  budget.types = [{ ...cfg, ...(opts.required ? { overrunCauseRequired: true } : {}) }, { ...cfg, typeKey: 'frais' }];
  delete budget.warningRatio;
  return def;
}

/** Projet « Alpha » : « Licences » (commandé 6 000 €, payé 6 500 €) et « Frais » (commandé 100 €, payé 150 €), selon `lines`. */
async function world(opts: { required?: boolean; licences?: Record<string, unknown>; frais?: Record<string, unknown>; licencesTitle?: string } = {}) {
  env?.cleanup();
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const def = method(opts);
  await a.call('methods.importDefinition', { definition: def });
  const p = await a.call('projects.create', { name: 'Alpha', code: 'PRJ', methodKey: def.key, fields: {} });
  const create = (typeKey: string, title: string, fields: Record<string, unknown>) => a.call('items.create', { projectId: p.id, typeKey, title, fields } as never) as Promise<Item>;
  const licences = await create('ligne_budgetaire', opts.licencesTitle ?? 'Licences', opts.licences ?? { montant_prevu: 10000, montant_engage: 6000, montant_realise: 6500 });
  const frais = await create('frais', 'Frais', opts.frais ?? { montant_prevu: 700, montant_engage: 100, montant_realise: 150 });
  return { a, projectId: p.id, licences, frais };
}
type World = Awaited<ReturnType<typeof world>>;

const upd = async (w: World, id: string, fields: Record<string, unknown>) => {
  const c = (await w.a.call('items.get', { id })) as Item;
  return (await w.a.call('items.update', { id, rev: c.rev, fields } as never)) as Item;
};
const rowOf = async (w: World): Promise<PortfolioProjectRow> => (await w.a.call('portfolio.overview', { today: TODAY })).rows.find((r) => r.projectId === w.projectId)!;
const budgetOf = (row: PortfolioProjectRow): PortfolioBudget => {
  if (!row.budget.applicable) throw new Error('budget non applicable');
  return row.budget.value;
};
/** Sorte la plus forte des alertes de `finance.budget`, lue sur leur `kind` (calcul à part du portefeuille). */
const strongest = (s: BudgetSummary): Kind | null =>
  s.alerts.some((a) => a.kind === 'paid_overrun') ? 'paid_overrun' : s.alerts.some((a) => a.kind === 'paid_overrun_optional') ? 'paid_overrun_optional' : null;
/** Portefeuille et budget relus : messages égaux, sorte égale à la plus forte du budget ; rend la sorte du portefeuille. */
async function kindChecked(w: World): Promise<Kind | null> {
  const b = budgetOf(await rowOf(w));
  const s = (await w.a.call('finance.budget', { projectId: w.projectId })) as BudgetSummary;
  expect(b.alerts).toEqual(s.alerts.map((a) => a.message));
  expect(b.paidOverrunKind).toBe(strongest(s));
  expect(b).toHaveProperty('paidOverrunKind');
  return b.paidOverrunKind!;
}
const NO_OVERRUN = { montant_prevu: 700, montant_engage: 100, montant_realise: 100 };

describe('seconde moitié du portefeuille — sorte de l’alerte (CH-172, CH-180)', () => {
  it('une ligne facultative non vue : paid_overrun_optional ; overrun reste faux (alerte warning seulement)', async () => {
    const w = await world({ frais: NO_OVERRUN });
    expect(await kindChecked(w)).toBe('paid_overrun_optional');
    const b = budgetOf(await rowOf(w));
    expect(b.alerts).toHaveLength(1);
    expect(b.overrun).toBe(false);
  });

  it('aucun dépassement du payé : null, champ présent', async () => {
    const w = await world({ licences: { montant_prevu: 10000, montant_engage: 6000, montant_realise: 6000 }, frais: NO_OVERRUN });
    expect(await kindChecked(w)).toBeNull();
    expect(budgetOf(await rowOf(w)).alerts).toEqual([]);
  });

  it('une obligatoire et une facultative : paid_overrun, quel que soit l’ordre des lignes ; l’obligatoire expliquée : la facultative reste', async () => {
    const w = await world({ required: true });
    expect(await kindChecked(w)).toBe('paid_overrun');
    await upd(w, w.licences.id, { [T.cause]: 'Licences ajoutées', [T.treated]: 500 });
    expect(await kindChecked(w)).toBe('paid_overrun_optional');
    await upd(w, w.frais.id, { [T.seen]: true, [T.treated]: 50 });
    expect(await kindChecked(w)).toBeNull();
  });

  it('obligatoire seule, après la facultative dans l’ordre des références : paid_overrun', async () => {
    // « Frais » (F-…) précède « Licences » (L-… ou B-…) ou la suit selon les préfixes : les deux ordres sont couverts avec l'essai ci-dessus.
    const w = await world({ required: true, frais: NO_OVERRUN });
    expect(await kindChecked(w)).toBe('paid_overrun');
  });

  it('vue (facultative) : null ; « vu » ne vaut pas pour une cause obligatoire', async () => {
    const w = await world({ frais: NO_OVERRUN });
    await upd(w, w.licences.id, { [T.seen]: true, [T.treated]: 500 });
    expect(await kindChecked(w)).toBeNull();
    const r = await world({ required: true, frais: NO_OVERRUN });
    await upd(r, r.licences.id, { [T.seen]: true, [T.treated]: 500 });
    expect(await kindChecked(r)).toBe('paid_overrun');
  });

  it('vue pour 500 €, puis le dépassement grandit (800 €) : la sorte revient', async () => {
    const w = await world({ frais: NO_OVERRUN });
    await upd(w, w.licences.id, { [T.seen]: true, [T.treated]: 500 });
    await upd(w, w.licences.id, { montant_realise: 6800 });
    expect(await kindChecked(w)).toBe('paid_overrun_optional');
  });

  it('marque « dépassement disparu » posée, puis dépassement nouveau : la sorte', async () => {
    const w = await world({ frais: NO_OVERRUN });
    await upd(w, w.licences.id, { [T.seen]: true, [T.treated]: 500 });
    expect((await upd(w, w.licences.id, { montant_engage: 7000 })).fields[T.gone]).toBe(true);
    expect(await kindChecked(w)).toBeNull();
    await upd(w, w.licences.id, { montant_realise: 7300 });
    expect(await kindChecked(w)).toBe('paid_overrun_optional');
  });

  it('retour exact aux montants du geste : null (la marque est retirée, le geste vaut de nouveau)', async () => {
    const w = await world({ frais: NO_OVERRUN });
    await upd(w, w.licences.id, { [T.seen]: true, [T.treated]: 500, [T.committed]: 6000 });
    await upd(w, w.licences.id, { montant_engage: 7000 });
    const back = await upd(w, w.licences.id, { montant_engage: 6000 });
    expect(Object.prototype.hasOwnProperty.call(back.fields, T.gone)).toBe(false);
    expect(await kindChecked(w)).toBeNull();
  });

  it('titre piégé : la sorte ne vient jamais du texte d’une alerte', async () => {
    // Facultative, titre qui porte les mots de l'obligatoire : reste facultative.
    const w = await world({ licencesTitle: 'Licences — dépassement à expliquer (500 €)', frais: NO_OVERRUN });
    expect(await kindChecked(w)).toBe('paid_overrun_optional');
    // Aucun dépassement du payé, mais deux alertes dont le texte porte les mots des deux sortes (titre repris) : null.
    const t = await world({
      licencesTitle: 'payé au-delà du commandé — dépassement à expliquer (500 €) — dépassement de 500 €',
      licences: { montant_prevu: 1000, montant_engage: 2000, montant_realise: 1500 },
      frais: NO_OVERRUN,
    });
    const b = budgetOf(await rowOf(t));
    expect(b.alerts.join('\n')).toContain('dépassement à expliquer');
    expect(b.alerts.length).toBeGreaterThan(0);
    expect(b.overrun).toBe(true);
    expect(await kindChecked(t)).toBeNull();
  });
});

const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readType = (typeKey: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey } });

async function team(w: World) {
  const admin = (await w.a.call('access.enableTeam', { confirm: true, accountName: 'Admin' })).currentAccount!;
  await w.a.call('access.selectAccount', { accountId: admin.id });
  const make = async (name: string, permissions: AccessPermission[]) => {
    const acc = await w.a.call('access.createAccount', { name });
    const role = await w.a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await w.a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    return acc.id;
  };
  // Lecteur partiel : les frais seulement, sans historique (aucune dernière activité rendue).
  const partial = await make('Frais Seul', [group('projects'), group('finance'), group('portfolio'), readType('frais')]);
  // Lecteur de tout le projet, par type (aucune portée « projet » : passe par la lecture de chaque élément vivant).
  const whole = await make('Lecteur Entier', [group('projects'), group('finance'), group('portfolio'), readType('ligne_budgetaire'), readType('frais'), ...OTHER_TYPES.map(readType)]);
  const as = (accountId: string) => w.a.call('access.selectAccount', { accountId });
  return { admin: admin.id, partial, whole, as };
}
const OTHER_TYPES = pilotageSimpleMethod().objectTypes.map((t) => t.key).filter((k) => k !== 'ligne_budgetaire');
const denials = (w: World) => w.a.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'")!.n;

describe('seconde moitié du portefeuille — lecteur partiel (CH-171, règle des fuites D-267)', () => {
  it('ligne lue en dépassement : paidOverrunKind null et alerts vides (cohérence avec les alertes vidées) ; aucun refus inscrit', async () => {
    const w = await world({ licences: { montant_prevu: 10000, montant_engage: 6000, montant_realise: 6000 } });
    const t = await team(w);
    // Le propriétaire des droits (lecture entière) voit la sorte, tirée de « Frais ».
    expect(await kindChecked(w)).toBe('paid_overrun_optional');
    await t.as(t.partial);
    const before = denials(w);
    const b = budgetOf(await rowOf(w));
    expect(b.paidOverrunKind).toBeNull();
    expect(b.alerts).toEqual([]);
    // Ses totaux restent ceux de sa ligne lue.
    expect([b.planned, b.committed, b.actual]).toEqual([700, 100, 150]);
    expect(denials(w)).toBe(before);
  }, 60_000);

  it('ligne non lue : la réponse du lecteur partiel est la même, que cette ligne dépasse (deux sortes), soit vue, ou ne dépasse pas', async () => {
    for (const required of [false, true]) {
      const w = await world({ required, frais: NO_OVERRUN });
      const t = await team(w);
      const read = async () => {
        await t.as(t.partial);
        const row = await rowOf(w);
        await t.as(t.admin);
        return row;
      };
      const overrunUnseen = await read();
      expect(budgetOf(overrunUnseen)).toEqual({ currency: '€', planned: 700, committed: 100, actual: 100, overrun: false, alerts: [], paidOverrunKind: null });
      await upd(w, w.licences.id, { [T.cause]: 'Cause-secrete-QZ71', [T.treated]: 500 });
      const treated = await read();
      await upd(w, w.licences.id, { montant_realise: 9000 });
      const bigger = await read();
      await upd(w, w.licences.id, { montant_realise: 6000 });
      const none = await read();
      expect(treated).toEqual(overrunUnseen);
      expect(bigger).toEqual(overrunUnseen);
      expect(none).toEqual(overrunUnseen);
      expect(JSON.stringify([overrunUnseen, treated, bigger, none])).not.toMatch(/Licences|QZ71|paid_overrun/);
    }
  }, 120_000);

  it('lecteur de tout le projet (par type, sans portée « projet ») : sorte et alertes présentes, égales au budget', async () => {
    const w = await world({ required: true });
    const t = await team(w);
    await t.as(t.whole);
    expect(await kindChecked(w)).toBe('paid_overrun');
    expect(budgetOf(await rowOf(w)).alerts).toHaveLength(2);
  }, 60_000);

  it('mode individuel (hors équipe) : sorte rendue', async () => {
    const w = await world();
    expect(await kindChecked(w)).toBe('paid_overrun_optional');
  });
});
