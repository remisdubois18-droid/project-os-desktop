/**
 * SM-24, critère (6) — la situation d'E09 sur les FONCTIONS RÉELLES du produit (validation + simulation + liste des problèmes de
 * SM-10) : l'Atelier 1.0.0 de STUDIO_PARCOURS §2 avec son erreur donne « 6 problèmes détectés : 1 bloquant, 5 à vérifier » ;
 * corrigé : « 5 problèmes détectés : 0 bloquant, 5 à vérifier » ; le Test A donne 4 à vérifier. Aucun jeu injecté, aucun écran.
 * Textes : mots de PARCOURS E09, phrase à majuscule initiale (P0 de la fiche).
 */
import { describe, expect, it } from 'vitest';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { countProblems, problemsFromReports, problemsSentence, publishButtonLabel, reviewButtonLabel } from '../../src/core/studio/issue-text';
import { simulateMethod } from '../../src/core/studio/simulation';
import { atelierE09, testA, type Souple } from '../helpers/sm24-methodes';

function problemes(d: Souple) {
  const v = validateMethodDefinition(d);
  expect(v.definition, 'la structure est admise').not.toBeNull();
  return problemsFromReports(v.issues, simulateMethod(v.definition!).findings, v.definition!);
}
const messages = (d: Souple, severity: 'blocking' | 'check') =>
  problemes(d)
    .filter((p) => p.severity === severity)
    .map((p) => p.message);

describe('SM-24 (6) — situation d’E09', () => {
  it('Atelier 1.0.0 avec son erreur : 6 problèmes, 1 bloquant, 5 à vérifier', () => {
    const p = problemes(atelierE09());
    expect(problemsSentence(p)).toBe('6 problèmes détectés : 1 bloquant, 5 à vérifier');
    expect(messages(atelierE09(), 'blocking')).toEqual(['Le document « Procès-verbal de recette » est demandé par un point de validation absent de la méthode.']);
    expect(messages(atelierE09(), 'check').sort()).toEqual(
      [
        'L’étape « Demande » n’a aucun point de validation.',
        'L’étape « Bilan » n’a aucun point de validation.',
        'Le document obligatoire « Fiche de demande » est dans une étape sans point de validation.',
        'Le document obligatoire « Bilan du projet » est dans une étape sans point de validation.',
        'Le document « Planning » n’est demandé par aucun point ni aucune règle de la méthode.',
      ].sort(),
    );
    expect(reviewButtonLabel(p)).toBe('Vérifier la méthode (6 problèmes)');
  });

  it('corrigé (le document cite « Recette prononcée ») : 5 problèmes, 0 bloquant ; bouton « malgré 5 points à vérifier »', () => {
    const p = problemes(atelierE09(true));
    expect(problemsSentence(p)).toBe('5 problèmes détectés : 0 bloquant, 5 à vérifier');
    expect(countProblems(p)).toEqual({ total: 5, blocking: 0, check: 5 });
    expect(publishButtonLabel('1.0.0', countProblems(p).check)).toBe('Publier définitivement la version 1.0.0 malgré 5 points à vérifier');
  });

  it('chaque problème porte un chemin : l’étape ou la règle qu’il faut ouvrir', () => {
    for (const pr of problemes(atelierE09())) expect(pr.path, pr.message).toMatch(/^(phases\[\d+\]|deliverables\[\d+\]\.point)$/);
  });

  it('Test A : 5 étapes, 2 validations, 3 documents : 4 à vérifier (2 étapes vides + 1 étape sans point + 1 document obligatoire dans une étape sans point)', () => {
    const p = problemes(testA());
    expect(countProblems(p)).toEqual({ total: 4, blocking: 0, check: 4 });
    expect(p.map((x) => x.message).sort()).toEqual(
      [
        'L’étape « Idée » est vide : elle n’a ni document, ni réunion, ni point de validation.',
        'L’étape « Cadrage » est vide : elle n’a ni document, ni réunion, ni point de validation.',
        'L’étape « Rédaction » n’a aucun point de validation.',
        'Le document obligatoire « Texte » est dans une étape sans point de validation.',
      ].sort(),
    );
    expect(publishButtonLabel('1.0.0', 4)).toBe('Publier définitivement la version 1.0.0 malgré 4 points à vérifier');
  });
});
