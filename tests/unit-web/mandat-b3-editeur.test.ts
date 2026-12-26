/**
 * D-288, tranche b3-editeur (vague 11) — écran, preuves unitaires (fonctions pures, rendu statique) :
 * - ordre des diapositives (L2bis-B1) : monter, descendre, dupliquer, retirer, ordre envoyé seulement s'il change, paragraphes d'une
 *   diapositive retirée jamais envoyés ; boutons d'ordre en modification, « Dupliquer » désactivé avec le motif d'une diapositive
 *   verrouillée, copie annoncée, diapositive retirée listée avec « Remettre » ; lecture seule : aucun bouton.
 * Les gestes réels se prouvent à l'e2e (`tests/e2e/mandat-b3-editeur.spec.ts`, avec le passage demandé à la coordination).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { NativeSlide, NativeSlideParagraph } from '../../src/core/contracts/api/documents';
import { duplicateSlide, moveSlide, removeSlide, slideEdits, slideKey, slideOrderChange, SlideTextEditor, type EditableSlide } from '../../src/renderer/features/documents/SlideTextEditor';

const para = (part: string, paragraph: number, text: string, extra: Partial<NativeSlideParagraph> = {}): NativeSlideParagraph => ({ part, paragraph, text, title: false, cell: null, locked: null, ...extra });
const slide = (n: number, title: string, copyLock: string | null = null): EditableSlide => {
  const part = `ppt/slides/slide${n}.xml`;
  return { number: n, part, hidden: false, paragraphs: [para(part, 0, title, { title: true })], notes: [], copyLock };
};
const slides: EditableSlide[] = [slide(1, 'Lancement'), slide(2, 'Graphique', 'graphique (partie propre à la diapositive)'), slide(3, 'Suite')];
const [A, B, C] = slides.map((s) => s.part) as [string, string, string];

describe('ordre des diapositives : fonctions pures', () => {
  it('monter, descendre (bornes gardées), dupliquer juste après, retirer (jamais la dernière)', () => {
    expect(moveSlide([A, B, C], 1, -1)).toEqual([B, A, C]);
    expect(moveSlide([A, B, C], 0, -1)).toEqual([A, B, C]);
    expect(moveSlide([A, B, C], 2, 1)).toEqual([A, B, C]);
    expect(duplicateSlide([A, B, C], 0)).toEqual([A, A, B, C]);
    expect(removeSlide([A, B, C], 1)).toEqual([A, C]);
    expect(removeSlide([A], 0)).toEqual([A]);
  });
  it('ordre envoyé seulement s’il change ; paragraphes d’une diapositive retirée jamais envoyés', () => {
    expect(slideOrderChange(slides, null)).toBeUndefined();
    expect(slideOrderChange(slides, [A, B, C])).toBeUndefined();
    expect(slideOrderChange(slides, [C, A, B])).toEqual([C, A, B]);
    const draft = { [slideKey(slides[0]!.paragraphs[0]!)]: 'Ouverture', [slideKey(slides[2]!.paragraphs[0]!)]: 'Fin' };
    expect(slideEdits(slides, draft).map((e) => e.part)).toEqual([A, C]);
    expect(slideEdits(slides, draft, [A, B])).toEqual([{ part: A, paragraph: 0, text: 'Ouverture' }]);
  });
});

describe('ordre des diapositives : rendu', () => {
  const render = (order: string[] | null, editing = true) => renderToStaticMarkup(createElement(SlideTextEditor, { slides, draft: {}, editing, onChange: () => undefined, order, onOrder: () => undefined }));
  it('modification : boutons par diapositive, « Dupliquer » désactivé avec le motif, bornes désactivées', () => {
    const html = render(null);
    for (const n of [1, 2, 3]) for (const g of ['Monter', 'Descendre', 'Dupliquer', 'Retirer']) expect(html).toContain(`aria-label="${g} la diapositive ${n}"`);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*title="Ne se duplique pas dans Project OS : graphique \(partie propre à la diapositive\)"[^>]*aria-label="Dupliquer la diapositive 2"/);
    expect(html).toMatch(/<button[^>]*aria-label="Monter la diapositive 1"[^>]*aria-disabled="true"/);
    expect(html).toContain('verrouillée pour la duplication : graphique (partie propre à la diapositive)');
  });
  it('ordre changé : rang affiché, copie annoncée (texte non modifiable avant l’enregistrement), retirée listée avec « Remettre »', () => {
    const html = render([C, A, A]);
    expect(html).toContain('Diapositive 1<span class="muted small">(diapositive 3 de la version lue)</span>');
    expect(html).toContain('— copie de la diapositive 1 de la version lue');
    expect(html).toContain('son texte se modifie après l’enregistrement');
    expect(html).toContain('aria-label="Titre de la diapositive 2"');
    expect(html).not.toContain('aria-label="Titre de la diapositive 3"');
    expect(html).toContain('aria-label="Remettre la diapositive 2 de la version lue"');
  });
  it('lecture seule : aucun bouton d’ordre ; ordre de la version lue', () => {
    const html = render([C, A], false);
    expect(html).not.toContain('Dupliquer');
    expect(html.indexOf('Lancement')).toBeLessThan(html.indexOf('Suite'));
  });
  it('réponse sans motif (version d’avant) : duplication refusée par prudence', () => {
    const { copyLock: _c, ...old } = slides[0]!;
    const html = renderToStaticMarkup(createElement(SlideTextEditor, { slides: [old as NativeSlide, slides[2]!], draft: {}, editing: true, onChange: () => undefined, onOrder: () => undefined }));
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*aria-label="Dupliquer la diapositive 1"/);
  });
});
