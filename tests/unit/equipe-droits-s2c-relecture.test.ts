/**
 * EQUIPE-DROITS, S2c-1, points 2 et 3 de la règle commune — résultat de la relecture « corps par corps » des écritures des
 * places « un élément », « toutes les rubriques d'éléments » et « Projet et étapes » (107 relues). Noyau pur.
 *
 * Aucune méthode n'est passée en Suppression. Deux sont « à confirmer » (aucun profil ne les donne) ; trois ne suppriment ou
 * n'archivent que pour certaines valeurs de paramètre et quatre sont des rejeux : celles-là restent à leur place, leur raison
 * le dit, la décision est une demande au journal.
 */
import { describe, expect, it } from 'vitest';
import { BASE_PROFILES, PROFILE_DELETE_METHODS, PROFILE_EDIT_METHODS, PROFILE_KEPT_EDIT_METHODS, PROFILE_PENDING_EDIT_METHODS, profilePlaceOf, profileRightOf } from '../../src/core/access';
import { ALPHA, BETA, RULES, TYPES, UNRESOLVED, WORKSPACE, can, entity, every, onAlpha, onProject, onWorkspace, prof, typed } from './equipe-droits-s2b-monde';
import { S2C1_PLACES, editOpenedWrites } from './equipe-droits-s2c-tirage';

const placeOf = (m: string) => profilePlaceOf(m, RULES.get(m));

/** Verdicts de S2c-1 qui ne sont pas une simple Modification, recopiés en clair. */
const PENDING = ['survey.answer', 'survey.importResponse'];
const BY_PARAMETER = ['automation.setDueRepeat', 'connectors.apply', 'survey.open'];
const REPLAY = ['baselines.apply', 'imports.apply', 'report.record', 'survey.recordClosing'];

describe('S2c-1, point 3 : écritures « à confirmer »', () => {
  it('la liste est exactement celle de la relecture, chacune avec sa raison ; ce sont des écritures du catalogue', () => {
    expect(Object.keys(PROFILE_PENDING_EDIT_METHODS).sort()).toEqual(PENDING);
    for (const [m, reason] of Object.entries(PROFILE_PENDING_EDIT_METHODS)) {
      expect(RULES.get(m)?.nature, m).toBe('write');
      expect(reason.length, m).toBeGreaterThan(20);
    }
  });

  it('`profilePlaceOf` les rend « hors rubriques, à confirmer » ; elles ne sont ni en Suppression ni dans la liste fermée', () => {
    for (const m of PENDING) {
      expect(placeOf(m), m).toEqual({ kind: 'outside', reason: 'a-confirmer' });
      expect(PROFILE_DELETE_METHODS as readonly string[], m).not.toContain(m);
      expect(Object.hasOwn(PROFILE_EDIT_METHODS, m), m).toBe(false);
    }
  });

  it('aucun profil ne les donne : Modification ou Suppression partout, sur un projet comme sur tout l’espace, quelle que soit la cible', () => {
    const targets = [onProject(ALPHA), entity(ALPHA), ...TYPES.map((t) => typed(ALPHA, t.key)), onProject(BETA), WORKSPACE, UNRESOLVED];
    const states = [onAlpha(BASE_PROFILES.write), onAlpha(BASE_PROFILES.delete), onAlpha(prof({ pilotage: 'delete' })), onWorkspace(BASE_PROFILES.write), onWorkspace(BASE_PROFILES.delete)];
    for (const state of states) for (const m of PENDING) for (const t of targets) expect(can(state, m, t), m).toBe(false);
  });

  it('le reste des sondages n’est pas emporté : créer, ouvrir, clore restent à la Modification de « Projet et étapes », retirer à sa Suppression', () => {
    const edit = onAlpha(prof({ pilotage: 'edit' }));
    for (const m of ['survey.create', 'survey.update', 'survey.open', 'survey.close', 'survey.castBallot']) expect(can(edit, m, onProject(ALPHA)), m).toBe(true);
    for (const m of ['survey.remove', 'survey.removeResponse']) {
      expect(can(edit, m, onProject(ALPHA)), m).toBe(false);
      expect(can(onAlpha(prof({ pilotage: 'delete' })), m, onProject(ALPHA)), m).toBe(true);
    }
  });
});

describe('S2c-1, point 2 : verdicts de la relecture', () => {
  const mine = editOpenedWrites().filter((w) => S2C1_PLACES.has(w.place)).map((w) => w.method);

  it('les 105 écritures restées ouvertes par la Modification dans les trois places sont toutes relues, avec leur raison', () => {
    expect(mine).toHaveLength(105);
    for (const m of mine) expect(typeof PROFILE_EDIT_METHODS[m], m).toBe('string');
  });

  it('aucune méthode n’est passée en Suppression : la liste du § 2.2 garde ses trente et une méthodes', () => {
    expect(PROFILE_DELETE_METHODS).toHaveLength(31);
    for (const m of mine) expect(profileRightOf(m), m).toBe('edit');
  });

  it('« selon le paramètre » : trois méthodes, restées à leur place, la raison le dit', () => {
    const marked = mine.filter((m) => PROFILE_EDIT_METHODS[m]!.startsWith('SELON LE PARAMÈTRE'));
    expect(marked.sort()).toEqual(BY_PARAMETER);
    expect(placeOf('automation.setDueRepeat')).toEqual({ kind: 'element' });
    expect(placeOf('connectors.apply')).toEqual({ kind: 'all-elements' });
    expect(placeOf('survey.open')).toEqual({ kind: 'rubric', rubric: 'pilotage', line: 'projet' });
  });

  it('« rejeu » : quatre méthodes, restées à leur place, la raison le dit (le droit du rejeu se tranche en S3b)', () => {
    const marked = mine.filter((m) => PROFILE_EDIT_METHODS[m]!.startsWith('REJEU'));
    expect(marked.sort()).toEqual(REPLAY);
  });

  it('les méthodes « reste une Modification » de S2a relues ici gardent leur verdict', () => {
    const kept = (PROFILE_KEPT_EDIT_METHODS as readonly string[]).filter((m) => mine.includes(m));
    expect(kept.sort()).toEqual(['assistantFill.fill', 'assistantFill.undo', 'automation.markUndone', 'checklist.remove', 'checklist.removeList', 'comment.remove', 'imports.mappings.delete', 'label.detach']);
    const edit = onAlpha(every('edit'));
    for (const m of kept) expect(can(edit, m, onProject(ALPHA)) || can(edit, m, typed(ALPHA, 'action')), m).toBe(true);
  });
});
