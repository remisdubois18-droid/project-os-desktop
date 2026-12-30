/**
 * D-424 (DATA-N08) — case « Recréer les liens entre les tâches » de l'assistant d'import et bilan des liens : offerte pour la table « Tâches »
 * d'un planning seulement, cochée par défaut ; phrases du bilan dans l'aperçu (« seront créés ») et après l'import (« créés »).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ImportPreview } from '../../src/core/contracts/api/imports';
import { ImportLinksField, ImportLinksSummaryView, linksSummaryText } from '../../src/renderer/features/projects/wbs/ImportLinksField';

describe('D-424 — liens entre tâches à l’import', () => {
  it('case cochée par défaut pour un planning, décochée si faux, absente pour un CSV', () => {
    const preview = (format: string) => ({ source: { format, sheet: format === 'csv' ? null : 'Tâches' } }) as unknown as ImportPreview;
    const html = (format: string, keepLinks?: boolean) =>
      renderToStaticMarkup(createElement(ImportLinksField, { preview: preview(format), settings: keepLinks === undefined ? {} : { keepLinks }, onChange: () => undefined }));
    expect(html('mspdi')).toMatch(/data-testid="imports-keep-links"[^>]*checked=""/);
    expect(html('mpx')).toContain('Recréer les liens entre les tâches');
    expect(html('mpx', false)).not.toMatch(/checked=""/);
    expect(html('csv')).toBe('');
  });

  it('bilan : aperçu et compte rendu', () => {
    expect(linksSummaryText({ created: 3, existing: 0, ignored: 1, adjusted: 0, details: [] }, false)).toBe(
      '3 liens seront créés, 1 ignoré (tâche absente ou non importée, type non géré, dépendance circulaire, ou déjà présent avec un autre type ou un autre décalage).',
    );
    expect(linksSummaryText({ created: 1, existing: 0, ignored: 0, adjusted: 0, details: [] }, false)).toBe('1 lien sera créé, 0 ignoré.');
    expect(linksSummaryText({ created: 2, existing: 2, ignored: 0, adjusted: 1, details: [] }, true)).toBe('2 liens créés (dont 1 avec un décalage changé, détail ci-dessous), 2 déjà présents, 0 ignoré.');
    const html = renderToStaticMarkup(createElement(ImportLinksSummaryView, { links: { created: 0, existing: 0, ignored: 1, adjusted: 0, details: ['Ligne 3, lien « 9 » : la tâche 9 est absente du fichier lu.'] }, done: true }));
    expect(html).toContain('Voir le détail des liens ignorés ou ajustés');
    expect(html).toContain('la tâche 9 est absente du fichier lu');
  });

  it('aucun lien compté (MPX sans colonne de prédécesseurs) : la phrase est montrée, pas repliée', () => {
    const phrase = 'Le fichier ne contient pas de colonne de prédécesseurs : aucun lien entre les tâches à recréer.';
    const html = renderToStaticMarkup(createElement(ImportLinksSummaryView, { links: { created: 0, existing: 0, ignored: 0, adjusted: 0, details: [phrase] }, done: false }));
    expect(html).toContain('0 lien sera créé, 0 ignoré.');
    expect(html).toContain(`<p>${phrase}</p>`);
    expect(html).not.toContain('<details');
  });
});
