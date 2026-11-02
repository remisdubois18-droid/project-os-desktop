/**
 * T6a, étape 3 : insertion, déplacement et glisser des colonnes, rendu statique. Le geste (souris réelle, clavier) est prouvé par
 * `tests/e2e/t6-glisser-colonnes.spec.ts` et `t6-inserer-colonne.spec.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { KanbanColumnHeader } from '../../src/renderer/features/projects/views/KanbanColumnHeader';
import { InsertColumnDialog } from '../../src/renderer/features/projects/views/KanbanFoldedColumn';
import { columnArrowKey } from '../../src/renderer/features/projects/views/use-column-drag';
import { COLUMN_DRAG_TYPE } from '../../src/core/domain/board-arrange';

const key = (over: Partial<Parameters<typeof columnArrowKey>[0]>) => columnArrowKey({ altKey: true, shiftKey: true, ctrlKey: false, metaKey: false, key: 'ArrowLeft', target: {} as unknown as EventTarget, ...over });

describe('l’en-tête de la colonne', () => {
  it('sans prise, le balisage reste celui d’avant T6 (aucun attribut neuf)', () => {
    const html = renderToStaticMarkup(createElement(KanbanColumnHeader, { label: 'À faire', count: 2 }));
    expect(html).toContain('<header class="kanban-col-header">');
  });
  it('avec une prise : glissable, focalisable, nom accessible', () => {
    const html = renderToStaticMarkup(createElement(KanbanColumnHeader, { label: 'À faire', count: 2, grip: { draggable: true, tabIndex: 0, role: 'group', 'aria-label': 'Colonne « À faire », 1re sur 3' } }));
    expect(html).toContain('draggable="true"');
    expect(html).toContain('tabindex="0"');
    expect(html).toContain('aria-label="Colonne « À faire », 1re sur 3"');
  });
  it('sans droit de ranger : aucune prise, aucun curseur « main »', () => {
    const html = renderToStaticMarkup(createElement(KanbanColumnHeader, { label: 'À faire', count: 2, grip: {} }));
    expect(html).not.toContain('draggable');
  });
});

describe('la fenêtre d’insertion', () => {
  const html = renderToStaticMarkup(createElement(InsertColumnDialog, { side: 'before', anchorLabel: 'En cours', busy: false, onSubmit: () => null, onClose: () => undefined }));
  it('dit où la colonne ira, demande un nom, le focus initial est sur le champ', () => {
    expect(html).toContain('Ajouter une colonne à gauche de « En cours »');
    expect(html).toContain('Nom de la colonne');
    expect(html).toMatch(/<input[^>]*data-autofocus=""/);
  });
});

describe('le clavier de la colonne', () => {
  it('Alt + Maj + flèche gauche ou droite', () => {
    expect(key({})).toBe(-1);
    expect(key({ key: 'ArrowRight' })).toBe(1);
  });
  it('les flèches avec Alt seul restent aux cartes (D1A), les autres touches ne font rien', () => {
    expect(key({ shiftKey: false })).toBe(0);
    expect(key({ key: 'ArrowUp' })).toBe(0);
    expect(key({ ctrlKey: true })).toBe(0);
  });
  it('ignorée dans un champ de saisie (renommage compris)', () => {
    const input = { closest: (s: string) => (s.includes('input') ? {} : null) };
    expect(key({ target: input as unknown as EventTarget })).toBe(0);
  });
  it('le glisser d’une colonne n’emploie pas le type d’une carte', () => {
    expect(COLUMN_DRAG_TYPE).toBe('application/x-pos-column');
  });
});
