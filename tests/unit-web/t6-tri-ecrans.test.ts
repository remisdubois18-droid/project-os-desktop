/**
 * T6b, étape 5 : l'écran du tri, rendu statique (le geste à la souris, le focus et la persistance sont prouvés par
 * `tests/e2e/t6-trier-colonne.spec.ts`). La fenêtre (quatre choix, « Trier », « Annuler »), le critère inactif avec sa raison, la phrase du
 * filtre ignoré seulement quand un filtre est actif, le message « Annuler », les conditions de l'entrée de menu.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { columnMenuEntries, type ColumnMenuState } from '../../src/core/domain/board-menu';
import type { SortCard } from '../../src/core/domain/board-sort';
import { KanbanSortBar, KanbanSortDialog } from '../../src/renderer/features/projects/views/KanbanSortDialog';
import { COLUMN_ENTRY } from '../../src/renderer/features/projects/views/kanban-menu-messages';

const card = (id: string, due: string | null = null): SortCard => ({ id, ref: `A-${id}`, typeKey: 'action', title: `Carte ${id}`, createdAt: '2026-01-01T00:00:00.000Z', due });
const fenetre = (over: Partial<Parameters<typeof KanbanSortDialog>[0]> = {}) =>
  renderToStaticMarkup(createElement(KanbanSortDialog, { label: 'À faire', cards: [card('1', '2026-02-01'), card('2')], filtering: false, busy: false, onConfirm: () => undefined, onClose: () => undefined, ...over }));

describe('la fenêtre « Trier la colonne »', () => {
  it('quatre choix en boutons radio, le premier coché, « Trier » et « Annuler »', () => {
    const html = fenetre();
    expect(html).toContain('Trier la colonne « À faire »');
    for (const text of ['Par titre', 'Par échéance', 'Par date de création, la plus récente d’abord', 'Par date de création, la plus ancienne d’abord']) expect(html).toContain(text);
    expect((html.match(/type="radio"/g) ?? []).length).toBe(4);
    expect(html).toMatch(/data-testid="kanban-sort-title"[^>]*checked=""/);
    expect(html).toContain('data-testid="kanban-sort-submit"');
    expect(html).toContain('>Trier<');
    expect(html).toContain('>Annuler<');
  });
  it('l’échéance est inactive avec sa raison dite quand aucune carte n’en a ; active sinon', () => {
    const sans = fenetre({ cards: [card('1'), card('2')] });
    expect(sans).toMatch(/<input[^>]*disabled=""[^>]*data-testid="kanban-sort-due"/);
    expect(sans).toContain('Aucune carte de cette colonne n’a d’échéance.');
    expect(sans).toContain('aria-describedby="kanban-sort-why"');
    const avec = fenetre();
    expect(avec).not.toMatch(/<input[^>]*disabled=""[^>]*data-testid="kanban-sort-due"/);
    expect(avec).not.toContain('Aucune carte de cette colonne n’a d’échéance.');
  });
  it('la phrase du filtre ignoré n’est dite que lorsqu’un filtre est actif', () => {
    expect(fenetre({ filtering: true })).toContain('Le filtre est ignoré : toutes les cartes de la colonne sont triées.');
    expect(fenetre({ filtering: false })).not.toContain('Le filtre est ignoré');
  });
  it('les promesses : les cartes archivées ne bougent pas, on peut toujours glisser une carte à la main', () => {
    const html = fenetre();
    expect(html).toContain('Les cartes archivées ne sont pas déplacées.');
    expect(html).toContain('Après le tri, vous pouvez toujours glisser une carte à la main.');
  });
  it('une phrase d’échec est dite dans la fenêtre', () => {
    expect(fenetre({ error: 'La colonne « À faire » n’a pas été triée : raison.' })).toContain('data-testid="kanban-sort-error"');
    expect(fenetre()).not.toContain('kanban-sort-error');
  });
});

describe('le message qui suit un tri', () => {
  it('une région « status » avec la phrase, un bouton « Annuler » au nom accessible entier et un bouton de fermeture', () => {
    const html = renderToStaticMarkup(createElement(KanbanSortBar, { text: 'Colonne « À faire » triée par titre. Annuler', undoName: 'Annuler le tri de la colonne « À faire »', busy: false, onUndo: () => undefined, onClose: () => undefined, closeName: 'Fermer ce message', undoLabel: 'Annuler' }));
    expect(html).toContain('role="status"');
    expect(html).toContain('data-testid="kanban-sort-bar"');
    expect(html).toContain('Colonne « À faire » triée par titre. Annuler');
    expect(html).toContain('aria-label="Annuler le tri de la colonne « À faire »"');
    expect(html).toContain('data-testid="kanban-sort-undo"');
    expect(html).toContain('aria-label="Fermer ce message"');
  });
});

describe('l’entrée « Trier… » du menu de la colonne', () => {
  const colonne = (over: Partial<ColumnMenuState> = {}): ColumnMenuState => ({ provisional: false, locked: false, canRename: false, canAddTop: false, canLimit: false, ...over });
  it('sans drapeau, la liste est celle d’avant T6b', () => {
    expect(columnMenuEntries(colonne({ canRename: true, canAddTop: true, canLimit: true }))).toEqual(['rename', 'addTop', 'limit']);
  });
  it('« Trier… » vient après l’ajout en tête et avant les insertions', () => {
    expect(columnMenuEntries(colonne({ canRename: true, canAddTop: true, canSort: true, canInsert: true, canLimit: true }))).toEqual(['rename', 'addTop', 'sort', 'insertLeft', 'insertRight', 'limit']);
  });
  it('lecture seule, colonne provisoire : aucune entrée de tri, même si le drapeau est vrai', () => {
    expect(columnMenuEntries(colonne({ locked: true, canSort: true }))).toEqual([]);
    expect(columnMenuEntries(colonne({ provisional: true, canSort: true }))).toEqual([]);
  });
  it('le libellé est écrit', () => {
    expect(COLUMN_ENTRY.sort).toBe('Trier…');
  });
});
