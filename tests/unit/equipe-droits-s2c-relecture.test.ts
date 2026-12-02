/**
 * EQUIPE-DROITS, S2c-1, points 2 et 3 de la règle commune — résultat de la relecture « corps par corps » des écritures des
 * places « un élément », « toutes les rubriques d'éléments » et « Projet et étapes » (107 relues). Noyau pur.
 *
 * Aucune méthode n'est passée en Suppression. Cinq ne suppriment ou n'archivent que pour certaines valeurs de paramètre et
 * quatre sont des rejeux : celles-là restent à leur place, leur raison le dit.
 *
 * Récrit par S2c-2a (point B) : les deux « à confirmer » de S2c-1, `survey.answer` et `survey.importResponse`, ont été
 * rendues à la Modification de « Projet et étapes » par la coordination (D-276), « selon le paramètre »
 * (`surveyAnswerNeedsDelete`). Plus aucune écriture n'est « à confirmer » ; les essais « aucun profil ne les donne » sont
 * retirés. Les fonctions pures et la méthode exigée : essai `equipe-droits-s2c-parametre`.
 */
import { describe, expect, it } from 'vitest';
import { PROFILE_DELETE_METHODS, PROFILE_EDIT_METHODS, PROFILE_KEPT_EDIT_METHODS, PROFILE_PENDING_EDIT_METHODS, profilePlaceOf, profileRightOf } from '../../src/core/access';
import { ALPHA, RULES, can, every, onAlpha, onProject, prof, typed } from './equipe-droits-s2b-monde';
import { S2C1_PLACES, editOpenedWrites } from './equipe-droits-s2c-tirage';

const placeOf = (m: string) => profilePlaceOf(m, RULES.get(m));

/** Verdicts qui ne sont pas une simple Modification, recopiés en clair. */
const PENDING: string[] = [];
const BY_PARAMETER = ['automation.setDueRepeat', 'connectors.apply', 'survey.answer', 'survey.importResponse', 'survey.open'];
const REPLAY = ['baselines.apply', 'imports.apply', 'report.record', 'survey.recordClosing'];
/** « À confirmer » à la fin de S2c-1, rendues à la Modification par S2c-2a. */
const RETURNED = ['survey.answer', 'survey.importResponse'];

describe('S2c, point 3 : écritures « à confirmer »', () => {
  it('plus aucune : la constante est vide depuis S2c-2a', () => {
    expect(Object.keys(PROFILE_PENDING_EDIT_METHODS).sort()).toEqual(PENDING);
  });

  it('`survey.answer` et `survey.importResponse` sont rendues à la Modification de « Projet et étapes » : place, droit, liste fermée', () => {
    for (const m of RETURNED) {
      expect(placeOf(m), m).toEqual({ kind: 'rubric', rubric: 'pilotage', line: 'projet' });
      expect(profileRightOf(m), m).toBe('edit');
      expect(PROFILE_DELETE_METHODS as readonly string[], m).not.toContain(m);
      expect(typeof PROFILE_EDIT_METHODS[m], m).toBe('string');
    }
  });

  it('sondages : créer, ouvrir, clore, saisir et importer une réponse à la Modification de « Projet et étapes », retirer à sa Suppression', () => {
    const edit = onAlpha(prof({ pilotage: 'edit' }));
    for (const m of ['survey.create', 'survey.update', 'survey.open', 'survey.close', 'survey.castBallot', ...RETURNED]) {
      expect(can(edit, m, onProject(ALPHA)), m).toBe(true);
      expect(can(onAlpha(prof({ temps: 'delete', reunions: 'delete', documents: 'delete' })), m, onProject(ALPHA)), m).toBe(false);
    }
    for (const m of ['survey.remove', 'survey.removeResponse']) {
      expect(can(edit, m, onProject(ALPHA)), m).toBe(false);
      expect(can(onAlpha(prof({ pilotage: 'delete' })), m, onProject(ALPHA)), m).toBe(true);
    }
  });
});

describe('S2c-1, point 2 : verdicts de la relecture', () => {
  const mine = editOpenedWrites().filter((w) => S2C1_PLACES.has(w.place)).map((w) => w.method);

  it('les 107 écritures ouvertes par la Modification dans les trois places sont toutes relues, avec leur raison', () => {
    expect(mine).toHaveLength(107);
    for (const m of mine) expect(typeof PROFILE_EDIT_METHODS[m], m).toBe('string');
  });

  it('aucune méthode n’est passée en Suppression : la liste du § 2.2 garde ses trente et une méthodes', () => {
    expect(PROFILE_DELETE_METHODS).toHaveLength(31);
    for (const m of mine) expect(profileRightOf(m), m).toBe('edit');
  });

  it('« selon le paramètre » : cinq méthodes, restées à leur place, la raison le dit', () => {
    const marked = mine.filter((m) => PROFILE_EDIT_METHODS[m]!.startsWith('SELON LE PARAMÈTRE'));
    expect(marked.sort()).toEqual(BY_PARAMETER);
    expect(placeOf('automation.setDueRepeat')).toEqual({ kind: 'element' });
    expect(placeOf('connectors.apply')).toEqual({ kind: 'all-elements' });
    for (const m of ['survey.open', ...RETURNED]) expect(placeOf(m), m).toEqual({ kind: 'rubric', rubric: 'pilotage', line: 'projet' });
  });

  it('`survey.open` : la raison dit aussi la réouverture d’un sondage nominatif clos, changement d’état (réserve R2 de S2c-1)', () => {
    expect(PROFILE_EDIT_METHODS['survey.open']).toContain('rouvre un sondage nominatif clos (core/surveys/model.ts l. 219-225');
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
