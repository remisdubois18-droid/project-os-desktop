/**
 * BAO-8, étape 4d (D-271, réponse 14 ; UC-18, UC-37, UC-08) — espace des dépassements sous les droits, sur l'API réelle,
 * projet en équipe. Règle des fuites (D-267) :
 * (1) un compte qui ne lit pas une ligne n'en reçoit rien, ni à l'écran (données de la section) ni à l'export : ni la ligne,
 *     ni ses gestes, ni un nombre ou une phrase qui la suppose ; son fichier égale celui d'un projet sans cette ligne ;
 * (2) un compte qui lit le budget sans l'historique : l'état présent seulement, la phrase, aucun appel `history.list`
 *     (aucun refus inscrit) ; export avec `overrunHistory: true` demandé quand même : refus, jamais un geste passé ;
 * (3) un lecteur partiel qui lit l'historique du projet : ses seuls dépassements, égaux à ceux d'un projet qui ne
 *     contiendrait que ses lignes ;
 * (4) un droit d'historique sous condition (aperçu `partial`) : comme (2) ;
 * (5) un compte qui lit tout : l'exemple de la réponse 14 complet, à l'écran et dans le classeur.
 * L'écran est joué par sa vraie fonction de lecture (`loadOverrunHistory`), l'aperçu des droits venant d'`access.myPermissions`.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { BUDGET_LINE_TOOL_FIELDS, type BudgetSummary, type FinanceConfig } from '../../src/core/contracts/api/finance';
import type { HistoryEvent, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { paidOverrunLabel } from '../../src/core/finance/budget-export';
import { BUDGET_OVERRUN_NO_HISTORY, budgetOverrunEpisodeText, budgetOverrunSection, type BudgetOverrunSection } from '../../src/core/finance/budget-overruns';
import { formatAmount } from '../../src/core/finance/format';
import { readSheet } from '../../src/core/imports/xlsx';
import { loadOverrunHistory } from '../../src/renderer/features/finance/BudgetOverrunSection';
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
const SECRET = 'Cause-secrete-QZ71';
const money = (n: number) => `${formatAmount(n)} €`;
const norm = (s: string) => s.replace(/[  ]/g, ' ');

function method(): MethodDefinition {
  const def = pilotageSimpleMethod();
  def.key = 'test.bao8.espace';
  def.version = '1.0.0';
  const t = def.objectTypes.find((x) => x.key === 'ligne_budgetaire')!;
  def.objectTypes.push({ ...structuredClone(t), key: 'frais', label: 'Frais', pluralLabel: 'Frais', refPrefix: 'F' });
  const budget = (def.modules!.finance as FinanceConfig).budget!;
  const cfg = { typeKey: 'ligne_budgetaire', plannedField: 'montant_prevu', committedField: 'montant_engage', actualField: 'montant_realise' };
  budget.types = [cfg, { ...cfg, typeKey: 'frais' }];
  delete budget.warningRatio;
  return def;
}

/** Espace, projet « Alpha », ligne « Frais » (dépassement de 50 €, jamais traité) ; `licences` : ajoute la ligne « Licences » (500 €). */
async function world(opts: { licences?: boolean } = {}) {
  env?.cleanup();
  env = testEnv();
  const a = env.makeApp({ printer: fakePrinter() });
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const def = method();
  await a.call('methods.importDefinition', { definition: def });
  const p = await a.call('projects.create', { name: 'Alpha', code: 'PRJ', methodKey: def.key, fields: {} });
  const frais = (await a.call('items.create', { projectId: p.id, typeKey: 'frais', title: 'Frais', fields: { montant_prevu: 700, montant_engage: 100, montant_realise: 150 } } as never)) as Item;
  const licences = opts.licences === false ? null : ((await a.call('items.create', { projectId: p.id, typeKey: 'ligne_budgetaire', title: 'Licences', fields: { montant_prevu: 10000, montant_engage: 6000, montant_realise: 6500 } } as never)) as Item);
  return { a, env: env!, projectId: p.id, frais, licences, def };
}
type World = Awaited<ReturnType<typeof world>>;

const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readType = (typeKey: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey } });
const writeType = (typeKey: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'type', typeKey } });
const capability = (m: string): AccessPermission => ({ grant: { kind: 'capability', method: m }, scope: WS });

/** Active l'équipe (une fois), crée un compte et son rôle ; rend le compte, sans le choisir. */
async function account(w: World, name: string, permissions: AccessPermission[]) {
  if (!admins.has(w)) admins.set(w, (await w.a.call('access.enableTeam', { confirm: true, accountName: 'Admin' })).currentAccount!);
  await w.a.call('access.selectAccount', { accountId: admins.get(w)!.id });
  const acc = await w.a.call('access.createAccount', { name });
  const role = await w.a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await w.a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  return acc;
}
const select = (w: World, acc: { id: string }) => w.a.call('access.selectAccount', { accountId: acc.id });
const admins = new WeakMap<World, { id: string }>();
const adminOf = async (w: World) => admins.get(w)!;

const denials = (w: World) => w.a.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'")!.n;
const budget = (w: World) => w.a.call('finance.budget', { projectId: w.projectId }) as Promise<BudgetSummary>;
const cur = async (w: World, id: string) => (await w.a.call('items.get', { id })) as Item;
const upd = async (w: World, id: string, fields: Record<string, unknown>) => {
  const c = await cur(w, id);
  return (await w.a.call('items.update', { id, rev: c.rev, fields } as never)) as Item;
};
const cellsOf = (file: string) => readSheet(zipEntries(file).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8'), [], new Set(), false).records.map((r) => r.cells);
let exportNo = 0;
async function exportCells(w: World, overrunHistory: boolean | undefined) {
  const file = ((await w.a.call('finance.exportBudget', { projectId: w.projectId, format: 'xlsx', targetPath: join(w.env.root, `b${++exportNo}.xlsx`), ...(overrunHistory === undefined ? {} : { overrunHistory }) } as never)) as { path: string }).path;
  return cellsOf(file).map((r) => r.map((c) => norm(String(c ?? ''))));
}
/** Lignes du classeur du bloc « Dépassements » (du titre du bloc à celui du bloc suivant). */
function overrunBlock(cells: string[][]) {
  const from = cells.findIndex((r) => /^Dépassements \(\d+\)$/.test(r[0] ?? ''));
  const to = cells.findIndex((r, i) => i > from && (r[0] ?? '') === 'Comment ces résultats sont calculés');
  return from < 0 ? [] : cells.slice(from, to < 0 ? undefined : to).filter((r) => r.some((c) => c !== ''));
}

/** L'écran, joué par sa vraie fonction de lecture : aperçu des droits (`access.myPermissions`), puis `history.list` seulement à `yes`. */
async function screen(w: World): Promise<{ section: BudgetOverrunSection; summary: BudgetSummary; permission: string; listCalls: Record<string, unknown>[]; texts: string[] }> {
  const summary = await budget(w);
  const mine = await w.a.call('access.myPermissions', { projectId: w.projectId });
  const decision = mine.capabilities.find((c: { method: string }) => c.method === 'history.list')?.decision;
  const permission = decision === 'always' || decision === 'granted' ? 'yes' : decision === 'partial' ? 'partial' : 'no';
  const listCalls: Record<string, unknown>[] = [];
  const history = await loadOverrunHistory(true, w.projectId, summary.lines, {
    decisionFor: async () => ({ permission: permission as 'yes', account: undefined }),
    callFor: (async (_account: unknown, m: string, params: Record<string, unknown>) => {
      listCalls.push(params);
      return w.a.call(m as 'history.list', params as never);
    }) as never,
  });
  const section = budgetOverrunSection(w.def, summary, history);
  const lineOf = new Map(summary.lines.map((l) => [l.id, l]));
  const texts = section.episodes.map((e) => norm(`${e.ref} « ${e.title} » — ${budgetOverrunEpisodeText(e, money, e.present ? paidOverrunLabel(lineOf.get(e.lineId)!, money) : null)}`));
  return { section, summary, permission, listCalls, texts };
}

/** Histoire de la ligne « Licences » : exemple de la réponse 14, « vu » par le compte A, cause (secrète) par le compte B. */
async function story(w: World, a: { id: string }, b: { id: string }) {
  const id = w.licences!.id;
  await select(w, a);
  await upd(w, id, { [T.seen]: true, [T.treated]: 500, [T.committed]: 6000 });
  await upd(w, id, { montant_engage: 7000 });
  await upd(w, id, { montant_realise: 7300 });
  await select(w, b);
  await upd(w, id, { [T.cause]: SECRET, [T.treated]: 300, [T.committed]: 7000, [T.gone]: null, [T.seen]: null });
}
const WRITER = [group('projects'), group('finance'), readType('ligne_budgetaire'), readType('frais'), writeType('ligne_budgetaire'), capability('items.update')];
const FULL = [group('projects'), group('finance'), readType('ligne_budgetaire'), readType('frais'), capability('finance.exportBudget'), capability('history.list')];
const FRAIS_HISTORY = [group('projects'), group('finance'), readType('frais'), capability('finance.exportBudget'), capability('history.list')];
const capOnType = (m: string, typeKey: string): AccessPermission => ({ grant: { kind: 'capability', method: m }, scope: { kind: 'type', typeKey } });
/** Lit les lignes (liste et fiche, par type) et le budget, sans aucun droit d'historique : un droit de lecture « par nature » sur un type donnerait l'historique de ce type (aperçu `partial`). */
const NO_HISTORY = [group('projects'), group('finance'), capability('finance.exportBudget'), ...['ligne_budgetaire', 'frais'].flatMap((t) => [capOnType('items.list', t), capOnType('items.get', t)])];
/** Lecture « par nature » des deux types : l'historique n'est accordé que sur les objets de ces types (aperçu `partial`). */
const BY_NATURE = [group('projects'), group('finance'), readType('ligne_budgetaire'), readType('frais'), capability('finance.exportBudget')];
const CONDITIONAL: AccessPermission[] = [group('projects'), group('finance'), readType('ligne_budgetaire'), readType('frais'), capability('finance.exportBudget'), { grant: { kind: 'capability', method: 'history.list' }, scope: { kind: 'type', typeKey: 'frais' } }];

async function prepared() {
  const w = await world();
  const a = await account(w, 'Compte A', WRITER);
  const b = await account(w, 'Compte B', WRITER);
  await story(w, a, b);
  await select(w, await adminOf(w));
  return w;
}

describe('4d — (5) compte qui lit tout : l’exemple de la réponse 14, à l’écran et dans le classeur', () => {
  it('deux dépassements sur « Licences », chacun avec son geste et son auteur ; un sur « Frais » ; le classeur porte les mêmes', async () => {
    const w = await prepared();
    await select(w, await account(w, 'Lecteur complet', FULL));
    const before = denials(w);
    const s = await screen(w);
    expect(s.permission).toBe('yes');
    expect(s.listCalls.map((c) => [c.entityId, c.kinds, c.limit, c.projectId])).toEqual(s.summary.lines.map((l) => [l.id, ['item'], 1000, w.projectId]));
    const day = new Intl.DateTimeFormat('fr-FR').format(new Date());
    const ref = s.summary.lines.find((l) => l.title === 'Licences')!.ref;
    const fRef = s.summary.lines.find((l) => l.title === 'Frais')!.ref;
    expect(s.texts.sort()).toEqual(
      [
        `${ref} « Licences » — dépassement apparu le ${day} (payé 6 500 €, commandé 6 000 €), « vu » pour 500 € le ${day} par Compte A, disparu le ${day} (commande relevée)`,
        `${ref} « Licences » — dépassement apparu le ${day} (payé 7 300 €, commandé 7 000 €), cause « ${SECRET} » le ${day} par Compte B, présent : expliqué`,
        `${fRef} « Frais » — dépassement apparu le ${day} (payé 150 €, commandé 100 €), présent : de 50 €`,
      ].sort(),
    );
    const block = overrunBlock(await exportCells(w, true));
    expect(block[0]![0]).toBe('Dépassements (3)');
    const rows = block.slice(2).map((r) => [r[0], r[6], r[7], r[9], r[10], r[13]]);
    expect(rows.sort()).toEqual(
      [
        [ref, 'Vu', '—', '500', 'Compte A', 'commande relevée'],
        [ref, 'Cause écrite', SECRET, '300', 'Compte B', 'présent : expliqué'],
        [fRef, '—', '—', '—', '—', 'présent : de 50 €'],
      ].sort(),
    );
    expect(block.flat()).not.toContain(BUDGET_OVERRUN_NO_HISTORY);
    expect(denials(w)).toBe(before);
  }, 120_000);

  it('sans `overrunHistory` : état présent seulement et la phrase, même pour un compte qui lit l’historique', async () => {
    const w = await prepared();
    await select(w, await account(w, 'Lecteur complet', FULL));
    const cells = await exportCells(w, undefined);
    const block = overrunBlock(cells);
    expect(block[0]![0]).toBe('Dépassements (2)');
    expect(block.flat()).toContain(BUDGET_OVERRUN_NO_HISTORY);
    const all = JSON.stringify(block);
    expect(all).not.toContain('Compte A');
    expect(all).not.toContain('commande relevée');
    expect(all).toContain(SECRET); /* cause présente de la ligne lue : état présent */
  }, 120_000);
});

describe('4d — (1) compte qui ne lit pas la ligne « Licences » : rien, ni son existence', () => {
  it('écran : ni la ligne, ni ses gestes, ni un nombre qui la suppose ; aucun appel pour elle ; aucun refus inscrit', async () => {
    const w = await prepared();
    await select(w, await account(w, 'Frais seul', FRAIS_HISTORY));
    const before = denials(w);
    const s = await screen(w);
    expect(s.permission).toBe('yes');
    expect(s.summary.lines.map((l) => l.title)).toEqual(['Frais']);
    expect(s.listCalls.map((c) => c.entityId)).toEqual([w.frais.id]);
    expect(s.section.episodes).toHaveLength(1);
    expect(s.section.episodes[0]).toMatchObject({ lineId: w.frais.id, present: true, gestures: [] });
    const all = JSON.stringify(s.section) + s.texts.join('\n');
    for (const leak of ['QZ71', 'Licences', w.licences!.id, w.licences!.ref, 'Compte A', 'Compte B', ...TOOL_KEYS]) expect(all, leak).not.toContain(leak);
    expect(denials(w)).toBe(before);
  }, 120_000);

  it('export avec l’historique : document égal à celui d’un projet sans cette ligne', async () => {
    const w = await prepared();
    await select(w, await account(w, 'Frais seul', FRAIS_HISTORY));
    const before = denials(w);
    const withHidden = await exportCells(w, true);
    expect(denials(w)).toBe(before);
    const all = JSON.stringify(withHidden);
    for (const leak of ['QZ71', 'Licences', w.licences!.ref, 'Compte A', 'Compte B', '6 500', '7 300', ...TOOL_KEYS]) expect(all, leak).not.toContain(leak);
    const fraisRef = w.frais.ref;
    const w2 = await world({ licences: false });
    await select(w2, await account(w2, 'Frais seul', FRAIS_HISTORY));
    const alone = await exportCells(w2, true);
    expect(w2.frais.ref).toBe(fraisRef);
    const stable = (cells: string[][]) => cells.filter((r) => !r.some((c) => c.startsWith('Produit par')));
    expect(stable(withHidden)).toEqual(stable(alone));
    expect(overrunBlock(withHidden)[0]![0]).toBe('Dépassements (1)');
  }, 180_000);

  it('(51) historique demandé directement pour la ligne non lue : liste vide, sans trace ; rien n’en sort', async () => {
    const w = await prepared();
    await select(w, await account(w, 'Frais seul', FRAIS_HISTORY));
    const before = denials(w);
    const events = await w.a.call('history.list', { projectId: w.projectId, entityId: w.licences!.id, kinds: ['item'], limit: 1000 } as never).then((r) => r as HistoryEvent[], () => [] as HistoryEvent[]);
    expect(events).toEqual([]);
    expect(denials(w)).toBe(before);
  }, 120_000);
});

describe('4d — (2) compte qui lit le budget sans l’historique : l’état présent seulement', () => {
  it('écran : aperçu « no », aucun appel history.list, aucun refus inscrit ; l’état présent et la phrase ; jamais un geste passé', async () => {
    const w = await prepared();
    await select(w, await account(w, 'Sans historique', NO_HISTORY));
    const before = denials(w);
    const s = await screen(w);
    expect(s.permission).toBe('no');
    expect(s.listCalls).toEqual([]);
    expect(denials(w)).toBe(before);
    expect([s.section.history, s.section.notice]).toEqual([false, BUDGET_OVERRUN_NO_HISTORY]);
    expect(s.section.episodes.map((e) => [e.title, e.present, e.historyRead, e.appearedAt, e.gestures.length, e.endedAt])).toEqual([
      ['Licences', true, false, null, 0, null],
      ['Frais', true, false, null, 0, null],
    ].sort((x, y) => String(s.summary.lines.find((l) => l.title === x[0])!.ref).localeCompare(String(s.summary.lines.find((l) => l.title === y[0])!.ref), 'fr', { numeric: true })));
    expect(s.texts.find((t) => t.includes('Licences'))).toMatch(/— dépassement présent : expliqué$/);
    const all = JSON.stringify(s.section) + s.texts.join('\n');
    for (const past of ['Compte A', 'Compte B', 'commande relevée', 'apparu le']) expect(all, past).not.toContain(past);
  }, 120_000);

  it('export sans `overrunHistory` (ce que le bouton envoie) : état présent et la phrase ; avec `overrunHistory: true` demandé quand même : refus, rien d’écrit, jamais un geste passé', async () => {
    const w = await prepared();
    await select(w, await account(w, 'Sans historique', NO_HISTORY));
    const before = denials(w);
    const block = overrunBlock(await exportCells(w, undefined));
    expect(denials(w)).toBe(before);
    expect(block[0]![0]).toBe('Dépassements (2)');
    expect(block.flat()).toContain(BUDGET_OVERRUN_NO_HISTORY);
    for (const past of ['Compte A', 'Compte B', 'commande relevée']) expect(JSON.stringify(block), past).not.toContain(past);
    const target = join(w.env.root, 'force.xlsx');
    const forced = await w.a.call('finance.exportBudget', { projectId: w.projectId, format: 'xlsx', targetPath: target, overrunHistory: true } as never).then(
      (r) => ({ ok: true as const, path: (r as { path: string }).path }),
      (e: { code: string; message: string }) => ({ ok: false as const, code: e.code, text: JSON.stringify(e) }),
    );
    if (forced.ok) {
      const cells = cellsOf(forced.path).map((r) => r.map((c) => norm(String(c ?? ''))));
      for (const past of ['Compte A', 'Compte B', 'commande relevée']) expect(JSON.stringify(cells), past).not.toContain(past);
    } else {
      expect(forced.code).toBe('FORBIDDEN');
      for (const leak of ['QZ71', 'Compte A', 'Compte B']) expect(forced.text, leak).not.toContain(leak);
      const { existsSync } = await import('node:fs');
      expect(existsSync(target)).toBe(false);
    }
  }, 120_000);
});

describe('4d — (3) lecteur partiel qui lit l’historique du projet : ses seuls dépassements', () => {
  it('égaux à ceux d’un projet qui ne contiendrait que ses lignes ; aucun événement d’une autre ligne reçu ni employé', async () => {
    const w = await prepared();
    await select(w, await adminOf(w));
    await upd(w, w.frais.id, { [T.seen]: true, [T.treated]: 50, [T.committed]: 100 });
    await select(w, await account(w, 'Frais seul', FRAIS_HISTORY));
    const s = await screen(w);
    const received = (await Promise.all(s.listCalls.map((c) => w.a.call('history.list', c as never)))).flat() as HistoryEvent[];
    expect(received.length).toBeGreaterThan(0);
    expect(received.every((e) => e.entityId === w.frais.id)).toBe(true);
    const w2 = await world({ licences: false });
    const admin2 = await account(w2, 'Compte de passage', WRITER);
    void admin2;
    await select(w2, await adminOf(w2));
    await upd(w2, w2.frais.id, { [T.seen]: true, [T.treated]: 50, [T.committed]: 100 });
    await select(w2, await account(w2, 'Frais seul', FRAIS_HISTORY));
    const s2 = await screen(w2);
    const shape = (x: Awaited<ReturnType<typeof screen>>) => x.section.episodes.map((e) => ({ ...e, lineId: '', appearedAt: !!e.appearedAt, gestures: e.gestures.map((g) => ({ ...g, at: '' })) }));
    expect(shape(s)).toEqual(shape(s2));
    expect(s.texts).toEqual(s2.texts);
    expect(s.section.episodes).toHaveLength(1);
    expect(s.section.episodes[0]!.gestures.map((g) => [g.kind, g.by, g.treatedFor])).toEqual([['seen', 'Admin', 50]]);
  }, 180_000);
});

describe('4d — (4) droit d’historique sous condition (aperçu « partial ») : comme un compte sans historique', () => {
  it.each([
    ['historique accordé sur un seul type', CONDITIONAL],
    ['lecture par nature des types (historique de ces seuls objets)', BY_NATURE],
  ])('%s : aucun appel history.list, aucun refus inscrit, état présent seulement et la phrase', async (_name, permissions) => {
    const w = await prepared();
    await select(w, await account(w, 'Historique sous condition', permissions));
    const before = denials(w);
    const s = await screen(w);
    expect(s.permission).toBe('partial');
    expect(s.listCalls).toEqual([]);
    expect(denials(w)).toBe(before);
    expect([s.section.history, s.section.notice]).toEqual([false, BUDGET_OVERRUN_NO_HISTORY]);
    expect(s.section.episodes.every((e) => !e.historyRead && e.gestures.length === 0 && e.appearedAt === null)).toBe(true);
    const all = JSON.stringify(s.section) + s.texts.join('\n');
    for (const past of ['Compte A', 'Compte B', 'commande relevée', 'apparu le']) expect(all, past).not.toContain(past);
  }, 120_000);
});
