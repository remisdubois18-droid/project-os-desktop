/**
 * BAO-11, étape 1 — bloc `modules.raid` validé par le module `raid` : type inconnu, type de problème qui porte déjà le
 * trait `risk` ou `decision`, type en double, champ inconnu ou de mauvais genre → problème écrit avec son chemin.
 */
import { describe, expect, it } from 'vitest';
import { raidModule } from '../../src/backend/modules/raid';
import { resolveRaidConfig, validateRaidBlock, validateRaidConfig } from '../../src/core/raid/config';
import { raidMethod } from '../fixtures/raid/projet';

const def = raidMethod(false);
const issuesOf = (block: unknown) => validateRaidConfig(block, def).issues;

describe('validation du bloc modules.raid', () => {
  it('bloc valide : aucun problème, configuration rendue', () => {
    const block = { problems: [{ typeKey: 'probleme' }], riskReviews: [{ typeKey: 'risque', nextReviewField: 'prochaine_revue', lastReviewField: 'derniere_revue' }], decisions: [{ typeKey: 'decision', reasonField: 'pourquoi' }] };
    expect(validateRaidConfig(block, def)).toEqual({ config: block, issues: [] });
    expect(raidModule.validateMethodBlock!(block, def)).toEqual([]);
  });

  it('type inconnu', () => {
    expect(issuesOf({ problems: [{ typeKey: 'inconnu' }] })).toEqual([{ path: 'modules.raid.problems.0.typeKey', message: 'Type d’élément inconnu : inconnu.' }]);
    expect(issuesOf({ decisions: [{ typeKey: 'inconnu', reasonField: 'x' }] })).toEqual([{ path: 'modules.raid.decisions.0.typeKey', message: 'Type d’élément inconnu : inconnu.' }]);
  });

  it('type de problème qui porte déjà le trait risk ou decision', () => {
    expect(issuesOf({ problems: [{ typeKey: 'risque' }, { typeKey: 'decision' }] })).toEqual([
      { path: 'modules.raid.problems.0.typeKey', message: 'Le type « Risque » porte déjà l’usage « Risque (module Risques : matrice et registre) » : il ne peut pas être aussi un type de problème.' },
      { path: 'modules.raid.problems.1.typeKey', message: 'Le type « Décision » porte déjà l’usage « Décision » : il ne peut pas être aussi un type de problème.' },
    ]);
  });

  it('type en double', () => {
    expect(issuesOf({ problems: [{ typeKey: 'probleme' }, { typeKey: 'probleme' }] })).toEqual([{ path: 'modules.raid.problems.1.typeKey', message: 'Type de problème configuré deux fois : probleme.' }]);
  });

  it('champ inconnu ou de mauvais genre', () => {
    expect(issuesOf({ riskReviews: [{ typeKey: 'risque', nextReviewField: 'nexiste_pas', lastReviewField: 'description' }] })).toEqual([
      { path: 'modules.raid.riskReviews.0.nextReviewField', message: 'Prochaine revue : champ « nexiste_pas » inconnu dans le type « Risque ».' },
      { path: 'modules.raid.riskReviews.0.lastReviewField', message: 'Dernière revue : le champ « Description » doit être de genre date (actuellement longtext).' },
    ]);
    expect(issuesOf({ decisions: [{ typeKey: 'decision', reasonField: 'date_decision' }] })).toEqual([
      { path: 'modules.raid.decisions.0.reasonField', message: 'Pourquoi : le champ « Date de décision » doit être de genre text ou longtext (actuellement date).' },
    ]);
  });

  it('revue d’un type absent de modules.risks ; décision d’un type sans trait decision', () => {
    expect(issuesOf({ riskReviews: [{ typeKey: 'action', nextReviewField: 'echeance' }], decisions: [{ typeKey: 'action', reasonField: 'description' }] })).toEqual([
      { path: 'modules.raid.riskReviews.0.typeKey', message: 'Le type « Action » n’est pas configuré dans le module Risques (bloc « modules.risks » valide) : sa revue ne peut pas être réglée.' },
      { path: 'modules.raid.decisions.0.typeKey', message: 'Le type « Action » doit porter l’usage « Décision ».' },
    ]);
  });

  it('structure : liste attendue, propriété inconnue refusée (chemin écrit)', () => {
    expect(issuesOf({ problems: 'probleme' }).map((i) => i.path)).toEqual(['modules.raid.problems']);
    expect(issuesOf({ problemes: [] }).map((i) => i.path)).toEqual(['modules.raid']);
    expect(issuesOf({ problems: [{ typeKey: 'Probleme' }] }).map((i) => i.path)).toEqual(['modules.raid.problems.0.typeKey']);
  });

  it('définition fournie invalide', () => {
    expect(validateRaidBlock({}, { nimporte: 'quoi' })).toEqual([{ path: 'definition', message: 'La définition de méthode fournie est invalide.' }]);
  });
});

describe('configuration effective', () => {
  it('bloc absent : non configuré, sans problème ; bloc invalide : problèmes rendus', () => {
    expect(resolveRaidConfig(def)).toEqual({ config: null, source: 'none', issues: [] });
    const bad = resolveRaidConfig(raidMethod({ problems: [{ typeKey: 'risque' }] }));
    expect(bad.config).toBeNull();
    expect(bad.source).toBe('method');
    expect(bad.issues).toHaveLength(1);
    expect(resolveRaidConfig(raidMethod(true)).config).toEqual({ problems: [{ typeKey: 'probleme' }] });
  });

  it('champ date calculé (formule) refusé comme prochaine ou dernière revue : la revue l’écraserait', () => {
    const calc = structuredClone(def);
    calc.objectTypes.find((t) => t.key === 'risque')!.fields.push({ key: 'revue_calculee', label: 'Revue calculée', type: 'date', formula: { op: 'add_days', date: { field: 'derniere_revue' }, days: { value: 30 } } });
    const next = validateRaidConfig({ riskReviews: [{ typeKey: 'risque', nextReviewField: 'revue_calculee' }] }, calc).issues;
    expect(next).toEqual([{ path: 'modules.raid.riskReviews.0.nextReviewField', message: 'Prochaine revue : le champ « Revue calculée » est calculé par une formule : choisissez un champ saisi.' }]);
    const last = validateRaidConfig({ riskReviews: [{ typeKey: 'risque', nextReviewField: 'prochaine_revue', lastReviewField: 'revue_calculee' }] }, calc).issues;
    expect(last).toEqual([{ path: 'modules.raid.riskReviews.0.lastReviewField', message: 'Dernière revue : le champ « Revue calculée » est calculé par une formule : choisissez un champ saisi.' }]);
    expect(validateRaidConfig({ riskReviews: [{ typeKey: 'risque', nextReviewField: 'prochaine_revue', lastReviewField: 'derniere_revue' }] }, calc).issues).toEqual([]);
  });
});
