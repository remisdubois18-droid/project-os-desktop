/** D-795 à D-798 : argent à recevoir et comparaison des offres dans le vrai espace : gestes en un lot, statuts réels de la méthode, export relu. */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { askMoney, incomeOverview, invoiceDays, receiveMoney, resolveIncomeConfig, withRecommendedIncome } from '../../src/core/income';
import { phasesMethod_1_16_0 } from '../../src/core/methods/builtin/phases-1.16.0';
import { newComparison, offerComparisons, resolveProcurementConfig, retainOffer } from '../../src/core/procurement';
import type { GestureCall } from '../../src/core/procurement/gestures';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter } from '../helpers/print';

const TODAY = '2026-12-28';
const def: MethodDefinition = withRecommendedIncome({ ...phasesMethod_1_16_0, key: 'test.argent', name: 'Méthode de test', version: '1.0.0' });
let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp({ printer: fakePrinter() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Argent' });
  await app.call('methods.importDefinition', { definition: def });
  projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: 'test.argent' })).id;
});
afterEach(() => env.cleanup());

const call: GestureCall = (method, params) => app.call(method, params);
const make = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => app.call('items.create', { projectId, typeKey, title, fields } as never) as Promise<Item>;
const items = () => app.call('items.list', { projectId });

it('un financement accordé, une facture au temps passé, un versement en deux fois, puis l’export', async () => {
  const config = resolveIncomeConfig(def).config!;
  const overview = async () => incomeOverview(def, config, await items(), TODAY);
  const f = await make('financement', 'Contrat de service', { payeur: 'Société Alpha', prix_journee: 600 });
  await app.call('items.transition', { id: f.id, rev: f.rev, to: 'accorde' });
  const bill = await invoiceDays(call, def, config, f, { title: 'Décembre', days: 5, dayPrice: 600, date: TODAY, number: 'F-1', expected: '2027-01-27' });
  expect(bill).toMatchObject({ state: 'demandee', fields: { montant: 3000, jours: 5, numero: 'F-1' } });
  const planned = await make('somme_a_recevoir', 'Acompte', { financement: f.id, montant: 1000 });
  expect((await askMoney(call, def, config, planned, { date: TODAY, number: '', expected: '2026-12-29' })).state).toBe('demandee');

  const row = async () => (await overview()).payments.find((p) => p.id === bill.id)!;
  const first = await receiveMoney(call, def, config, bill, await row(), { amount: 1200.5, date: TODAY, last: false });
  expect([first.settled, (await row()).status, (await row()).remaining]).toEqual([false, 'partial', 1799.5]);
  const second = await receiveMoney(call, def, config, first.item, await row(), { amount: 1799.5, date: TODAY, last: false });
  expect([second.settled, second.item.state]).toEqual([true, 'recue']);
  expect((await overview()).totals).toEqual({ granted: 4000, wanted: 0, toAsk: 0, received: 3000, remaining: 1000, late: 0 });

  const out = await app.call('documents.exportRegister', { projectId, register: 'income', today: TODAY, format: 'xlsx', targetPath: join(env.root, 'argent.xlsx') });
  const xml = zipEntries(out.path).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
  for (const word of ['Société Alpha', 'Contrat de service', 'F-1', '<v>3000</v>']) expect(xml).toContain(word);
});

it('comparer deux devis dans la méthode par phases, retenir l’un et préparer la commande', async () => {
  const config = resolveProcurementConfig(def).config!;
  const supplier = await make('fournisseur', 'Société Beta');
  const a = await make('devis', 'Postes, offre A', { montant: 900, fournisseur: supplier.id });
  const b = await make('devis', 'Postes, offre B', { montant: 1200 });
  const quotes = (await app.call('procurement.summary', { projectId })).pieces.filter((p) => p.kind === 'quote');
  const made = await app.call('analysis.create', { projectId, kind: 'decision_matrix', title: 'Offres', data: newComparison(quotes, ['Qualité']) });
  const list = await app.call('analysis.list', { projectId, includeArchived: false });
  expect(offerComparisons(list, new Set([a.id, b.id])).map((r) => r.id)).toEqual([made.id]);

  const done = await retainOffer(call, def, config, { winner: a, losers: [b], reason: 'Livraison plus rapide', order: true });
  expect(done.left).toEqual([]);
  expect(done.order).toMatchObject({ typeKey: 'commande', title: 'Postes, offre A', fields: { devis: a.id, fournisseur: supplier.id, montant: 900 } });
  const after = new Map((await items()).map((i) => [i.id, i]));
  expect(after.get(a.id)).toMatchObject({ state: 'close', fields: { motif_choix: 'Livraison plus rapide' } });
  expect(after.get(b.id)).toMatchObject({ state: 'annulee', fields: { motif_choix: 'Offre non retenue. Livraison plus rapide' } });
});
