/**
 * T9b — rendu statique de la fenêtre « Copier le tableau » et du menu du tableau (accessibilité vérifiée au rendu statique ; lecteur d'écran non essayé) :
 * focus initial sur le nom, « Seulement la structure » proposé d'abord et coché, boutons radio dans un groupe nommé, raison dite quand « avec ses cartes »
 * est inactif, promesses visibles avant le clic, barre d'avancement `progressbar` + région `status`, entrées de menu pilotées par des drapeaux facultatifs.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Project } from '../../src/core/contracts/entities';
import type { ObjectTypeDef, ViewDef } from '../../src/core/contracts/method';
import { boardMenuEntries, type BoardMenuState } from '../../src/core/domain/board-menu';
import { CopyRunPanel, KanbanCopyBoardDialog } from '../../src/renderer/features/projects/views/KanbanCopyBoardDialog';
import { KanbanModelDialog } from '../../src/renderer/features/projects/views/KanbanModelDialog';
import { BOARD_ENTRY } from '../../src/renderer/features/projects/views/kanban-menu-messages';
import type { BoardCopyRun } from '../../src/renderer/features/projects/views/use-board-copy';

const project = { id: 'p1', name: 'Mon tableau', description: '', methodKey: 'builtin.board', methodVersion: '1.2.0', code: null, status: 'active' } as unknown as Project;
const view = { key: 'kanban', label: 'Kanban', kind: 'kanban', typeKeys: ['carte'] } as unknown as ViewDef;
const types = [] as ObjectTypeDef[];
const noop = () => undefined;
const dialog = (cardCount: number) => renderToStaticMarkup(createElement(KanbanCopyBoardDialog, { project, view, types, cardCount, onClose: noop, onOpen: noop }));

describe('la fenêtre « Copier le tableau »', () => {
  it('nom « Copie de X » avec le focus initial ; « Seulement la structure » d’abord et cochée ; groupe de boutons radio nommé', () => {
    const html = dialog(3);
    expect(html).toContain('Copier le tableau');
    expect(html).toMatch(/<input[^>]*data-autofocus=""[^>]*value="Copie de Mon tableau"|<input[^>]*value="Copie de Mon tableau"[^>]*data-autofocus=""/);
    expect(html.indexOf('Seulement la structure')).toBeLessThan(html.indexOf('Le tableau avec ses cartes'));
    expect(html).toMatch(/<input[^>]*data-testid="board-copy-structure"[^>]*checked=""|<input[^>]*checked=""[^>]*data-testid="board-copy-structure"/);
    expect(html).toContain('role="radiogroup"');
    expect(html).toContain('<legend>Que copier ?</legend>');
  });
  it('« avec ses cartes (jusqu’à 200) » actif à 200 cartes, inactif avec sa raison dite à 201', () => {
    expect(dialog(200)).not.toMatch(/data-testid="board-copy-cards"[^>]*disabled/);
    const over = dialog(201);
    expect(over).toMatch(/<input[^>]*disabled=""[^>]*data-testid="board-copy-cards"|<input[^>]*data-testid="board-copy-cards"[^>]*disabled=""/);
    expect(over).toContain('aria-describedby="board-copy-why"');
    expect(over).toContain('Ce tableau compte 201 cartes : on en copie 200 au plus. Copiez seulement la structure.');
  });
  it('les promesses sont dites avant le clic, dont les boutons et répétitions non copiés', () => {
    const html = dialog(3);
    for (const p of ['Les cartes archivées ne sont pas copiées.', 'Les dates sont reprises : changez-les si besoin.', 'Les boutons et les répétitions ne sont pas copiés.', 'Aucun droit n’est copié : ce tableau sera à vous seul.', 'Le tableau d’origine n’est pas modifié.']) expect(html).toContain(p);
    expect(html).toContain('>Copier<');
    expect(html).toContain('>Annuler<');
  });
  it('la fenêtre « Garder comme modèle de tableau » dit où reste le modèle et propose les cartes d’exemple', () => {
    const html = renderToStaticMarkup(createElement(KanbanModelDialog, { project, view, types, cardCount: 51, onClose: noop }));
    expect(html).toContain('Ce modèle reste sur cet ordinateur : il ne part pas avec le fichier du projet.');
    expect(html).toContain('Avec jusqu’à 50 cartes d’exemple');
    expect(html).toContain('Ce tableau compte 51 cartes : un modèle garde 50 cartes d’exemple au plus. Gardez seulement la structure.');
  });
});

describe('barre d’avancement et phrase finale', () => {
  const run = (over: Partial<BoardCopyRun>): BoardCopyRun => ({ phase: 'form', progress: null, result: null, refusal: null, start: async () => undefined, stop: noop, ...over });
  it('copie en cours : rôle progressbar avec valeurs, région status annoncée', () => {
    const html = renderToStaticMarkup(createElement(CopyRunPanel, { name: 'X', run: run({ phase: 'running', progress: { stage: 'cards', cardsDone: 37, cardsTotal: 120 } }) }));
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-valuenow="37"');
    expect(html).toContain('aria-valuemax="120"');
    expect(html).toContain('role="status"');
    expect(html).toContain('Copie en cours : 37 cartes sur 120');
  });
  it('copie arrêtée : la phrase dit les chiffres et que le tableau existe', () => {
    const result = { project: { id: 'n', name: 'Copie de X' }, stopped: true, failure: null, columnsDone: 3, columnsTotal: 3, limitsDone: 0, limitsTotal: 0, labelsDone: 0, labelsTotal: 0, templatesDone: 0, templatesTotal: 0, cardsDone: 12, cardsTotal: 120, intakeDone: false, complete: false };
    const html = renderToStaticMarkup(createElement(CopyRunPanel, { name: 'Copie de X', run: run({ phase: 'done', result: result as never }) }));
    expect(html).toContain('La copie n’est pas finie : 12 cartes sur 120 sont faites.');
    expect(html).toContain('ouvrez-le pour le compléter ou le supprimer');
  });
});

describe('menu du tableau', () => {
  const base: BoardMenuState = { status: 'active', canColumns: true, copy: false, canLabels: true, canClose: true, canReopen: false };
  it('les clés neuves ne sont offertes qu’avec leur drapeau ; sans drapeau, les listes actuelles ne changent pas', () => {
    expect(boardMenuEntries(base)).toEqual(['columns', 'labels', 'history', 'close']);
    expect(boardMenuEntries({ ...base, canCopyBoard: true, canSaveModel: true })).toEqual(['columns', 'labels', 'copyBoard', 'saveModel', 'history', 'close']);
    expect(boardMenuEntries({ ...base, canCopyBoard: false })).toEqual(['columns', 'labels', 'history', 'close']);
  });
  it('offertes aussi sur un projet clos ou archivé (ce sont des lectures), jamais sur une copie reçue', () => {
    expect(boardMenuEntries({ ...base, status: 'closed', canClose: false, canReopen: true, canColumns: false, canLabels: false, canCopyBoard: true, canSaveModel: true })).toEqual(['copyBoard', 'saveModel', 'history', 'reopen']);
    expect(boardMenuEntries({ ...base, status: 'archived', canCopyBoard: true })).toContain('copyBoard');
    expect(boardMenuEntries({ ...base, copy: true, canCopyBoard: true, canSaveModel: true })).toEqual(['history']);
  });
  it('libellés exacts', () => {
    expect(BOARD_ENTRY.copyBoard).toBe('Copier le tableau…');
    expect(BOARD_ENTRY.saveModel).toBe('Garder comme modèle de tableau…');
  });
});
