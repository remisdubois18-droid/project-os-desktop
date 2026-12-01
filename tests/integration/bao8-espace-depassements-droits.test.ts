/**
 * BAO-8, étape 4d et sa relance 1 (D-271, réponses 14 et 20 ; UC-18, UC-37, UC-08) — espace des dépassements sous les
 * droits, sur l'API réelle, projet en équipe. Règle des fuites (D-267) :
 * (1) un compte qui ne lit pas une ligne n'en reçoit rien, ni à l'écran (données de la section) ni à l'export : ni la ligne,
 *     ni ses gestes, ni un nombre ou une phrase qui la suppose, **aucun appel pour elle** ; son fichier égale celui d'un
 *     projet sans cette ligne ;
 * (2) un compte qui lit le budget sans l'historique (aperçu `no`) : l'état présent seulement, la phrase, aucun appel
 *     `history.list` (aucun refus inscrit) ; export avec `overrunHistory: true` demandé quand même : aucun refus inscrit non plus
 *     (EQUIPE-DROITS étape 2, n° 15 : décision à blanc avant chaque `history.list` ; avant : un refus tracé par ligne et par
 *     minute), fichier écrit à l'état présent, jamais un geste passé ;
 * (3) un lecteur partiel qui lit l'historique du projet : ses seuls dépassements, égaux à ceux d'un projet qui ne
 *     contiendrait que ses lignes ;
 * (4) relance 1 (réponse 20), lecture **ligne par ligne, sans `projectId`**, sous un aperçu `yes` ou `partial` : lecteur par
 *     type et lecteur par élément voient le passé de leurs lignes, à l'écran comme à l'export ; une ligne lue dont le compte
 *     ne lit pas l'historique reste à l'état présent avec la phrase de la ligne (+1 refus inscrit à la première lecture, +0 à
 *     une relecture immédiate), les autres lignes sont lues, l'export ne casse pas ;
 * (5) un compte qui lit tout : l'exemple de la réponse 14 complet, à l'écran et dans le classeur, égal à la lecture avec
 *     `projectId` ;
 * (6) D25 (c) : export sans `overrunHistory` — « n'est pas dans ce fichier » pour un compte qui lit l'historique (`yes` ou
 *     `partial`), la phrase du compte sans historique sinon.
 * L'écran est joué par la garde de lecture du noyau qu'il appelle (`gatedOverrunHistory`), l'aperçu des droits venant
 * d'`access.myPermissions` (même lecture que `decisionFor` de l'écran : `always` ou `granted` → oui, `partial`, sinon non).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { BUDGET_LINE_TOOL_FIELDS, type BudgetSummary, type FinanceConfig } from '../../src/core/contracts/api/finance';
import type { HistoryEvent, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { paidOverrunLabel } from '../../src/core/finance/budget-export';
import { BUDGET_OVERRUN_LINE_NO_HISTORY, BUDGET_OVERRUN_NOT_IN_FILE, BUDGET_OVERRUN_NO_HISTORY, budgetOverrunEpisodeText, budgetOverrunSection, gatedOverrunHistory, type BudgetOverrunSection } from '../../src/core/finance/budget-overruns';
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

/** L'écran, joué par sa garde de lecture : aperçu des droits (`access.myPermissions`), puis `history.list` ligne par ligne, sauf à `no`. */
async function screen(w: World): Promise<{ section: BudgetOverrunSection; summary: BudgetSummary; permission: string; listCalls: Record<string, unknown>[]; texts: string[] }> {
  const summary = await budget(w);
  const mine = await w.a.call('access.myPermissions', { projectId: w.projectId });
  const decision = mine.capabilities.find((c: { method: string }) => c.method === 'history.list')?.decision;
  const permission = decision === 'always' || decision === 'granted' ? 'yes' : decision === 'partial' ? 'partial' : 'no';
  const listCalls: Record<string, unknown>[] = [];
  const history = await gatedOverrunHistory(
    true,
    async () => ({ permission: permission as 'yes' | 'no' | 'partial', account: undefined }),
    async (_account, params) => {
      listCalls.push({ ...params });
      return (await w.a.call('history.list', params)) as HistoryEvent[];
    },
    summary.lines,
  );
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
    expect(s.listCalls).toEqual(s.summary.lines.map((l) => ({ entityId: l.id, kinds: ['item'], limit: 1000 })));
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

  it('(vii) lecture sans `projectId` égale à la lecture avec `projectId` : aucun événement de moins, ligne par ligne', async () => {
    const w = await prepared();
    await select(w, await account(w, 'Lecteur complet', FULL));
    const lines = (await budget(w)).lines;
    expect(lines).toHaveLength(2);
    for (const l of lines) {
      const without = (await w.a.call('history.list', { entityId: l.id, kinds: ['item'], limit: 1000 } as never)) as HistoryEvent[];
      const withProject = (await w.a.call('history.list', { projectId: w.projectId, entityId: l.id, kinds: ['item'], limit: 1000 } as never)) as HistoryEvent[];
      expect(without.length).toBeGreaterThan(0);
      expect(without).toEqual(withProject);
    }
  }, 120_000);

  it('(85) sans `overrunHistory`, compte qui lit l’historique : état présent seulement et « n’est pas dans ce fichier » — jamais la phrase du compte sans historique', async () => {
    const w = await prepared();
    await select(w, await account(w, 'Lecteur complet', FULL));
    const before = denials(w);
    const cells = await exportCells(w, undefined);
    const block = overrunBlock(cells);
    expect(block[0]![0]).toBe('Dépassements (2)');
    expect(block.flat()).toContain(BUDGET_OVERRUN_NOT_IN_FILE);
    expect(block.flat()).not.toContain(BUDGET_OVERRUN_NO_HISTORY);
    const all = JSON.stringify(block);
    expect(all).not.toContain('Compte A');
    expect(all).not.toContain('commande relevée');
    expect(all).toContain(SECRET); /* cause présente de la ligne lue : état présent */
    expect(denials(w)).toBe(before);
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
    expect(s.listCalls).toEqual([{ entityId: w.frais.id, kinds: ['item'], limit: 1000 }]);
    expect(s.section.episodes).toHaveLength(1);
    expect([s.section.refused, s.section.loose]).toEqual([[], []]);
    expect(s.section.episodes[0]).toMatchObject({ lineId: w.frais.id, present: true, gestures: [] });
    const all = JSON.stringify(s.section) + s.texts.join('\n');
    for (const leak of ['QZ71', 'Licences', w.licences!.id, w.licences!.ref, 'Compte A', 'Compte B', ...TOOL_KEYS]) expect(all, leak).not.toContain(leak);
    expect(denials(w)).toBe(before);
  }, 120_000);

  it('(77) export avec l’historique : document égal à celui d’un projet sans cette ligne ; le serveur ne lit l’historique que des lignes de finance.budget', async () => {
    const w = await prepared();
    await select(w, await account(w, 'Frais seul', FRAIS_HISTORY));
    const before = denials(w);
    const spy = vi.spyOn(w.a, 'call');
    const withHidden = await exportCells(w, true);
    const read = spy.mock.calls.filter((c) => c[0] === 'history.list').map((c) => c[1] as Record<string, unknown>);
    spy.mockRestore();
    expect(read).toEqual([{ entityId: w.frais.id, kinds: ['item'], limit: 1000 }]);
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
    /* Relance 1 : la forme que la section emploie (sans `projectId`) rend la même liste vide, sans trace. */
    expect(await w.a.call('history.list', { entityId: w.licences!.id, kinds: ['item'], limit: 1000 } as never)).toEqual([]);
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

  it('(iv, vi) export sans `overrunHistory` (ce que le bouton envoie) : état présent et la phrase du compte, aucun refus ; forcé avec `overrunHistory: true` : aucun refus inscrit (étape 2 d’EQUIPE-DROITS, n° 15 ; avant : un par ligne lue), fichier écrit à l’état présent, jamais un geste passé', async () => {
    const w = await prepared();
    await select(w, await account(w, 'Sans historique', NO_HISTORY));
    const before = denials(w);
    const block = overrunBlock(await exportCells(w, undefined));
    expect(denials(w)).toBe(before);
    expect(block[0]![0]).toBe('Dépassements (2)');
    expect(block.flat()).toContain(BUDGET_OVERRUN_NO_HISTORY);
    expect(block.flat()).not.toContain(BUDGET_OVERRUN_NOT_IN_FILE);
    for (const past of ['Compte A', 'Compte B', 'commande relevée']) expect(JSON.stringify(block), past).not.toContain(past);
    const forced = overrunBlock(await exportCells(w, true));
    expect(denials(w)).toBe(before); // intégration de l’étape 2 (2-D1) : ancienne attente `before + 2`
    expect(forced[0]![0]).toBe('Dépassements (2)');
    const rows = forced.slice(2);
    expect(rows.map((r) => [r[1], r[2], r[10], r[11]]).sort()).toEqual([['Frais', '—', '—', '—'], ['Licences', '—', '—', '—']]);
    expect(rows.every((r) => r[13]!.endsWith(BUDGET_OVERRUN_LINE_NO_HISTORY))).toBe(true);
    for (const past of ['Compte A', 'Compte B', 'commande relevée']) expect(JSON.stringify(forced), past).not.toContain(past);
    const again = overrunBlock(await exportCells(w, true));
    expect(denials(w)).toBe(before);
    expect(again).toEqual(forced);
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

/* ------------------------------------------------------------------ Relance 1 de 4d (réponse 20) */

/** Lecteur par type : les lignes budgétaires et (lecture « par nature ») leur historique ; rien des frais. Aperçu `partial`. */
const BY_TYPE = [group('projects'), group('finance'), readType('ligne_budgetaire'), capability('finance.exportBudget')];
/** Lecteur par élément : une ligne et son historique. */
const byObject = (objectId: string): AccessPermission[] => [group('projects'), group('finance'), capability('finance.exportBudget'), { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } }];
/** Lit les deux lignes (liste et fiche, par type), l'historique des seuls frais : « Licences » est lue sans son historique. */
const MIXED = [...NO_HISTORY, capOnType('history.list', 'frais')];

const day = () => new Intl.DateTimeFormat('fr-FR').format(new Date());
const licencesTexts = (ref: string) => [
  `${ref} « Licences » — dépassement apparu le ${day()} (payé 6 500 €, commandé 6 000 €), « vu » pour 500 € le ${day()} par Compte A, disparu le ${day()} (commande relevée)`,
  `${ref} « Licences » — dépassement apparu le ${day()} (payé 7 300 €, commandé 7 000 €), cause « ${SECRET} » le ${day()} par Compte B, présent : expliqué`,
];
const licencesRows = (ref: string) => [
  [ref, 'Vu', '—', '500', 'Compte A', 'commande relevée'],
  [ref, 'Cause écrite', SECRET, '300', 'Compte B', 'présent : expliqué'],
];
const pick = (block: string[][]) => block.slice(2).map((r) => [r[0], r[6], r[7], r[9], r[10], r[13]]);

describe('4d, relance 1 — (i, ii, iii) lecteur par type, lecteur par élément : le passé de leurs lignes, rien des autres', () => {
  it.each([
    ['(i) lecteur par type (lignes budgétaires et leur historique, sans les frais)', (_w: World) => BY_TYPE],
    ['(ii) lecteur par élément (la ligne « Licences » et son historique)', (w: World) => byObject(w.licences!.id)],
  ])('%s : aperçu « partial », un appel pour sa ligne seule, sans projectId ; dépassements passés avec leurs auteurs ; aucun refus inscrit ; (vi) export forcé : comme l’écran', async (_name, permissions) => {
    const w = await prepared();
    await select(w, await account(w, 'Lecteur partiel', permissions(w)));
    const before = denials(w);
    const s = await screen(w);
    expect(s.permission).toBe('partial');
    expect(s.summary.lines.map((l) => l.title)).toEqual(['Licences']);
    expect(s.listCalls).toEqual([{ entityId: w.licences!.id, kinds: ['item'], limit: 1000 }]);
    const ref = s.summary.lines[0]!.ref;
    expect(s.texts).toEqual(licencesTexts(ref));
    expect([s.section.history, s.section.notice, s.section.refused]).toEqual([true, null, []]);
    const all = JSON.stringify(s.section) + s.texts.join('\n');
    for (const leak of ['« Frais »', w.frais.id, w.frais.ref, '"title":"Frais"']) expect(all, leak).not.toContain(leak);
    expect(denials(w)).toBe(before);
    /* (vi, 76) export forcé : le même contenu ; l'export ne casse pas ; aucun appel avec projectId ni pour une autre ligne. */
    const spy = vi.spyOn(w.a, 'call');
    const cells = await exportCells(w, true);
    const read = spy.mock.calls.filter((c) => c[0] === 'history.list').map((c) => c[1] as Record<string, unknown>);
    spy.mockRestore();
    expect(read).toEqual([{ entityId: w.licences!.id, kinds: ['item'], limit: 1000 }]);
    const block = overrunBlock(cells);
    expect(block[0]![0]).toBe('Dépassements (2)');
    expect(pick(block).sort()).toEqual(licencesRows(ref).sort());
    expect(block.flat().some((c) => c.includes(BUDGET_OVERRUN_LINE_NO_HISTORY) || c === BUDGET_OVERRUN_NO_HISTORY)).toBe(false);
    for (const leak of ['« Frais »', w.frais.ref]) expect(JSON.stringify(cells), leak).not.toContain(leak);
    expect(cells.some((r) => r[1] === 'Frais')).toBe(false);
    expect(denials(w)).toBe(before);
    /* (85) sans `overrunHistory`, aperçu « partial » : « n’est pas dans ce fichier ». */
    const plain = overrunBlock(await exportCells(w, undefined));
    expect(plain.flat()).toContain(BUDGET_OVERRUN_NOT_IN_FILE);
    expect(plain.flat()).not.toContain(BUDGET_OVERRUN_NO_HISTORY);
    expect(JSON.stringify(plain)).not.toContain('Compte A');
  }, 180_000);

  it('lecture « par nature » des deux types (aperçu « partial ») : le passé des deux lignes, aucun refus inscrit', async () => {
    const w = await prepared();
    await select(w, await account(w, 'Par nature', BY_NATURE));
    const before = denials(w);
    const s = await screen(w);
    expect(s.permission).toBe('partial');
    expect(s.listCalls.map((c) => c.entityId).sort()).toEqual([w.frais.id, w.licences!.id].sort());
    expect(s.section.refused).toEqual([]);
    expect(s.section.episodes.map((e) => [e.title, e.historyRead]).sort()).toEqual([['Frais', true], ['Licences', true], ['Licences', true]]);
    expect(s.texts.join('\n')).toContain('par Compte A');
    expect(denials(w)).toBe(before);
  }, 120_000);
});

describe('4d, relance 1 — (v) ligne lue dont le compte ne lit pas l’historique : état présent et la phrase de la ligne', () => {
  const check = (block: string[][]) => {
    const rows = block.slice(2);
    const lic = rows.filter((r) => r[1] === 'Licences');
    const fra = rows.filter((r) => r[1] === 'Frais');
    /* « Licences » : état présent (cause de la ligne lue), ni date, ni auteur, la phrase de la ligne. */
    expect(lic.map((r) => [r[2], r[6], r[7], r[10], r[11], r[12], r[13]])).toEqual([['—', 'Cause écrite', SECRET, '—', '—', '—', `présent : expliqué ; ${BUDGET_OVERRUN_LINE_NO_HISTORY}`]]);
    /* « Frais » : historique lu (date d'apparition), sans la phrase (84). */
    expect(fra.map((r) => [/^\d+$/.test(r[2]!), r[13]])).toEqual([[true, 'présent : de 50 €']]);
    for (const past of ['Compte A', 'Compte B', 'commande relevée']) expect(JSON.stringify(block), past).not.toContain(past);
    expect(block.flat()).not.toContain(BUDGET_OVERRUN_NO_HISTORY);
  };

  it('écran : la ligne refusée à l’état présent avec sa phrase, l’autre ligne lue ; +1 refus inscrit à la première lecture, +0 à la relecture immédiate (écran puis export)', async () => {
    const w = await prepared();
    await select(w, await account(w, 'Historique des frais seuls', MIXED));
    const before = denials(w);
    const s = await screen(w);
    expect(s.permission).toBe('partial');
    expect(s.listCalls.map((c) => c.entityId).sort()).toEqual([w.frais.id, w.licences!.id].sort());
    expect(s.listCalls.every((c) => !('projectId' in c))).toBe(true);
    expect(denials(w)).toBe(before + 1);
    expect(s.section.refused.map((r) => r.title)).toEqual(['Licences']);
    expect(s.section.notice).toBeNull();
    expect(s.section.episodes.map((e) => [e.title, e.historyRead, e.present, !!e.appearedAt, e.gestures.length]).sort()).toEqual([['Frais', true, true, true, 0], ['Licences', false, true, false, 0]]);
    expect(s.texts.find((t) => t.includes('Licences'))).toMatch(/— dépassement présent : expliqué$/);
    const all = JSON.stringify(s.section) + s.texts.join('\n');
    for (const past of ['Compte A', 'Compte B', 'commande relevée']) expect(all, past).not.toContain(past);
    /* Relecture immédiate de l'écran, puis export, dans la même minute : aucun refus de plus. */
    const s2 = await screen(w);
    expect(s2.section).toEqual(s.section);
    expect(denials(w)).toBe(before + 1);
    const block = overrunBlock(await exportCells(w, true));
    expect(denials(w)).toBe(before + 1);
    expect(block[0]![0]).toBe('Dépassements (2)');
    check(block);
  }, 180_000);

  it('(m1, 82) export d’abord : il ne casse pas, n’inscrit aucun refus (étape 2 d’EQUIPE-DROITS, n° 15 ; avant : un refus pour la ligne lue sans historique) ; passé des seules lignes à historique lu', async () => {
    const w = await prepared();
    await select(w, await adminOf(w));
    await upd(w, w.frais.id, { [T.seen]: true, [T.treated]: 50, [T.committed]: 100 });
    await select(w, await account(w, 'Historique des frais seuls', MIXED));
    const before = denials(w);
    const block = overrunBlock(await exportCells(w, true));
    expect(denials(w)).toBe(before); // intégration de l’étape 2 (2-D1) : ancienne attente `before + 1`
    const rows = block.slice(2);
    /* Dates : cellules date du classeur (numéro de jour), jamais « — ». */
    expect(rows.filter((r) => r[1] === 'Frais').map((r) => [/^\d+$/.test(r[2]!), r[6], r[9], r[10], /^\d+$/.test(r[11]!)])).toEqual([[true, 'Vu', '50', 'Admin', true]]);
    expect(rows.filter((r) => r[1] === 'Licences').map((r) => [r[2], r[10], r[11], r[13]])).toEqual([['—', '—', '—', `présent : expliqué ; ${BUDGET_OVERRUN_LINE_NO_HISTORY}`]]);
    for (const past of ['Compte A', 'Compte B', 'commande relevée']) expect(JSON.stringify(block), past).not.toContain(past);
    expect(overrunBlock(await exportCells(w, true))).toEqual(block);
    expect(denials(w)).toBe(before);
  }, 180_000);

  it('historique accordé sur le type « frais », lecture par nature des deux types : rien n’est refusé (la lecture par nature donne l’historique de ses objets)', async () => {
    const w = await prepared();
    await select(w, await account(w, 'Historique sous condition', CONDITIONAL));
    const before = denials(w);
    const s = await screen(w);
    expect(s.permission).toBe('partial');
    expect(s.section.refused).toEqual([]);
    expect(denials(w)).toBe(before);
  }, 120_000);
});
