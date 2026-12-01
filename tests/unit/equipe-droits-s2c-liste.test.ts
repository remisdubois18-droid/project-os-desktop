/**
 * EQUIPE-DROITS, S2c-1, point 1 de la règle commune — la **liste exacte, tirée du code**, des écritures que la seule
 * Modification ouvre à un profil. 191 attendues à la tête `3bbca0d25` (le « 173 » de S2a ne comptait pas `workspace`).
 * Un nombre qui bouge n'est pas une faute : c'est une méthode ajoutée, retirée ou déplacée ; elle est relue, puis le nombre
 * est corrigé ici, la méthode nommée au journal.
 */
import { describe, expect, it } from 'vitest';
import { profilePlaceOf, profileRightOf } from '../../src/core/access';
import { RULES } from './equipe-droits-s2b-monde';
import { OPEN_PLACES, S2C1_PLACES, countByPlace, editOpenedWrites } from './equipe-droits-s2c-tirage';

/** Écritures ouvertes par la Modification, place par place (point 1 de la règle commune). */
const EXPECTED: Record<string, number> = {
  // S2c-1 : 43 → 41 (`survey.answer` et `survey.importResponse` passent « à confirmer » : plus aucun profil ne les donne).
  'rubrique pilotage': 41,
  'rubrique reunions': 36,
  'all-elements': 33,
  element: 31,
  workspace: 19,
  'rubrique documents': 14,
  'rubrique temps': 7,
  'people-list': 6,
  'own-time': 2,
};

describe('S2c, point 1 : écritures ouvertes par la Modification, tirées du code', () => {
  const writes = editOpenedWrites();

  it('189 écritures, place par place (191 à la tête de départ, moins les deux « à confirmer » de S2c-1)', () => {
    expect(countByPlace(writes)).toEqual(EXPECTED);
    expect(writes).toHaveLength(189);
    expect(new Set(writes.map((w) => w.method)).size).toBe(writes.length);
  });

  it('partage : 105 pour S2c-1 (un élément, toutes les rubriques d’éléments, Projet et étapes ; 107 relues, deux « à confirmer »), 84 pour S2c-2', () => {
    expect(writes.filter((w) => S2C1_PLACES.has(w.place))).toHaveLength(105);
    expect(writes.filter((w) => !S2C1_PLACES.has(w.place))).toHaveLength(84);
  });

  it('le tirage ne laisse rien de côté : toute écriture du catalogue est ouverte par la Modification, demande la Suppression, ou n’est donnée par aucun profil', () => {
    const opened = new Set(writes.map((w) => w.method));
    let deletes = 0;
    let closed = 0;
    for (const rule of RULES.values()) {
      if (rule.nature !== 'write' || opened.has(rule.method)) continue;
      const place = profilePlaceOf(rule.method, rule);
      if (OPEN_PLACES.has(place.kind)) {
        expect(profileRightOf(rule.method), rule.method).toBe('delete');
        deletes += 1;
      } else {
        expect(['outside', 'unclassified'], rule.method).toContain(place.kind);
        closed += 1;
      }
    }
    // 31 du § 2.2, 5 du cas 20, 4 sœurs (S2a, S2b) : aucune n'est comptée deux fois.
    expect(deletes).toBe(40);
    expect(deletes + closed + writes.length).toBe([...RULES.values()].filter((r) => r.nature === 'write').length);
  });
});
