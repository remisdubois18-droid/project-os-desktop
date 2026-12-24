/**
 * T12a — l'écran « Règles des cartes sans statut », vérifié sur les sources (les essais du projet web n'ont pas les types de Node ; aucun .tsx importé) : l'entrée du menu
 * n'ouvre jamais la clôture (la clé `rules` a sa branche avant `closure.start`), le libellé « (en pause) » est calculé, aucun bouton n'est ajouté au tableau, l'état
 * « À corriger » est relié à la règle (`aria-describedby`), aucun stockage navigateur ni minuterie.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = (f: string): string => readFileSync(`src/renderer/features/projects/views/${f}`, 'utf8');

describe('T12a : écran « Règles des cartes sans statut » (sources)', () => {
  it('le libellé « (en pause) » est calculé dans le menu', () => {
    expect(src('KanbanBoardMenu.tsx')).toContain("k === 'rules' && rulesPaused === true ? RULES_ENTRY_PAUSED");
  });
  it('choisir l’entrée n’ouvre jamais la clôture : la clé `rules` a sa branche avant la clôture dans `onBoardEntry`', () => {
    const view = src('KanbanView.tsx');
    const onEntry = view.slice(view.indexOf('const onBoardEntry'));
    const rules = onEntry.indexOf("key === 'rules'");
    const closure = onEntry.indexOf('closure.start(key)');
    expect(rules).toBeGreaterThan(0);
    expect(rules).toBeLessThan(closure);
    expect(onEntry.slice(rules, rules + 60)).toContain('show({ rules: true })');
  });
  it('aucun bouton ajouté au tableau : la fenêtre n’est montée que par l’entrée du menu', () => {
    expect(src('KanbanBoardDialogs.tsx').match(/<KanbanRulesDialog/g)!.length).toBe(1);
    expect(src('KanbanView.tsx').match(/show\(\{ rules: true \}\)/g)!.length).toBe(1);
  });
  it('l’état « À corriger » est relié à la règle par `aria-describedby` (leçon 5)', () => {
    const dialog = src('KanbanRulesDialog.tsx');
    expect(dialog).toContain("aria-describedby={st === 'fix' ? `rule-fix-${rule.id}` : undefined}");
    expect(dialog).toContain('id={`rule-fix-${rule.id}`}');
  });
  const FILES = ['KanbanRulesDialog.tsx', 'KanbanRuleEditor.tsx', 'use-rules-state.ts', 'use-rules-engine.ts', 'rules-run.ts', 'rules-events.ts', 'rules-draft.ts', 'kanban-rules-messages.ts'];
  it.each(FILES)('%s : aucun stockage navigateur, aucune minuterie', (f) => {
    const code = src(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
    expect(code).not.toMatch(/localStorage|sessionStorage|indexedDB/);
    expect(code).not.toMatch(/\bsetInterval\b|\bsetTimeout\b/);
  });
});

describe('T12b : plafond (sources de l’écran)', () => {
  const dialog = src('KanbanRulesDialog.tsx');
  it('le champ du plafond a ses bornes, son aide et son erreur reliées (aria-describedby), et sa valeur est relue à chaque changement du plafond', () => {
    expect(dialog).toContain('min={10} max={500}');
    expect(dialog).toContain('aria-describedby={`${id}-h ${id}-e`}');
    expect(dialog).toContain('<CapBlock key={state.capPerHour}');
  });
  it('le champ n’est offert que sur un projet qui se modifie (aucun bouton qui échoue) ; les nombres de l’heure sont un texte d’information', () => {
    expect(dialog).toContain('{ui.writable && (');
    expect(dialog).toContain('data-testid="rules-used"');
  });
  it('les règles sautées sont listées avec leur raison de la liste fermée, jamais de titre', () => {
    expect(dialog).toContain("state.runs.filter((r) => r.status === 'skipped')");
  });
});
