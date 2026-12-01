/**
 * EQUIPE-DROITS, étape 1b, relance 1, décision (f) de la coordination (D-274) — mots et rendu des écrans d'un lecteur partiel : nombre
 * d'éléments de l'en-tête d'un projet et de la fenêtre de suppression (« N éléments que vous lisez »), phrase du tableau, bouton de
 * colonne bloqué dans l'aperçu. Fonctions pures et rendu statique ; l'aide commune et les suites d'appels sont essayées contre le vrai
 * serveur (`tests/integration/equipe-droits-1b-r1-ecrans.test.ts`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ButtonSpec } from '../../src/core/domain/automation-steps';
import { deleteDialogLines } from '../../src/renderer/features/projects/project-trash-model';
import { readItemCountLabel } from '../../src/renderer/features/projects/reads-each-item';
import { DeleteProjectDialogView } from '../../src/renderer/features/projects/ProjectTrashPanel';
import { COLUMN_BUTTON_PARTIAL, previewOf, type ButtonContext, type RunRights } from '../../src/renderer/features/projects/views/automation-run';
import { BOARD_PARTIAL_READ } from '../../src/renderer/features/projects/views/use-sort-state';

const project = { id: 'p1', name: 'Travaux', status: 'active' as const };
const noop = () => undefined;

describe('relance 1 de 1b, (f) : nombre d’éléments dit à un lecteur partiel', () => {
  it('en-tête du projet : « N éléments » pour qui lit chaque élément, « N éléments que vous lisez » sinon', () => {
    expect(readItemCountLabel(5, true)).toBe('5 éléments');
    expect(readItemCountLabel(1, true)).toBe('1 élément');
    expect(readItemCountLabel(0, true)).toBe('Aucun élément');
    expect(readItemCountLabel(3, false)).toBe('3 éléments que vous lisez');
    expect(readItemCountLabel(1, false)).toBe('1 élément que vous lisez');
    expect(readItemCountLabel(0, false)).toBe('Aucun élément que vous lisez');
  });

  it('fenêtre de suppression du projet : la phrase « Rien n’est effacé » ne dit le nombre comme celui du projet qu’à qui lit chaque élément', () => {
    const whole = deleteDialogLines(project, 5, true)[1]!;
    const partial = deleteDialogLines(project, 3, false)[1]!;
    expect(whole).toMatch(/^Rien n’est effacé : 5 éléments, l’historique/);
    expect(partial).toMatch(/^Rien n’est effacé : 3 éléments que vous lisez, l’historique/);
    expect(deleteDialogLines(project, 0, false)[1]).toMatch(/^Rien n’est effacé : aucun élément que vous lisez, l’historique/);
    // Sans le troisième paramètre : comportement d'avant (appelants existants).
    expect(deleteDialogLines(project, 5)[1]).toBe(whole);
  });

  it('rendu de la fenêtre : Wil lit « 3 éléments que vous lisez », Léa « 5 éléments » sans mention', () => {
    const render = (itemCount: number, readsEach: boolean) => renderToStaticMarkup(createElement(DeleteProjectDialogView, { project, itemCount, readsEach, busy: false, error: null, onCancel: noop, onConfirm: noop }));
    expect(render(3, false)).toContain('3 éléments que vous lisez');
    const lea = render(5, true);
    expect(lea).toContain('5 éléments');
    expect(lea).not.toContain('que vous lisez');
  });
});

describe('relance 1 de 1b, (f) : tableau d’un lecteur partiel', () => {
  it('la phrase du tableau nomme les quatre gestes qui ne sont pas proposés', () => {
    for (const word of ['ne lit pas chaque élément', 'tri d’une colonne', 'boutons de colonne', 'copie du tableau', 'modèle']) expect(BOARD_PARTIAL_READ).toContain(word);
  });

  const ALL: RunRights = { place: true, setDone: true, labels: true, edit: true, archive: true, comment: true, create: true, press: true, restore: true, readLabels: true, readDone: true };
  const ctx = (partial: boolean): ButtonContext => ({
    projectId: 'p1',
    viewKey: 'kanban',
    def: { objectTypes: [{ key: 'carte', label: 'Carte', fields: [], traits: [] }], workflows: [], phases: [], views: [] } as unknown as ButtonContext['def'],
    me: 'Moi',
    intakeId: 'c1',
    columns: [
      { id: 'c1', label: 'À faire', archived: false },
      { id: 'c2', label: 'Fait', archived: false },
    ],
    placements: new Map([['i1', 'c1']]),
    archivedCards: new Set(),
    doneIds: new Set(),
    items: [{ id: 'i1', projectId: 'p1', typeKey: 'carte', ref: 'C-1', title: 'Carte lue', state: null, fields: {}, rank: 'a', deletedAt: null, rev: 1 } as unknown as ButtonContext['items'][number]],
    labels: [],
    assignments: [],
    templates: [],
    ...(partial ? { partial: true } : {}),
  });
  const column = { target: { kind: 'column', column: 'c1', doneOnly: false }, steps: [{ kind: 'move', column: 'c2' }] } as unknown as ButtonSpec;
  const card = { target: { kind: 'card' }, steps: [{ kind: 'move', column: 'c2' }] } as unknown as ButtonSpec;

  it('aperçu d’un bouton de colonne : bloqué avec sa phrase pour un lecteur partiel, aucune carte annoncée ; inchangé sinon', () => {
    const blocked = previewOf(ctx(true), column, null, ALL, '2026-12-01');
    expect(blocked).toEqual({ willDo: [], notTouched: [], overflow: 0, blocked: COLUMN_BUTTON_PARTIAL, archives: false, creates: 0 });
    const whole = previewOf(ctx(false), column, null, ALL, '2026-12-01');
    expect(whole.blocked).toBeNull();
    expect(whole.willDo.map((w) => w.title)).toEqual(['Carte lue']);
  });

  it('aperçu d’un bouton de carte : jamais bloqué par cette garde', () => {
    expect(previewOf(ctx(true), card, 'i1', ALL, '2026-12-01').blocked).toBeNull();
  });
});
