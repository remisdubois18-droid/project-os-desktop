/**
 * EQUIPE-DROITS, étape 2, point 5 (inventaire n° 15) — l'export du budget avec l'historique des dépassements ne fait plus de refus
 * inscrit : avant chaque `history.list` d'une ligne lue, décision à blanc (`checkServiceWrite`, sans trace) ; refusée : aucun appel,
 * la ligne reste à l'état présent avec sa phrase ; accordée : appel comme avant.
 * - Wil lit « Licences » et « Frais », et l'historique de « Frais » seul : export avec l'historique, **0** refus inscrit (avant : +1) ;
 *   gestes de « Frais » dans le fichier ; « Licences » avec la phrase de la ligne ;
 * - parité : pour chaque compte et chaque ligne, décision à blanc accordée si et seulement si l'appel réel rend une liste ;
 * - Léa (lit tout) : les deux lignes avec leur passé, aucun refus ; compte sans historique : aucun appel `history.list`, aucun refus.
 * L'écran ne change pas dans cette étape (Q-2-2) : il inscrit encore au plus un refus par ligne et par minute.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { BUDGET_LINE_TOOL_FIELDS, type BudgetSummary, type FinanceConfig } from '../../src/core/contracts/api/finance';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { newId } from '../../src/core/domain/ids';
import { BUDGET_OVERRUN_LINE_NO_HISTORY } from '../../src/core/finance/budget-overruns';
import { readSheet } from '../../src/core/imports/xlsx';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter } from '../helpers/print';

let env: TestEnv | undefined;
afterEach(() => {
  vi.restoreAllMocks();
  env?.cleanup();
  env = undefined;
});

const T = BUDGET_LINE_TOOL_FIELDS;
const WS = { kind: 'workspace' } as const;
const norm = (s: string) => s.replace(/[  ]/g, ' ');
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const capability = (m: string): AccessPermission => ({ grant: { kind: 'capability', method: m }, scope: WS });
const capOnType = (m: string, typeKey: string): AccessPermission => ({ grant: { kind: 'capability', method: m }, scope: { kind: 'type', typeKey } });
const LINES = ['ligne_budgetaire', 'frais'];
/** Lit les deux lignes (liste et fiche, par type) et le budget, sans aucun droit d'historique. */
const NO_HISTORY = [group('projects'), group('finance'), capability('finance.exportBudget'), ...LINES.flatMap((t) => [capOnType('items.list', t), capOnType('items.get', t)])];
/** Wil : les deux lignes, et l'historique de « Frais » seul. */
const WIL = [...NO_HISTORY, capOnType('history.list', 'frais')];
/** Léa : lit tout le projet. */
const LEA: AccessPermission[] = [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }, capability('finance.exportBudget')];
/** Ne lit que « Frais » et son historique. */
const FRAIS_ONLY = [group('projects'), group('finance'), capability('finance.exportBudget'), capOnType('items.list', 'frais'), capOnType('items.get', 'frais'), capOnType('history.list', 'frais')];

function method(): MethodDefinition {
  const def = pilotageSimpleMethod();
  def.key = 'test.ed2.export';
  def.version = '1.0.0';
  const t = def.objectTypes.find((x) => x.key === 'ligne_budgetaire')!;
  def.objectTypes.push({ ...structuredClone(t), key: 'frais', label: 'Frais', pluralLabel: 'Frais', refPrefix: 'F' });
  const budget = (def.modules!.finance as FinanceConfig).budget!;
  const cfg = { typeKey: 'ligne_budgetaire', plannedField: 'montant_prevu', committedField: 'montant_engage', actualField: 'montant_realise' };
  budget.types = [cfg, { ...cfg, typeKey: 'frais' }];
  delete budget.warningRatio;
  return def;
}

/** « Alpha » : « Licences » (payé 6 500 € pour 6 000 € commandés, cause écrite par Marc) et « Frais » (150 € pour 100 €, « vu » par Marc). */
async function world() {
  env = testEnv();
  const a = env.makeApp({ printer: fakePrinter() });
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const def = method();
  await a.call('methods.importDefinition', { definition: def });
  const p = await a.call('projects.create', { name: 'Alpha', code: 'PRJ', methodKey: def.key, fields: {} });
  const create = (typeKey: string, title: string, fields: Record<string, unknown>) => a.call('items.create', { projectId: p.id, typeKey, title, fields } as never) as Promise<Item>;
  const frais = await create('frais', 'Frais', { montant_prevu: 700, montant_engage: 100, montant_realise: 150 });
  const licences = await create('ligne_budgetaire', 'Licences', { montant_prevu: 10000, montant_engage: 6000, montant_realise: 6500 });
  const marc = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  const upd = async (id: string, fields: Record<string, unknown>) => {
    const c = (await a.call('items.get', { id })) as Item;
    await a.call('items.update', { id, rev: c.rev, fields } as never);
  };
  await upd(frais.id, { [T.seen]: true, [T.treated]: 50, [T.committed]: 100 });
  await upd(licences.id, { [T.cause]: 'Licences ajoutées', [T.treated]: 500, [T.committed]: 6000 });
  const account = async (name: string, permissions: AccessPermission[]) => {
    await a.call('access.selectAccount', { accountId: marc.id });
    const acc = await a.call('access.createAccount', { name });
    const role = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await a.call('access.selectAccount', { accountId: acc.id });
    return acc;
  };
  return { a, root: env.root, projectId: p.id, frais, licences, marc, account };
}
type World = Awaited<ReturnType<typeof world>>;

const denials = (w: World) => w.a.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'")!.n;
let exportNo = 0;
/** Lignes du bloc « Dépassements » du classeur exporté avec l'historique. */
async function exported(w: World): Promise<string[][]> {
  const out = (await w.a.call('finance.exportBudget', { projectId: w.projectId, format: 'xlsx', targetPath: join(w.root, `b${++exportNo}.xlsx`), overrunHistory: true } as never)) as { path: string };
  const cells = readSheet(zipEntries(out.path).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8'), [], new Set(), false).records.map((r) => r.cells.map((c) => norm(String(c ?? ''))));
  const from = cells.findIndex((r) => /^Dépassements \(\d+\)$/.test(r[0] ?? ''));
  const to = cells.findIndex((r, i) => i > from && (r[0] ?? '') === 'Comment ces résultats sont calculés');
  return cells.slice(from, to < 0 ? undefined : to).filter((r) => r.some((c) => c !== ''));
}
/** Colonnes du bloc : [1] ligne, [2] date d'apparition, [6] geste, [10] auteur, [13] état. */
const rowsOf = (block: string[][], title: string) => block.slice(2).filter((r) => r[1] === title).map((r) => [/^\d+$/.test(r[2]!), r[6], r[10], r[13]]);
const historyCalls = (w: World) => {
  const spy = vi.spyOn(w.a, 'call');
  return () => spy.mock.calls.filter((c) => c[0] === 'history.list').length;
};

describe('étape 2, point 5 : export du budget avec l’historique, sans refus inscrit', () => {
  it('Wil (historique de « Frais » seul) : 0 refus inscrit ; gestes de « Frais » ; « Licences » à l’état présent avec la phrase de la ligne ; un seul appel history.list', async () => {
    const w = await world();
    await w.account('Wil', WIL);
    const before = denials(w);
    const calls = historyCalls(w);
    const block = await exported(w);
    expect(denials(w)).toBe(before);
    expect(calls()).toBe(1);
    expect(block[0]![0]).toBe('Dépassements (2)');
    expect(rowsOf(block, 'Frais')).toEqual([[true, 'Vu', 'Marc', 'présent : vu']]);
    expect(rowsOf(block, 'Licences')).toEqual([[false, 'Cause écrite', '—', `présent : expliqué ; ${BUDGET_OVERRUN_LINE_NO_HISTORY}`]]);
    // Second export dans la minute : même fichier, toujours aucun refus.
    expect(await exported(w)).toEqual(block);
    expect(denials(w)).toBe(before);
  }, 120_000);

  it('parité : décision à blanc accordée si et seulement si l’appel réel de history.list rend une liste (chaque compte, chaque ligne)', async () => {
    const w = await world();
    const session = w.a.requireSession();
    const table: Record<string, Record<string, [boolean, boolean]>> = {};
    for (const [name, permissions] of [['Wil', WIL], ['Léa', LEA], ['Sans historique', NO_HISTORY], ['Frais seuls', FRAIS_ONLY]] as const) {
      const acc = await w.account(name, [...permissions]);
      const summary = (await w.a.call('finance.budget', { projectId: w.projectId })) as BudgetSummary;
      table[name] = {};
      for (const line of summary.lines) {
        const row = session.db.get<{ type_key: string; title: string; state: string | null; fields: string }>('SELECT type_key, title, state, fields FROM items WHERE id = ?', line.id)!;
        const blank = session.checkServiceWrite({
          operation: { kind: 'budgetExport' as never, operationId: newId(), accountId: acc.id, accountName: acc.name },
          action: 'update',
          method: 'history.list',
          target: { projectId: w.projectId, typeKey: row.type_key, objectId: line.id, subject: { title: row.title, state: row.state, fields: JSON.parse(row.fields) } },
        }).allowed;
        const real = await w.a.call('history.list', { entityId: line.id, kinds: ['item'], limit: 5 } as never).then(
          () => true,
          (e: { code?: string }) => {
            if (e.code !== 'FORBIDDEN') throw e;
            return false;
          },
        );
        table[name]![line.title] = [blank, real];
      }
    }
    expect(table).toEqual({
      Wil: { Frais: [true, true], Licences: [false, false] },
      Léa: { Frais: [true, true], Licences: [true, true] },
      'Sans historique': { Frais: [false, false], Licences: [false, false] },
      'Frais seuls': { Frais: [true, true] },
    });
  }, 120_000);

  it('Léa (lit tout) : le passé des deux lignes, aucun refus ; compte sans historique : aucun appel history.list, aucun refus, chaque ligne avec sa phrase', async () => {
    const w = await world();
    await w.account('Léa', LEA);
    let before = denials(w);
    const full = await exported(w);
    expect(denials(w)).toBe(before);
    expect(rowsOf(full, 'Frais')).toEqual([[true, 'Vu', 'Marc', 'présent : vu']]);
    expect(rowsOf(full, 'Licences')).toEqual([[true, 'Cause écrite', 'Marc', 'présent : expliqué']]);
    await w.account('Sans historique', NO_HISTORY);
    before = denials(w);
    const calls = historyCalls(w);
    const none = await exported(w);
    expect(calls()).toBe(0);
    expect(denials(w)).toBe(before);
    expect(none.slice(2).map((r) => [r[1], r[2], r[10]]).sort()).toEqual([['Frais', '—', '—'], ['Licences', '—', '—']]);
    expect(none.slice(2).every((r) => r[13]!.endsWith(BUDGET_OVERRUN_LINE_NO_HISTORY))).toBe(true);
  }, 120_000);
});
