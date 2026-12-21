/**
 * STU-07 (audit du 21/12/2026) — deux étapes de même nom sont signalées : `duplicateStepLabels` et `duplicateStepLabelMessage`
 * (`studio/editing.ts`, sous le champ « Nom de l'étape ») et l'alerte « à vérifier » de la simulation (règle `method_check`), reprise
 * telle quelle par la liste « Problèmes de la méthode ». Aucune méthode fournie ni prête à l'emploi n'a deux étapes de même nom.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { duplicateStepLabelMessage, duplicateStepLabels, renameStep } from '../../src/core/studio/editing';
import { problemsFromReports } from '../../src/core/studio/issue-text';
import { simulateMethod } from '../../src/core/studio/simulation';
import { asMethod, base } from '../helpers/sm24-methodes';

type Souple = any;

/** Méthode fictive à trois étapes : « Cadrage », « Réalisation », « Bilan ». */
function trois(): MethodDefinition {
  const d: Souple = base();
  d.phases = [
    { key: 'cadrage', label: 'Cadrage' },
    { key: 'realisation', label: 'Réalisation' },
    { key: 'bilan', label: 'Bilan' },
  ];
  d.expectedMeetings = [];
  d.deliverables = [];
  return asMethod(d);
}
const doublons = (def: MethodDefinition) => simulateMethod(def).findings.filter((f) => /^phases\[\d+\]\.label$/.test(f.path));

describe('STU-07 — duplicateStepLabels', () => {
  it('aucun doublon : carte vide', () => {
    expect(duplicateStepLabels(trois()).size).toBe(0);
  });
  it('même nom, sans tenir compte de la casse ni des espaces autour : rangs des étapes concernées', () => {
    const d = renameStep(trois(), 'realisation', '  cadrage ');
    expect([...duplicateStepLabels(d)]).toEqual([['cadrage', [0, 1]]]);
    const t = renameStep(renameStep(trois(), 'realisation', 'CADRAGE'), 'bilan', 'Cadrage');
    expect([...duplicateStepLabels(t)]).toEqual([['cadrage', [0, 1, 2]]]);
  });
  it('un nom vide n’est jamais un doublon (il est bloqué ailleurs)', () => {
    const d = renameStep(renameStep(trois(), 'realisation', ''), 'bilan', '   ');
    expect(duplicateStepLabels(d).size).toBe(0);
  });
  it('n’altère pas la méthode', () => {
    const d = renameStep(trois(), 'realisation', 'Cadrage');
    const avant = structuredClone(d);
    duplicateStepLabels(d);
    expect(d).toEqual(avant);
  });
});

describe('STU-07 — duplicateStepLabelMessage', () => {
  it('phrase en français simple, apostrophes typographiques, nom sans espaces autour', () => {
    expect(duplicateStepLabelMessage(' Cadrage ')).toBe('Une autre étape s’appelle déjà « Cadrage » : donnez-lui un nom différent pour les distinguer.');
    expect(duplicateStepLabelMessage('Cadrage')).not.toContain("'");
  });
});

describe('STU-07 — alerte de simulation « à vérifier »', () => {
  it('l’étape 2 renommée « Cadrage », déjà pris par l’étape 1 : une alerte sur l’étape 2, non bloquante', () => {
    const d = renameStep(trois(), 'realisation', 'cadrage');
    const f = doublons(d);
    expect(f).toEqual([
      { rule: 'method_check', severity: 'warning', path: 'phases[1].label', message: 'L’étape 2 s’appelle « cadrage », comme l’étape 1 : donnez-lui un nom différent pour les distinguer.' },
    ]);
    const problems = problemsFromReports([], simulateMethod(d).findings, d).filter((p) => p.path === 'phases[1].label');
    expect(problems).toEqual([{ severity: 'check', message: f[0]!.message, path: 'phases[1].label', target: 'step' }]);
  });
  it('trois étapes de même nom : une alerte sur la deuxième et une sur la troisième, qui renvoient à la première', () => {
    const d = renameStep(renameStep(trois(), 'realisation', 'Cadrage'), 'bilan', 'Cadrage');
    expect(doublons(d).map((f) => [f.path, f.message])).toEqual([
      ['phases[1].label', 'L’étape 2 s’appelle « Cadrage », comme l’étape 1 : donnez-lui un nom différent pour les distinguer.'],
      ['phases[2].label', 'L’étape 3 s’appelle « Cadrage », comme l’étape 1 : donnez-lui un nom différent pour les distinguer.'],
    ]);
  });
  it('noms différents, ou noms vides : aucune alerte', () => {
    expect(doublons(trois())).toEqual([]);
    expect(doublons(renameStep(renameStep(trois(), 'realisation', ''), 'bilan', ''))).toEqual([]);
  });
});

describe('STU-07 — méthodes fournies et prêtes à l’emploi', () => {
  it('aucune n’a deux étapes de même nom, donc aucune alerte nouvelle', () => {
    const toutes = [...BUILTIN_METHODS, ...METHOD_LIBRARY.map((e) => e.definition)];
    expect(toutes.length).toBeGreaterThan(20);
    for (const m of toutes) {
      expect([...duplicateStepLabels(m)], `${m.key}@${m.version}`).toEqual([]);
      expect(doublons(m), `${m.key}@${m.version}`).toEqual([]);
    }
  });
});
