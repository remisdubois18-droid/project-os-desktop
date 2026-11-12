/**
 * E1-METHODE-GUIDEE, étape 4 — le tableau libre dans l'éditeur (D1B, « Demandes » 5) : la règle d'information `free_board` de la
 * simulation, son texte unique `FREE_BOARD_MESSAGE`, et sa remarque dans l'onglet des vues. Preuve : unitaire (fonctions pures et
 * rendu statique). Ce test vit ici, jamais dans les essais de simulation d'un autre responsable.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { buildGuidedDraft, emptyAnswers } from '../../src/core/studio/guided';
import { FREE_BOARD_MESSAGE, SIMULATION_RULES, simulateMethod } from '../../src/core/studio/simulation';

const free = (): MethodDefinition => buildGuidedDraft({ ...emptyAnswers(), name: 'Libre', genres: ['action'], views: ['kanban'], kinds: { action: { stages: { kind: 'free' } } } });
const fixed = (): MethodDefinition => buildGuidedDraft({ ...emptyAnswers(), name: 'Fixe', genres: ['action'], views: ['kanban'] });
const onlyFree = (def: MethodDefinition) => simulateMethod(def).findings.filter((f) => f.rule === 'free_board');

describe('règle d’information free_board', () => {
  it('le texte unique, exporté', () => {
    expect(FREE_BOARD_MESSAGE).toBe('Tableau libre : les colonnes ne sont pas fixées par la méthode, chaque projet crée les siennes ; déplacer une carte ne la termine pas.');
    expect(SIMULATION_RULES).toContain('free_board');
  });
  it('une vue Kanban dont aucun type n’a de flux : une constatation d’information, jamais une alerte', () => {
    const report = simulateMethod(free());
    expect(onlyFree(free())).toEqual([{ rule: 'free_board', severity: 'info', path: 'views[0]', message: FREE_BOARD_MESSAGE }]);
    expect(report.warnings).toBe(0);
  });
  it('aucune constatation pour un tableau à étapes', () => {
    expect(onlyFree(fixed())).toEqual([]);
  });
  it('une vue liste sur un type sans étapes n’en est pas un : seule la vue Kanban compte', () => {
    const def = free();
    def.views = def.views.filter((v) => v.kind === 'list');
    expect(onlyFree(def)).toEqual([]);
  });
  it('une constatation par vue Kanban libre', () => {
    const def = free();
    def.views.push({ key: 'kanban_2', label: 'Second tableau', kind: 'kanban', typeKeys: [def.objectTypes[0]!.key] });
    expect(onlyFree(def).map((f) => f.path)).toEqual(['views[0]', 'views[1]']);
  });
  it('un tableau mélangé (types avec et sans statuts) n’a pas de constatation : la validation le refuse', () => {
    const def = buildGuidedDraft({ ...emptyAnswers(), name: 'Mixte', genres: ['action', 'decision'], views: ['kanban'], kinds: { action: { stages: { kind: 'free' } } } });
    def.views.push({ key: 'melange', label: 'Mélange', kind: 'kanban', typeKeys: def.objectTypes.map((t) => t.key) });
    expect(onlyFree(def).map((f) => f.path)).toEqual(['views[0]']);
  });
  it('le texte n’affirme rien du tableau de bord ni des rappels', () => {
    expect(FREE_BOARD_MESSAGE).not.toMatch(/tableau de bord|rappel|retard/i);
  });
  it('les méthodes fournies et prêtes à l’emploi, toutes versions, gardent zéro alerte ; seul le tableau libre fourni reçoit l’information', () => {
    const all = [...BUILTIN_METHODS, ...METHOD_LIBRARY.map((m) => m.definition)];
    expect(all.length).toBeGreaterThan(10);
    for (const def of all) {
      expect(simulateMethod(def).warnings, `${def.key}@${def.version}`).toBe(0);
      const infos = onlyFree(def);
      expect(infos.length > 0, `${def.key}@${def.version}`).toBe(def.key === 'builtin.board');
    }
  });
});
