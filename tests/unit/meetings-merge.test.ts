/**
 * Fusion à trois points du brouillon partagé par section (`mergeMinutesSections`, R-48 lot L4.6,
 * arbitrage REP-20261009-0910-K-L46.md) : fonction pure, repérage des sections par clé stable,
 * `node-diff3` ligne à ligne sur le corps éditable. Un seul côté modifié → son texte ; deux côtés sans
 * recouvrement → même texte fusionné quel que soit l'ordre des copies ; recouvrement dans une section →
 * conflit (rechargement, jamais d'écrasement silencieux).
 */
import { describe, expect, it } from 'vitest';
import { mergeMinutesSections, type MinutesMergeSection } from '../../src/core/meetings/merge';

const s = (key: string, body: string): MinutesMergeSection => ({ key, body });

const textOf = (r: ReturnType<typeof mergeMinutesSections>) => ('text' in r ? r.text : null);
const conflictOf = (r: ReturnType<typeof mergeMinutesSections>) => ('conflict' in r ? r.conflict : null);

const base = (): MinutesMergeSection[] => [
  s('participants', 'Camille, Lou'),
  s('faits', 'ligne 1\nligne 2\nligne 3\nligne 4'),
  s('valide', 'Décision A'),
];

describe('mergeMinutesSections — un seul côté modifié', () => {
  it('« mien » seul a changé une section : son texte est retenu', () => {
    const mine = [s('participants', 'Camille, Lou'), s('faits', 'ligne 1\nligne 2\nligne 3\nligne 4\nligne 5'), s('valide', 'Décision A')];
    const r = mergeMinutesSections(base(), mine, base());
    expect(textOf(r)).toEqual(mine);
  });

  it('« leur » seul a changé une section : son texte est retenu', () => {
    const theirs = [s('participants', 'Camille, Lou, Ève'), s('faits', 'ligne 1\nligne 2\nligne 3\nligne 4'), s('valide', 'Décision A')];
    expect(textOf(mergeMinutesSections(base(), base(), theirs))).toEqual(theirs);
  });

  it('sections identiques des trois côtés : le texte est inchangé', () => {
    expect(textOf(mergeMinutesSections(base(), base(), base()))).toEqual(base());
  });
});

describe('mergeMinutesSections — deux côtés modifiés', () => {
  it('deux sections différentes : chaque édition est conservée', () => {
    const mine = [s('participants', 'Camille, Lou, Ève'), s('faits', 'ligne 1\nligne 2\nligne 3\nligne 4'), s('valide', 'Décision A')];
    const theirs = [s('participants', 'Camille, Lou'), s('faits', 'ligne 1\nligne 2\nligne 3\nligne 4'), s('valide', 'Décision A et B')];
    expect(textOf(mergeMinutesSections(base(), mine, theirs))).toEqual([
      s('participants', 'Camille, Lou, Ève'),
      s('faits', 'ligne 1\nligne 2\nligne 3\nligne 4'),
      s('valide', 'Décision A et B'),
    ]);
  });

  it('même section, portions non recouvertes : le texte fusionné est identique dans les deux sens', () => {
    const mine = [s('participants', 'Camille, Lou'), s('faits', 'début mien\nligne 2\nligne 3\nligne 4'), s('valide', 'Décision A')];
    const theirs = [s('participants', 'Camille, Lou'), s('faits', 'ligne 1\nligne 2\nligne 3\nfin leur'), s('valide', 'Décision A')];
    const forward = textOf(mergeMinutesSections(base(), mine, theirs));
    const backward = textOf(mergeMinutesSections(base(), theirs, mine));
    expect(forward).toEqual(backward);
    const faits = forward!.find((x) => x.key === 'faits')!.body;
    expect(faits).toContain('début mien');
    expect(faits).toContain('fin leur');
    expect(faits.split('\n')).toHaveLength(4);
  });

  it('même section, même portion modifiée différemment : conflit nommé (section, deux textes)', () => {
    const mine = [s('participants', 'Camille, Lou'), s('faits', 'ligne 1\nversion mienne\nligne 3\nligne 4'), s('valide', 'Décision A')];
    const theirs = [s('participants', 'Camille, Lou'), s('faits', 'ligne 1\nversion tierce\nligne 3\nligne 4'), s('valide', 'Décision A')];
    const r = mergeMinutesSections(base(), mine, theirs);
    expect(conflictOf(r)).toEqual({ section: 'faits', mine: 'ligne 1\nversion mienne\nligne 3\nligne 4', theirs: 'ligne 1\nversion tierce\nligne 3\nligne 4' });
  });

  it('même section, même modification des deux côtés : pas de faux conflit', () => {
    const edit = [s('participants', 'Camille, Lou'), s('faits', 'ligne 1\ncommun\nligne 3\nligne 4'), s('valide', 'Décision A')];
    expect(textOf(mergeMinutesSections(base(), edit, edit.map((x) => ({ ...x }))))).toEqual(edit);
  });

  it('un conflit dans une section est rapporté ; les autres sections ne sont pas trahies en silence', () => {
    const mine = [s('participants', 'Camille, Lou, Ève'), s('faits', 'ligne 1\nmienne\nligne 3\nligne 4'), s('valide', 'Décision A')];
    const theirs = [s('participants', 'Camille, Lou'), s('faits', 'ligne 1\ntierce\nligne 3\nligne 4'), s('valide', 'Décision A et B')];
    const r = mergeMinutesSections(base(), mine, theirs);
    expect(conflictOf(r)?.section).toBe('faits');
  });
});

describe('mergeMinutesSections — repérage par clé (mutation de position ou de structure)', () => {
  it('l’ordre des listes en entrée ne change rien : la section est choisie par clé, jamais par position', () => {
    const shuffled = (list: MinutesMergeSection[]) => [...list].reverse();
    const mine = [s('participants', 'Camille, Lou'), s('faits', 'tête mienne\nligne 2\nligne 3\nligne 4'), s('valide', 'Décision A')];
    const theirs = [s('participants', 'Camille, Lou'), s('faits', 'ligne 1\nligne 2\nligne 3\npied leur'), s('valide', 'Décision A')];
    const byKey = (list: MinutesMergeSection[] | null) => new Map((list ?? []).map((x) => [x.key, x.body]));
    // Le contenu fusionné de chaque section est le même, ordre des entrées ou pas.
    expect(byKey(textOf(mergeMinutesSections(shuffled(base()), shuffled(mine), theirs)))).toEqual(byKey(textOf(mergeMinutesSections(base(), mine, theirs))));
    // L'ordre du résultat suit toujours celui du brouillon courant (« leur »).
    expect(textOf(mergeMinutesSections(base(), mine, shuffled(theirs)))!.map((x) => x.key)).toEqual(shuffled(theirs).map((x) => x.key));
  });

  it('une section absente de la base (structure régénérée d’un côté) : conflit sur sa clé', () => {
    const baseNoFaits = [s('participants', 'Camille, Lou'), s('valide', 'Décision A')];
    const mine = [s('participants', 'Camille, Lou'), s('faits', 'texte'), s('valide', 'Décision A')];
    const theirs = [s('participants', 'Camille, Lou'), s('faits', 'autre'), s('valide', 'Décision A')];
    expect(conflictOf(mergeMinutesSections(baseNoFaits, mine, theirs))?.section).toBe('faits');
  });

  it('une section absente du côté « mien » (jamais proposée) : conflit sur sa clé', () => {
    const mineNoValide = [s('participants', 'Camille, Lou'), s('faits', 'ligne 1\nligne 2\nligne 3\nligne 4')];
    expect(conflictOf(mergeMinutesSections(base(), mineNoValide, base()))?.section).toBe('valide');
  });
});
