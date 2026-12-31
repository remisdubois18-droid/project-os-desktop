/** Argent à recevoir (D-795, D-796) : calcul, budget en face, gestes, rappels, liste et exemple du Studio. */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { incomeList } from '../../src/core/documents/project-lists-print';
import { blankMethod, simpleMethod } from '../../src/core/methods/builtin';
import { incomeBalance, incomeDeadlines, incomeOverview, invoiceDays, leftOf, overOf, receiveMoney, resolveIncomeConfig, withRecommendedIncome, type IncomeConfig } from '../../src/core/income';
import { computeReminders } from '../../src/core/reminders/compute';
import type { GestureCall } from '../../src/core/procurement/gestures';

const TODAY = '2026-12-28';
const def: MethodDefinition = withRecommendedIncome({ ...simpleMethod, key: 'test.d795', version: '1.0.0' });
const config = resolveIncomeConfig(def).config!;
let n = 0;
const make = (typeKey: string, state: string, fields: FieldValues = {}): Item => {
  n++;
  return { id: `i${n}`, ref: `X-${n}`, title: `Élément ${n}`, typeKey, projectId: 'p', rev: 1, state, fields, deletedAt: null } as unknown as Item;
};
const fi = (state: string, fields: FieldValues = {}) => make('financement', state, fields);
const sr = (f: Item | null, state: string, fields: FieldValues = {}) => make('somme_a_recevoir', state, { ...(f ? { financement: f.id } : {}), ...fields });
const read = (items: Item[]) => incomeOverview(def, config, items, TODAY);

describe('calcul', () => {
  it('dit ce qui est reçu en plus du montant attendu, avoir compris (D-1413)', () => {
    expect([overOf(6000, 7000), overOf(6000, 6000), overOf(6000, 5999.99), overOf(0.1, 0.1 + 0.2)]).toEqual([1000, 0, 0, 0.2]);
    expect([overOf(-500, -600), overOf(-500, -400), overOf(-500, 100)]).toEqual([100, 0, 0]);
  });
  it('financement supprimé ou pas encore accordé : la somme n’est ni accordée, ni en retard', () => {
    const wanted = fi('demande', { montant: 1000 });
    const line = sr(wanted, 'prevue', { montant: 1000, attendue_le: '2026-12-01', deja_recu: 50 });
    expect(read([wanted, line])).toMatchObject({ totals: { granted: 50, remaining: 0, late: 0 }, counts: { late: 0 } });
    expect(read([line])).toMatchObject({ totals: { granted: 50, received: 50, remaining: 0, late: 0 }, orphans: [{ firm: false }] });
    expect(read([sr(null, 'demandee', { montant: 80, attendue_le: '2026-12-01' })]).totals).toMatchObject({ granted: 80, remaining: 80, late: 80 });
  });
  it('accordé, reçu, reste et retard ; un financement refusé ou demandé ne compte pas comme accordé', () => {
    const a = fi('accorde', { montant: 1000 });
    const b = fi('demande', { montant: 500 });
    const c = fi('refuse', { montant: 300 });
    const o = read([a, b, c, sr(a, 'recue', { montant: 400, deja_recu: 400 }), sr(a, 'demandee', { montant: 600, deja_recu: 100, attendue_le: '2026-12-20' }), sr(c, 'prevue', { montant: 300 })]);
    expect(o.totals).toEqual({ granted: 1000, wanted: 500, toAsk: 0, received: 500, remaining: 500, late: 500 });
    expect(o.payments.map((p) => p.status).sort()).toEqual(['dropped', 'partial', 'received']);
    expect(o.counts.late).toBe(1);
  });
  it('soldé en dessous du montant : seul l’argent reçu compte', () => {
    const a = fi('solde', { montant: 1000 });
    expect(read([a, sr(a, 'recue', { montant: 1000, deja_recu: 800 })]).totals).toMatchObject({ granted: 800, received: 800, remaining: 0 });
  });
  it('jours × prix de la journée quand le montant est vide ; terminé sans somme écrite vaut reçu en entier', () => {
    const a = fi('accorde', { prix_journee: 650.5 });
    const o = read([a, sr(a, 'recue', { jours: 3 })]);
    expect(o.payments[0]).toMatchObject({ amount: 1951.5, fromDays: true, received: 1951.5, status: 'received' });
    expect(o.funding[0]).toMatchObject({ amount: 1951.5, fromPayments: true, remaining: 0 });
  });
  it('un avoir est négatif et garde son signe', () => {
    expect([leftOf(-100, 0), leftOf(-100, -100), leftOf(100, 130), leftOf(0.3, 0.1)]).toEqual([-100, 0, 0, 0.2]);
  });
  it('justificatif : bientôt, en retard, remis ; une somme sans financement reste visible', () => {
    const o = read([sr(null, 'prevue', { justificatif_avant: '2027-01-10' }), sr(null, 'prevue', { justificatif_avant: '2026-12-01' }), sr(null, 'recue', { justificatif_avant: '2026-12-01', justificatif_remis: '2026-11-30' }), sr(null, 'prevue', { justificatif_avant: '2027-06-01' })]);
    expect(o.payments.map((p) => p.proof).sort()).toEqual(['late', 'sent', 'soon', 'waiting']);
    expect([o.orphans.length, o.counts.proofs, o.counts.proofsLate]).toEqual([4, 2, 1]);
  });
});

it('budget en face : reste à financer et avance ; autre monnaie ou pas de budget, rien', () => {
  const a = fi('accorde', { montant: 1000 });
  const o = read([a, sr(a, 'recue', { montant: 200, deja_recu: 200 })]);
  const budget = { configured: true, currency: o.currency, measures: [{ key: 'planned', available: true }, { key: 'actual', available: true }], totals: { planned: 1500, actual: 300 } } as never;
  expect(incomeBalance(o, budget)).toEqual({ currency: o.currency, spending: 1500, granted: 1000, toFund: 500, paid: 300, cash: -100 });
  expect(incomeBalance(o, { ...(budget as object), currency: 'CHF' } as never)).toBeNull();
  expect(incomeBalance(o, null)).toBeNull();
});

describe('gestes', () => {
  function world() {
    const log: unknown[][] = [];
    const call = (async (method: string, p: { id?: string; to?: string; fields?: FieldValues }) => {
      if (method === 'items.availableTransitions') return ['prevue', 'demandee', 'recue'].map((to) => ({ to, allowed: true }));
      log.push([method, p.to ?? p.fields]);
      return { ...sr(null, 'prevue'), id: 'x', rev: 2 };
    }) as unknown as GestureCall;
    return { log, call };
  }
  it('une somme partielle s’ajoute ; le montant atteint termine la ligne', async () => {
    const part = world();
    expect((await receiveMoney(part.call, def, config, { id: 'x', rev: 1 }, { amount: 100, received: 30 }, { amount: 20, date: TODAY, last: false })).settled).toBe(false);
    expect(part.log).toEqual([['items.update', { deja_recu: 50, recue_le: TODAY }], ['items.transition', 'demandee']]);
    const all = world();
    expect((await receiveMoney(all.call, def, config, { id: 'x', rev: 1 }, { amount: 100, received: 30 }, { amount: 70, date: TODAY, last: false })).settled).toBe(true);
    expect(all.log.at(-1)).toEqual(['items.transition', 'recue']);
    await expect(receiveMoney(all.call, def, config, { id: 'x', rev: 1 }, { amount: 100, received: 0 }, { amount: 0, date: TODAY, last: true })).rejects.toThrow('somme reçue');
  });
  it('facturer des jours fige le prix dans le montant', async () => {
    const { log, call } = world();
    await invoiceDays(call, def, config, { id: 'f', projectId: 'p' }, { title: 'Décembre', days: 2.5, dayPrice: 600, date: TODAY, number: ' F-12 ', expected: '2027-01-27' });
    expect(log[0]).toEqual(['items.create', { financement: 'f', jours: 2.5, montant: 1500, demandee_le: TODAY, numero: 'F-12', attendue_le: '2027-01-27' }]);
    await expect(invoiceDays(call, def, config, { id: 'f', projectId: 'p' }, { title: 'x', days: 0, dayPrice: 600, date: TODAY, number: '', expected: '' })).rejects.toThrow('jours');
  });
});

it('rappels : le justificatif d’abord, sinon la somme en retard ; rien pour ce qui est soldé', () => {
  const items = [sr(null, 'demandee', { montant: 5, attendue_le: '2026-12-01' }), sr(null, 'demandee', { montant: 5, attendue_le: '2026-12-01', justificatif_avant: '2027-01-05' }), sr(null, 'recue', { montant: 5, attendue_le: '2026-12-01' })];
  expect(incomeDeadlines(def, items, TODAY, null).map((r) => [r.date, r.title.split(' :')[0]])).toEqual([['2026-12-01', 'Somme attendue, pas encore reçue'], ['2027-01-05', 'Justificatif à remettre avant le 05/01/2027']].sort());
  expect(incomeDeadlines(simpleMethod, items, TODAY, null)).toEqual([]);
});

it('liste à imprimer : chaque financement et chaque somme', () => {
  const a = fi('accorde', { montant: 1000, payeur: 'Région' });
  const text = JSON.stringify(incomeList(read([a, sr(a, 'prevue', { montant: 400 })])));
  for (const word of ['Région', a.ref, 'Élément', '1000']) expect(text.replace(/\s/g, '')).toContain(word.replace(/\s/g, ''));
});

it('centre des rappels : une seule ligne par somme ; reçue ou refusée, aucune, même si le statut n’a pas suivi', () => {
  const refused = fi('refuse', { montant: 10 });
  const items = [
    refused,
    sr(refused, 'prevue', { montant: 10, attendue_le: '2026-12-01' }),
    sr(null, 'demandee', { montant: 10, deja_recu: 10, attendue_le: '2026-12-01' }),
    sr(null, 'demandee', { montant: 10, attendue_le: '2026-12-20', justificatif_avant: '2026-12-10' }),
  ];
  const titles = (d: MethodDefinition) => {
    const r = computeReminders([{ id: 'p', name: 'Alpha', definition: d, items }], TODAY);
    return r.groups.flatMap((g) => g.lines.map((l) => l.title.split(' :')[0]));
  };
  expect(titles(def)).toEqual(['Justificatif à remettre avant le 10/12/2026']);
  // Une méthode qui fait de la date attendue une échéance garde sa ligne « En retard » : elle dit quand même le justificatif.
  const own = structuredClone(def);
  own.objectTypes.find((t) => t.key === 'somme_a_recevoir')!.roles = { due: 'attendue_le' };
  expect(titles(own)).toContain('Justificatif à remettre avant le 10/12/2026');
});

describe('exemple et réglage', () => {
  it('valide sur toute méthode, sans doublon ni élément remplacé', () => {
    for (const base of [simpleMethod, blankMethod]) {
      const d = withRecommendedIncome({ ...base, key: 'test.v', version: '1.0.0' });
      expect(validateMethodDefinition(d).issues).toEqual([]);
      expect(resolveIncomeConfig(d).issues).toEqual([]);
      expect(withRecommendedIncome(d)).toBe(d);
    }
  });
  it('refuse un type de sommes sans statuts : rien ne dirait qu’une somme est soldée', () => {
    const d = structuredClone(def);
    delete d.objectTypes.find((t) => t.key === 'somme_a_recevoir')!.workflow;
    expect(resolveIncomeConfig(d).issues.length).toBeGreaterThan(0);
  });
  it('refuse le même type des deux côtés, le même champ pour montant et reçu, un justificatif sans date de remise', () => {
    const change = (f: (c: IncomeConfig) => void) => {
      const d = structuredClone(def);
      f(d.modules!.income as IncomeConfig);
      return resolveIncomeConfig(d).issues.length;
    };
    expect(change((c) => { c.payments.typeKey = 'financement'; })).toBeGreaterThan(0);
    expect(change((c) => { c.payments.receivedField = 'montant'; })).toBeGreaterThan(0);
    expect(change((c) => { delete c.payments.daysField; })).toBeGreaterThan(0);
    expect(change((c) => { delete c.payments.proofSentField; })).toBeGreaterThan(0);
  });
});
