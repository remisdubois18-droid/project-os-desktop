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
  // S2c-1 : 43 → 41 (`survey.answer` et `survey.importResponse` passent « à confirmer »). S2c-2a : 41 → 43 (rendues à la
  // Modification par la coordination, avec `surveyAnswerNeedsDelete`).
  // 44 : l3-6, `board.setStatusChoice` (MANDAT-AUTONOMIE, D-293 Q28, CH-341).
  'rubrique pilotage': 44,
  'rubrique reunions': 41,
  'all-elements': 33,
  element: 31,
  workspace: 19,
  // 15 depuis `documents.saveNativeVersion` (MANDAT-AUTONOMIE, Doc-A, D-288 ; attente recalée par la coordination, CH-328).
  'rubrique documents': 15,
  'rubrique temps': 7,
  'people-list': 6,
  'own-time': 2,
};

describe('S2c, point 1 : écritures ouvertes par la Modification, tirées du code', () => {
  const writes = editOpenedWrites();

  it('198 écritures, place par place (191 à la tête de départ ; 189 à la fin de S2c-1 ; 191 depuis S2c-2a, les deux « à confirmer » rendues à la Modification ; 192 avec `documents.saveNativeVersion`, MANDAT-AUTONOMIE ; 193 avec `board.setStatusChoice`, l3-6 ; 194 avec `recordings.importTranscript`, r1-sources ; 196 avec `meetings.logSession`, r2-seance, et `recordings.testMicrophone`, r3-micro ; 198 avec `meetings.setAccess` et `meetings.savePrivateNotes`, r3-avant)', () => {
    expect(countByPlace(writes)).toEqual(EXPECTED);
    expect(writes).toHaveLength(198);
    expect(new Set(writes.map((w) => w.method)).size).toBe(writes.length);
  });

  it('partage : 108 pour S2c-1 (un élément, toutes les rubriques d’éléments, Projet et étapes ; 105 à sa fin, 107 depuis S2c-2a, 108 avec `board.setStatusChoice`, l3-6), 90 pour S2c-2 (84, plus `documents.saveNativeVersion`, plus `recordings.importTranscript`, plus `meetings.logSession` et `recordings.testMicrophone`, plus `meetings.setAccess` et `meetings.savePrivateNotes`)', () => {
    expect(writes.filter((w) => S2C1_PLACES.has(w.place))).toHaveLength(108);
    expect(writes.filter((w) => !S2C1_PLACES.has(w.place))).toHaveLength(90);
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
