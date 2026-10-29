/**
 * U-6 (LIV-20261005-1430-R) : règles du portefeuille courtes, sans identifiant technique, et projets exclus d'une
 * synthèse dans un champ séparé (`exclusion`), par l'API réelle (`portfolio.overview`).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { buildPortfolioBench, BENCH_TODAY } from '../../scripts/bench/portfolio-data';
import { computeProjectRow } from '../../src/core/portfolio';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Règles' });
});
afterEach(() => env.cleanup());

// Identifiants techniques et formes écartés des textes affichés (U-6, U-8).
const TECHNICAL = [/trait «/, /rôle «/, /module (Finance|Risques)/, /\(s\)/, /workflow/];

describe('règles du portefeuille (U-6)', () => {
  it('textes sans identifiant technique ; exclusions dans un champ séparé, absent sans exclusion', async () => {
    // Trois projets : méthodes d'exemple simple et par phases (riches), et méthode vierge (sans décisions, risques, budget).
    await buildPortfolioBench(app, 3, 20);
    const o = await app.call('portfolio.overview', { today: BENCH_TODAY });
    const texts = [...o.totals.map((t) => t.rule), ...o.rules, ...o.totals.flatMap((t) => (t.exclusion ? [t.exclusion] : []))];
    for (const row of o.rows) {
      for (const k of ['phase', 'nextMilestone', 'progress', 'overdue', 'blocked', 'pendingDecisions', 'risks', 'budget'] as const) {
        const ind = row[k];
        if (!ind.applicable) texts.push(ind.reason);
      }
    }
    for (const text of texts) for (const re of TECHNICAL) expect(text, text).not.toMatch(re);

    const get = (k: string) => o.totals.find((t) => t.key === k)!;
    // La méthode vierge n'a ni décisions ni risques : un projet exclu de ces synthèses, dit à part.
    expect(get('pendingDecisions').exclusion).toBe('1 projet est exclu (indicateur non applicable à sa méthode).');
    expect(get('risks').exclusion).toBe('1 projet est exclu (indicateur non applicable à sa méthode).');
    // Budget : une synthèse par devise, chacune avec l'exclusion (MC72-R-7).
    const budgets = o.totals.filter((t) => t.key.startsWith('budget:'));
    expect(budgets.length).toBeGreaterThan(0);
    for (const b of budgets) expect(b.exclusion).toBe('1 projet est exclu (indicateur non applicable à sa méthode).');
    // La phrase d'exclusion n'est plus dans les règles (R-12) : elle n'est dite qu'une fois.
    for (const t of o.totals) expect(t.rule, t.key).not.toContain('exclu (indicateur');
    // Sans exclusion, pas de champ.
    expect(get('projects')).not.toHaveProperty('exclusion');
    expect(get('dependencyConflicts')).not.toHaveProperty('exclusion');
    expect(get('progress').rule).toMatch(/^Éléments terminés sur éléments non annulés, tous projets \(\d+ sur \d+, hors risques et lignes budgétaires\) ; même règle que le tableau de bord de chaque projet\./);
    // Raison d'un indicateur sans objet : courte, commence par « Sans objet ».
    const blank = o.rows.find((r) => !r.pendingDecisions.applicable)!;
    expect(blank.pendingDecisions).toEqual({ applicable: false, reason: 'Sans objet : la méthode n’a pas de type de décision.' });
    expect(blank.risks).toEqual({ applicable: false, reason: 'Sans objet : la méthode n’a pas de registre des risques.' });
  }, 120_000);

  it('MC73-R-1 : exclusion au pluriel accordée (« à leur méthode »)', async () => {
    // Six projets, méthodes en alternance : deux en méthode vierge (sans décisions ni risques).
    await buildPortfolioBench(app, 6, 3);
    const o = await app.call('portfolio.overview', { today: BENCH_TODAY });
    expect(o.totals.find((t) => t.key === 'risks')!.exclusion).toBe('2 projets sont exclus (indicateur non applicable à leur méthode).');
  }, 120_000);

  it('raisons « avancement » et « retards » sans objet : méthode sans éléments suivis (MC72-R-7)', async () => {
    const data = await buildPortfolioBench(app, 3, 5);
    const s = app.requireSession();
    const project = s.projects.list().find((p) => p.id === data.ids[0])!;
    const def = s.projects.methodOf(project);
    // Méthode dérivée, sans workflow sur aucun type, et dont aucun type ne porte la case « Terminé » (D3 : un type sans
    // étapes en reçoit une, sauf s'il relève d'un module) : ni avancement ni échéance suivie.
    const bare = { ...def, objectTypes: def.objectTypes.map((t) => ({ ...t, workflow: undefined, traits: [...t.traits, 'document' as const] })) } as typeof def;
    const row = computeProjectRow({ project, methodName: project.methodName, def: bare, items: [], phases: null, lastEvent: null, dependencyConflicts: 0 }, BENCH_TODAY);
    expect(row.progress).toEqual({ applicable: false, reason: 'Sans objet : la méthode n’a pas d’éléments à suivre (hors risques et lignes budgétaires).' });
    expect(row.overdue).toEqual({ applicable: false, reason: 'Sans objet : la méthode ne donne pas d’échéance à ses éléments.' });
    for (const k of ['progress', 'overdue'] as const) {
      const ind = row[k];
      if (!ind.applicable) for (const re of TECHNICAL) expect(ind.reason).not.toMatch(re);
    }
  });
});
