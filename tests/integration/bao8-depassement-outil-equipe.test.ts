/**
 * BAO-8, relance 1 de 4a (D-271 ; UC-18, UC-14, UC-21, UC-15) — données de l'outil du dépassement (cause, coût, « vu », somme
 * gardée) sur l'API réelle :
 * - écrites par `items.update` et relues par `items.get` et `items.list` (CH-211), sous le seul droit de la ligne ;
 * - un compte qui ne lit pas la ligne n'en reçoit rien (`items.list`, `finance.budget`, `finance.exportBudget`, historique) ;
 *   un compte sans écriture ne peut pas les poser ; aucun `access.denied` en trop ;
 * - m2 : l'explication « N lignes dont la valeur saisie est relevée au payé » d'un lecteur partiel égale celle d'un projet qui
 *   ne contiendrait que ses lignes ;
 * - migration de version (CH-215) : gardées si le type reste budgétaire, sinon inscrites dans les pertes du plan ;
 * - égalité budget ↔ portefeuille des messages, deux sortes ; export du tableau de bord : libellé par `kind` ;
 * - copies (carte, projet) : payé et commandé copiés, aucune donnée de l'outil, alerte présente sur la copie (m5).
 * Le bloc Finance mal formé (m1) est prouvé au niveau de `budgetToolFields` (`tests/unit/bao8-depassement-outil.test.ts`) :
 * une version publiée ne se modifie pas en base (garde `IMMUTABLE`), le cas du relais n'est pas rejoué ici (limite au journal).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { BUDGET_LINE_TOOL_FIELDS, type BudgetSummary, type FinanceConfig } from '../../src/core/contracts/api/finance';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { copyRecipe } from '../../src/core/domain/card-copy';
import { planProjectCopy } from '../../src/core/domain/project-copy';
import { findType } from '../../src/core/domain/method-model';
import { formatAmount } from '../../src/core/finance/format';
import { readSheet } from '../../src/core/imports/xlsx';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter } from '../helpers/print';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const T = BUDGET_LINE_TOOL_FIELDS;
const TOOL_KEYS = Object.values(T);
const WS = { kind: 'workspace' } as const;
const TODAY = '2026-11-24';
const money = (n: number) => `${formatAmount(n)} €`;
const CAUSE = 'Cause-secrete-QZ71 : licences ajoutées';

/** Méthode d'exemple ; second type « Frais », même forme ; `required` : cause obligatoire sur les lignes. */
function method(version = '1.0.0', opts: { required?: boolean; budgetType?: boolean } = {}): MethodDefinition {
  const def = pilotageSimpleMethod();
  def.key = 'test.bao8.outil';
  def.version = version;
  const t = def.objectTypes.find((x) => x.key === 'ligne_budgetaire')!;
  t.fields.push({ key: 'cout_saisi', label: 'Coût final estimé saisi', type: 'number' });
  def.objectTypes.push({ ...structuredClone(t), key: 'frais', label: 'Frais', pluralLabel: 'Frais', refPrefix: 'F' });
  const budget = (def.modules!.finance as FinanceConfig).budget!;
  const cfg = { typeKey: 'ligne_budgetaire', plannedField: 'montant_prevu', committedField: 'montant_engage', actualField: 'montant_realise', forecastField: 'cout_saisi', ...(opts.required ? { overrunCauseRequired: true } : {}) };
  budget.types = opts.budgetType === false ? [{ ...cfg, typeKey: 'frais' }] : [cfg, { ...cfg, typeKey: 'frais', overrunCauseRequired: undefined }];
  delete budget.warningRatio;
  return def;
}

async function world(opts: { required?: boolean } = {}) {
  env?.cleanup();
  env = testEnv();
  const a = env.makeApp({ printer: fakePrinter() });
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const def = method('1.0.0', opts);
  await a.call('methods.importDefinition', { definition: def });
  const p = await a.call('projects.create', { name: 'Alpha', code: 'PRJ', methodKey: def.key, fields: {} });
  const licences = await a.call('items.create', { projectId: p.id, typeKey: 'ligne_budgetaire', title: 'Licences', fields: { montant_prevu: 10000, montant_engage: 6000, montant_realise: 6500 } } as never);
  const frais = await a.call('items.create', { projectId: p.id, typeKey: 'frais', title: 'Frais', fields: { montant_prevu: 700, montant_engage: 100, montant_realise: 150 } } as never);
  return { a, env: env!, projectId: p.id, licences: licences as Item, frais: frais as Item, def };
}
type World = Awaited<ReturnType<typeof world>>;

const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readType = (typeKey: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey } });
const capability = (m: string): AccessPermission => ({ grant: { kind: 'capability', method: m }, scope: WS });

async function member(w: World, name: string, permissions: AccessPermission[]) {
  const admin = (await w.a.call('access.enableTeam', { confirm: true, accountName: 'Admin' })).currentAccount!;
  await w.a.call('access.selectAccount', { accountId: admin.id });
  const acc = await w.a.call('access.createAccount', { name });
  const role = await w.a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await w.a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await w.a.call('access.selectAccount', { accountId: acc.id });
  return admin;
}

const denials = (w: World) => w.a.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'")!.n;
const budget = (w: World) => w.a.call('finance.budget', { projectId: w.projectId }) as Promise<BudgetSummary>;
const kinds = (s: BudgetSummary) => s.alerts.filter((a) => a.kind).map((a) => [a.kind, a.itemId]);
const cellsOf = (file: string) => readSheet(zipEntries(file).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8'), [], new Set(), false).records.map((r) => r.cells);

/** Écrit la cause dans l'outil sur la ligne « Licences » (geste de la boîte : cause, coût, somme gardée). */
async function writeCause(w: World, extra: Record<string, unknown> = {}) {
  const cur = (await w.a.call('items.get', { id: w.licences.id })) as Item;
  return (await w.a.call('items.update', { id: cur.id, rev: cur.rev, fields: { [T.cause]: CAUSE, [T.cost]: 450, [T.treated]: 500, ...extra } } as never)) as Item;
}

describe('relance 1 — écriture et relecture des clés de l’outil (CH-211)', () => {
  it('items.update écrit les quatre clés ; items.get et items.list les relisent ; l’alerte s’éteint', async () => {
    const w = await world();
    expect(kinds(await budget(w))).toEqual([['paid_overrun_optional', w.licences.id], ['paid_overrun_optional', w.frais.id]]);
    const updated = await writeCause(w, { [T.seen]: true });
    expect(TOOL_KEYS.map((k) => updated.fields[k])).toEqual([CAUSE, 450, true, 500]);
    expect(((await w.a.call('items.get', { id: w.licences.id })) as Item).fields).toMatchObject({ [T.cause]: CAUSE, [T.cost]: 450, [T.seen]: true, [T.treated]: 500 });
    const listed = ((await w.a.call('items.list', { projectId: w.projectId })) as Item[]).find((i) => i.id === w.licences.id)!;
    expect(listed.fields[T.cause]).toBe(CAUSE);
    const s = await budget(w);
    expect(kinds(s)).toEqual([['paid_overrun_optional', w.frais.id]]);
    expect(s.lines.find((l) => l.id === w.licences.id)!.paidOverrun).toMatchObject({ causeText: CAUSE, causeSource: 'tool', cost: 450, costSource: 'tool', treatedFor: 500, seen: true });
  });

  it('valeur de l’outil contrôlée par son type déclaré ; une clé de l’outil refusée sur un type non budgétaire', async () => {
    const w = await world();
    const bad = await w.a.call('items.update', { id: w.licences.id, rev: w.licences.rev, fields: { [T.cost]: 'beaucoup' } } as never).catch((e: { code: string }) => e.code);
    expect(bad).toBe('VALIDATION');
    const action = (await w.a.call('items.create', { projectId: w.projectId, typeKey: 'action', title: 'Action', fields: {} } as never)) as Item;
    const refused = await w.a.call('items.update', { id: action.id, rev: action.rev, fields: { [T.cause]: 'x' } } as never).catch((e: { code: string }) => e.code);
    expect(refused).toBe('VALIDATION');
  });

  it('payé augmenté après le geste : l’alerte revient pour la somme nouvelle', async () => {
    const w = await world({ required: true });
    const cur = await writeCause(w);
    expect(kinds(await budget(w)).filter(([, id]) => id === w.licences.id)).toEqual([]);
    await w.a.call('items.update', { id: cur.id, rev: cur.rev, fields: { montant_realise: 6800 } } as never);
    const s = await budget(w);
    const alert = s.alerts.find((a) => a.itemId === w.licences.id && a.kind)!;
    expect([alert.kind, alert.message]).toEqual(['paid_overrun', `PRJ-B-1 « Licences » : payé ${money(6800)} au-delà du commandé ${money(6000)} — dépassement à expliquer (${money(800)})`.replace('PRJ-B-1', s.lines.find((l) => l.id === w.licences.id)!.ref)]);
  });
});

describe('relance 1 — droit de la ligne (règle des fuites, D-267)', () => {
  const partial = [group('projects'), group('finance'), group('portfolio'), readType('frais'), capability('finance.exportBudget'), capability('history.list')];

  it('compte qui ne lit pas la ligne : ni la cause, ni le coût, ni la marque, ni la somme (items, budget, export, historique)', async () => {
    const w = await world();
    await writeCause(w, { [T.seen]: true });
    await member(w, 'Frais Seul', partial);
    const before = denials(w);
    const items = await w.a.call('items.list', { projectId: w.projectId, typeKeys: ['frais'] });
    const s = await budget(w);
    const file = ((await w.a.call('finance.exportBudget', { projectId: w.projectId, format: 'xlsx', targetPath: join(w.env.root, 'b.xlsx') } as never)) as { path: string }).path;
    const history = (await w.a.call('history.list', { projectId: w.projectId } as never)) as unknown[];
    expect(history.length).toBeGreaterThan(0);
    const all = JSON.stringify({ items, s, cells: cellsOf(file), history });
    expect(all).not.toContain('QZ71');
    expect(all).not.toContain('Licences');
    for (const k of TOOL_KEYS) expect(all, k).not.toContain(k);
    expect(denials(w)).toBe(before);
    // La ligne elle-même est refusée en entier ; le refus ne dit rien de ses données.
    const err = await w.a.call('items.get', { id: w.licences.id }).catch((e: unknown) => e);
    expect(err).toMatchObject({ code: 'FORBIDDEN' });
    expect(JSON.stringify(err)).not.toContain('QZ71');
  }, 60_000);

  it('compte sans écriture : ne peut pas poser les clés, rien de changé', async () => {
    const w = await world();
    await member(w, 'Lecteur', [group('projects'), group('finance'), readType('ligne_budgetaire'), readType('frais')]);
    const code = await w.a.call('items.update', { id: w.licences.id, rev: w.licences.rev, fields: { [T.seen]: true, [T.treated]: 500 } } as never).catch((e: { code: string }) => e.code);
    expect(code).toBe('FORBIDDEN');
    const cur = (await w.a.call('items.get', { id: w.licences.id })) as Item;
    expect(TOOL_KEYS.map((k) => cur.fields[k])).toEqual([undefined, undefined, undefined, undefined]);
  }, 60_000);

  it('m2 : lecteur partiel → « lignes dont la valeur saisie est relevée au payé » comptée sur ses seules lignes', async () => {
    const w = await world();
    // Deux lignes dont la valeur saisie est relevée au payé : une « Licences » (non lue), une « Frais » (lue).
    const lic = (await w.a.call('items.get', { id: w.licences.id })) as Item;
    await w.a.call('items.update', { id: lic.id, rev: lic.rev, fields: { cout_saisi: 100 } } as never);
    const fr = (await w.a.call('items.get', { id: w.frais.id })) as Item;
    await w.a.call('items.update', { id: fr.id, rev: fr.rev, fields: { cout_saisi: 10 } } as never);
    const full = (await budget(w)).outlook!.explanations.find((e) => e.key === 'forecast')!.text;
    expect(full).toContain('2 lignes dont la valeur saisie est relevée au payé');
    await member(w, 'Frais Seul', partial);
    const text = (await budget(w)).outlook!.explanations.find((e) => e.key === 'forecast')!.text;
    expect(text).toContain('1 ligne dont la valeur saisie est relevée au payé');
    expect(text).not.toContain('2 lignes dont');
  }, 60_000);
});

describe('relance 1 — migration de version (CH-215)', () => {
  it('vers une version où le type reste budgétaire : les quatre clés gardées, rien dans les pertes', async () => {
    const w = await world();
    await writeCause(w, { [T.seen]: true });
    await w.a.call('methods.importDefinition', { definition: method('1.1.0') });
    const plan = await w.a.call('projects.migrationPlan', { id: w.projectId, toVersion: '1.1.0' });
    expect(plan.dataLoss.filter((d) => TOOL_KEYS.includes(d.field as never))).toEqual([]);
    const rev = (await w.a.call('projects.get', { id: w.projectId })).project.rev;
    await w.a.call('projects.migrate', { id: w.projectId, rev, toVersion: '1.1.0' });
    const after = (await w.a.call('items.get', { id: w.licences.id })) as Item;
    expect(TOOL_KEYS.map((k) => after.fields[k])).toEqual([CAUSE, 450, true, 500]);
  }, 60_000);

  it('vers une version où le type n’est plus budgétaire : les clés inscrites dans les pertes du plan', async () => {
    const w = await world();
    await writeCause(w);
    await w.a.call('methods.importDefinition', { definition: method('1.2.0', { budgetType: false }) });
    const plan = await w.a.call('projects.migrationPlan', { id: w.projectId, toVersion: '1.2.0' });
    expect(plan.dataLoss.filter((d) => d.itemId === w.licences.id && TOOL_KEYS.includes(d.field as never)).map((d) => d.field).sort()).toEqual([T.cause, T.cost, T.treated].sort());
  }, 60_000);
});

describe('relance 1 — portefeuille et tableau de bord', () => {
  it('égalité budget ↔ portefeuille des messages, deux sortes comprises', async () => {
    const w = await world();
    const def2 = method('1.0.1', { required: true });
    def2.key = 'test.bao8.outil.req';
    await w.a.call('methods.importDefinition', { definition: def2 });
    const q = await w.a.call('projects.create', { name: 'Beta', code: 'BET', methodKey: def2.key, fields: {} });
    await w.a.call('items.create', { projectId: q.id, typeKey: 'ligne_budgetaire', title: 'Serveurs', fields: { montant_engage: 100, montant_realise: 300 } } as never);
    const rows = (await w.a.call('portfolio.overview', { today: TODAY })).rows;
    for (const [id, kind] of [[w.projectId, 'paid_overrun_optional'], [q.id, 'paid_overrun']] as const) {
      const s = (await w.a.call('finance.budget', { projectId: id })) as BudgetSummary;
      expect(s.alerts.some((a) => a.kind === kind)).toBe(true);
      const row = rows.find((r) => r.projectId === id)!;
      expect((row.budget as { value: { alerts: string[] } }).value.alerts).toEqual(s.alerts.map((a) => a.message));
    }
  }, 60_000);

  it('export du tableau de bord : alerte facultative nommée « Dépassement du commandé » (par kind)', async () => {
    const w = await world();
    const file = ((await w.a.call('documents.exportDashboard', { projectId: w.projectId, today: TODAY, sections: ['budget'], format: 'xlsx', targetPath: join(w.env.root, 't.xlsx') } as never)) as { path: string }).path;
    const s = await budget(w);
    const msg = s.alerts.find((a) => a.itemId === w.licences.id && a.kind)!.message;
    expect(cellsOf(file).find((r) => r.includes(msg))?.[0]).toBe('Dépassement du commandé');
  }, 60_000);
});

describe('relance 1 — copies (m5) et bloc mal formé (m1)', () => {
  it('copie d’une carte : payé et commandé copiés, aucune donnée de l’outil, alerte présente sur la copie', async () => {
    const w = await world();
    await writeCause(w, { [T.seen]: true });
    const src = (await w.a.call('items.get', { id: w.licences.id })) as Item;
    const recipe = copyRecipe(src, findType(w.def, 'ligne_budgetaire')!, [], []);
    for (const k of TOOL_KEYS) expect(recipe.fields[k], k).toBeUndefined();
    const copy = (await w.a.call('items.create', { projectId: w.projectId, typeKey: recipe.typeKey, title: `${recipe.title} (copie)`, fields: recipe.fields } as never)) as Item;
    expect([copy.fields.montant_engage, copy.fields.montant_realise]).toEqual([6000, 6500]);
    expect(kinds(await budget(w)).filter(([, id]) => id === copy.id)).toEqual([['paid_overrun_optional', copy.id]]);
  });

  it('copie d’un projet : le plan ne porte aucune donnée de l’outil', async () => {
    const w = await world();
    await writeCause(w, { [T.seen]: true });
    const items = (await w.a.call('items.list', { projectId: w.projectId })) as Item[];
    const r = planProjectCopy({
      description: '',
      projectFields: w.def.projectFields,
      projectValues: {},
      types: w.def.objectTypes,
      phases: [],
      items: items.map((i) => ({ id: i.id, typeKey: i.typeKey, title: i.title, fields: i.fields, phase: i.phase, ref: i.ref, deletedAt: null, rank: null })) as never,
      labels: [],
      assignments: [],
      archivedItemIds: new Set(),
      listsOf: new Map(),
      links: [],
      typeKeys: ['ligne_budgetaire', 'frais'],
      dates: { mode: 'keep' },
    });
    if (!r.ok) throw new Error(r.message);
    const copied = r.plan.items.find((i) => i.title === 'Licences')!;
    expect([copied.fields.montant_engage, copied.fields.montant_realise]).toEqual([6000, 6500]);
    for (const k of TOOL_KEYS) expect(JSON.stringify(r.plan), k).not.toContain(k);
  });
});
