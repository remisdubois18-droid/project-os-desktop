/**
 * COORD-FUITES-D268, relance 2, point D12 (UC-08, UC-18 ; règle des fuites de D-267) contre le vrai serveur — le budget d'un
 * compte qui ne lit pas toutes les lignes est **recalculé sur les seules lignes lues**, par la fonction du noyau
 * (`computeBudget`) : sa réponse est celle du même monde **sans** la ligne cachée. Nombres écrits à la main :
 *
 *   Licences (lue)    : prévu 2 000, engagé 500, réalisé 100 ; logiciel ; fonctionnement ; 2026
 *   Matériel (cachée) : prévu 1 000, engagé 7 777, réalisé 333 ; matériel ; investissement ; 2027
 *   enveloppe du projet : 5 000 €
 *
 *   projet entier : 3 000 / 8 277 / 433 (dépassement) ; lecteur partiel : 2 000 / 500 / 100, aucune alerte.
 *
 * Deux mondes construits par les mêmes appels, l'un avec la ligne cachée (créée en dernier), l'autre sans : les réponses et
 * les exports du lecteur partiel y sont égaux (les identifiants, tirés au hasard, sont remplacés par le titre de la ligne).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { BudgetSummary, FinanceConfig } from '../../src/core/contracts/api/finance';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
import { docxAdapter } from '../../src/backend/modules/documents/docx';
import { pptxAdapter } from '../../src/backend/modules/documents/pptx';
import { dateStyles, readSheet } from '../../src/core/imports/xlsx';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

const WS = { kind: 'workspace' } as const;
const TODAY = '2026-06-01';
const envs: TestEnv[] = [];
afterEach(() => {
  for (const e of envs.splice(0)) e.cleanup();
});

/** Ce qui ne vient que de la ligne cachée : titre, montants, totaux du projet entier, catégorie, nature, année. */
const HIDDEN = [/Matériel/, /7\s?777/, /8\s?277/, /3\s?000/, /\b333\b/, /\b433\b/, /Investissement/, /2027/];

interface World {
  env: TestEnv;
  app: BackendApp;
  printer: FakePrinter;
  projectId: string;
  licences: string;
  hidden: string | null;
  admin?: { id: string };
  /** Remplace chaque identifiant tiré au hasard (projet, lignes) par un nom stable. */
  stable: (value: unknown) => string;
}

async function world(withHidden: boolean): Promise<World> {
  const env = testEnv();
  envs.push(env);
  const printer = fakePrinter();
  const app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: '1.3.0' }, key: 'test.d12', name: 'Méthode D12' });
  const def: MethodDefinition = withRecommendedFinance(draft.definition);
  (def.modules!.finance as FinanceConfig).budget!.types[0]!.dateField = 'date_commande';
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  const projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: draft.key, fields: { enveloppe_budgetaire: 5000 } })).id;
  const licences = (
    await app.call('items.create', {
      projectId,
      typeKey: 'ligne_budgetaire',
      title: 'Licences',
      fields: { montant_prevu: 2000, montant_engage: 500, montant_realise: 100, categorie: 'logiciel', nature: 'fonctionnement', date_commande: '2026-03-12' },
    } as never)
  ).id;
  const hidden = withHidden
    ? (
        await app.call('items.create', {
          projectId,
          typeKey: 'ligne_budgetaire',
          title: 'Matériel',
          fields: { montant_prevu: 1000, montant_engage: 7777, montant_realise: 333, categorie: 'materiel', nature: 'investissement', date_commande: '2027-05-02' },
        } as never)
      ).id
    : null;
  const stable = (value: unknown) => {
    let text = JSON.stringify(value).split(projectId).join('<projet>').split(licences).join('<licences>');
    if (hidden) text = text.split(hidden).join('<cachée>');
    return text;
  };
  return { env, app, printer, projectId, licences, hidden, stable };
}

async function member(w: World, name: string, permissions: AccessPermission[]) {
  const admin = (w.admin ??= (await w.app.call('access.enableTeam', { confirm: true, accountName: 'Admin' })).currentAccount!);
  await w.app.call('access.selectAccount', { accountId: admin.id });
  const acc = await w.app.call('access.createAccount', { name });
  const role = await w.app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await w.app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await w.app.call('access.selectAccount', { accountId: acc.id });
  return { admin, acc };
}
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const capability = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });
const object = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });
/** Lecture sous règle : seulement les éléments de nature « fonctionnement ». */
const byRule: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: WS, rule: { op: 'eq', field: 'nature', value: 'fonctionnement' } };
/** Lecteur partiel par objet : le projet, le budget, la ligne « Licences » seule. */
const byObject = (w: World): AccessPermission[] => [group('projects'), group('finance'), capability('documents.exportDashboard'), object(w.licences)];
const budget = (w: World) => w.app.call('finance.budget', { projectId: w.projectId });
const denials = (w: World) => w.app.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'")!.n;
const sheetRows = (file: string) => {
  const entries = zipEntries(file);
  const sheet = entries.find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
  const styles = entries.find((e) => e.name === 'xl/styles.xml')!.data.toString('utf8');
  return readSheet(sheet, [], dateStyles(styles), false).records.map((r) => r.cells);
};
function expectNothingHidden(text: string) {
  for (const h of HIDDEN) expect(text, String(h)).not.toMatch(h);
}

describe('D12 — `finance.budget` d’un lecteur partiel : recalculé sur les seules lignes lues', () => {
  it('témoin, mode individuel : le projet entier compte la ligne cachée (3 000 / 8 277 / 433, dépassement, 2027, investissement)', async () => {
    const w = await world(true);
    const s = await budget(w);
    expect(s.totals).toEqual({ planned: 3000, committed: 8277, actual: 433 });
    expect(s.lines.map((l) => l.title)).toEqual(['Licences', 'Matériel']);
    expect(s.byCategory.map((g) => g.label)).toEqual(['Matériel', 'Logiciel']);
    expect(s.outlook!.byYear.map((g) => g.label)).toEqual(['2026', '2027']);
    expect(s.alerts.some((a) => a.itemId === null && /Dépassement : le total commandé \(8\s277\s€\)/.test(a.message))).toBe(true);
  }, 60_000);

  it('par objet : chaque champ nommé par la demande ne compte que « Licences »', async () => {
    const w = await world(true);
    await member(w, 'Basile', byObject(w));
    const before = denials(w);
    const s = await budget(w);
    expect(s.lines.map((l) => l.title)).toEqual(['Licences']);
    expect(s.totals).toEqual({ planned: 2000, committed: 500, actual: 100 });
    expect(s.variances).toEqual({ committed: 1500, actual: 1900 });
    expect(s.byCategory.map((g) => [g.label, g.count, g.totals.planned])).toEqual([['Logiciel', 1, 2000]]);
    expect(s.byState.map((g) => [g.count, g.totals])).toEqual([[1, { planned: 2000, committed: 500, actual: 100 }]]);
    expect(s.alerts).toEqual([]);
    expect(s.explanations.find((e) => e.key === 'planned')).toMatchObject({ value: 2000 });
    expect(s.explanations.find((e) => e.key === 'planned')!.text).toContain('de 1 ligne non annulée');
    const o = s.outlook!;
    // Coût final estimé de l'étape 4a de BAO-8 (D-270) : le commandé (500 €) l'emporte sur le prévu (2 000 €).
    expect(o.totals).toEqual({ forecast: 500, toCommit: 1500, toPay: 400, variance: 1500 });
    expect(o.byYear.map((g) => g.label)).toEqual(['2026']);
    expect(o.byNature.map((g) => g.label)).toEqual(['Fonctionnement']);
    expect(o.alerts).toEqual([]);
    expect(o.explanations.find((e) => e.key === 'forecast')).toMatchObject({ value: 500 });
    // L'enveloppe est un champ de la fiche du projet, que le compte lit : gardée.
    expect(s.envelope).toEqual({ label: 'Enveloppe budgétaire', value: 5000 });
    expectNothingHidden(JSON.stringify(s));
    expect(denials(w)).toBe(before);
  }, 60_000);

  it('par objet et par règle : la réponse est celle du même monde sans la ligne cachée', async () => {
    for (const permissions of [(w: World) => byObject(w), () => [group('projects'), group('finance'), byRule]]) {
      const withHidden = await world(true);
      const without = await world(false);
      await member(withHidden, 'Basile', permissions(withHidden));
      await member(without, 'Basile', permissions(without));
      const a = await budget(withHidden);
      const b = await budget(without);
      expect(a.lines.map((l) => l.title)).toEqual(['Licences']);
      expect(withHidden.stable(a)).toBe(without.stable(b));
      expectNothingHidden(withHidden.stable(a));
    }
  }, 120_000);

  it('exports du budget (classeur et PDF) : égaux à ceux du monde sans la ligne cachée', async () => {
    const withHidden = await world(true);
    const without = await world(false);
    const out: string[][] = [];
    for (const w of [withHidden, without]) {
      await member(w, 'Basile', byObject(w));
      const x = await w.app.call('finance.exportBudget', { projectId: w.projectId, format: 'xlsx', targetPath: join(w.env.root, 'budget.xlsx') } as never);
      await w.app.call('finance.exportBudget', { projectId: w.projectId, format: 'pdf', targetPath: join(w.env.root, 'budget.pdf') } as never);
      out.push([w.stable(sheetRows(x.path)), w.stable(w.printer.calls[w.printer.calls.length - 1]!.html)]);
    }
    expect(out[0]![0]).toContain('Licences');
    expect(out[0]![0]).toBe(out[1]![0]);
    expect(out[0]![1]).toContain('Licences');
    expect(out[0]![1]).toBe(out[1]![1]);
    for (const text of out[0]!) expectNothingHidden(text);
  }, 120_000);

  it('export du tableau de bord (encarts « budget » et graphique, PDF et classeur) : égal à celui du monde sans la ligne cachée', async () => {
    const withHidden = await world(true);
    const without = await world(false);
    const out: string[][] = [];
    for (const w of [withHidden, without]) {
      await member(w, 'Basile', [...byObject(w), capability('items.list')]);
      const base = { projectId: w.projectId, today: TODAY, sections: ['budget', 'budgetChart'] };
      await w.app.call('documents.exportDashboard', { ...base, format: 'pdf', targetPath: join(w.env.root, 'tdb.pdf') } as never);
      const x = await w.app.call('documents.exportDashboard', { ...base, format: 'xlsx', targetPath: join(w.env.root, 'tdb.xlsx') } as never);
      out.push([w.stable(w.printer.calls[w.printer.calls.length - 1]!.html), w.stable(sheetRows(x.path))]);
    }
    expect(out[0]![0]).toMatch(/2\s000/);
    expect(out[0]![0]).toBe(out[1]![0]);
    expect(out[0]![1]).toBe(out[1]![1]);
    for (const text of out[0]!) expectNothingHidden(text);
  }, 120_000);

  it('point d’avancement créé par le lecteur partiel : totaux du budget des seules lignes lues', async () => {
    const w = await world(true);
    await member(w, 'Basile', [...byObject(w), capability('report.create')]);
    const r = await w.app.call('report.create', { projectId: w.projectId, reportDate: TODAY, weather: 'good', weatherNote: '' } as never);
    expect(r.budget).toEqual({ currency: '€', planned: 2000, committed: 500, actual: 100 });
    expectNothingHidden(w.stable(r));
  }, 60_000);

  // Relance 3, D9 (choix de la coordination) : les totaux gardés avec un point (pris par son créateur) et la ligne d'écart du budget ne sont
  // rendus qu'à un compte qui lit tout le projet (`finance.budget` et `items.list` accordés sans restriction) ; un cliché ne se recalcule pas.
  it('D9 — point d’avancement créé par un lecteur complet, relu par le lecteur partiel (`report.get`, `report.latest`, Word, diaporama) : rien de la ligne cachée', async () => {
    const w = await world(true);
    const { admin } = await member(w, 'Basile', [...byObject(w), capability('report.exportWord'), capability('report.exportDeck')]);
    await w.app.call('access.selectAccount', { accountId: admin.id });
    const created = await w.app.call('report.create', { projectId: w.projectId, reportDate: TODAY, weather: 'good', weatherNote: '' } as never);
    expect(created.budget).toEqual({ currency: '€', planned: 3000, committed: 8277, actual: 433 });
    const sections = ['budget'] as never;
    // Témoin : l'administrateur relit les totaux gardés et la ligne d'écart du budget.
    expect((await w.app.call('report.get', { id: created.id })).budget).toEqual(created.budget);
    expect(JSON.stringify((await w.app.call('report.latest', { projectId: w.projectId, sections }))!.context.gaps)).toMatch(/8\s?277/);
    const basile = (await w.app.call('access.accounts')).find((a) => a.name === 'Basile')!;
    await w.app.call('access.selectAccount', { accountId: basile.id });
    const got = await w.app.call('report.get', { id: created.id });
    expect(got.budget).toBeNull();
    const latest = await w.app.call('report.latest', { projectId: w.projectId, sections });
    expect(latest!.context.gaps).toBeNull();
    expectNothingHidden(w.stable({ got, latest }));
    const word = await w.app.call('report.exportWord', { projectId: w.projectId, reportId: created.id, targetPath: join(w.env.root, 'rapport.docx'), sections });
    const deck = await w.app.call('report.exportDeck', { projectId: w.projectId, reportId: created.id, targetPath: join(w.env.root, 'comite.pptx'), sections });
    const texts = [docxAdapter.read(word.written.path).text, pptxAdapter.read(deck.written.path).text];
    for (const text of texts) {
      expect(text).toContain('Refonte intranet');
      expectNothingHidden(text);
    }
    expect(denials(w)).toBe(0);
  }, 60_000);

  it('D9, témoins — lecteur de tout le projet sans être administrateur : totaux gardés et ligne d’écart rendus ; lecteur du budget et de chaque ligne par des portées étroites : non (pas « tout le projet »)', async () => {
    const w = await world(true);
    const { admin } = await member(w, 'Complet', [group('projects'), group('finance'), group('items')]);
    await w.app.call('access.selectAccount', { accountId: admin.id });
    const created = await w.app.call('report.create', { projectId: w.projectId, reportDate: TODAY, weather: 'good', weatherNote: '' } as never);
    const complet = (await w.app.call('access.accounts')).find((a) => a.name === 'Complet')!;
    await w.app.call('access.selectAccount', { accountId: complet.id });
    expect((await w.app.call('report.get', { id: created.id })).budget).toEqual({ currency: '€', planned: 3000, committed: 8277, actual: 433 });
    expect(JSON.stringify((await w.app.call('report.latest', { projectId: w.projectId, sections: ['budget'] as never }))!.context.gaps)).toMatch(/8\s?277/);
    // Limite écrite au journal : ce compte lit pourtant chaque ligne ; « tout le projet » se décide sans regarder les éléments un à un.
    await member(w, 'Étroit', [group('projects'), group('finance'), object(w.licences), object(w.hidden!)]);
    expect((await w.app.call('report.get', { id: created.id })).budget).toBeNull();
    // Lecteur de tous les éléments sans « Lire le budget » : rien non plus (comme avant la relance 3).
    await member(w, 'Sans budget', [group('projects'), group('items')]);
    expect((await w.app.call('report.get', { id: created.id })).budget).toBeNull();
    expect((await w.app.call('report.latest', { projectId: w.projectId, sections: ['budget'] as never }))!.context.gaps).toBeNull();
  }, 60_000);

  it('lecteur de toutes les lignes (en équipe) et mode individuel : exactement la réponse du module', async () => {
    const w = await world(true);
    const individual = await budget(w);
    // Lecteur de tout l'espace, puis lecteur de chaque ligne par des portées étroites (le type, puis chaque objet).
    const readers: AccessPermission[][] = [
      [group('projects'), group('finance'), group('items')],
      [group('projects'), group('finance'), { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'ligne_budgetaire' } }],
      [group('projects'), group('finance'), object(w.licences), object(w.hidden!)],
    ];
    for (const [i, permissions] of readers.entries()) {
      await member(w, `Complet ${i}`, permissions);
      const s = await budget(w);
      // Seul le coût des ressources dépend d'un autre droit (BAO-8 : « non montré (droit) » pour ces comptes) ; tout le reste est la réponse du module.
      expect(s.outlook!.resources!.status).toBe('hidden');
      expect({ ...s, outlook: { ...s.outlook!, resources: individual.outlook!.resources } }).toEqual(individual);
    }
    expect(individual.totals).toEqual({ planned: 3000, committed: 8277, actual: 433 });
  }, 60_000);

  it('aucune ligne lue : budget vide du même monde sans aucune ligne, sans rien du projet entier', async () => {
    const w = await world(true);
    await member(w, 'Vide', [group('projects'), group('finance')]);
    const s: BudgetSummary = await budget(w);
    expect(s.lines).toEqual([]);
    expect(s.totals).toEqual({ planned: 0, committed: 0, actual: 0 });
    expect(s.byCategory).toEqual([]);
    expect(s.outlook!.byYear).toEqual([]);
    expect(s.alerts).toEqual([]);
    expectNothingHidden(JSON.stringify(s).replace(/5\s?000/g, ''));
  }, 60_000);
});
