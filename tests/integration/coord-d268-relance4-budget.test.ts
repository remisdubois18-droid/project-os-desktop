/**
 * COORD-FUITES-D268, relance 4 (UC-08, UC-18, UC-15 ; règle des fuites de D-267) contre le vrai serveur. Même monde que
 * `coord-d268-relance2-budget.test.ts`, nombres écrits à la main :
 *
 *   Licences (lue)    : prévu 2 000, engagé 500, réalisé 100 ; logiciel ; fonctionnement ; 2026
 *   Matériel (cachée) : prévu 1 000, engagé 7 777, réalisé 333 ; matériel ; investissement ; 2027
 *   projet entier : 3 000 / 8 277 / 433 ; lecteur partiel : 2 000 / 500 / 100.
 *
 * - m2 (b) : `baselines.compare` ne rend le coût prévu (cliché de la référence et état du jour, totaux du projet entier) qu'à un
 *   compte qui lit chaque élément vivant du projet ; un cliché ne se recalcule pas.
 * - m6 : la ligne d'écart du budget d'un point créé par un lecteur partiel dit que ses totaux sont ceux des lignes que lisait
 *   l'auteur (écran par `report.latest`, Word, diaporama) ; un point créé par un lecteur de tout le projet ne porte pas la mention.
 * - D12a (mutation qui survivait) : le budget lu par un appel imbriqué (export du tableau de bord, création d'un point) est
 *   recalculé comme celui d'un appel direct, explications comprises.
 * - m5 : une seule fonction (`projectBudget`) pour le budget d'un projet, employée par le module et par le filtre d'accès.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { BudgetSummary, FinanceConfig } from '../../src/core/contracts/api/finance';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { computeBudget, resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { projectBudget } from '../../src/core/finance/project-budget';
import { docxAdapter } from '../../src/backend/modules/documents/docx';
import { pptxAdapter } from '../../src/backend/modules/documents/pptx';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter } from '../helpers/print';
import { AUTHOR_PARTIAL_SCOPE } from '../../src/core/reports/report-values';

const WS = { kind: 'workspace' } as const;
const TODAY = '2026-06-01';
const envs: TestEnv[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  for (const e of envs.splice(0)) e.cleanup();
});

/** Ce qui ne vient que de la ligne cachée : titre, montants, totaux du projet entier, catégorie, nature, année. */
const HIDDEN = [/Matériel/, /7\s?777/, /8\s?277/, /3\s?000/, /\b333\b/, /\b433\b/, /Investissement/, /2027/];
const MENTION = 'lignes que lisait l’auteur du point';

interface World {
  env: TestEnv;
  app: BackendApp;
  projectId: string;
  licences: string;
  hidden: string | null;
  admin?: { id: string };
  stable: (value: unknown) => string;
}

async function world(withHidden: boolean): Promise<World> {
  const env = testEnv();
  envs.push(env);
  const app = env.makeApp({ printer: fakePrinter() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: '1.3.0' }, key: 'test.d12', name: 'Méthode D12' });
  const def: MethodDefinition = withRecommendedFinance(draft.definition);
  (def.modules!.finance as FinanceConfig).budget!.types[0]!.dateField = 'date_commande';
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  const projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: draft.key, fields: { enveloppe_budgetaire: 5000 } })).id;
  const line = async (title: string, fields: Record<string, unknown>) => (await app.call('items.create', { projectId, typeKey: 'ligne_budgetaire', title, fields } as never)).id;
  const licences = await line('Licences', { montant_prevu: 2000, montant_engage: 500, montant_realise: 100, categorie: 'logiciel', nature: 'fonctionnement', date_commande: '2026-03-12' });
  const hidden = withHidden ? await line('Matériel', { montant_prevu: 1000, montant_engage: 7777, montant_realise: 333, categorie: 'materiel', nature: 'investissement', date_commande: '2027-05-02' }) : null;
  const stable = (value: unknown) => {
    let text = JSON.stringify(value).split(projectId).join('<projet>').split(licences).join('<licences>');
    if (hidden) text = text.split(hidden).join('<cachée>');
    return text;
  };
  return { env, app, projectId, licences, hidden, stable };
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
const as = async (w: World, name: string) => w.app.call('access.selectAccount', { accountId: (await w.app.call('access.accounts')).find((a) => a.name === name)!.id });
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const capability = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });
const object = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });
/** Lecteur partiel par objet : le projet, le budget, la ligne « Licences » seule. */
const byObject = (w: World): AccessPermission[] => [group('projects'), group('finance'), object(w.licences)];
const denials = (w: World) => w.app.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'")!.n;
function expectNothingHidden(text: string) {
  for (const h of HIDDEN) expect(text, String(h)).not.toMatch(h);
}

describe('m2 (b) — `baselines.compare` : coût prévu rendu seulement à qui lit chaque élément du projet', () => {
  it('lecteur partiel avec « Lire le budget » : `budget` nul, rien de la ligne cachée, aucun refus inscrit ; témoins', async () => {
    const w = await world(true);
    const baseline = await w.app.call('baselines.capture', { projectId: w.projectId, label: 'Départ' });
    const compare = () => w.app.call('baselines.compare', { projectId: w.projectId, baselineId: baseline.id });
    // Témoin, mode individuel : le coût prévu est celui du projet entier.
    expect((await compare()).budget!.baseline).toMatchObject({ planned: 3000, committed: 8277, actual: 433 });
    await member(w, 'Basile', [...byObject(w), capability('baselines.compare')]);
    const partial = await compare();
    expect(partial.budgetCaptured).toBe(true);
    expect(partial.budget).toBeNull();
    expectNothingHidden(w.stable(partial));
    expect(denials(w)).toBe(0);
    // Témoins : lecteur de tout le projet (non administrateur), et lecteur de chaque élément par des portées étroites : rendu.
    await member(w, 'Complet', [group('projects'), group('finance'), group('items'), capability('baselines.compare')]);
    expect((await compare()).budget!.current).toMatchObject({ planned: 3000, committed: 8277, actual: 433 });
    await member(w, 'Étroit', [group('projects'), group('finance'), object(w.licences), object(w.hidden!), capability('baselines.compare')]);
    expect((await compare()).budget!.baseline).toMatchObject({ planned: 3000 });
    // Sans « Lire le budget » : nul, comme avant.
    await member(w, 'Sans budget', [group('projects'), group('items'), capability('baselines.compare')]);
    expect((await compare()).budget).toBeNull();
  }, 60_000);
});

describe('m6 — totaux d’un point créé par un lecteur partiel : dits « lignes que lisait l’auteur du point »', () => {
  const sections = ['budget'] as never;
  const exportsOf = async (w: World, reportId: string, tag: string) => {
    const word = await w.app.call('report.exportWord', { projectId: w.projectId, reportId, targetPath: join(w.env.root, `rapport-${tag}.docx`), sections });
    const deck = await w.app.call('report.exportDeck', { projectId: w.projectId, reportId, targetPath: join(w.env.root, `comite-${tag}.pptx`), sections });
    return [docxAdapter.read(word.written.path).text, pptxAdapter.read(deck.written.path).text];
  };

  it('point de l’auteur partiel relu par un lecteur complet : mention à l’écran (`report.latest`), au Word et au diaporama', async () => {
    const w = await world(true);
    await member(w, 'Basile', [...byObject(w), capability('report.create')]);
    const created = await w.app.call('report.create', { projectId: w.projectId, reportDate: TODAY, weather: 'good', weatherNote: '' } as never);
    expect(created.budget).toEqual({ currency: '€', planned: 2000, committed: 500, actual: 100 });
    await w.app.call('access.selectAccount', { accountId: w.admin!.id });
    const gaps = (await w.app.call('report.latest', { projectId: w.projectId, sections }))!.context.gaps!;
    // MANDAT-AUTONOMIE l3-1 (relecture R1 ; ajusté par la coordination, CH-329) : un point d'auteur partiel porte aussi la mention
    // de portée limitée après la ligne du budget.
    expect(gaps).toEqual([expect.any(String), AUTHOR_PARTIAL_SCOPE]);
    expect(gaps[0]).toMatch(/^Budget au 01\/06\/2026 \(lignes que lisait l’auteur du point\) : prévu 2\s000 €, commandé 500 €, payé 100 €$/);
    for (const text of await exportsOf(w, created.id, 'partiel')) expect(text).toContain(MENTION);
  }, 60_000);

  it('témoin : point créé par un lecteur de tout le projet : aucune mention', async () => {
    const w = await world(true);
    await member(w, 'Complet', [group('projects'), group('finance'), group('items'), capability('report.create')]);
    const created = await w.app.call('report.create', { projectId: w.projectId, reportDate: TODAY, weather: 'good', weatherNote: '' } as never);
    expect(created.budget).toEqual({ currency: '€', planned: 3000, committed: 8277, actual: 433 });
    await w.app.call('access.selectAccount', { accountId: w.admin!.id });
    const gaps = (await w.app.call('report.latest', { projectId: w.projectId, sections }))!.context.gaps!;
    expect(gaps).toHaveLength(1);
    expect(gaps[0]).toMatch(/^Budget au 01\/06\/2026 : prévu 3\s000 €, commandé 8\s277 €, payé 433 €$/);
    for (const text of await exportsOf(w, created.id, 'complet')) expect(text).not.toContain(MENTION);
  }, 60_000);
});

describe('D12a — budget lu par un appel imbriqué : recalculé comme un appel direct, explications comprises', () => {
  /** Réponses de `finance.budget` rendues pendant `run` (appels imbriqués du tableau de bord et du point). */
  async function nestedBudgets(w: World, run: () => Promise<unknown>): Promise<BudgetSummary[]> {
    const seen: Promise<unknown>[] = [];
    const original = w.app.call.bind(w.app) as (m: string, p: unknown) => Promise<unknown>;
    vi.spyOn(w.app, 'call').mockImplementation(((m: string, p: unknown) => {
      const r = original(m, p);
      if (m === 'finance.budget') seen.push(r);
      return r;
    }) as never);
    await run();
    vi.restoreAllMocks();
    return (await Promise.all(seen)) as BudgetSummary[];
  }

  it.each([
    ['export du tableau de bord', (w: World) => w.app.call('documents.exportDashboard', { projectId: w.projectId, today: TODAY, sections: ['budget', 'budgetChart'], format: 'xlsx', targetPath: join(w.env.root, 'tdb.xlsx') } as never)],
    ['création d’un point', (w: World) => w.app.call('report.create', { projectId: w.projectId, reportDate: TODAY, weather: 'good', weatherNote: '' } as never)],
  ])('%s : chaque budget imbriqué est celui du monde sans la ligne cachée', async (_name, run) => {
    const out: string[] = [];
    for (const w of [await world(true), await world(false)]) {
      await member(w, 'Basile', [...byObject(w), capability('items.list'), capability('documents.exportDashboard'), capability('report.create')]);
      const direct = await w.app.call('finance.budget', { projectId: w.projectId });
      const nested = await nestedBudgets(w, () => run(w));
      expect(nested.length).toBeGreaterThan(0);
      // Le coût des ressources (`outlook.resources`, BAO-8) n'est joint qu'à la lecture directe du budget : mis à part ici.
      const { resources: _resources, ...outlook } = direct.outlook!;
      for (const b of nested) {
        expect(b.explanations).toEqual(direct.explanations);
        expect(b.outlook?.explanations).toEqual(direct.outlook?.explanations);
        expect(w.stable(b)).toBe(w.stable({ ...direct, outlook }));
      }
      out.push(w.stable(nested));
    }
    expect(out[0]).toBe(out[1]);
    expect(out[0]).toContain('de 1 ligne non annulée');
    expectNothingHidden(out[0]!);
  }, 120_000);
});

describe('m5 — une seule fonction pour le budget d’un projet', () => {
  it('`projectBudget` rend exactement `computeBudget` avec la configuration résolue de la méthode', async () => {
    const w = await world(true);
    const project = w.app.requireSession().projects.get(w.projectId);
    const def = w.app.requireSession().projects.methodOf(project);
    const items = await w.app.call('items.list', { projectId: w.projectId });
    const expected = computeBudget(def, resolveFinanceConfig(def), items, project.fields);
    expect(projectBudget(def, items, project.fields)).toEqual(expected);
    expect(expected.totals).toEqual({ planned: 3000, committed: 8277, actual: 433 });
    // Le module rend ce budget (hors coût des ressources, ajouté par le module à part).
    const { outlook: _a, ...served } = await w.app.call('finance.budget', { projectId: w.projectId });
    const { outlook: _b, ...core } = expected;
    expect(served).toEqual(core);
  }, 60_000);
});
