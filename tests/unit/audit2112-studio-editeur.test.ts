/**
 * Demande n° 149 (audit du 21/12/2026, refonte de l'éditeur de méthode) — parties pures de l'éditeur :
 * - `undo-history.ts` (STU-09) : « Annuler / Rétablir », regroupement d'une frappe dans le même champ, plafond, refaire effacé ;
 * - `paths.ts` (ERG-01) : `targetOf` désigne aussi la fiche à ouvrir (étape, clôture, rôles, durées), la vue, le volet du type ou des
 *   champs du projet et le champ à déplier.
 * Écrans (bascule, champs repliés, panneau de l'étape) : `tests/unit-web/audit2112-studio-editeur.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { targetOf } from '../../src/renderer/features/studio/paths';
import { canRedo, canUndo, emptyHistory, HISTORY_LIMIT, recordChange, redoChange, TYPING_PAUSE_MS, undoChange, type History } from '../../src/renderer/features/studio/undo-history';

describe('STU-09 : pile « Annuler / Rétablir »', () => {
  it('pile vide : rien à défaire ni à refaire', () => {
    const h = emptyHistory<string>();
    expect(canUndo(h)).toBe(false);
    expect(canRedo(h)).toBe(false);
    expect(undoChange(h, 'a')).toBeNull();
    expect(redoChange(h, 'a')).toBeNull();
  });

  it('défaire rend l’état d’avant, refaire rend l’état défait', () => {
    let h = recordChange(emptyHistory<string>(), 'a', null, 1000);
    h = recordChange(h, 'b', null, 1001);
    // L'écran montre « c ».
    const u1 = undoChange(h, 'c')!;
    expect(u1.state).toBe('b');
    const u2 = undoChange(u1.history, 'b')!;
    expect(u2.state).toBe('a');
    expect(canUndo(u2.history)).toBe(false);
    expect(canRedo(u2.history)).toBe(true);
    const r1 = redoChange(u2.history, 'a')!;
    expect(r1.state).toBe('b');
    const r2 = redoChange(r1.history, 'b')!;
    expect(r2.state).toBe('c');
    expect(canRedo(r2.history)).toBe(false);
    expect(r2.history.past).toEqual(['a', 'b']);
  });

  it('une frappe dans le même champ, sans pause, fait une seule entrée ; un autre champ ou une pause en ouvre une nouvelle', () => {
    const champ = {};
    const autre = {};
    // `recordChange` reçoit l'état d'AVANT chaque modification : '' → 'B' → 'Bo' → 'Bon' dans le même champ.
    let h = recordChange(emptyHistory<string>(), '', champ, 1000);
    h = recordChange(h, 'B', champ, 1100);
    h = recordChange(h, 'Bo', champ, 1200);
    expect(h.past).toEqual(['']);
    // Défaire la frappe d'un coup rend le texte d'avant toute la frappe.
    expect(undoChange(h, 'Bon')!.state).toBe('');
    // Un autre champ : nouvelle entrée.
    h = recordChange(h, 'Bon', autre, 1300);
    expect(h.past).toEqual(['', 'Bon']);
    // Même champ, mais après la pause : nouvelle entrée.
    h = recordChange(h, 'Bon!', autre, 1300 + TYPING_PAUSE_MS);
    expect(h.past).toEqual(['', 'Bon', 'Bon!']);
  });

  it('un clic fait toujours sa propre entrée ; après « Annuler », la frappe suivante en ouvre une nouvelle', () => {
    let h = recordChange(emptyHistory<string>(), 'a', null, 1000);
    h = recordChange(h, 'b', null, 1001);
    expect(h.past).toEqual(['a', 'b']);
    const champ = {};
    h = recordChange(h, 'c', champ, 1002);
    const u = undoChange(h, 'd')!;
    expect(u.history.lastSource).toBeNull();
    const apres = recordChange(u.history, 'c', champ, 1003);
    expect(apres.past).toEqual(['a', 'b', 'c']);
  });

  it('toute modification efface ce qui pouvait être refait', () => {
    let h: History<string> = recordChange(emptyHistory<string>(), 'a', null, 1000);
    const u = undoChange(h, 'b')!;
    expect(canRedo(u.history)).toBe(true);
    h = recordChange(u.history, 'a', null, 1001);
    expect(canRedo(h)).toBe(false);
    expect(h.future).toEqual([]);
  });

  it(`plafond de ${HISTORY_LIMIT} états : le plus ancien est oublié`, () => {
    let h = emptyHistory<number>();
    for (let n = 0; n < HISTORY_LIMIT + 5; n++) h = recordChange(h, n, null, n);
    expect(h.past).toHaveLength(HISTORY_LIMIT);
    expect(h.past[0]).toBe(5);
    expect(h.past.at(-1)).toBe(HISTORY_LIMIT + 4);
    // Refaire ne dépasse pas non plus le plafond.
    const u = undoChange(h, -1)!;
    const r = redoChange(u.history, u.state)!;
    expect(r.history.past).toHaveLength(HISTORY_LIMIT);
  });

  it('fonctions pures : la pile d’entrée n’est jamais modifiée', () => {
    const h = recordChange(emptyHistory<string>(), 'a', null, 1);
    const copie = structuredClone(h);
    recordChange(h, 'b', null, 2);
    undoChange(h, 'b');
    expect(h).toEqual(copie);
  });
});

describe('ERG-01 : `targetOf` désigne la fiche, le volet et le champ à ouvrir', () => {
  it('Étapes : rang de l’étape ; clôture, rôles de projet et durées ont chacun leur fiche', () => {
    expect(targetOf('phases[2].label')).toMatchObject({ tab: 'phases', phasesItem: 2 });
    expect(targetOf('phases.0.exit.checks.1.message')).toMatchObject({ tab: 'phases', phasesItem: 0 });
    expect(targetOf('phases')).not.toHaveProperty('phasesItem');
    const cloture = targetOf('closure.checks[0]');
    expect(cloture).toMatchObject({ tab: 'phases', phasesItem: 'closure' });
    expect(cloture.ids.at(-1)).toBe('studio-closure-card');
    const roles = targetOf('projectRoles[1].label');
    expect(roles).toMatchObject({ tab: 'phases', phasesItem: 'roles' });
    expect(roles.ids.at(-1)).toBe('studio-project-roles');
    const durees = targetOf('durationUnit');
    expect(durees).toMatchObject({ tab: 'phases', phasesItem: 'durations' });
    expect(durees.ids.at(-1)).toBe('studio-duration-unit');
  });

  it('Vues : rang de la vue', () => {
    expect(targetOf('views[1].columns')).toMatchObject({ tab: 'views', viewIndex: 1 });
    expect(targetOf('views')).not.toHaveProperty('viewIndex');
  });

  it('Types d’éléments : volet de la fiche, et champ à déplier dans le volet « Champs »', () => {
    expect(targetOf('objectTypes[0].fields[3].label')).toMatchObject({ tab: 'types', typeIndex: 0, typeSection: 'fields', fieldIndex: 3 });
    const sansRang = targetOf('objectTypes[0].fields');
    expect(sansRang).toMatchObject({ typeSection: 'fields' });
    expect(sansRang).not.toHaveProperty('fieldIndex');
    expect(targetOf('objectTypes[0].form.sections[1]')).toMatchObject({ typeSection: 'form' });
    expect(targetOf('objectTypes[0].form.sections[1]')).not.toHaveProperty('fieldIndex');
    expect(targetOf('objectTypes[1].rules[0]')).toMatchObject({ typeSection: 'rules' });
    // Libellés, statuts, usages, rôles : volet « Identité et usages ».
    for (const p of ['objectTypes[0].label', 'objectTypes[0].pluralLabel', 'objectTypes[0].workflow', 'objectTypes[0].traits']) expect(targetOf(p).typeSection, p).toBe('identity');
    // Le type seul : aucun volet imposé.
    expect(targetOf('objectTypes[2]')).not.toHaveProperty('typeSection');
  });

  it('Champs du projet : volet « champs » (avec le champ à déplier) ou mise en page ; la criticité est dans les champs', () => {
    expect(targetOf('projectFields[4].options')).toMatchObject({ tab: 'projectFields', projectSection: 'fields', fieldIndex: 4 });
    expect(targetOf('projectFields')).not.toHaveProperty('fieldIndex');
    expect(targetOf('projectForm.sections[0]')).toMatchObject({ tab: 'projectFields', projectSection: 'layout' });
    expect(targetOf('projectForm.sections[0]')).not.toHaveProperty('fieldIndex');
    expect(targetOf('projectCriticality')).toMatchObject({ tab: 'projectFields', projectSection: 'fields' });
  });
});
