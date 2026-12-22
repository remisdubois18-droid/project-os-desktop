/**
 * BAO-8, relance 1 de 4a, partie 11 « Mots de l'outil » (D-271, réponses 9, 10 et 11) — « engagé » devient « commandé » et
 * « réalisé » devient « payé » pour les montants du budget, partout : rendu, valeur acquise, raccord des pièces, sources.
 * Seules exceptions (raison écrite) : « réalisé valorisé » et « réalisés valorisés » (coût de la masse salariale, temps passés
 * × taux, jamais dit « payé » : D-271, réponse 11). Les noms techniques (`committed`, `actual`, `toCommit`, clés des champs) ne
 * changent pas.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { BudgetSummary } from '../../src/core/contracts/api/finance';
import type { FieldValues, Item, Project } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import {
  budgetExportDocument,
  compareBudgetSnapshots,
  computeBudget,
  computeEarnedValue,
  resolveFinanceConfig,
  validateFinanceConfig,
  withRecommendedFinance,
} from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { dashboardExportPlan, dashboardPrintDocument } from '../../src/core/documents/dashboard-print';
import { portfolioPrintDocument } from '../../src/core/documents/portfolio-print';
import { computeProjectRow, computeTotals, portfolioRules } from '../../src/core/portfolio/indicators';
import { budgetGapLine } from '../../src/core/reports/report-values';
import { DATA_CLASSES } from '../../src/core/providers/data-classes';
import { procurementBudgetFeed, resolveProcurementConfig, withRecommendedProcurement } from '../../src/core/procurement';

/** Mots interdits pour un montant du budget ; exceptions retirées d'abord. */
const EXCEPTIONS = /réalisés? valorisés?/giu;
const FORBIDDEN = /(?<![\p{L}_])(engagé|engagée|engagés|engagées|reste à engager|réalisé|réalisés)(?![\p{L}_])/iu;
const offending = (text: string) => text.replace(EXCEPTIONS, '').match(FORBIDDEN)?.[0] ?? null;

const base = withRecommendedFinance({ ...simpleMethod, key: 'test.bao8.mots', version: '1.0.0' });
function method(cfgOver: Record<string, unknown> = {}, drop: string[] = []): MethodDefinition {
  const d = structuredClone(base);
  const cfg = (d.modules!.finance as { budget: { types: Record<string, unknown>[]; warningRatio?: number } }).budget;
  Object.assign(cfg.types[0]!, cfgOver);
  for (const k of drop) delete cfg.types[0]![k];
  return d;
}
let seq = 0;
const item = (fields: FieldValues, state = 'demande', typeKey = 'ligne_budgetaire'): Item =>
  ({ id: `i${++seq}`, projectId: 'p', typeKey, ref: `B-${seq}`, title: `Objet ${seq}`, state, fields, phase: null, rev: 1, deletedAt: null }) as unknown as Item;

/** Budgets qui couvrent chaque texte : dépassements de ligne et de total, seuil, enveloppe, sans prévu, restes, types partiels. */
function budgets(): { def: MethodDefinition; s: BudgetSummary }[] {
  const out: { def: MethodDefinition; s: BudgetSummary }[] = [];
  const full = method();
  const items = [
    item({ montant_prevu: 100, montant_engage: 300, montant_realise: 400 }),
    item({ montant_engage: 50 }),
    item({ montant_prevu: 1000, montant_engage: 900, montant_realise: 850 }),
    item({ montant_prevu: 10, montant_realise: 5 }, 'annulee'),
  ];
  out.push({ def: full, s: computeBudget(full, resolveFinanceConfig(full), items, { enveloppe_budgetaire: 100 }) });
  for (const drop of ['committedField', 'actualField', 'plannedField']) {
    const d = method({}, [drop]);
    out.push({ def: d, s: computeBudget(d, resolveFinanceConfig(d), items, { enveloppe_budgetaire: 100 }) });
  }
  return out;
}

const texts = (...xs: unknown[]) => JSON.stringify(xs);

describe('partie 11 — balayage du rendu (aucun « engagé » ni « réalisé » pour un montant du budget)', () => {
  it('summary, explications, alertes, prévision, export du budget, export du tableau de bord', () => {
    for (const { def, s } of budgets()) {
      const exp = budgetExportDocument({ summary: s, projectName: 'P', projectCode: null, today: '2026-11-25', footer: 'f' }).doc;
      const plan = dashboardExportPlan({ def, moduleData: {}, overlay: null, methodVersion: '1' });
      const dash = dashboardPrintDocument({ projectName: 'P', projectCode: null, today: '2026-11-25', projectActive: true, def, cockpit: computeCockpit(def, [], '2026-11-25'), items: [], cards: plan.cards, omitted: plan.omitted, footer: 'f', budget: s } as Parameters<typeof dashboardPrintDocument>[0]);
      expect(offending(texts(s.measures, s.explanations, s.alerts, s.lines.map((l) => l.overruns), s.outlook, exp, dash))).toBeNull();
    }
  });

  it('comparaison des références, contrôle de la méthode, ligne d’écart du point de suivi, classe « Montants »', () => {
    const cmp = compareBudgetSnapshots({ currency: '€', planned: 1, committed: 1, actual: 1, envelope: null }, { currency: '€', planned: 2, committed: 2, actual: 2, envelope: null });
    const d = method({ committedField: 'categorie' });
    const issues = [...validateFinanceConfig(d.modules!.finance, d).issues, ...validateFinanceConfig({ budget: { types: [{ typeKey: 'ligne_budgetaire' }] } }).issues];
    expect(issues.length).toBeGreaterThan(1);
    const amounts = DATA_CLASSES.find((c) => c.key === 'project.amounts')!;
    expect(offending(texts(cmp.changes.map((c) => c.label), issues, budgetGapLine({ currency: '€', planned: 1, committed: 2, actual: 3 } as never, '2026-11-25'), amounts))).toBeNull();
    expect(budgetGapLine({ currency: '€', planned: 1, committed: 2, actual: 3 } as never, '2026-11-25')).toBe('Budget au 25/11/2026 : prévu 1,00 €, commandé 2,00 €, payé 3,00 €');
  });

  it('portefeuille (ligne, totaux, règles) et son export : messages égaux à ceux du budget', () => {
    const def = method();
    const items = [item({ montant_prevu: 100, montant_engage: 300 }), item({ montant_engage: 50 })];
    const project = { id: 'p', name: 'P', code: 'P', status: 'active', fields: {}, methodKey: def.key, methodVersion: '1.0.0' } as unknown as Project;
    const row = computeProjectRow({ project, methodName: 'M', def, items, phases: null, lastEvent: null, dependencyConflicts: 0 }, '2026-11-25');
    const s = computeBudget(def, resolveFinanceConfig(def), items, {});
    expect((row.budget as { value: { alerts: string[] } }).value.alerts).toEqual(s.alerts.map((a) => a.message));
    const totals = computeTotals([row]);
    const doc = portfolioPrintDocument({ overview: { today: '2026-11-25', includeClosed: false, rows: [row], totals, excluded: { count: 0, statuses: [] }, rules: portfolioRules(false) }, rows: [row], footer: 'f' });
    expect(offending(texts(row.budget, totals, portfolioRules(false), doc))).toBeNull();
    expect(JSON.stringify(doc)).toContain('Budget commandé');
  });
});

describe('partie 11 — valeur acquise (D-271, réponse 11 ; CH-230)', () => {
  const r = computeEarnedValue({
    asOf: '2026-03-31',
    periodKind: 'month',
    calendar: null,
    tasks: [
      { cost: 1000, shares: { '2026-01': 1000 }, done: true, cancelled: true, actuals: [{ date: '2026-01-10', amount: 500 }] },
      { cost: 1000, shares: { '2026-01': 1000 }, done: true, actuals: [{ date: '2026-01-10', amount: 100 }, { date: null, amount: 90 }] },
    ],
    lines: [
      { planned: 100, actual: 300, date: '2026-02-01', done: false, cancelled: true },
      { planned: 100, actual: 40, date: null, done: false },
    ],
  });
  const of = (kind: string) => r.excluded.filter((e) => e.kind === kind).map((e) => e.text).join(' | ');

  it('tâche : « réalisé valorisé » ; ligne : « payé » ; réalisé sans date d’une tâche comptée : « réalisé valorisé »', () => {
    expect(of('task')).toContain('réalisé valorisé compté au coût réel : 500');
    expect(of('line')).toContain('payé compté au coût réel : 300');
    expect(of('line')).toContain('payé sans date, non compté : 40');
    expect(of('actual')).toContain('réalisé valorisé sans date d’une tâche comptée');
    expect(of('task')).not.toMatch(/payé/);
    expect(of('line')).not.toMatch(/réalisé/);
  });

  it('coût réel : « plus le payé des lignes budgétaires » ; montants inchangés', () => {
    const text = r.explanations.find((e) => e.key === 'actualCost')!.text;
    expect(text).toContain('réalisé valorisé daté jusqu’au');
    expect(text).toContain('plus le payé des lignes budgétaires');
    expect(text).toContain('un réalisé valorisé ou un payé sans date n’est pas compté');
    expect(offending(texts(r.excluded, r.explanations))).toBeNull();
    expect(r.excluded.map((e) => [e.kind, e.countedActual, e.uncountedActual])).toEqual(
      expect.arrayContaining([
        ['task', 500, 0],
        ['line', 300, 0],
        ['line', 0, 40],
        ['actual', 0, 90],
      ]),
    );
  });
});

describe('partie 11 — raccord des pièces (D-271, réponse 10 ; CH-229)', () => {
  const run = (currency: string) => {
    seq = 0;
    const def = withRecommendedProcurement(withRecommendedFinance({ ...simpleMethod, key: 'test.bao8.pieces', version: '1.0.0' }));
    (def.modules!.finance as { budget: { currency: string } }).budget.currency = currency;
    const l = item({ montant_prevu: 5000 }, 'commandee');
    const items = [
      l,
      item({ ligne_budgetaire: l.id, montant: 900 }, 'en_cours', 'commande'),
      item({ ligne_budgetaire: l.id, montant: 700 }, 'en_cours', 'commande'), // commandé 1 600 ≠ facturé 1 500 (mutation 31c)
      item({ ligne_budgetaire: l.id, montant: 1000 }, 'en_cours', 'facture'),
      item({ ligne_budgetaire: l.id, montant: 500 }, 'en_cours', 'facture'),
    ];
    return procurementBudgetFeed(def, resolveProcurementConfig(def), items).lines[0]!;
  };

  // CH-254 (D-274, moment C de BAO-10 étape 4, alignement de la coordination) : la méthode d'exemple désigne maintenant la date de paiement des
  // factures ; aucune des deux factures n'en a, donc « dont payé : 0 € » (et non plus « non connu », réservé à un type sans ce champ).
  it('« Commandé selon les pièces » et « facturé selon les pièces : 1 500 € (…), dont payé : 0 € » ; montant compté inchangé', () => {
    const line = run('€');
    expect(line.explanation).toContain('Commandé selon les pièces : 2 commandes non annulées liées');
    expect(line.explanation).toMatch(/facturé selon les pièces : 1\s500,00 € \(2 factures non annulées liées\), dont payé : 0,00 €/);
    expect(line.explanation).not.toMatch(/réalisé selon|payé selon/);
    expect(line.actual).toBe(1500);
    expect(run('EUR').explanation).toMatch(/1\s500,00 EUR \(2 factures/);
  });

  it('description du champ « Ligne budgétaire » d’une pièce : « commande ou facture »', () => {
    const def = withRecommendedProcurement(withRecommendedFinance({ ...simpleMethod, key: 'test.bao8.pieces', version: '1.0.0' }));
    const f = def.objectTypes.flatMap((t) => t.fields).find((x) => x.key === 'ligne_budgetaire' && x.type === 'reference')!;
    expect(f.description).toContain('commande ou facture');
    expect(f.description).not.toMatch(/engage|réalise/);
  });
});

describe('partie 11 — balayage des sources (lignes de texte montré, commentaires écartés)', () => {
  const FILES = [
    'src/core/finance/budget.ts',
    'src/core/finance/budget-outlook.ts',
    'src/core/finance/budget-export.ts',
    'src/core/finance/config.ts',
    'src/core/finance/earned-value.ts',
    'src/renderer/features/finance/BudgetTab.tsx',
    'src/renderer/features/studio/ModulesEditor.tsx',
    'src/renderer/features/projects/fields-help.tsx',
    'src/core/portfolio/indicators.ts',
    'src/renderer/features/portfolio/IndicatorsPanel.tsx',
    'src/core/documents/portfolio-print.ts',
    'src/core/reports/report-values.ts',
    'src/renderer/features/projects/BaselinesTab.tsx',
    'src/core/providers/data-classes.ts',
    'src/core/procurement/budget-feed.ts',
    'src/core/procurement/recommended.ts',
  ];
  const isComment = (l: string) => /^\s*(\*|\/\/|\/\*|\{\s*\/\*)/.test(l);

  it('aucun mot ancien hors des exceptions', () => {
    const found: string[] = [];
    for (const f of FILES) {
      readFileSync(f, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (isComment(line)) return;
          const code = line.replace(/\s\/\/ .*$/, '');
          const w = offending(code);
          if (w) found.push(`${f}:${i + 1} « ${w} »`);
        });
    }
    expect(found).toEqual([]);
  });

  it('guides : phrases du budget aux mots nouveaux', () => {
    const g = (p: string) => readFileSync(p, 'utf8');
    expect(g('docs/guide/06-risques-budget.md')).toContain('le prévu, le commandé et le payé');
    expect(g('docs/guide/15-communications.md')).toContain('totaux prévu, commandé et payé du budget');
    expect(g('docs/guide/12-connecteurs-assistants.md')).toContain('Les montants prévu, commandé et payé des lignes budgétaires');
    expect(g('docs/guide/12-connecteurs-assistants.md')).toContain('le reste à commander : prévu moins commandé');
    expect(g('docs/guide/04-projets-vues.md')).toContain('prévu, commandé, payé');
  });
});
