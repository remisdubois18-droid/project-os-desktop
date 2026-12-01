/**
 * EQUIPE-DROITS, S2b, point 6 — totaux du classement **figés** (mineur gardé de l'intégration de S2a) et treize écritures
 * refusées à tout profil (décision de la coordination : refus gardé jusqu'à une décision). Noyau pur : rien n'est branché.
 *
 * Un total qui bouge n'est pas une faute : c'est une méthode ajoutée, retirée ou déplacée au catalogue. L'essai tombe pour
 * que son classement soit **relu** (procédure G1a-D1), puis le nombre est corrigé ici, avec la méthode nommée au journal.
 */
import { describe, expect, it } from 'vitest';
import { BASE_PROFILES, PROFILE_ASSISTANT_HISTORY_READS, PROFILE_PENDING_EDIT_METHODS, profilePlaceOf, type ProfilePlace } from '../../src/core/access';
import { ALPHA, BETA, RULES, TYPES, UNRESOLVED, WORKSPACE, can, entity, onAlpha, onProject, onWorkspace, typed } from './equipe-droits-s2b-monde';

const placeOf = (method: string): ProfilePlace => profilePlaceOf(method, RULES.get(method));
const keyOf = (p: ProfilePlace): string => (p.kind === 'rubric' ? `rubrique ${p.rubric}` : p.kind === 'outside' ? `hors rubriques (${p.reason})` : p.kind);

/** Les treize écritures que la conception ne range pas : refusées à tout profil (intégration de S2a). */
const THIRTEEN = [
  'connectors.m365Archive', 'connectors.m365Connect', 'connectors.m365Create', 'connectors.m365Disconnect', 'connectors.m365Test',
  'portfolio.setScore',
  'extensions.create', 'extensions.run', 'extensions.stop', 'extensions.panelAction',
  'providers.test', 'resources.setRate', 'documents.setFolder',
];

/** Tête de S2b (`b657b2932` et le point 2 : `people.merge` passe de « people-list » à « workspace »). */
const TOTAL = 676;
const EXPECTED: Record<string, number> = {
  read: 201,
  'people-names': 1,
  // S2c-1 : 59 → 57 (`survey.answer` et `survey.importResponse` passent « à confirmer »).
  'rubrique pilotage': 57,
  'rubrique reunions': 37,
  'rubrique documents': 16,
  'rubrique temps': 8,
  element: 37,
  'all-elements': 41,
  'own-time': 2,
  'people-list': 6,
  workspace: 28,
  'hors rubriques (administration)': 116,
  'hors rubriques (toujours-permise)': 95,
  'hors rubriques (projet-entier)': 9,
  'hors rubriques (tout-compte)': 3,
  // S2c-1 : 17 → 19 (les deux mêmes).
  'hors rubriques (a-confirmer)': 19,
};

describe('S2b, point 6 : totaux du classement figés', () => {
  it('nombre de capacités par place (tête de S2b)', () => {
    const counts: Record<string, number> = {};
    for (const r of RULES.values()) {
      const k = keyOf(placeOf(r.method));
      counts[k] = (counts[k] ?? 0) + 1;
    }
    expect(counts).toEqual(EXPECTED);
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(RULES.size);
    expect(RULES.size).toBe(TOTAL);
    expect(counts.unclassified).toBeUndefined();
  });

  it('« à confirmer » : les treize écritures, les quatre lectures de l’assistant, et les écritures « à confirmer » de la relecture S2c (deux à la fin de S2c-1) ; rien d’autre', () => {
    const pending = [...RULES.values()].filter((r) => keyOf(placeOf(r.method)) === 'hors rubriques (a-confirmer)').map((r) => r.method);
    // S2c-1 : attente changée. Avant : dix-sept. Depuis S2c-1 : plus `survey.answer` et `survey.importResponse`, nommées en clair.
    expect(Object.keys(PROFILE_PENDING_EDIT_METHODS).sort()).toEqual(['survey.answer', 'survey.importResponse']);
    expect(pending.sort()).toEqual([...THIRTEEN, ...PROFILE_ASSISTANT_HISTORY_READS, ...Object.keys(PROFILE_PENDING_EDIT_METHODS)].sort());
    for (const m of THIRTEEN) expect(RULES.get(m)?.nature, m).toBe('write');
    for (const m of PROFILE_ASSISTANT_HISTORY_READS) expect(RULES.get(m)?.nature, m).toBe('read');
  });

  it('les treize écritures restent refusées à tout profil : sur un projet comme sur tout l’espace, « Suppression » partout comprise', () => {
    const targets = [onProject(ALPHA), entity(ALPHA), ...TYPES.map((t) => typed(ALPHA, t.key)), onProject(BETA), WORKSPACE, UNRESOLVED];
    for (const state of [onAlpha(BASE_PROFILES.write), onAlpha(BASE_PROFILES.delete), onWorkspace(BASE_PROFILES.write), onWorkspace(BASE_PROFILES.delete)]) {
      for (const m of THIRTEEN) for (const t of targets) expect(can(state, m, t), m).toBe(false);
    }
  });
});

