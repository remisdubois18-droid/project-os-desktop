/**
 * EQUIPE-DROITS, étape 2, point 6 (inventaire n° 24 ; Q-2-3, accordée avec sa limite) — marque du dépassement du payé pour un lecteur
 * partiel, au portefeuille (`portfolio.overview`, API réelle) : `paidOverrunKind` est **gardé**, calculé par le module sur les seules
 * lignes que le compte lit, et la ligne porte `partialRead: true` (« Lignes que vous lisez ») ; `alerts` reste vide (textes sans
 * identifiant). Avant l'étape (CH-171) : `paidOverrunKind` remis à `null`, même pour ses lignes.
 * - Pia lit « Frais », en dépassement non vu : `paid_overrun_optional`, `alerts` vides, `partialRead` vrai ;
 * - « Licences », qu'elle ne lit pas, dans quatre états (dépasse, traitée, plus grande, sans dépassement) : réponse de Pia identique,
 *   sans « Licences » ni sa cause ; « Licences » seule en dépassement : `paidOverrunKind` nul ;
 * - Léa (lit tout le projet) : ligne inchangée, champ `partialRead` absent ; aucun refus inscrit ;
 * - export du portefeuille de Pia : « Dépassement du commandé (lignes lues) », ou « — (lignes lues) » sans marque.
 * Limite écrite (Q-2-3) : `partialRead` dit qu'au moins un élément vivant du projet n'est pas lu (présence seule).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { BUDGET_LINE_TOOL_FIELDS, type FinanceConfig } from '../../src/core/contracts/api/finance';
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
const WS = { kind: 'workspace' } as const;
const TODAY = '2026-12-01';
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readType = (typeKey: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey } });
const OTHER_TYPES = pilotageSimpleMethod().objectTypes.map((t) => t.key).filter((k) => k !== 'ligne_budgetaire');
const SHARED = [group('projects'), group('finance'), group('portfolio'), { grant: { kind: 'capability', method: 'documents.exportPortfolio' }, scope: WS } satisfies AccessPermission];
const NO_OVERRUN = { montant_prevu: 700, montant_engage: 100, montant_realise: 100 };

function method(required: boolean): MethodDefinition {
  const def = pilotageSimpleMethod();
  def.key = 'test.ed2.portefeuille';
  def.version = '1.0.0';
  const t = def.objectTypes.find((x) => x.key === 'ligne_budgetaire')!;
  def.objectTypes.push({ ...structuredClone(t), key: 'frais', label: 'Frais', pluralLabel: 'Frais', refPrefix: 'F' });
  const budget = (def.modules!.finance as FinanceConfig).budget!;
  const cfg = { typeKey: 'ligne_budgetaire', plannedField: 'montant_prevu', committedField: 'montant_engage', actualField: 'montant_realise' };
  budget.types = [{ ...cfg, ...(required ? { overrunCauseRequired: true } : {}) }, { ...cfg, typeKey: 'frais' }];
  delete budget.warningRatio;
  return def;
}

/** « Alpha » : « Licences » (commandé 6 000 €, payé 6 500 €) et « Frais » (commandé 100 €, payé 150 €) ; Pia lit « Frais », Léa tout (par type). */
async function world(opts: { required?: boolean; licences?: Record<string, unknown>; frais?: Record<string, unknown> } = {}) {
  env?.cleanup();
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const def = method(opts.required ?? false);
  await a.call('methods.importDefinition', { definition: def });
  const p = await a.call('projects.create', { name: 'Alpha', code: 'PRJ', methodKey: def.key, fields: {} });
  const create = (typeKey: string, title: string, fields: Record<string, unknown>) => a.call('items.create', { projectId: p.id, typeKey, title, fields } as never) as Promise<Item>;
  const licences = await create('ligne_budgetaire', 'Licences', opts.licences ?? { montant_prevu: 10000, montant_engage: 6000, montant_realise: 6500 });
  const frais = await create('frais', 'Frais', opts.frais ?? { montant_prevu: 700, montant_engage: 100, montant_realise: 150 });
  const marc = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  const make = async (name: string, permissions: AccessPermission[]) => {
    const acc = await a.call('access.createAccount', { name });
    const role = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    return acc.id;
  };
  const ids = { Marc: marc.id, Pia: await make('Pia', [...SHARED, readType('frais')]), Léa: await make('Léa', [...SHARED, readType('ligne_budgetaire'), readType('frais'), ...OTHER_TYPES.map(readType)]) };
  const as = (name: keyof typeof ids) => a.call('access.selectAccount', { accountId: ids[name] });
  const row = async (name: keyof typeof ids): Promise<PortfolioProjectRow> => {
    await as(name);
    const r = (await a.call('portfolio.overview', { today: TODAY })).rows.find((x) => x.projectId === p.id)!;
    await as('Marc');
    return r;
  };
  const upd = async (id: string, fields: Record<string, unknown>) => {
    const c = (await a.call('items.get', { id })) as Item;
    await a.call('items.update', { id, rev: c.rev, fields } as never);
  };
  return { a, root: env.root, projectId: p.id, licences, frais, as, row, upd };
}
type World = Awaited<ReturnType<typeof world>>;
const budgetOf = (row: PortfolioProjectRow): PortfolioBudget => {
  if (!row.budget.applicable) throw new Error('budget non applicable');
  return row.budget.value;
};
const denials = (w: World) => w.a.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'")!.n;
let exportNo = 0;
/** Cellule « Dépassement du payé » de la ligne du projet dans le classeur exporté, et tout le classeur (hors pied daté). */
async function exportedMark(w: World): Promise<{ mark: string; text: string }> {
  const file = join(w.root, `portefeuille-${++exportNo}.xlsx`);
  await w.a.call('documents.exportPortfolio', { today: TODAY, projectIds: [w.projectId], format: 'xlsx', targetPath: file } as never);
  const sheet = zipEntries(file).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
  const rows = readSheet(sheet, [], new Set(), false).records.map((r) => r.cells.map((c) => String(c ?? ''))).filter((r) => !r.some((c) => /^Produit par /.test(c)));
  const at = rows.findIndex((r) => r.includes('Budget commandé'));
  return { mark: rows[at + 1]![rows[at]!.indexOf('Dépassement du payé')]!, text: JSON.stringify(rows) };
}

describe('étape 2, point 6 : marque du portefeuille d’un lecteur partiel, dite partielle', () => {
  it('Pia lit « Frais », en dépassement non vu : paid_overrun_optional, alerts vides, partialRead vrai, totaux de sa ligne ; aucun refus inscrit', async () => {
    const w = await world();
    const before = denials(w);
    expect(budgetOf(await w.row('Pia'))).toEqual({ currency: '€', planned: 700, committed: 100, actual: 150, overrun: false, alerts: [], paidOverrunKind: 'paid_overrun_optional', partialRead: true });
    expect(denials(w)).toBe(before);
  }, 60_000);

  it('« Licences », non lue, dans quatre états : réponse de Pia identique, sans « Licences » ni sa cause (deux sortes de cause)', async () => {
    for (const required of [false, true]) {
      const w = await world({ required });
      const overrun = await w.row('Pia');
      expect(budgetOf(overrun)).toEqual({ currency: '€', planned: 700, committed: 100, actual: 150, overrun: false, alerts: [], paidOverrunKind: 'paid_overrun_optional', partialRead: true });
      await w.upd(w.licences.id, { [T.cause]: 'Cause-secrete-QZ71', [T.treated]: 500 });
      const treated = await w.row('Pia');
      await w.upd(w.licences.id, { montant_realise: 9000 });
      const bigger = await w.row('Pia');
      await w.upd(w.licences.id, { montant_realise: 6000 });
      const none = await w.row('Pia');
      expect(treated).toEqual(overrun);
      expect(bigger).toEqual(overrun);
      expect(none).toEqual(overrun);
      // Identifiants (UUID tirés au hasard) retirés avant la recherche : « …492576f90001 » contient « 9000 » sans aucune fuite (2026-12-04).
      expect(JSON.stringify([overrun, treated, bigger, none]).replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, 'ID')).not.toMatch(/Licences|QZ71|"paid_overrun"|à expliquer|6[\s  ]?500|9[\s  ]?000/);
    }
  }, 180_000);

  it('« Licences » seule en dépassement (cause obligatoire) : paidOverrunKind nul pour Pia, partialRead vrai ; elle voit sa marque dès que « Frais » dépasse', async () => {
    const w = await world({ required: true, frais: NO_OVERRUN });
    expect(budgetOf(await w.row('Marc')).paidOverrunKind).toBe('paid_overrun');
    expect(budgetOf(await w.row('Pia'))).toEqual({ currency: '€', planned: 700, committed: 100, actual: 100, overrun: false, alerts: [], paidOverrunKind: null, partialRead: true });
    await w.upd(w.frais.id, { montant_realise: 150 });
    expect(budgetOf(await w.row('Pia')).paidOverrunKind).toBe('paid_overrun_optional');
    // « vu » par un compte qui lit la ligne : plus de marque pour Pia.
    await w.upd(w.frais.id, { [T.seen]: true, [T.treated]: 50 });
    expect(budgetOf(await w.row('Pia')).paidOverrunKind).toBeNull();
  }, 60_000);

  it('Léa (lit tout le projet, par type) : ligne égale à celle de Marc, champ partialRead absent ; aucun refus inscrit', async () => {
    const w = await world({ required: true });
    const before = denials(w);
    const lea = await w.row('Léa');
    expect(budgetOf(lea).paidOverrunKind).toBe('paid_overrun');
    expect(budgetOf(lea).alerts).toHaveLength(2);
    expect(budgetOf(lea)).not.toHaveProperty('partialRead');
    expect(budgetOf(lea)).toEqual(budgetOf(await w.row('Marc')));
    expect(denials(w)).toBe(before);
  }, 60_000);

  it('export du portefeuille : Pia « Dépassement du commandé (lignes lues) », puis « — (lignes lues) » sans marque ; Marc sans mention ; classeur de Pia égal quel que soit l’état de « Licences »', async () => {
    const w = await world({ required: true });
    expect((await exportedMark(w)).mark).toBe('Dépassement à expliquer');
    await w.as('Pia');
    const before = denials(w);
    const first = await exportedMark(w);
    expect(first.mark).toBe('Dépassement du commandé (lignes lues)');
    await w.as('Marc');
    await w.upd(w.licences.id, { montant_realise: 9000 });
    await w.as('Pia');
    const bigger = await exportedMark(w);
    expect(bigger.text).toBe(first.text);
    expect(first.text).not.toMatch(/Licences|à expliquer|6[\s  ]?500|9[\s  ]?000/);
    await w.as('Marc');
    await w.upd(w.frais.id, { [T.seen]: true, [T.treated]: 50 });
    await w.as('Pia');
    expect((await exportedMark(w)).mark).toBe('— (lignes lues)');
    expect(denials(w)).toBe(before);
  }, 120_000);
});
