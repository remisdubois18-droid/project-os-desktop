/**
 * W4-6 (D-222), observation de W3-1 : un bouton grisé dit pourquoi. « Enregistrer la décision » sans motif ou sans réserves :
 * l’aide du champ le dit et le bouton y est relié (`aria-describedby`). Rendu statique (modèle : `d1b-kanban-ecrans.test.ts`).
 * « Créer le projet » sans nom : essai e2e `tests/e2e/w4-6-boutons-grises.spec.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DecisionDialog } from '../../src/renderer/features/projects/PhasesTab';

const rendu = (kinds: Array<'approved' | 'rejected' | 'approved_with_reserves'>, extra: Record<string, unknown> = {}) =>
  renderToStaticMarkup(createElement(DecisionDialog, { title: 'Décision', kinds: kinds as never, onSubmit: async () => {}, onClose: () => {}, ...extra }));

const bouton = (html: string) => /<button[^>]*>Enregistrer la décision<\/button>/.exec(html)?.[0] ?? '';

describe('W4-6 : « Enregistrer la décision » dit pourquoi il est grisé', () => {
  it('refus sans motif : bouton grisé, relié à une aide qui demande le motif', () => {
    const html = rendu(['rejected']);
    expect(bouton(html)).toContain('disabled');
    expect(bouton(html)).toContain('aria-describedby="decision-comment-hint"');
    expect(html).toContain('id="decision-comment-hint"');
    expect(html).toContain('Remplissez « Motif du refus » pour pouvoir enregistrer la décision.');
  });

  it('approbation sans motif exigé : bouton actif, ni explication ni lien', () => {
    const html = rendu(['approved']);
    expect(bouton(html)).not.toContain('disabled');
    expect(bouton(html)).not.toContain('aria-describedby');
    expect(html).not.toContain('pour pouvoir enregistrer la décision');
  });

  it('commentaire toujours exigé : même explication', () => {
    const html = rendu(['approved'], { commentAlwaysRequired: true });
    expect(bouton(html)).toContain('aria-describedby="decision-comment-hint"');
    expect(html).toContain('Remplissez « Commentaire » pour pouvoir enregistrer la décision.');
  });

  it('approbation avec réserves : les réserves sont demandées', () => {
    const html = rendu(['approved_with_reserves']);
    expect(bouton(html)).toContain('disabled');
    expect(bouton(html)).toContain('decision-reserves-hint');
    expect(html).toContain('Remplissez « Réserves » pour pouvoir enregistrer la décision.');
  });
});
