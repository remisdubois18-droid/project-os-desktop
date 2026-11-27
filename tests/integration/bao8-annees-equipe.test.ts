/**
 * BAO-8 étape 4, sous-étape 4c-2 (D-269 à D-271 ; recalage D-273, R1.7 ; règle des fuites de D-267) contre le vrai serveur —
 * un compte qui ne lit pas une ligne ne reçoit ni ses montants par année, ni sa répartition, ni les rangées qu'elle seule
 * porte (une année, « Non réparti », « Année non connue »), ni dans `finance.budget` ni dans l'export (classeur et PDF) :
 * réponse et classeur égaux à ceux du même projet sans cette ligne, aucun refus inscrit. Nombres écrits à la main :
 *
 *   Licences (lue)    : prévu 2 000, commandé 500, payé 100 ; 2026, une seule année, sans répartition
 *   Serveurs (cachée) : prévu 9 999, commandé 7 777, payé 333 ; 2028-03-01 → 2029-06-30 ; « 2028 : 4 444 € »
 *                       → 2028 : 4 444 ; Non réparti : 5 555 ; Année non connue : commandé 7 777, payé 333
 *
 * Deux mondes construits par les mêmes appels, l'un avec la ligne cachée (créée en dernier), l'autre sans.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { BudgetSummary, FinanceConfig } from '../../src/core/contracts/api/finance';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
import { dateStyles, readSheet } from '../../src/core/imports/xlsx';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

const WS = { kind: 'workspace' } as const;
const envs: TestEnv[] = [];
afterEach(() => {
  for (const e of envs.splice(0)) e.cleanup();
});

/** Ce qui ne vient que de la ligne cachée : titre, montants, années, répartition. */
const HIDDEN = [/Serveurs/, /9\s?999/, /7\s?777/, /4\s?444/, /5\s?555/, /\b333\b/, /2028/, /2029/];

interface World {
  env: TestEnv;
  app: BackendApp;
  printer: FakePrinter;
  projectId: string;
  licences: string;
  hidden: string | null;
  admin?: { id: string };
  stable: (value: unknown) => string;
}

async function world(withHidden: boolean): Promise<World> {
  const env = testEnv();
  envs.push(env);
  const printer = fakePrinter();
  const app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: '1.3.0' }, key: 'test.annees', name: 'Méthode années' });
  const def: MethodDefinition = withRecommendedFinance(draft.definition);
  (def.modules!.finance as FinanceConfig).budget!.types[0]!.dateField = 'date_commande';
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  const projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: draft.key })).id;
  const licences = (
    await app.call('items.create', {
      projectId,
      typeKey: 'ligne_budgetaire',
      title: 'Licences',
      fields: { montant_prevu: 2000, montant_engage: 500, montant_realise: 100, nature: 'fonctionnement', date_commande: '2026-03-12' },
    } as never)
  ).id;
  const hidden = withHidden
    ? (
        await app.call('items.create', {
          projectId,
          typeKey: 'ligne_budgetaire',
          title: 'Serveurs',
          fields: { montant_prevu: 9999, montant_engage: 7777, montant_realise: 333, nature: 'investissement', date_commande: '2028-03-01', fin_ligne: '2029-06-30', repartition_prevue: '2028 : 4 444 €' },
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
}
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const object = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });
const byRule: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: WS, rule: { op: 'eq', field: 'nature', value: 'fonctionnement' } };
const budget = (w: World): Promise<BudgetSummary> => w.app.call('finance.budget', { projectId: w.projectId });
const denials = (w: World) => w.app.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'")!.n;
const sheetRows = (file: string) => {
  const entries = zipEntries(file);
  const sheet = entries.find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
  const styles = entries.find((e) => e.name === 'xl/styles.xml')!.data.toString('utf8');
  return readSheet(sheet, [], dateStyles(styles), false).records.map((r) => r.cells);
};
const yearRows = (s: BudgetSummary) => s.outlook!.byYear.map((g) => [g.label, g.kind ?? null, g.count, g.totals.planned, g.totals.committed, g.totals.actual]);

describe('BAO-8 4c-2 — années d’une ligne non lue : rien n’en vient (D-267)', () => {
  it('témoin, mode individuel : la ligne cachée porte 2028, « Non réparti » et « Année non connue »', async () => {
    const w = await world(true);
    const s = await budget(w);
    expect(yearRows(s)).toEqual([
      ['2026', 'year', 1, 2000, 500, 100],
      ['2028', 'year', 0, 4444, 0, 0],
      ['Non réparti', 'unallocated', 0, 5555, 0, 0],
      ['Année non connue', 'unknown_year', 1, 0, 7777, 333],
    ]);
    expect(s.lines.find((l) => l.title === 'Serveurs')).toMatchObject({ endYear: 2029, plannedByYear: [{ year: 2028, amount: 4444 }], plannedUnallocated: 5555 });
  }, 60_000);

  it('lecteur partiel (par objet, puis par règle) : réponse égale à celle du même projet sans la ligne, aucun refus inscrit', async () => {
    for (const permissions of [(w: World) => [group('projects'), group('finance'), object(w.licences)], () => [group('projects'), group('finance'), byRule]]) {
      const withHidden = await world(true);
      const without = await world(false);
      await member(withHidden, 'Basile', permissions(withHidden));
      await member(without, 'Basile', permissions(without));
      const before = denials(withHidden);
      const a = await budget(withHidden);
      const b = await budget(without);
      expect(a.lines.map((l) => l.title)).toEqual(['Licences']);
      expect(yearRows(a)).toEqual([['2026', 'year', 1, 2000, 500, 100]]);
      expect(withHidden.stable(a)).toBe(without.stable(b));
      for (const h of HIDDEN) expect(withHidden.stable(a), String(h)).not.toMatch(h);
      expect(denials(withHidden)).toBe(before);
    }
  }, 180_000);

  it('export (classeur et PDF) du lecteur partiel : égal à celui du même projet sans la ligne', async () => {
    const withHidden = await world(true);
    const without = await world(false);
    const out: string[][] = [];
    for (const w of [withHidden, without]) {
      await member(w, 'Basile', [group('projects'), group('finance'), object(w.licences)]);
      const x = await w.app.call('finance.exportBudget', { projectId: w.projectId, format: 'xlsx', targetPath: join(w.env.root, 'budget.xlsx') } as never);
      await w.app.call('finance.exportBudget', { projectId: w.projectId, format: 'pdf', targetPath: join(w.env.root, 'budget.pdf') } as never);
      out.push([w.stable(sheetRows(x.path)), w.stable(w.printer.calls[w.printer.calls.length - 1]!.html)]);
    }
    expect(out[0]![0]).toContain('Licences');
    expect(out[0]![0]).toBe(out[1]![0]);
    expect(out[0]![1]).toBe(out[1]![1]);
    for (const text of out[0]!) for (const h of HIDDEN) expect(text, String(h)).not.toMatch(h);
  }, 120_000);
});
