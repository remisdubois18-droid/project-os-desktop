/** D-619 : bandeau « Espace de travail mis à jour » (rendu statique). */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { filesToLeave, UpdateWithoutFiles } from '../../src/renderer/shell/UpdateWithoutFiles';
import { UpdateNoticeBanner } from '../../src/renderer/features/backup/UpdateNotice';

const html = (copyAt: string | null) =>
  renderToStaticMarkup(createElement(UpdateNoticeBanner, { notice: { version: '0.10.0', copyAt }, busy: false, error: null, onClose: () => undefined, onOpenNews: () => undefined, onOpenBackups: () => undefined }));

describe('Bandeau « Espace de travail mis à jour »', () => {
  it('version, date de la copie, limite de cette copie, trois gestes', () => {
    const h = html('2026-12-25T10:00:00.000Z');
    expect(h).toContain('role="status"');
    expect(h).toContain('mis à jour pour la version 0.10.0');
    expect(h).toContain('Une copie de l’état d’avant, faite le');
    expect(h).toContain('ne remplace pas une sauvegarde gardée hors du PC');
    expect(h).toContain('Voir les nouveautés');
    expect(h).toContain('Voir les sauvegardes');
    expect(h).toContain('Fermer');
  });
  it('copie absente : dit, sans rien promettre', () => {
    const h = html(null);
    expect(h).toContain('n’est plus dans le dossier');
    expect(h).not.toContain('faite le');
  });
});

describe('Mise à jour sans un fichier absent', () => {
  it('proposée seulement pour ce refus, quand le poste dit qu’elle est possible', () => {
    const refus = { integrity: 'damaged_before_update', canLeave: true, count: 2, list: 'ab' };
    expect(filesToLeave({ details: refus })).toEqual({ count: 2, list: 'ab' });
    expect(filesToLeave({ details: { ...refus, canLeave: false } })).toBeNull();
    expect(filesToLeave({ details: { ...refus, integrity: 'damaged' } })).toBeNull();
    expect(filesToLeave(null)).toBeNull();
  });
  it('dit d’abord de remettre le fichier ; accord au singulier et au pluriel ; bouton arrêté pendant l’ouverture', () => {
    const h = (count: number, busy = false) => renderToStaticMarkup(createElement(UpdateWithoutFiles, { count, busy, onUpdate: () => undefined }));
    expect(h(1)).toContain('Mettre à jour sans ce fichier');
    expect(h(1)).toContain('faites-le d’abord');
    expect(h(3)).toContain('Mettre à jour sans ces 3 fichiers ?');
    expect(h(1, true)).toContain('disabled');
  });
});
