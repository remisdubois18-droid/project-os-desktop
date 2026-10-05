/**
 * U-6 (LIV-20261005-1430-R) : règles du portefeuille courtes, sans identifiant technique, et projets exclus d'une
 * synthèse dans un champ séparé (`exclusion`), par l'API réelle (`portfolio.overview`).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { buildPortfolioBench, BENCH_TODAY } from '../../scripts/bench/portfolio-data';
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
    // Exception connue : raison gardée tant qu'un test de la coordination la vérifie mot pour mot (demande R-12).
    const KEPT = ['La méthode du projet ne configure pas le module Risques.'];
    for (const text of texts.filter((t) => !KEPT.includes(t))) for (const re of TECHNICAL) expect(text, text).not.toMatch(re);

    const get = (k: string) => o.totals.find((t) => t.key === k)!;
    // La méthode vierge n'a ni décisions ni risques : un projet exclu de ces synthèses, dit à part.
    expect(get('pendingDecisions').exclusion).toBe('1 projet est exclu (indicateur non applicable à sa méthode).');
    expect(get('risks').exclusion).toBe('1 projet est exclu (indicateur non applicable à sa méthode).');
    // Sans exclusion, pas de champ.
    expect(get('projects')).not.toHaveProperty('exclusion');
    expect(get('dependencyConflicts')).not.toHaveProperty('exclusion');
    expect(get('progress').rule).toMatch(/^Éléments terminés sur éléments non annulés, tous projets \(\d+ sur \d+, hors risques et lignes budgétaires\) ; même règle que le tableau de bord de chaque projet\./);
    // Raison d'un indicateur sans objet : courte, commence par « Sans objet ».
    const blank = o.rows.find((r) => !r.pendingDecisions.applicable)!;
    expect(blank.pendingDecisions).toEqual({ applicable: false, reason: 'Sans objet : la méthode n’a pas de type de décision.' });
  }, 120_000);
});
