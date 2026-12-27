/** D-727 : repères posés sur une page. Calculs purs et rendu statique ; les clics se prouvent à l'e2e (`d727-commenter-un-endroit.spec.ts`). */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CommentRecord } from '../../src/core/contracts/api/comments';
import { commentPlaceText } from '../../src/core/domain/card-notes';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
(globalThis as unknown as { window: object }).window = {};
const { movedSpot, PlaceLayer, spotOf, spotText } = await import('../../src/renderer/components/viewer/PlaceLayer');
const { byPage, placedOn } = await import('../../src/renderer/features/documents/PlacedComments');

const noop = () => undefined;
const comment = (id: string, versionId: string | null, page = 1, deleted = false): CommentRecord => ({
  id, itemId: 'd', authorName: 'Inès', mine: true, text: deleted ? '' : id, createdAt: '2026-12-27T10:00:00.000Z', editedAt: null, deletedAt: deleted ? '2026-12-27T11:00:00.000Z' : null, deletedBy: null,
  ...(versionId ? { place: { versionId, page, x: 0, y: 0, version: 1, kind: 'pdf' as const } } : {}),
});

describe('position', () => {
  const sheet = { left: 100, top: 50, width: 400, height: 200 };
  it('suit la page, quelle que soit sa taille ; jamais hors de la page', () => {
    expect(spotOf({ clientX: 300, clientY: 100 }, sheet)).toEqual({ x: 5000, y: 2500 });
    expect(spotOf({ clientX: 500, clientY: 150 }, { ...sheet, width: 800, height: 400 })).toEqual({ x: 5000, y: 2500 });
    expect(spotOf({ clientX: 0, clientY: 9999 }, sheet)).toEqual({ x: 0, y: 10_000 });
  });
  it('flèches : un pas, cinq avec Maj, arrêt au bord ; une autre touche ne fait rien', () => {
    expect(movedSpot({ x: 5000, y: 5000 }, 'ArrowRight', false)).toEqual({ x: 5200, y: 5000 });
    expect(movedSpot({ x: 5000, y: 5000 }, 'ArrowUp', true)).toEqual({ x: 5000, y: 4000 });
    expect(movedSpot({ x: 100, y: 0 }, 'ArrowLeft', false)).toEqual({ x: 0, y: 0 });
    expect(movedSpot({ x: 0, y: 0 }, 'PageDown', false)).toBeNull();
    expect(spotText({ x: 2500, y: 10_000 })).toBe('25 % depuis la gauche, 100 % depuis le haut');
  });
});

describe('numéros', () => {
  const fil = [comment('a', 'v1', 3), comment('general', null), comment('b', 'v1', 1, true), comment('autre', 'v2'), comment('c', 'v1', 1)];
  it('ceux de cette version ; un commentaire supprimé garde le sien', () => {
    expect(placedOn('v1', fil).map((c) => [c.id, c.number])).toEqual([['a', 1], ['c', 3]]);
  });
  it('la colonne suit les pages', () => {
    expect(byPage(placedOn('v1', fil)).map((c) => c.id)).toEqual(['c', 'a']);
  });
});

describe('endroit en toutes lettres', () => {
  it('page, image, version retirée', () => {
    expect(commentPlaceText({ version: 2, page: 3, kind: 'pdf' })).toBe('Page 3 de la version 2');
    expect(commentPlaceText({ version: 2, page: 1, kind: 'image' })).toBe('Sur l’image de la version 2');
    expect(commentPlaceText({ version: null, page: 3, kind: null })).toBe('Page 3 d’une version absente de cet ordinateur');
  });
});

describe('repères', () => {
  const layer = (o: Partial<Parameters<typeof PlaceLayer>[0]> = {}) =>
    renderToStaticMarkup(createElement(PlaceLayer, { pins: [{ id: 'a', number: 4, x: 2500, y: 5000, label: 'Commentaire 4, de Inès : a' }], active: 'a', draft: null, chosen: false, placing: false, reveal: null, onRevealed: noop, onSelect: noop, onPick: noop, onCancel: noop, ...o }));
  it('un bouton nommé à sa place, choisi ou non ; la cible seulement quand on choisit', () => {
    expect(layer()).toMatch(/<button[^>]*style="left:25%;top:50%"[^>]*aria-pressed="true"[^>]*aria-label="Commentaire 4, de Inès : a"[^>]*>4</);
    expect(layer()).not.toContain('place-target');
    expect(layer({ placing: true, active: null })).toContain('Entrée pour choisir');
    expect(layer({ draft: { x: 0, y: 0 } })).toContain('place-draft');
  });
});
