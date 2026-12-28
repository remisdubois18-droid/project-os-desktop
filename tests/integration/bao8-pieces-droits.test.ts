/**
 * BAO-8 étape 4, sous-étape 4c-3 (D-274) contre le vrai serveur — pièces d'achat liées à une ligne budgétaire : montants,
 * dates, années et export du budget. Nombres écrits à la main (exemple R3 de la fiche) :
 *
 *   Licences (ligne)  : prévu 10 000, commandé 6 000, payé 3 000 saisis ; 2026-03-01 → 2027-12-31
 *   Commande          : 6 000 € du 2026-03-10
 *   Facture secrète   : 2 000 € du 2026-11-05, payée le 2027-01-10
 *   Facture ouverte   : 1 000 € du 2026-12-01, non payée
 *
 * V1 individuelle (D-313) : les cas des comptes qui ne lisent pas une pièce (règle des fuites D-267) sont retirés.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { BudgetSummary, FinanceConfig } from '../../src/core/contracts/api/finance';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
import { dateStyles, readSheet } from '../../src/core/imports/xlsx';
import { withRecommendedProcurement } from '../../src/core/procurement';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { passerCommande } from '../helpers/achats';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

const envs: TestEnv[] = [];
afterEach(() => {
  for (const e of envs.splice(0)) e.cleanup();
});

type Piece = 'commande' | 'secrete' | 'ouverte';
const ALL: Piece[] = ['commande', 'secrete', 'ouverte'];

interface World {
  env: TestEnv;
  app: BackendApp;
  printer: FakePrinter;
  def: MethodDefinition;
  projectId: string;
  licences: string;
  materiel: string | null;
  commandeMateriel: string | null;
  ids: Partial<Record<Piece, string>>;
  stable: (value: unknown) => string;
}

async function world(pieces: Piece[] = ALL, withMateriel = false): Promise<World> {
  const env = testEnv();
  envs.push(env);
  const printer = fakePrinter();
  const app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: '1.3.0' }, key: 'test.pieces', name: 'Méthode pièces' });
  const def: MethodDefinition = withRecommendedProcurement(withRecommendedFinance(draft.definition));
  (def.modules!.finance as FinanceConfig).budget!.types[0]!.dateField = 'date_commande';
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  const projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: draft.key })).id;
  const create = async (typeKey: string, title: string, fields: Record<string, unknown>) => (await app.call('items.create', { projectId, typeKey, title, fields } as never)).id;
  const licences = await create('ligne_budgetaire', 'Licences', { montant_prevu: 10000, montant_engage: 6000, montant_realise: 3000, date_commande: '2026-03-01', fin_ligne: '2027-12-31' });
  const ids: World['ids'] = {};
  if (pieces.includes('commande')) ids.commande = await create('commande', 'Commande des licences', { ligne_budgetaire: licences, montant: 6000, date_piece: '2026-03-10' });
  if (ids.commande) await passerCommande((m, q) => app.call(m as never, q as never), ids.commande);
  if (pieces.includes('secrete')) ids.secrete = await create('facture', 'Facture secrète', { ligne_budgetaire: licences, montant: 2000, date_piece: '2026-11-05', date_paiement: '2027-01-10' });
  if (pieces.includes('ouverte')) ids.ouverte = await create('facture', 'Facture ouverte', { ligne_budgetaire: licences, montant: 1000, date_piece: '2026-12-01' });
  const materiel = withMateriel ? await create('ligne_budgetaire', 'Matériel', { montant_prevu: 9000, montant_engage: 7777, date_commande: '2028-01-15' }) : null;
  const commandeMateriel = materiel ? await create('commande', 'Commande du matériel', { ligne_budgetaire: materiel, montant: 7777, date_piece: '2028-02-02' }) : null;
  if (commandeMateriel) await passerCommande((m, q) => app.call(m as never, q as never), commandeMateriel);
  const names: [string | null | undefined, string][] = [
    [projectId, '<projet>'],
    [licences, '<licences>'],
    [ids.commande, '<commande>'],
    [ids.secrete, '<secrète>'],
    [ids.ouverte, '<ouverte>'],
    [materiel, '<matériel>'],
    [commandeMateriel, '<commande du matériel>'],
  ];
  const stable = (value: unknown) => {
    let text = typeof value === 'string' ? value : JSON.stringify(value);
    for (const [id, name] of names) if (id) text = text.split(id).join(name);
    return text;
  };
  return { env, app, printer, def, projectId, licences, materiel, commandeMateriel, ids, stable };
}

const budget = (w: World): Promise<BudgetSummary> => w.app.call('finance.budget', { projectId: w.projectId });
const line = (s: BudgetSummary, title: string) => s.lines.find((l) => l.title === title)!;
const sourceIds = (s: BudgetSummary) => s.lines.flatMap((l) => (l.linked?.sources ?? []).map((x) => x.itemId)).sort();
const sorted = (ids: (string | null | undefined)[]) => ids.filter((x): x is string => !!x).sort();
const sheetRows = (file: string) => {
  const entries = zipEntries(file);
  const sheet = entries.find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
  const styles = entries.find((e) => e.name === 'xl/styles.xml')!.data.toString('utf8');
  return readSheet(sheet, [], dateStyles(styles), false).records.map((r) => r.cells);
};
/** Classeur et PDF du budget sous le compte courant, identifiants remplacés par leurs noms. */
async function exported(w: World): Promise<[string, string]> {
  const x = await w.app.call('finance.exportBudget', { projectId: w.projectId, format: 'xlsx', targetPath: join(w.env.root, 'budget.xlsx'), overwrite: true } as never);
  await w.app.call('finance.exportBudget', { projectId: w.projectId, format: 'pdf', targetPath: join(w.env.root, 'budget.pdf'), overwrite: true } as never);
  return [w.stable(sheetRows(x.path)), w.stable(w.printer.calls[w.printer.calls.length - 1]!.html)];
}
const yearRows = (s: BudgetSummary) => s.outlook!.byYear.map((g) => [g.label, g.count, g.totals.planned, g.totals.committed, g.totals.actual]);

describe('BAO-8 4c-3 — `finance.budget` et son export : pièces liées', () => {
  it('mode individuel : commande en 2026, facture payée en 2027, facture non payée en « Année non connue »', async () => {
    const w = await world(ALL);
    const s = await budget(w);
    expect(yearRows(s)).toEqual([
      // La ligne, sur deux années, reste comptée dans « Année non connue » (règle de 4c-2, inchangée) ; ses montants suivent les pièces datées.
      ['2026', 0, 0, 6000, 0],
      ['2027', 0, 0, 0, 2000],
      ['Non réparti', 0, 10000, 0, 0],
      ['Année non connue', 1, 0, 0, 0],
    ]);
    // Audit US-036 (D-335) : les pièces comptent à la place de la saisie (payé 2 000 d'après la facture payée, saisi 3 000 non compté).
    expect(s.totals).toEqual({ planned: 10000, committed: 6000, actual: 2000 });
    expect(line(s, 'Licences').linked).toMatchObject({ committed: 6000, actual: 3000, paid: 2000, paidUnknownCount: 0, gap: { committed: null, paid: 1000 }, counted: { committed: true, paid: true } });
    expect(line(s, 'Licences').linked!.explanation).toContain('2 factures non annulées liées');
    expect(sourceIds(s)).toEqual(sorted([w.ids.commande, w.ids.secrete, w.ids.ouverte]));
    const [sheet] = await exported(w);
    expect(sheet).toMatch(/"2027"[^\]]*2000/);
  }, 60_000);
});
