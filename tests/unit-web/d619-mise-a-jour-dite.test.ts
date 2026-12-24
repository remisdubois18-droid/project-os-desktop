/** D-619 : bandeau « Espace de travail mis à jour » (rendu statique). */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { UpdateNoticeBanner } from '../../src/renderer/features/backup/UpdateNotice';

const html = (copyAt: string | null) =>
  renderToStaticMarkup(createElement(UpdateNoticeBanner, { notice: { version: '0.10.0', copyAt }, busy: false, error: null, onClose: () => undefined, onOpenBackups: () => undefined }));

describe('Bandeau « Espace de travail mis à jour »', () => {
  it('version, date de la copie, limite de cette copie, deux gestes', () => {
    const h = html('2026-12-25T10:00:00.000Z');
    expect(h).toContain('role="status"');
    expect(h).toContain('mis à jour pour la version 0.10.0');
    expect(h).toContain('Une copie de l’état d’avant, faite le');
    expect(h).toContain('ne remplace pas une sauvegarde gardée hors du PC');
    expect(h).toContain('Voir les sauvegardes');
    expect(h).toContain('Fermer');
  });
  it('copie absente : dit, sans rien promettre', () => {
    const h = html(null);
    expect(h).toContain('n’est plus dans le dossier');
    expect(h).not.toContain('faite le');
  });
});
