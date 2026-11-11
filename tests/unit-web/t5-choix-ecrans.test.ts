/**
 * T5a, étape 3 (UC-16, UC-37) — le mode « Choisir des cartes », rendu statique (modèle : `t4-ecrans.test.ts`) : la case et son nom
 * accessible, la barre (compteur annoncé, actions absentes sans droit, inactives à zéro carte avec leur raison, jamais `disabled`),
 * le message « Annuler », les deux fenêtres, les entrées de menu (absentes en lecture seule, en copie reçue, en lecture limitée,
 * projet clos ou archivé). Le comportement (clic, Espace, Échap, focus) est prouvé par `tests/e2e/t5-choisir-cartes.spec.ts`. Essai
 * écrit dans la même passe que le code (écart à la règle « essais d'abord », dit au journal de la fiche).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { boardMenuEntries, columnMenuEntries } from '../../src/core/domain/board-menu';
import { ToastProvider } from '../../src/renderer/components/toast';
import { ChooseLabelDialog, ChooseMoveDialog } from '../../src/renderer/features/projects/views/KanbanChooseDialogs';
import { KanbanCardChoice } from '../../src/renderer/features/projects/views/KanbanCardChoice';
import { KanbanSelectionLayer, type SelectionLayerProps } from '../../src/renderer/features/projects/views/KanbanSelectionBar';
import type { SelectionState } from '../../src/renderer/features/projects/views/use-selection-state';

const html = (node: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(node);
const noop = () => undefined;

function stub(over: Partial<SelectionState> = {}): SelectionState {
  return { allowed: true, active: true, raw: [], undo: null, busy: false, enter: noop, leave: noop, toggle: noop, chooseColumn: noop, clear: noop, sync: noop, setUndo: noop, setBusy: noop, reset: noop, focusDone: noop, ...over };
}
function layer(over: Partial<SelectionLayerProps> = {}, select: Partial<SelectionState> = {}): string {
  const props: SelectionLayerProps = {
    projectId: 'p', viewKey: 'kanban', def: { objectTypes: [] } as never, select: stub(select), selected: [], columns: [], placement: {} as never,
    labels: { state: { projectId: 'p', labels: [{ id: 'l1', name: 'Urgent', color: 'rouge' }], assignments: [] }, limited: false } as never,
    rights: { move: true, label: true, ready: true }, canArchive: true, copyRights: { create: true, ready: true, rights: {} as never },
    guard: { pending: null, ask: async () => true, answer: noop }, hiddenByFilter: () => false, archiveMany: async () => undefined, restoreMany: async () => undefined, say: noop,
    ...over,
  };
  return html(createElement(ToastProvider, null, createElement(KanbanSelectionLayer, props)));
}

describe('case de choix d’une carte', () => {
  it('une case native dont le nom accessible cite la référence et le titre entiers', () => {
    const out = html(createElement(KanbanCardChoice, { itemRef: 'C-12', title: 'Préparer « la réunion » & plus', checked: true, onChange: noop }));
    expect(out).toContain('type="checkbox"');
    expect(out).toContain('aria-label="Choisir C-12 : Préparer « la réunion » &amp; plus"');
    expect(out).toContain('checked=""');
    expect(out).toContain('class="kanban-card-choice"');
  });
});

describe('barre d’actions', () => {
  it('à zéro carte : une région nommée, un compteur annoncé, quatre actions inactives avec leur raison (aria-disabled, jamais disabled)', () => {
    const out = layer();
    expect(out).toContain('role="region"');
    expect(out).toContain('aria-label="Cartes choisies"');
    expect(out).toContain('role="status"');
    expect(out).toContain('Aucune carte choisie');
    for (const id of ['kanban-select-move', 'kanban-select-label', 'kanban-select-archive', 'kanban-select-copy']) {
      expect(out).toMatch(new RegExp(`aria-disabled="true"[^>]*data-testid="${id}"|data-testid="${id}"[^>]*aria-disabled="true"`));
    }
    expect(out).toContain('aria-describedby="kanban-select-why"');
    expect(out).toContain('Choisissez au moins une carte.');
    expect(out).not.toMatch(/ disabled(=|>| )/);
    expect(out).toContain('Choisissez des cartes, puis une action. Déplacer, Étiqueter et Archiver s’appliquent à toutes les cartes choisies ou à aucune. Copier crée les cartes une par une.');
  });
  it('trois cartes choisies : « 3 cartes choisies », actions actives, « Tout désélectionner » et « Terminer » présents', () => {
    const out = layer({ selected: ['a', 'b', 'c'] }, { raw: ['a', 'b', 'c'] });
    expect(out).toContain('3 cartes choisies');
    expect(out).not.toContain('Choisissez au moins une carte.');
    expect(out).toContain('>Déplacer vers…<');
    expect(out).toContain('>Étiqueter…<');
    expect(out).toContain('>Archiver<');
    expect(out).toContain('>Copier<');
    expect(out).toContain('>Tout désélectionner<');
    expect(out).toContain('>Terminer<');
    expect(out).toMatch(/data-testid="kanban-select-move"/);
    expect(out).not.toMatch(/aria-disabled="true"[^>]*data-testid="kanban-select-move"/);
  });
  it('une action dont le droit manque est absente (pas inactive sans raison)', () => {
    const none = layer({ selected: ['a'], rights: { move: false, label: false, ready: true }, canArchive: false, copyRights: { create: false, ready: true, rights: {} as never } }, { raw: ['a'] });
    for (const id of ['kanban-select-move', 'kanban-select-label', 'kanban-select-archive', 'kanban-select-copy']) expect(none).not.toContain(`data-testid="${id}"`);
    expect(none).toContain('1 carte choisie');
    expect(none).toContain('>Terminer<');
    // Étiquettes non lisibles (lecture limitée) : « Étiqueter… » absent même avec le droit.
    expect(layer({ selected: ['a'], labels: { state: null, limited: true } as never }, { raw: ['a'] })).not.toContain('data-testid="kanban-select-label"');
  });
  it('hors du mode : aucune barre ; le message « Annuler » reste affiché (région d’état, nom accessible, fermeture)', () => {
    expect(layer({}, { active: false })).not.toContain('kanban-select-bar');
    const out = layer({}, { active: false, undo: { text: '3 cartes déplacées dans « Fini ».', name: 'Annuler le déplacement des cartes', run: async () => 'ok' } });
    expect(out).toContain('data-testid="kanban-select-undo-bar"');
    expect(out).toContain('role="status"');
    expect(out).toContain('3 cartes déplacées dans « Fini ».');
    expect(out).toContain('aria-label="Annuler le déplacement des cartes"');
    expect(out).toContain('aria-label="Fermer ce message"');
  });
});

describe('fenêtres « Déplacer vers… » et « Étiqueter… »', () => {
  it('Déplacer : le titre s’accorde, le choix de la colonne d’arrivée, l’aide (elles gardent leur étape) et la limite dite avant toute écriture', () => {
    const destinations = [{ id: 'c1', label: 'À faire', counted: 4, limit: 5 }, { id: 'c2', label: 'Fini', counted: 0 }];
    const out = html(createElement(ChooseMoveDialog, { count: 3, destinations, busy: false, addedTo: () => 3, onConfirm: noop, onClose: noop }));
    expect(out).toContain('Déplacer les cartes choisies');
    expect(out).toContain('Colonne d’arrivée');
    expect(out).toContain('Elles gardent leur statut.');
    expect(out).toContain('La colonne « À faire » aura 7 cartes pour une limite de 5 : le déplacement reste possible.');
    expect(out).toContain('>Déplacer les cartes<');
    expect(html(createElement(ChooseMoveDialog, { count: 1, destinations: [], busy: false, addedTo: () => 0, onConfirm: noop, onClose: noop }))).toContain('Aucune colonne d’arrivée n’est disponible.');
  });
  it('Étiqueter : une étiquette, Poser et Enlever ; sans étiquette, la phrase renvoie à « Étiquettes… »', () => {
    const out = html(createElement(ChooseLabelDialog, { count: 2, labels: [{ id: 'l1', name: 'Urgent', color: 'rouge' }], busy: false, onConfirm: noop, onClose: noop }));
    expect(out).toContain('Étiqueter les cartes choisies');
    expect(out).toContain('>Poser<');
    expect(out).toContain('>Enlever<');
    expect(out).toContain('Une seule étiquette à la fois, posée ou enlevée sur toutes les cartes choisies.');
    expect(html(createElement(ChooseLabelDialog, { count: 2, labels: [], busy: false, onConfirm: noop, onClose: noop }))).toContain('Ce projet n’a pas encore d’étiquette');
  });
});

describe('entrées de menu', () => {
  const board = { status: 'active', canColumns: true, copy: false, canLabels: true, canClose: false, canReopen: false, canSelect: true } as const;
  it('« Choisir des cartes » : proposée à qui peut écrire, projet actif ; absente en copie reçue, projet clos ou archivé, sans le droit', () => {
    expect(boardMenuEntries(board)).toContain('select');
    expect(boardMenuEntries({ ...board, copy: true })).not.toContain('select');
    expect(boardMenuEntries({ ...board, status: 'closed' })).not.toContain('select');
    expect(boardMenuEntries({ ...board, status: 'archived' })).not.toContain('select');
    expect(boardMenuEntries({ ...board, canSelect: false })).not.toContain('select');
    expect(boardMenuEntries({ status: 'active', canColumns: false, copy: false, canLabels: false, canClose: false, canReopen: false })).toEqual(['history']);
  });
  it('« Choisir toutes les cartes de cette colonne » : seulement dans le mode et pour une colonne qui affiche des cartes ; jamais en lecture seule', () => {
    const column = { provisional: false, locked: false, canRename: false, canAddTop: false, canLimit: false, canSelectAll: true };
    expect(columnMenuEntries(column)).toEqual(['selectAll']);
    expect(columnMenuEntries({ ...column, canSelectAll: false })).toEqual([]);
    expect(columnMenuEntries({ ...column, locked: true })).toEqual([]);
    expect(columnMenuEntries({ ...column, provisional: true })).toEqual([]);
  });
});
