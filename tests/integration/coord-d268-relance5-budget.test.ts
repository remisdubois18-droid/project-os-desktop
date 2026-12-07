/**
 * COORD-FUITES-D268, relance 5 (UC-08, UC-18, UC-15 ; règle des fuites de D-267) contre le vrai serveur. Même monde que
 * `coord-d268-relance4-budget.test.ts`, nombres écrits à la main :
 *
 *   Licences (lue)    : prévu 2 000, engagé 500, réalisé 100 ; logiciel ; fonctionnement ; 2026
 *   Matériel (cachée) : prévu 1 000, engagé 7 777, réalisé 333 ; matériel ; investissement ; 2027
 *   projet entier : 3 000 / 8 277 / 433 ; lecteur partiel : 2 000 / 500 / 100.
 *
 * - Bq1 : le coût prévu d'une référence (`baselines.compare`) n'est rendu qu'à un compte qui lit chaque élément du projet,
 *   **supprimés compris** — sinon une ligne jamais lue, une fois supprimée, se lisait par l'écart entre le cliché et le jour.
 * - Bq2 : les totaux gardés avec un point (et sa ligne d'écart) ne sont rendus qu'à un compte qui lit chaque élément du projet,
 *   supprimés compris ; la capacité `items.list` seule ne le prouve pas.
 * - m1 (relecture r4) : la portée gardée avec un point suit ce que son auteur lit vraiment ; un auteur partiel qui a `items.list`
 *   reçoit la mention « lignes que lisait l'auteur du point ».
 * - m5 (relecture r4) : un point d'ancienne forme (portée inconnue) ne porte pas la mention.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { FinanceConfig } from '../../src/core/contracts/api/finance';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
import { docxAdapter } from '../../src/backend/modules/documents/docx';
import { pptxAdapter } from '../../src/backend/modules/documents/pptx';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter } from '../helpers/print';
import { AUTHOR_PARTIAL_SCOPE } from '../../src/core/reports/report-values';

const WS = { kind: 'workspace' } as const;
const TODAY = '2026-06-01';
const envs: TestEnv[] = [];
afterEach(() => {
  for (const e of envs.splice(0)) e.cleanup();
});

/** Ce qui ne vient que de la ligne cachée : titre, montants, totaux du projet entier, écarts, catégorie, nature, année. */
const HIDDEN = [/Matériel/, /7\s?777/, /8\s?277/, /3\s?000/, /1\s?000/, /\b333\b/, /\b433\b/, /Investissement/, /2027/];
const MENTION = 'lignes que lisait l’auteur du point';
const WHOLE = { currency: '€', planned: 3000, committed: 8277, actual: 433 };
const PARTIAL = { currency: '€', planned: 2000, committed: 500, actual: 100 };
const sections = ['budget'] as never;

interface World {
  env: TestEnv;
  app: BackendApp;
  projectId: string;
  licences: string;
  hidden: string;
  admin?: { id: string };
  accounts: Map<string, string>;
  stable: (value: unknown) => string;
}

async function world(): Promise<World> {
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
  const hidden = await line('Matériel', { montant_prevu: 1000, montant_engage: 7777, montant_realise: 333, categorie: 'materiel', nature: 'investissement', date_commande: '2027-05-02' });
  const stable = (value: unknown) => JSON.stringify(value).split(projectId).join('<projet>').split(licences).join('<licences>').split(hidden).join('<cachée>');
  return { env, app, projectId, licences, hidden, accounts: new Map(), stable };
}

async function member(w: World, name: string, permissions: AccessPermission[]) {
  const admin = (w.admin ??= (await w.app.call('access.enableTeam', { confirm: true, accountName: 'Admin' })).currentAccount!);
  await w.app.call('access.selectAccount', { accountId: admin.id });
  const acc = await w.app.call('access.createAccount', { name });
  const role = await w.app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await w.app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await w.app.call('access.selectAccount', { accountId: acc.id });
  w.accounts.set(name, acc.id);
  return acc;
}
const as = (w: World, name: string) => w.app.call('access.selectAccount', { accountId: w.accounts.get(name)! });
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const capability = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });
const object = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });
/** Lecture sous règle : seulement les éléments de nature « fonctionnement » (« Licences »). */
const byRule: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: WS, rule: { op: 'eq', field: 'nature', value: 'fonctionnement' } };
const base = [group('projects'), group('finance')];
/** Les trois lecteurs partiels de la relecture : par objet, par objet avec `items.list`, par règle. */
const PARTIAL_READERS: [string, (w: World) => AccessPermission[]][] = [
  ['par objet', (w) => [...base, object(w.licences)]],
  ['par objet avec `items.list`', (w) => [...base, object(w.licences), capability('items.list')]],
  ['par règle', () => [...base, byRule]],
];
const denials = (w: World) => w.app.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'")!.n;
function expectNothingHidden(text: string) {
  for (const h of HIDDEN) expect(text, String(h)).not.toMatch(h);
}
async function deleteHidden(w: World) {
  await w.app.call('access.selectAccount', { accountId: w.admin!.id });
  const item = await w.app.call('items.get', { id: w.hidden });
  await w.app.call('items.delete', { id: w.hidden, rev: item.rev });
}
const createReport = (w: World) => w.app.call('report.create', { projectId: w.projectId, reportDate: TODAY, weather: 'good', weatherNote: '' } as never);
const exportsOf = async (w: World, reportId: string, tag: string) => {
  const word = await w.app.call('report.exportWord', { projectId: w.projectId, reportId, targetPath: join(w.env.root, `rapport-${tag}.docx`), sections });
  const deck = await w.app.call('report.exportDeck', { projectId: w.projectId, reportId, targetPath: join(w.env.root, `comite-${tag}.pptx`), sections });
  return [docxAdapter.read(word.written.path).text, pptxAdapter.read(deck.written.path).text];
};
const EXPORTS = [capability('report.exportWord'), capability('report.exportDeck')];

describe('Bq1 — `baselines.compare` : une ligne jamais lue, une fois supprimée, ne se lit pas par les écarts du coût prévu', () => {
  it.each(PARTIAL_READERS)('lecteur partiel %s, référence prise avec « Matériel », puis ligne supprimée : `budget` nul, `removed` vide, rien de la ligne', async (_name, permissions) => {
    const w = await world();
    const baseline = await w.app.call('baselines.capture', { projectId: w.projectId, label: 'Départ' });
    await member(w, 'Basile', [...permissions(w), capability('baselines.compare')]);
    await deleteHidden(w);
    const compare = () => w.app.call('baselines.compare', { projectId: w.projectId, baselineId: baseline.id });
    // Témoin, administrateur : la ligne supprimée est dans `removed`, et le coût prévu porte l'écart de ses montants.
    const whole = await compare();
    expect(whole.removed.map((x) => x.id)).toEqual([w.hidden]);
    expect(whole.budget!.baseline).toMatchObject({ planned: 3000, committed: 8277, actual: 433 });
    expect(whole.budget!.current).toMatchObject({ planned: 2000, committed: 500, actual: 100 });
    const before = denials(w);
    await as(w, 'Basile');
    // Le compte lit pourtant chaque élément **vivant** du projet (« Licences » seule reste).
    expect((await w.app.call('finance.budget', { projectId: w.projectId })).totals).toEqual({ planned: 2000, committed: 500, actual: 100 });
    const partial = await compare();
    expect(partial.removed).toEqual([]);
    expect(partial.budgetCaptured).toBe(true);
    expect(partial.budget).toBeNull();
    expectNothingHidden(w.stable(partial));
    expect(denials(w)).toBe(before);
  }, 60_000);

  it('témoins après la suppression : lecteur de tout le projet, et lecteur de chaque élément par des portées étroites (ligne supprimée comprise) : coût prévu rendu', async () => {
    const w = await world();
    const baseline = await w.app.call('baselines.capture', { projectId: w.projectId, label: 'Départ' });
    await member(w, 'Complet', [...base, group('items'), capability('baselines.compare')]);
    await member(w, 'Étroit', [...base, object(w.licences), object(w.hidden), capability('baselines.compare')]);
    await deleteHidden(w);
    for (const name of ['Complet', 'Étroit']) {
      await as(w, name);
      const cmp = await w.app.call('baselines.compare', { projectId: w.projectId, baselineId: baseline.id });
      expect(cmp.budget!.baseline, name).toMatchObject({ planned: 3000, committed: 8277, actual: 433 });
      expect(cmp.budget!.current, name).toMatchObject({ planned: 2000, committed: 500, actual: 100 });
      expect(cmp.removed.map((x) => x.id), name).toEqual([w.hidden]);
    }
  }, 60_000);
});

describe('Bq2 — totaux gardés d’un point : rendus seulement à qui lit chaque élément du projet', () => {
  it.each([
    ['par objet avec `items.list`', (w: World) => [...base, object(w.licences), capability('items.list'), ...EXPORTS]],
    ['par règle avec `items.list`', () => [...base, byRule, capability('items.list'), ...EXPORTS]],
  ] as [string, (w: World) => AccessPermission[]][])('lecteur partiel %s, point créé par l’administrateur : `report.get`, `report.latest`, Word et diaporama sans rien de la ligne cachée', async (_name, permissions) => {
    const w = await world();
    await member(w, 'Basile', permissions(w));
    await w.app.call('access.selectAccount', { accountId: w.admin!.id });
    const created = await createReport(w);
    expect(created.budget).toEqual(WHOLE);
    // Témoin, administrateur : totaux gardés et ligne d'écart rendus.
    expect((await w.app.call('report.get', { id: created.id })).budget).toEqual(WHOLE);
    expect(JSON.stringify((await w.app.call('report.latest', { projectId: w.projectId, sections }))!.context.gaps)).toMatch(/8\s?277/);
    const before = denials(w);
    await as(w, 'Basile');
    expect((await w.app.call('finance.budget', { projectId: w.projectId })).totals).toEqual({ planned: 2000, committed: 500, actual: 100 });
    // Constat D23, fuite fermée par EQUIPE-DROITS 1b : `items.list` ne rend plus que les éléments que ce compte lit
    // (ici « Licences » seule) ; « Matériel » n'y figure plus.
    const listed = (await w.app.call('items.list', { projectId: w.projectId })).map((i) => i.title).sort();
    expect(listed).toEqual(['Licences']);
    expect(listed).not.toContain('Matériel');
    const got = await w.app.call('report.get', { id: created.id });
    expect(got.budget).toBeNull();
    for (const total of [/8\s?277/, /3\s?000/, /\b433\b/]) expect(w.stable(got), String(total)).not.toMatch(total);
    const latest = (await w.app.call('report.latest', { projectId: w.projectId, sections }))!;
    expect(latest.context.gaps).toBeNull();
    expectNothingHidden(w.stable(latest));
    for (const text of await exportsOf(w, created.id, 'partiel')) expectNothingHidden(text);
    expect(denials(w)).toBe(before);
  }, 60_000);

  it('ligne cachée supprimée après le point : le lecteur partiel qui lit chaque élément vivant ne reçoit toujours pas les totaux gardés ; témoins', async () => {
    const w = await world();
    await member(w, 'Basile', [...base, object(w.licences), capability('items.list')]);
    await member(w, 'Complet', [...base, group('items')]);
    await member(w, 'Tout par objet', [...base, object(w.licences), object(w.hidden), capability('items.list')]);
    await w.app.call('access.selectAccount', { accountId: w.admin!.id });
    const created = await createReport(w);
    await deleteHidden(w);
    await as(w, 'Basile');
    expect((await w.app.call('report.get', { id: created.id })).budget).toBeNull();
    expect((await w.app.call('report.latest', { projectId: w.projectId, sections }))!.context.gaps).toBeNull();
    // Témoins : lecteur de tout le projet, et lecteur de chaque élément un à un (supprimé compris) avec la liste des éléments.
    for (const name of ['Complet', 'Tout par objet']) {
      await as(w, name);
      expect((await w.app.call('report.get', { id: created.id })).budget, name).toEqual(WHOLE);
      expect(JSON.stringify((await w.app.call('report.latest', { projectId: w.projectId, sections }))!.context.gaps), name).toMatch(/8\s?277/);
    }
  }, 60_000);
});

describe('m1 (relecture r4) — la portée gardée avec un point suit ce que son auteur lit vraiment', () => {
  it.each([
    ['par objet avec `items.list`', (w: World) => [...base, object(w.licences), capability('items.list'), capability('report.create')]],
    ['par règle avec `items.list`', () => [...base, byRule, capability('items.list'), capability('report.create')]],
  ] as [string, (w: World) => AccessPermission[]][])('auteur partiel %s : point à 2 000 / 500 / 100, mention à l’écran, au Word et au diaporama', async (_name, permissions) => {
    const w = await world();
    await member(w, 'Basile', permissions(w));
    const created = await createReport(w);
    expect(created.budget).toEqual(PARTIAL);
    await w.app.call('access.selectAccount', { accountId: w.admin!.id });
    const gaps = (await w.app.call('report.latest', { projectId: w.projectId, sections }))!.context.gaps!;
    // MANDAT-AUTONOMIE l3-1 (relecture R1 ; ajusté par la coordination, CH-329) : un point d'auteur partiel porte aussi la mention
    // de portée limitée après la ligne du budget.
    expect(gaps).toEqual([expect.any(String), AUTHOR_PARTIAL_SCOPE]);
    expect(gaps[0]).toMatch(/^Budget au 01\/06\/2026 \(lignes que lisait l’auteur du point\) : prévu 2\s000 €, commandé 500 €, payé 100 €$/);
    for (const text of await exportsOf(w, created.id, 'partiel')) expect(text).toContain(MENTION);
    // La portée gardée n'est pas « tout le projet » : les types des éléments que l'auteur lisait.
    const stored = w.app.requireSession().db.get<{ snapshot: string }>('SELECT snapshot FROM progress_reports WHERE id = ?', created.id)!;
    expect((JSON.parse(stored.snapshot) as { scope: unknown }).scope).toEqual(['ligne_budgetaire']);
  }, 60_000);

  it('témoin : auteur qui a `items.list` et lit chaque élément un à un : totaux du projet entier, portée « tout le projet », aucune mention', async () => {
    const w = await world();
    await member(w, 'Tout par objet', [...base, object(w.licences), object(w.hidden), capability('items.list'), capability('report.create')]);
    const created = await createReport(w);
    expect(created.budget).toEqual(WHOLE);
    const stored = w.app.requireSession().db.get<{ snapshot: string }>('SELECT snapshot FROM progress_reports WHERE id = ?', created.id)!;
    expect((JSON.parse(stored.snapshot) as { scope: unknown }).scope).toBeNull();
    await w.app.call('access.selectAccount', { accountId: w.admin!.id });
    const gaps = (await w.app.call('report.latest', { projectId: w.projectId, sections }))!.context.gaps!;
    expect(gaps[0]).toMatch(/^Budget au 01\/06\/2026 : prévu 3\s000 €, commandé 8\s277 €, payé 433 €$/);
    for (const text of await exportsOf(w, created.id, 'complet')) expect(text).not.toContain(MENTION);
  }, 60_000);
});

describe('m5 (relecture r4) — point d’ancienne forme (portée inconnue) : pas de mention', () => {
  it('cliché gardé sous l’ancienne forme (tableau seul) : la ligne du budget ne porte pas la mention ; portée connue et partielle : mention gardée', async () => {
    const w = await world();
    const created = await createReport(w);
    const db = w.app.requireSession().db;
    const stored = db.get<{ snapshot: string }>('SELECT snapshot FROM progress_reports WHERE id = ?', created.id)!;
    const items = (JSON.parse(stored.snapshot) as { items: unknown[] }).items;
    // Ancienne forme : le tableau des éléments seul, sans portée.
    db.run('UPDATE progress_reports SET snapshot = ? WHERE id = ?', JSON.stringify(items), created.id);
    const line = async () => (await w.app.call('report.latest', { projectId: w.projectId, sections }))!.context.gaps![0]!;
    expect(await line()).toMatch(/^Budget au 01\/06\/2026 : prévu 3\s000 €, commandé 8\s277 €, payé 433 €$/);
    // Portée connue et partielle (forme actuelle) : mention.
    db.run('UPDATE progress_reports SET snapshot = ? WHERE id = ?', JSON.stringify({ scope: ['ligne_budgetaire'], items }), created.id);
    expect(await line()).toContain(MENTION);
    // Portée connue et entière : pas de mention.
    db.run('UPDATE progress_reports SET snapshot = ? WHERE id = ?', JSON.stringify({ scope: null, items }), created.id);
    expect(await line()).not.toContain(MENTION);
  }, 60_000);
});
