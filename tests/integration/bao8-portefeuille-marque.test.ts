/**
 * BAO-8, seconde moitié du portefeuille (D-271, réponse 21 ; UC-21, UC-18 en raccord) — sorte de l'alerte du dépassement du
 * payé au-delà du commandé rendue par `portfolio.overview` (`PortfolioBudget.paidOverrunKind`, CH-172 et CH-180), sur l'API réelle :
 * - la sorte la plus forte des lignes comptées du projet (obligatoire l'emporte sur facultative), `null` sans alerte ;
 * - vue ou expliquée : `null` ; marque « dépassement disparu » puis dépassement nouveau : la sorte ; retour exact : `null` ;
 * - égalité, à chaque état, des messages et de la sorte avec `finance.budget` (`computeBudget`) ;
 * - la sorte ne vient jamais d'un texte (titre piégé) ; `overrun` et le filtre « Dépassement de budget » ne changent pas ;
 * V1 individuelle (D-313) : les cas du lecteur partiel et du lecteur de tout le projet (comptes) sont retirés.
 *
 * Réserve (D-273, m4) : ligne annulée jamais comptée. Export du portefeuille (D-271, réponse 25 ; CH-224 élargi) : colonne
 * « Dépassement du payé » après « Dépassement », mêmes mots que l'écran, « — » sans marque.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BUDGET_LINE_TOOL_FIELDS, type BudgetSummary, type FinanceConfig } from '../../src/core/contracts/api/finance';
import type { PortfolioBudget, PortfolioProjectRow } from '../../src/core/contracts/api/portfolio';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { readSheet } from '../../src/core/imports/xlsx';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const T = BUDGET_LINE_TOOL_FIELDS;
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

  it('ligne annulée en dépassement non vu : null, aucune alerte — une ligne annulée n’est pas comptée (deux sortes) ; rouverte : la sorte revient', async () => {
    for (const [required, kind] of [[false, 'paid_overrun_optional'], [true, 'paid_overrun']] as [boolean, Kind][]) {
      const w = await world({ required, frais: NO_OVERRUN });
      expect(await kindChecked(w)).toBe(kind);
      const live = (await w.a.call('items.get', { id: w.licences.id })) as Item;
      const cancelled = (await w.a.call('items.transition', { id: live.id, rev: live.rev, to: 'annulee', comment: 'Achat abandonné' })) as Item;
      expect(await kindChecked(w)).toBeNull();
      const b = budgetOf(await rowOf(w));
      expect(b.alerts).toEqual([]);
      expect([b.planned, b.committed, b.actual, b.overrun]).toEqual([700, 100, 100, false]);
      await w.a.call('items.transition', { id: cancelled.id, rev: cancelled.rev, to: 'demande', comment: 'Achat repris' });
      expect(await kindChecked(w)).toBe(kind);
    }
  }, 60_000);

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

describe('seconde moitié du portefeuille — mode individuel', () => {
  it('mode individuel : sorte rendue', async () => {
    const w = await world();
    expect(await kindChecked(w)).toBe('paid_overrun_optional');
  });
});

/** Classeur de l'export, hors ligne de pied (« Produit par … le … à … »). */
const sheetOf = (file: string) => {
  const sheet = zipEntries(file).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
  return readSheet(sheet, [], new Set(), false).records.map((r) => r.cells.map((c) => String(c ?? ''))).filter((r) => !r.some((c) => /^Produit par /.test(c)));
};
let exportNo = 0;
const exportedSheet = async (w: World) => {
  const file = join(env!.root, `portefeuille-${++exportNo}.xlsx`);
  const out = await w.a.call('documents.exportPortfolio', { today: TODAY, projectIds: [w.projectId], format: 'xlsx', targetPath: file } as never);
  expect((out as { projects: number }).projects).toBe(1);
  return sheetOf(file);
};
/** Table « Détails par projet » : en-têtes et la ligne du projet, par nom de colonne. */
const detailOf = (rows: string[][]) => {
  const at = rows.findIndex((r) => r.includes('Budget commandé'));
  const head = rows[at]!;
  return { head: head.filter((c) => c !== ''), cell: (column: string) => rows[at + 1]![head.indexOf(column)] };
};
describe('export du portefeuille — colonne « Dépassement du payé » (D-271, réponse 25 ; CH-224 élargi)', () => {
  it('colonne juste après « Dépassement » ; facultative : « Dépassement du commandé » ; vue : « — » ; « Dépassement » reste « Non »', async () => {
    const w = await world({ frais: NO_OVERRUN });
    const d = detailOf(await exportedSheet(w));
    expect(d.head.slice(-3)).toEqual(['Dépassement', 'Dépassement du payé', 'Dernière activité']);
    expect([d.cell('Dépassement'), d.cell('Dépassement du payé')]).toEqual(['Non', 'Dépassement du commandé']);
    await upd(w, w.licences.id, { [T.seen]: true, [T.treated]: 500 });
    const seen = detailOf(await exportedSheet(w));
    expect([seen.cell('Dépassement'), seen.cell('Dépassement du payé')]).toEqual(['Non', '—']);
  }, 60_000);

  it('obligatoire : « Dépassement à expliquer », même avec une facultative ; titre piégé : le mot vient de la sorte, pas du texte', async () => {
    const w = await world({ required: true });
    expect(detailOf(await exportedSheet(w)).cell('Dépassement du payé')).toBe('Dépassement à expliquer');
    const t = await world({ licencesTitle: 'Licences — dépassement à expliquer (500 €)', frais: NO_OVERRUN });
    expect(detailOf(await exportedSheet(t)).cell('Dépassement du payé')).toBe('Dépassement du commandé');
  }, 60_000);

  it('aucun dépassement du payé : « — » (le document n’affirme jamais « aucun ») ; dépassement du prévu seul : « Oui » puis « — »', async () => {
    const w = await world({ licences: { montant_prevu: 1000, montant_engage: 2000, montant_realise: 1500 }, frais: NO_OVERRUN });
    const d = detailOf(await exportedSheet(w));
    expect([d.cell('Dépassement'), d.cell('Dépassement du payé')]).toEqual(['Oui', '—']);
    expect(JSON.stringify(await exportedSheet(w))).not.toMatch(/Aucun dépassement|"Aucun"/);
  }, 60_000);
});
