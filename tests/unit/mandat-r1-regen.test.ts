/**
 * Mandat D-288, tranche r1-regen (RD-3g, UC-32) : fusion de **régénération** du brouillon du compte rendu.
 * Base = texte de la dernière génération (gardé en base), « mien » = brouillon courant (corrections enregistrées),
 * « leur » = nouvelle génération. Chaque cas de la consigne § 4.3, un par un ; ordre des sections ; plusieurs
 * conflits rendus ensemble ; section `_sondages` hors fusion. `mergeMinutesSections` (MA48-9) reste inchangée.
 */
import { describe, expect, it } from 'vitest';
import { mergeMinutesSections, mergeRegeneratedSections } from '../../src/core/meetings/merge';

interface S {
  key: string;
  title: string;
  body: string;
}
const s = (key: string, body: string, title = key.toUpperCase()): S => ({ key, title, body });

describe('fusion de régénération : chaque cas, un par un', () => {
  it('mien = base → leur (section reprise de la réunion)', () => {
    const r = mergeRegeneratedSections([s('a', 'x')], [s('a', 'x')], [s('a', 'y')]);
    expect(r.conflicts).toEqual([]);
    expect(r.sections).toEqual([s('a', 'y')]);
  });

  it('leur = base → mien (correction gardée)', () => {
    const r = mergeRegeneratedSections([s('a', 'x')], [s('a', 'corrigé')], [s('a', 'x')]);
    expect(r.conflicts).toEqual([]);
    expect(r.sections).toEqual([s('a', 'corrigé')]);
  });

  it('mien = leur → ce texte', () => {
    const r = mergeRegeneratedSections([s('a', 'x')], [s('a', 'pareil')], [s('a', 'pareil')]);
    expect(r.conflicts).toEqual([]);
    expect(r.sections).toEqual([s('a', 'pareil')]);
  });

  it('les deux ont changé sans se recouvrir → fusion ligne à ligne', () => {
    const base = '2. Recette métier\n  Déploiement lundi\n  Recette par Marie';
    const mine = '2. Recette métier\n  Déploiement jeudi\n  Recette par Marie';
    const theirs = '1. Planning\n  Jalon reporté\n\n2. Recette métier\n  Déploiement lundi\n  Recette par Marie';
    const r = mergeRegeneratedSections([s('faits', base)], [s('faits', mine)], [s('faits', theirs)]);
    expect(r.conflicts).toEqual([]);
    expect(r.sections[0]!.body).toBe('1. Planning\n  Jalon reporté\n\n2. Recette métier\n  Déploiement jeudi\n  Recette par Marie');
  });

  it('recouvrement → conflit, avec les trois textes', () => {
    const r = mergeRegeneratedSections([s('a', 'Déploiement lundi')], [s('a', 'Déploiement jeudi')], [s('a', 'Déploiement mardi')]);
    expect(r.conflicts).toEqual([{ key: 'a', mine: 'Déploiement jeudi', theirs: 'Déploiement mardi', base: 'Déploiement lundi' }]);
  });

  it('section nouvelle dans leur → ajoutée', () => {
    const r = mergeRegeneratedSections([s('a', 'x')], [s('a', 'x')], [s('a', 'x'), s('b', 'nouvelle')]);
    expect(r.conflicts).toEqual([]);
    expect(r.sections).toEqual([s('a', 'x'), s('b', 'nouvelle')]);
  });

  it('section absente de leur, non corrigée (mien = base) → retirée', () => {
    const r = mergeRegeneratedSections([s('a', 'x'), s('b', 'y')], [s('a', 'x'), s('b', 'y')], [s('a', 'x')]);
    expect(r.conflicts).toEqual([]);
    expect(r.sections).toEqual([s('a', 'x')]);
  });

  it('section absente de leur, corrigée → conflit « Garder / Retirer » (leur : null)', () => {
    const r = mergeRegeneratedSections([s('a', 'x'), s('b', 'y')], [s('a', 'x'), s('b', 'y corrigé')], [s('a', 'x')]);
    expect(r.conflicts).toEqual([{ key: 'b', mine: 'y corrigé', theirs: null, base: 'y' }]);
  });
});

describe('ordre, titres, conflits multiples, sondages', () => {
  it('ordre et titres de « leur », puis les sections gardées (ordre de « mien »)', () => {
    const base = [s('a', '1'), s('k1', 'k'), s('b', '2'), s('k2', 'k')];
    const mine = [s('a', '1', 'Ancien A'), s('k1', 'k'), s('b', '2'), s('k2', 'k')];
    const theirs = [s('c', '3', 'Nouveau C'), s('b', '2', 'Nouveau B'), s('a', '1', 'Nouveau A')];
    const r = mergeRegeneratedSections(base, mine, theirs);
    // k1, k2 non corrigées : retirées.
    expect(r.sections.map((x) => [x.key, x.title])).toEqual([
      ['c', 'Nouveau C'],
      ['b', 'Nouveau B'],
      ['a', 'Nouveau A'],
    ]);
    // Gardées : k2 puis k1 corrigées et absentes de leur → après les sections de leur, dans l'ordre de « mien ».
    const kept = mergeRegeneratedSections(base, [s('k2', 'k!'), s('a', '1'), s('k1', 'k?')], theirs);
    expect(kept.conflicts.map((c) => c.key)).toEqual(['k2', 'k1']);
    expect(kept.sections.map((x) => x.key)).toEqual(['c', 'b', 'a', 'k2', 'k1']);
  });

  it('rend toutes les sections et tous les conflits ensemble (jamais le premier seul)', () => {
    const base = [s('a', 'a0'), s('b', 'b0'), s('c', 'c0'), s('d', 'd0')];
    const mine = [s('a', 'a1'), s('b', 'b1'), s('c', 'c0'), s('d', 'd1')];
    const theirs = [s('a', 'a2'), s('b', 'b2'), s('c', 'c2')];
    const r = mergeRegeneratedSections(base, mine, theirs);
    expect(r.conflicts.map((c) => c.key)).toEqual(['a', 'b', 'd']);
    expect(r.sections.map((x) => x.key)).toEqual(['a', 'b', 'c', 'd']);
    expect(r.sections.find((x) => x.key === 'c')!.body).toBe('c2');
  });

  it('`_sondages` n’entre pas dans la fusion (ni rendue, ni en conflit)', () => {
    const r = mergeRegeneratedSections(
      [s('a', 'x')],
      [s('a', 'x'), s('_sondages', 'Résultats du sondage')],
      [s('a', 'y'), s('_sondages', 'autre')],
    );
    expect(r.conflicts).toEqual([]);
    expect(r.sections).toEqual([s('a', 'y')]);
  });

  it('clé corrigée sans base (absente de la génération d’alors) : mien = leur → ce texte ; sinon conflit', () => {
    expect(mergeRegeneratedSections([], [s('a', 'z')], [s('a', 'z')]).sections).toEqual([s('a', 'z')]);
    expect(mergeRegeneratedSections([], [s('a', 'z')], [s('a', 'w')]).conflicts).toEqual([{ key: 'a', mine: 'z', theirs: 'w', base: '' }]);
  });

  it('fonction pure : aucune liste d’entrée modifiée ; MA48-9 inchangée (premier conflit seul)', () => {
    const base = [s('a', 'x')];
    const mine = [s('a', 'm')];
    const theirs = [s('a', 't')];
    const snapshot = JSON.stringify([base, mine, theirs]);
    mergeRegeneratedSections(base, mine, theirs);
    expect(JSON.stringify([base, mine, theirs])).toBe(snapshot);
    expect(mergeMinutesSections([s('a', 'x'), s('b', 'x')], [s('a', 'm'), s('b', 'm')], [s('a', 't'), s('b', 't')])).toEqual({ conflict: { section: 'a', mine: 'm', theirs: 't' } });
  });
});
