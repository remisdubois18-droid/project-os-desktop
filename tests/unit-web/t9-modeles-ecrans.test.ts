/**
 * T9b — rendu statique de « Créer à partir d'un modèle ou d'un tableau… » : point d'entrée de la page des projets, groupes nommés, trois modèles fournis,
 * « Archivés » replié, raison dite sans compte. Les listes de « Mes modèles » viennent du serveur (essais e2e `t9-modeles-tableau`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PROVIDED_MODELS } from '../../src/core/domain/board-model';
import { NewFromModelDialog } from '../../src/renderer/features/projects/NewFromModelDialog';

const html = renderToStaticMarkup(createElement(NewFromModelDialog, { projects: [], onClose: () => undefined, onOpen: () => undefined }));

describe('Créer à partir d’un modèle ou d’un tableau', () => {
  it('trois groupes nommés dans l’ordre : Mes modèles, Modèles fournis, Copier un tableau existant', () => {
    expect(html).toContain('Créer un tableau à partir d’un modèle ou d’un tableau');
    expect(html.indexOf('Mes modèles')).toBeLessThan(html.indexOf('Modèles fournis'));
    expect(html.indexOf('Modèles fournis')).toBeLessThan(html.indexOf('Copier un tableau existant'));
    expect((html.match(/role="radiogroup"/g) ?? []).length).toBe(3);
  });
  it('les trois modèles fournis sont listés avec leurs colonnes, sans bouton Archiver', () => {
    for (const m of PROVIDED_MODELS) {
      expect(html).toContain(m.name);
      expect(html).toContain(`from-model-provided-${m.key}`);
    }
    expect(html).not.toContain('from-model-archive-');
    expect(html).toContain('Lundi · Mardi · Mercredi · Jeudi · Vendredi');
  });
  it('« Archivés » est replié (details) ; le champ du nom a le focus initial ; aucun tableau à copier : la phrase le dit', () => {
    expect(html).toMatch(/<details[^>]*data-testid="from-model-archived"/);
    expect(html).not.toMatch(/<details[^>]*open/);
    expect(html).toMatch(/<input[^>]*data-autofocus=""/);
    expect(html).toContain('Aucun tableau à copier.');
  });
});
