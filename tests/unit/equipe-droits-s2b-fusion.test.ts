/**
 * EQUIPE-DROITS, S2b, point 2 — `people.merge` (décision de la coordination à l'intégration de S2a ; D-276) : fusionner deux
 * personnes en efface une (`src/backend/modules/people/service.ts`, `DELETE FROM people`), donc **même droit que
 * `people.remove`** (cas 20 : Suppression sur les neuf rubriques sur tout l'espace, ou l'administrateur). `people.unmerge`
 * n'efface rien : il reste une Modification. Noyau pur : rien n'est branché.
 */
import { describe, expect, it } from 'vitest';
import { BASE_PROFILES, PROFILE_KEPT_EDIT_METHODS, PROFILE_OUTSIDE_PROJECT_DELETE_METHODS, PROFILE_OUTSIDE_PROJECT_DELETE_SIBLINGS, PROFILE_PEOPLE_LIST_WRITES, profilePlaceOf, profileRightOf } from '../../src/core/access';
import { ACCESS_RUBRICS } from '../../src/core/contracts/api/access';
import { RULES, WORKSPACE, can, every, onAlpha, onWorkspace, prof, rule, without } from './equipe-droits-s2b-monde';

describe('S2b, point 2 : fusionner deux personnes demande le droit de retirer une personne', () => {
  it('classement : hors des projets, Suppression ; sortie de la liste « tenir la liste des personnes », rangée avec les sœurs du cas 20', () => {
    expect(profilePlaceOf('people.merge', RULES.get('people.merge'))).toEqual({ kind: 'workspace' });
    expect(profileRightOf('people.merge')).toBe('delete');
    expect([...PROFILE_PEOPLE_LIST_WRITES]).toEqual(['people.add', 'people.markDistinct', 'people.rename', 'people.setAccount', 'people.unmarkDistinct', 'people.unmerge']);
    expect([...PROFILE_OUTSIDE_PROJECT_DELETE_SIBLINGS]).toEqual(['methods.deleteDraft', 'methods.restoreDraft', 'boardmodel.restore', 'people.merge']);
    // Les cinq du cas 20 restent ceux du § 2.2.
    expect([...PROFILE_OUTSIDE_PROJECT_DELETE_METHODS]).toEqual(['methods.archiveDraft', 'boardmodel.archive', 'portfolio.archiveCriterion', 'documents.discardTemplateDraft', 'people.remove']);
    // Même place et même droit que `people.remove`.
    expect(profilePlaceOf('people.merge', RULES.get('people.merge'))).toEqual(profilePlaceOf('people.remove', RULES.get('people.remove')));
    expect(profileRightOf('people.merge')).toBe(profileRightOf('people.remove'));
    expect(rule('people.merge').target).toEqual({ kind: 'workspace' });
    expect(rule('people.merge').anyAccount).toBeUndefined();
  });

  it('défaire une fusion n’efface rien : `people.unmerge` reste une Modification de la liste des personnes', () => {
    expect(profilePlaceOf('people.unmerge', RULES.get('people.unmerge'))).toEqual({ kind: 'people-list' });
    expect(profileRightOf('people.unmerge')).toBe('edit');
    expect(PROFILE_KEPT_EDIT_METHODS).toContain('people.unmerge');
    expect(can(onAlpha(BASE_PROFILES.write), 'people.unmerge', WORKSPACE)).toBe(true);
  });

  it('Paul, en Modification sur un projet, ne fusionne pas deux personnes ; « Suppression » partout sur un seul projet non plus', () => {
    expect(can(onAlpha(BASE_PROFILES.write), 'people.merge', WORKSPACE)).toBe(false);
    expect(can(onAlpha(BASE_PROFILES.delete), 'people.merge', WORKSPACE)).toBe(false);
    expect(can(onAlpha(BASE_PROFILES.delete), 'people.remove', WORKSPACE)).toBe(false);
    // Il tient toujours le reste de la liste.
    for (const m of PROFILE_PEOPLE_LIST_WRITES) expect(can(onAlpha(BASE_PROFILES.write), m, WORKSPACE), m).toBe(true);
  });

  it('sur tout l’espace : Modification partout refuse, Suppression partout accorde ; une rubrique en moins refuse', () => {
    expect(can(onWorkspace(BASE_PROFILES.write), 'people.merge', WORKSPACE)).toBe(false);
    expect(can(onWorkspace(BASE_PROFILES.delete), 'people.merge', WORKSPACE)).toBe(true);
    expect(can(onWorkspace(BASE_PROFILES.delete), 'people.remove', WORKSPACE)).toBe(true);
    for (const r of ACCESS_RUBRICS) {
      expect(can(onWorkspace(without('delete', r)), 'people.merge', WORKSPACE), `sans ${r}`).toBe(false);
      expect(can(onWorkspace(prof({ ...every('delete').cells, [r]: 'edit' })), 'people.merge', WORKSPACE), `${r} en Modification seulement`).toBe(false);
    }
    expect(can(onWorkspace(BASE_PROFILES.read), 'people.merge', WORKSPACE)).toBe(false);
    expect(can(onWorkspace(null), 'people.merge', WORKSPACE)).toBe(false);
  });
});
