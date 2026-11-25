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
import { writeFileSync } from 'node:fs';
import type { HistoryEvent, MethodVersionRecord } from '../../src/core/contracts/entities';
import { describeItemEvent } from '../../src/renderer/features/projects/history-text';
import { changeLabel } from '../../src/renderer/features/history/journal-labels';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter } from '../helpers/print';
import { sync as syncNow, world as teamWorld } from '../fixtures/sondages/monde';
import { checksumOf } from '../../src/backend/util/hash';
import { call as signedCall, signKit, takeFile } from './f1b-montage';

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
    expect(TOOL_KEYS.map((k) => updated.fields[k])).toEqual([CAUSE, 450, true, 500, undefined, undefined]);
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
    expect(TOOL_KEYS.map((k) => cur.fields[k])).toEqual([undefined, undefined, undefined, undefined, undefined, undefined]);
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
    expect(TOOL_KEYS.map((k) => after.fields[k])).toEqual([CAUSE, 450, true, 500, undefined, undefined]);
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

/* ------------------------------------------------------------------ Relance 2 de 4a (D-271 ; m1, réponses 12, 13, 15, 16) */

const cur = async (w: World, id = w.licences.id) => (await w.a.call('items.get', { id })) as Item;
const upd = async (w: World, fields: Record<string, unknown>, id = w.licences.id) => {
  const c = await cur(w, id);
  return (await w.a.call('items.update', { id, rev: c.rev, fields } as never)) as Item;
};
const code = (p: Promise<unknown>) => p.then(() => 'ok', (e: { code: string }) => e.code);
const licenceAlert = (s: BudgetSummary) => s.alerts.filter((a) => a.itemId === s.lines.find((l) => l.title === 'Licences')?.id && a.kind).map((a) => [a.kind, a.message]);
const msg = (ref: string, n: number, committed: number, paid: number) => `${ref} « Licences » : payé ${money(paid)} au-delà du commandé ${money(committed)} — dépassement de ${money(n)}`;
const itemEvents = async (w: World, id = w.licences.id) => ((await w.a.call('history.list', { entityId: id } as never)) as HistoryEvent[]).filter((e) => e.action === 'updated');
/** « vu » posé par l'API, comme la boîte (somme gardée : dépassement du moment, 500 €). */
const markSeen = (w: World) => upd(w, { [T.seen]: true, [T.treated]: 500 });

describe('relance 2 — m1 : coût et somme gardée jamais négatifs', () => {
  it('items.update avec −5 (coût) ou −1 (somme gardée) : refusé, rev et budget inchangés ; 0 admis', async () => {
    const w = await world();
    const before = await budget(w);
    for (const fields of [{ [T.cost]: -5 }, { [T.treated]: -1 }]) {
      const e = await w.a.call('items.update', { id: w.licences.id, rev: w.licences.rev, fields } as never).catch((x: { code: string; message: string; details?: unknown }) => x);
      expect((e as { code: string }).code).toBe('VALIDATION');
      expect(JSON.stringify(e)).toMatch(/doit être ≥ 0/);
    }
    expect((await cur(w)).rev).toBe(w.licences.rev);
    expect(JSON.stringify(await budget(w))).toBe(JSON.stringify(before));
    expect((await upd(w, { [T.cost]: 0 })).fields[T.cost]).toBe(0);
  });

  it('ligne déjà écrite en base avec −5 et −1 : items.list et items.get la relisent, le budget rend le coût calculé et l’alerte', async () => {
    const w = await world();
    const db = w.a.requireSession().db;
    const c = await cur(w);
    db.run('UPDATE items SET fields = ? WHERE id = ?', JSON.stringify({ ...c.fields, [T.cost]: -5, [T.seen]: true, [T.treated]: -1 }), c.id);
    const listed = ((await w.a.call('items.list', { projectId: w.projectId })) as Item[]).find((i) => i.id === c.id)!;
    expect(listed.fields[T.cost]).toBe(-5);
    expect(((await cur(w)).fields)[T.treated]).toBe(-1);
    const s = await budget(w);
    expect(s.lines.find((l) => l.id === c.id)!.paidOverrun).toMatchObject({ cost: 500, costSource: 'computed', treatedFor: null });
    expect(licenceAlert(s).map(([k]) => k)).toEqual(['paid_overrun_optional']);
  });
});

describe('relance 2 — marque « dépassement disparu » écrite par items.update (CH-233)', () => {
  it('exemple 13 : « vu » pour 500 €, commande relevée à 7 000 € → marque dans le même événement (un seul updated, rev + 1) ; payé 7 300 € → alerte de 300 €, égale au portefeuille', async () => {
    const w = await world();
    const seen = await markSeen(w);
    const raised = await upd(w, { montant_engage: 7000 });
    expect(raised.rev).toBe(seen.rev + 1);
    expect(raised.fields[T.gone]).toBe(true);
    const evs = await itemEvents(w);
    const last = evs.sort((a, b) => b.seq - a.seq)[0]!;
    expect(last.changes.map((c) => [c.field, c.before, c.after]).sort()).toEqual([
      ['fields.montant_engage', 6000, 7000],
      [`fields.${T.gone}`, null, true],
      ['fields.reste_a_engager', 4000, 3000],
    ]);
    expect(licenceAlert(await budget(w))).toEqual([]);
    await upd(w, { montant_realise: 7300 });
    const s = await budget(w);
    const ref = s.lines.find((l) => l.id === w.licences.id)!.ref;
    expect(licenceAlert(s)).toEqual([['paid_overrun_optional', msg(ref, 300, 7000, 7300)]]);
    expect(s.lines.find((l) => l.id === w.licences.id)!.paidOverrun).toMatchObject({ lapsed: true, seen: false, treatedFor: 500 });
    const row = (await w.a.call('portfolio.overview', { today: TODAY })).rows.find((r) => r.projectId === w.projectId)!;
    expect((row.budget as { value: { alerts: string[] } }).value.alerts).toEqual(s.alerts.map((a) => a.message));
  });

  it('exemple 15 : avoir (payé 5 900 €) → marque ; payé 6 300 € → alerte de 300 € ; un geste retire la marque', async () => {
    const w = await world();
    await markSeen(w);
    expect((await upd(w, { montant_realise: 5900 })).fields[T.gone]).toBe(true);
    await upd(w, { montant_realise: 6300 });
    const s = await budget(w);
    const ref = s.lines.find((l) => l.id === w.licences.id)!.ref;
    expect(licenceAlert(s)).toEqual([['paid_overrun_optional', msg(ref, 300, 6000, 6300)]]);
    const after = await upd(w, { [T.seen]: true, [T.treated]: 300, [T.gone]: null, [T.cause]: null, [T.cost]: null });
    expect(after.fields[T.gone]).toBeUndefined();
    expect(licenceAlert(await budget(w))).toEqual([]);
  });

  it('m5 : titre seul modifié (dépassement déjà disparu, sans marque) : aucune marque ; une valeur envoyée l’emporte', async () => {
    const w = await world();
    await markSeen(w);
    const c = await cur(w);
    w.a.requireSession().db.run('UPDATE items SET fields = ? WHERE id = ?', JSON.stringify({ ...c.fields, montant_engage: 7000 }), c.id);
    const t = await w.a.call('items.update', { id: c.id, rev: c.rev, title: 'Licences bis' } as never) as Item;
    expect(t.fields[T.gone]).toBeUndefined();
    expect((await upd(w, { montant_prevu: 12000 })).fields[T.gone]).toBeUndefined();
    const w2 = await world();
    await markSeen(w2);
    expect((await upd(w2, { montant_engage: 7000, [T.gone]: false })).fields[T.gone]).toBe(false);
  });

  it('réponse 16 : annulée puis rétablie, supprimée puis restaurée, sans changer les montants → ni marque ni alerte', async () => {
    const w = await world();
    await markSeen(w);
    const opts = (await w.a.call('items.availableTransitions', { id: w.licences.id })) as { to: string; allowed: boolean }[];
    const start = (await cur(w)).state!;
    const cancel = opts.find((o) => o.to.startsWith('annul') && o.allowed)!.to;
    let c = await cur(w);
    c = (await w.a.call('items.transition', { id: c.id, rev: c.rev, to: cancel, comment: 'Ligne annulée pour l’essai' } as never)) as Item;
    expect(licenceAlert(await budget(w))).toEqual([]);
    const back = ((await w.a.call('items.availableTransitions', { id: c.id })) as { to: string; allowed: boolean }[]).find((o) => o.allowed && o.to === start)?.to
      ?? ((await w.a.call('items.availableTransitions', { id: c.id })) as { to: string; allowed: boolean }[]).find((o) => o.allowed)!.to;
    c = (await w.a.call('items.transition', { id: c.id, rev: c.rev, to: back, comment: 'Ligne rétablie pour l’essai' } as never)) as Item;
    expect(c.state).not.toBe(cancel);
    expect(c.fields[T.gone]).toBeUndefined();
    expect(licenceAlert(await budget(w))).toEqual([]);
    c = (await w.a.call('items.delete', { id: c.id, rev: c.rev })) as Item;
    c = (await w.a.call('items.restore', { id: c.id, rev: c.rev })) as Item;
    expect(c.fields[T.gone]).toBeUndefined();
    expect(licenceAlert(await budget(w))).toEqual([]);
  });

  it('compte qui ne peut pas modifier la ligne : refus, ni modification ni marque', async () => {
    const w = await world();
    await markSeen(w);
    const c = await cur(w);
    await member(w, 'Lecteur', [group('projects'), group('finance'), readType('ligne_budgetaire'), readType('frais')]);
    expect(await code(w.a.call('items.update', { id: c.id, rev: c.rev, fields: { montant_engage: 7000 } } as never))).toBe('FORBIDDEN');
    const after = await cur(w);
    expect([after.rev, after.fields.montant_engage, after.fields[T.gone]]).toEqual([c.rev, 6000, undefined]);
  }, 60_000);

  it('une ligne modifiée par l’import (imports.execute) reçoit la marque de même', async () => {
    const w = await world();
    const seen = await markSeen(w);
    const file = join(w.env.root, 'commandes.csv');
    writeFileSync(file, `Référence;Montant engagé\n${seen.ref};7000\n`, 'utf8');
    const settings = { mapping: ['ref', 'field:montant_engage'], delimiter: ';' as const, encoding: 'utf-8' as const };
    const params = { target: { projectId: w.projectId }, sourcePath: file, typeKey: 'ligne_budgetaire', settings };
    const preview = (await w.a.call('imports.preview', params as never)) as { fingerprint: string };
    await w.a.call('imports.execute', { ...params, fingerprint: preview.fingerprint } as never);
    const after = await cur(w);
    expect([after.fields.montant_engage, after.fields[T.gone]]).toEqual([7000, true]);
  });
});

describe('relance 2 — historique : rien n’est effacé (réponse 12), sous le droit de la ligne', () => {
  it('cause « A » puis « B », coût vidé, « vu » retiré, marque posée puis retirée : chaque valeur gardée, libellés de l’outil', async () => {
    const w = await world();
    await upd(w, { [T.cause]: 'A', [T.cost]: 450, [T.treated]: 500 });
    await upd(w, { [T.cause]: 'B' });
    await upd(w, { [T.cost]: null });
    await upd(w, { [T.seen]: true });
    await upd(w, { [T.seen]: null });
    await upd(w, { montant_engage: 7000 });
    await upd(w, { montant_realise: 7300 });
    await upd(w, { [T.cause]: 'C', [T.treated]: 300, [T.gone]: null });
    const method = (await w.a.call('methods.get', { key: w.def.key, version: w.def.version } as never)) as MethodVersionRecord;
    const type = findType(method.definition, 'ligne_budgetaire');
    const texts = (await itemEvents(w)).sort((a, b) => a.seq - b.seq).map((e) => describeItemEvent(e, type, method, 'ligne_budgetaire'));
    const all = texts.join('\n');
    for (const part of [
      'Cause du dépassement : A → B',
      `Coût du dépassement : 450 → (vide)`,
      'Dépassement vu : (vide) → Oui',
      'Dépassement vu : Oui → (vide)',
      'Dépassement disparu : (vide) → Oui',
      'Dépassement disparu : Oui → (vide)',
      'Cause du dépassement : B → C',
      'Dépassement traité pour : 500 → 300',
    ]) expect(all, part).toContain(part);
    expect(all).not.toContain('outil_depassement');
  });

  it('un compte qui ne lit pas la ligne n’en reçoit aucun événement (history.list du projet et de l’élément, Journal)', async () => {
    const w = await world();
    await upd(w, { [T.cause]: CAUSE, [T.treated]: 500 });
    await upd(w, { montant_engage: 7000 });
    await member(w, 'Frais Seul', [group('projects'), group('finance'), readType('frais'), capability('history.list'), capability('backup.auditQuery')]);
    const projectEvents = (await w.a.call('history.list', { projectId: w.projectId } as never)) as HistoryEvent[];
    const itemOnly = await w.a.call('history.list', { entityId: w.licences.id } as never).then((r) => r as HistoryEvent[], () => [] as HistoryEvent[]);
    const journal = await w.a.call('backup.auditQuery', { projectId: w.projectId } as never).then((r) => r, () => ({ events: [] }));
    const all = JSON.stringify({ projectEvents, itemOnly, journal });
    expect(projectEvents.some((e) => e.entityId === w.licences.id)).toBe(false);
    expect(itemOnly).toEqual([]);
    expect(all).not.toContain('QZ71');
    for (const k of TOOL_KEYS) expect(all, k).not.toContain(k);
  }, 60_000);

  it('migration vers une version où le type n’est plus budgétaire : l’historique garde « Cause du dépassement » (CH-232), jamais la clé technique', async () => {
    const w = await world();
    await writeCause(w);
    await upd(w, { montant_engage: 7000 });
    await w.a.call('methods.importDefinition', { definition: method('1.2.0', { budgetType: false }) });
    const rev = (await w.a.call('projects.get', { id: w.projectId })).project.rev;
    await w.a.call('projects.migrate', { id: w.projectId, rev, toVersion: '1.2.0', acceptDataLoss: true } as never);
    const method2 = (await w.a.call('methods.get', { key: w.def.key, version: '1.2.0' } as never)) as MethodVersionRecord;
    const type = findType(method2.definition, 'ligne_budgetaire');
    const texts = (await itemEvents(w)).map((e) => describeItemEvent(e, type, method2, 'ligne_budgetaire')).join('\n');
    expect(texts).toContain('Cause du dépassement : (vide) → ');
    expect(texts).toContain('Dépassement disparu : (vide) → Oui');
    expect(texts).not.toContain('outil_depassement');
    const ev = { entityKind: 'item', itemTypeKey: 'ligne_budgetaire' } as never;
    expect(changeLabel(ev, `fields.${T.cause}`, { definition: method2.definition } as never)).toBe('Cause du dépassement');
    expect(changeLabel(ev, `fields.${T.gone}`, { definition: method2.definition } as never)).toBe('Dépassement disparu');
  }, 60_000);
});

describe('relance 2 — rejeu : l’opération reçue recalcule la marque (point 3, relais et rejeu (a))', () => {
  it('poste A : « vu » puis commande relevée ; poste B et point : même marque, absente des paramètres de l’opération', async () => {
    const t = await teamWorld();
    try {
      const def = method();
      await t.a.call('methods.importDefinition', { definition: def });
      const p = await t.a.call('projects.create', { name: 'Alpha', code: 'PRJ', methodKey: def.key, fields: {} });
      await t.a.call('access.shareProject', { projectId: p.id, accountId: t.nina.id, level: 'write' });
      const line = (await t.a.call('items.create', { projectId: p.id, typeKey: 'ligne_budgetaire', title: 'Licences', fields: { montant_prevu: 10000, montant_engage: 6000, montant_realise: 6500 } } as never)) as Item;
      const seen = (await t.a.call('items.update', { id: line.id, rev: line.rev, fields: { [T.seen]: true, [T.treated]: 500 } } as never)) as Item;
      const raised = (await t.a.call('items.update', { id: line.id, rev: seen.rev, fields: { montant_engage: 7000 } } as never)) as Item;
      expect(raised.fields[T.gone]).toBe(true);
      await syncNow(t.a);
      await syncNow(t.n);
      const onB = (await t.n.call('items.get', { id: line.id })) as Item;
      expect([onB.rev, onB.fields.montant_engage, onB.fields[T.gone]]).toEqual([raised.rev, 7000, true]);
      const onPoint = JSON.parse(t.p.requireSession().db.get<{ fields: string }>('SELECT fields FROM items WHERE id = ?', line.id)!.fields) as Record<string, unknown>;
      expect(onPoint[T.gone]).toBe(true);
      const ops = t.a.requireSession().db.all<{ params: string }>("SELECT params FROM sync_ops WHERE method = 'items.update'");
      expect(ops.length).toBeGreaterThanOrEqual(2);
      for (const o of ops) expect(o.params).not.toContain(T.gone);
      // Sur B : payé 7 300 € → alerte de 300 € (geste d'avant qui ne vaut plus), comme sur A après synchronisation.
      await t.n.call('items.update', { id: line.id, rev: onB.rev, fields: { montant_realise: 7300 } } as never);
      await syncNow(t.n);
      await syncNow(t.a);
      for (const x of [t.a, t.n]) {
        const s = (await x.call('finance.budget', { projectId: p.id })) as BudgetSummary;
        const ref = s.lines.find((l) => l.id === line.id)!.ref;
        expect(licenceAlert(s)).toEqual([['paid_overrun_optional', msg(ref, 300, 7000, 7300)]]);
      }
    } finally {
      await t.close();
    }
  }, 120_000);
});

describe('relance 2 — demande BAO-8-D20 : ligne sous un bloc Finance mal formé, reçue par le relais du fichier du projet (CH-231)', () => {
  it('relue par items.list et items.get ; clé de l’outil refusée à l’écriture, autre champ accepté ; clé mal typée refusée à la lecture', async () => {
    const kit = await signKit();
    try {
      const def = method();
      def.key = 'user.bao8_relais';
      def.modules = { ...def.modules, finance: { budget: { types: 'mal formé' } } } as never;
      const texte = JSON.stringify(def);
      const paulDb = kit.paul.app.requireSession().db;
      paulDb.run(
        `INSERT INTO method_versions (method_key, version, status, origin, name, description, definition, checksum, created_at, created_by, published_at, published_by)
         VALUES (?, ?, 'published', 'imported', ?, ?, ?, ?, '2026-10-01T00:00:00.000Z', 'test', '2026-10-01T00:00:00.000Z', 'test')`,
        def.key, def.version, def.name, def.description, texte, checksumOf(def),
      );
      const p = await signedCall(kit.paul.app, 'projects.create', { name: 'Projet relais budget', code: 'RLB', methodKey: def.key });
      const line = await signedCall(kit.paul.app, 'items.create', { projectId: p.id, typeKey: 'ligne_budgetaire', title: 'Licences', fields: { montant_engage: 6000, montant_realise: 6500 } });
      const tool = { [T.cause]: 'Cause relayée', [T.cost]: 450, [T.seen]: true, [T.treated]: 500, [T.gone]: true, [T.committed]: 6000 };
      paulDb.run('UPDATE items SET fields = ? WHERE id = ?', JSON.stringify({ ...line.fields, ...tool }), line.id);
      await signedCall(kit.paul.app, 'projectfile.createSigner', {});
      const dep = await signedCall(kit.paul.app, 'projectfile.deposit', { projectId: p.id, plain: true });
      const path = join(kit.reserved, dep.fileName);
      await signedCall(kit.marie.app, 'projectfile.recognize', { filePath: path, name: 'Paul' });
      const taken = await takeFile(kit.marie, path, 'Paul est absent, je reprends son projet');
      expect(taken.projectId).toBe(p.id);
      const m = kit.marie.app;
      const listed = ((await signedCall(m, 'items.list', { projectId: p.id })) as Item[]).find((i) => i.id === line.id)!;
      expect(TOOL_KEYS.map((k) => listed.fields[k])).toEqual(['Cause relayée', 450, true, 500, true, 6000]);
      const got = (await signedCall(m, 'items.get', { id: line.id })) as Item;
      expect(got.fields[T.cause]).toBe('Cause relayée');
      const refused = await signedCall(m, 'items.update', { id: got.id, rev: got.rev, fields: { [T.cost]: 10 } }).then(() => 'ok', (e: { code: string }) => e.code);
      expect(refused).toBe('VALIDATION');
      const ok = (await signedCall(m, 'items.update', { id: got.id, rev: got.rev, fields: { montant_engage: 6100 } })) as Item;
      expect([ok.fields.montant_engage, ok.fields[T.cause]]).toEqual([6100, 'Cause relayée']);
      const mdb = m.requireSession().db;
      mdb.run('UPDATE items SET fields = ? WHERE id = ?', JSON.stringify({ ...ok.fields, [T.cost]: 'beaucoup' }), line.id);
      const bad = await signedCall(m, 'items.get', { id: line.id }).then(() => 'ok', (e: { code: string }) => e.code);
      expect(bad).toBe('WORKSPACE_INVALID');
    } finally {
      kit.env.cleanup();
    }
  }, 300_000);
});

/* ------------------------------------------------------------------ Relance 3 de 4a (D-271, réponses 17 et 18 ; m1 ; R3, R4) */

/** « vu » posé par l'API comme la boîte de la relance 3 : somme gardée 500 € et commandé au geste 6 000 €. */
const markSeen3 = (w: World) => upd(w, { [T.seen]: true, [T.treated]: 500, [T.committed]: 6000 });
const allEvents = (w: World) => w.a.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;
const lastUpdate = async (w: World) => (await itemEvents(w)).sort((a, b) => b.seq - a.seq)[0]!;
const changesOf = (e: HistoryEvent) => e.changes.map((c) => [c.field, c.before, c.after]).sort();
const portfolioAlerts = async (w: World) => ((await w.a.call('portfolio.overview', { today: TODAY })).rows.find((r) => r.projectId === w.projectId)!.budget as { value: { alerts: string[] } }).value.alerts;
/** Import d'un fichier « Référence ; Montant engagé » sur la ligne « Licences » (appelant interne d'`items.update`). */
async function importCommitted(w: World, ref: string, amount: number, name = 'commandes.csv') {
  const file = join(w.env.root, name);
  writeFileSync(file, `Référence;Montant engagé\n${ref};${amount}\n`, 'utf8');
  const settings = { mapping: ['ref', 'field:montant_engage'], delimiter: ';' as const, encoding: 'utf-8' as const };
  const params = { target: { projectId: w.projectId }, sourcePath: file, typeKey: 'ligne_budgetaire', settings };
  const preview = (await w.a.call('imports.preview', params as never)) as { fingerprint: string };
  return (await w.a.call('imports.execute', { ...params, fingerprint: preview.fingerprint } as never)) as { id: string };
}
/** Compte qui lit les lignes et peut importer, mais ne peut pas modifier une ligne : l'import atteint `items.update` sans la porte de l'API. */
const READ_AND_IMPORT: AccessPermission[] = [group('projects'), group('finance'), group('imports'), { grant: { kind: 'group', group: 'imports', nature: 'write' }, scope: WS }, readType('ligne_budgetaire'), readType('frais')];

describe('relance 3 — réponse 17 : retour exact aux montants du geste, par l’API (CH-233 étendu)', () => {
  it('items.update écrit et relit le commandé au geste ; valeur négative refusée', async () => {
    const w = await world();
    const seen = await markSeen3(w);
    expect(TOOL_KEYS.map((k) => seen.fields[k])).toEqual([undefined, undefined, true, 500, undefined, 6000]);
    expect(await code(w.a.call('items.update', { id: seen.id, rev: seen.rev, fields: { [T.committed]: -1 } } as never))).toBe('VALIDATION');
    expect((await budget(w)).lines.find((l) => l.id === w.licences.id)!.paidOverrun).toMatchObject({ committedCounted: 6000, treatedFor: 500, seen: true });
  });

  it('exemple 17 : 7 000 € (marque posée), 6 000 € (marque retirée), 6 400 € (rien), 6 800 € (alerte de 800 €) ; chaque écriture dans l’événement de sa modification, sans écriture de plus', async () => {
    const w = await world();
    const seen = await markSeen3(w);
    let n = allEvents(w);
    const wrong = await upd(w, { montant_engage: 7000 });
    expect([wrong.rev, wrong.fields[T.gone], allEvents(w)]).toEqual([seen.rev + 1, true, n + 1]);
    expect(changesOf(await lastUpdate(w))).toEqual([
      ['fields.montant_engage', 6000, 7000],
      [`fields.${T.gone}`, null, true],
      ['fields.reste_a_engager', 4000, 3000],
    ]);
    n = allEvents(w);
    const fixed = await upd(w, { montant_engage: 6000 });
    expect([fixed.rev, allEvents(w)]).toEqual([wrong.rev + 1, n + 1]);
    expect(Object.prototype.hasOwnProperty.call(fixed.fields, T.gone)).toBe(false);
    const stored = JSON.parse(w.a.requireSession().db.get<{ fields: string }>('SELECT fields FROM items WHERE id = ?', fixed.id)!.fields) as Record<string, unknown>;
    expect(Object.keys(stored)).not.toContain(T.gone);
    expect(TOOL_KEYS.map((k) => fixed.fields[k])).toEqual([undefined, undefined, true, 500, undefined, 6000]);
    expect(changesOf(await lastUpdate(w))).toEqual([
      ['fields.montant_engage', 7000, 6000],
      [`fields.${T.gone}`, true, null],
      ['fields.reste_a_engager', 3000, 4000],
    ]);
    const method = (await w.a.call('methods.get', { key: w.def.key, version: w.def.version } as never)) as MethodVersionRecord;
    const type = findType(method.definition, 'ligne_budgetaire');
    const texts = (await itemEvents(w)).sort((a, b) => a.seq - b.seq).map((e) => describeItemEvent(e, type, method, 'ligne_budgetaire'));
    expect(texts.at(-2)).toContain('Dépassement disparu : (vide) → Oui');
    expect(texts.at(-1)).toContain('Dépassement disparu : Oui → (vide)');
    expect(texts.join('\n')).toContain('Commandé au geste : (vide) → ');
    expect(texts.join('\n')).not.toContain('outil_depassement');
    let s = await budget(w);
    expect(licenceAlert(s)).toEqual([]);
    expect(s.lines.find((l) => l.id === w.licences.id)!.paidOverrun).toMatchObject({ computed: 500, lapsed: false, seen: true, treatedFor: 500 });
    expect((await portfolioAlerts(w))).toEqual(s.alerts.map((a) => a.message));
    await upd(w, { montant_realise: 6400 });
    s = await budget(w);
    expect(licenceAlert(s)).toEqual([]);
    expect(await portfolioAlerts(w)).toEqual(s.alerts.map((a) => a.message));
    await upd(w, { montant_realise: 6800 });
    s = await budget(w);
    const ref = s.lines.find((l) => l.id === w.licences.id)!.ref;
    expect(licenceAlert(s)).toEqual([['paid_overrun_optional', msg(ref, 800, 6000, 6800)]]);
    expect(s.lines.find((l) => l.id === w.licences.id)!.paidOverrun).toMatchObject({ returned: true, lapsed: false, treatedFor: 500 });
    expect(await portfolioAlerts(w)).toEqual(s.alerts.map((a) => a.message));
  });

  it('la lecture ne retire jamais la marque : ligne marquée aux montants du geste (écrite en base), budget, liste et portefeuille lus → marque gardée, alerte, aucun événement', async () => {
    const w = await world();
    const seen = await markSeen3(w);
    w.a.requireSession().db.run('UPDATE items SET fields = ? WHERE id = ?', JSON.stringify({ ...seen.fields, [T.gone]: true }), seen.id);
    const n = allEvents(w);
    const s = await budget(w);
    await w.a.call('items.list', { projectId: w.projectId });
    await portfolioAlerts(w);
    expect(licenceAlert(s).map(([k]) => k)).toEqual(['paid_overrun_optional']);
    const after = await cur(w);
    expect([after.rev, after.fields[T.gone], allEvents(w)]).toEqual([seen.rev, true, n]);
    // Un correctif qui ne change ni le payé ni le commandé ne la retire pas non plus (70).
    expect((await upd(w, { montant_prevu: 12000 })).fields[T.gone]).toBe(true);
  });

  it('réponse 18 : avoir partiel (6 100 €), erreur 7 000 €, corrigée à 6 000 € → marque gardée, alerte de 100 € ; ligne d’avant la relance 3 (sans commandé gardé) : marque gardée', async () => {
    const w = await world();
    await markSeen3(w);
    await upd(w, { montant_realise: 6100 });
    await upd(w, { montant_engage: 7000 });
    const fixed = await upd(w, { montant_engage: 6000 });
    expect(fixed.fields[T.gone]).toBe(true);
    const s = await budget(w);
    const ref = s.lines.find((l) => l.id === w.licences.id)!.ref;
    expect(licenceAlert(s)).toEqual([['paid_overrun_optional', msg(ref, 100, 6000, 6100)]]);
    const w2 = await world();
    await markSeen(w2);
    await upd(w2, { montant_engage: 7000 });
    expect((await upd(w2, { montant_engage: 6000 })).fields[T.gone]).toBe(true);
    expect(licenceAlert(await budget(w2)).map(([k]) => k)).toEqual(['paid_overrun_optional']);
  });

  it('R4 : import qui relève le commandé à 7 000 € (marque dans l’événement de l’import), puis annulation du lot : commandé remis à 6 000 €, marque retirée, pas d’alerte', async () => {
    const w = await world();
    const seen = await markSeen3(w);
    const done = await importCommitted(w, seen.ref, 7000);
    const raised = await cur(w);
    expect([raised.fields.montant_engage, raised.fields[T.gone]]).toEqual([7000, true]);
    const importEvent = await lastUpdate(w);
    expect(changesOf(importEvent).map((c) => c[0])).toContain(`fields.${T.gone}`);
    expect(importEvent.correlationId).toBe(done.id);
    const n = allEvents(w);
    await w.a.call('imports.revert', { id: done.id, reason: 'Erreur de saisie dans le fichier' } as never);
    expect((await itemEvents(w)).length).toBe(3);
    expect(allEvents(w)).toBeGreaterThan(n);
    const back = await cur(w);
    expect(back.fields.montant_engage).toBe(6000);
    expect(Object.prototype.hasOwnProperty.call(back.fields, T.gone)).toBe(false);
    expect(changesOf(await lastUpdate(w))).toContainEqual([`fields.${T.gone}`, true, null]);
    expect(licenceAlert(await budget(w))).toEqual([]);
  });
});

describe('relance 3 — m1 et R3 : contrôle du service, par un appelant interne (import), sans la porte de l’API', () => {
  it('m1 : compte qui lit la ligne sans l’écrire, import qui relève le commandé au-delà du payé : ni modification, ni marque, rev inchangé', async () => {
    const w = await world();
    const seen = await markSeen3(w);
    await member(w, 'Importeur', READ_AND_IMPORT);
    expect(((await cur(w)).fields)[T.seen]).toBe(true);
    const result = await importCommitted(w, seen.ref, 7000).then(() => 'ok', (e: { code: string }) => e.code);
    const after = await cur(w);
    expect([after.rev, after.fields.montant_engage, after.fields[T.gone]]).toEqual([seen.rev, 6000, undefined]);
    expect(result).not.toBe('ok');
  }, 60_000);

  it('R3 : marque posée, puis commandé remis à 6 000 € par l’import du même compte : ni modification, ni retrait, rev inchangé', async () => {
    const w = await world();
    await markSeen3(w);
    const wrong = await upd(w, { montant_engage: 7000 });
    expect(wrong.fields[T.gone]).toBe(true);
    await member(w, 'Importeur', READ_AND_IMPORT);
    const result = await importCommitted(w, wrong.ref, 6000).then(() => 'ok', (e: { code: string }) => e.code);
    const after = await cur(w);
    expect([after.rev, after.fields.montant_engage, after.fields[T.gone]]).toEqual([wrong.rev, 7000, true]);
    expect(result).not.toBe('ok');
  }, 60_000);
});
