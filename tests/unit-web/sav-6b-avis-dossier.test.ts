/**
 * SAV-6b (UC-02, UC-03, REV-DE-3 e) : avis « dossier synchronisé » de l'accueil et de la restauration. Il nomme le service,
 * dit pourquoi un espace n'y est pas à sa place, propose le dossier du PC par un bouton « Utiliser <dossier> » ; jamais un
 * refus (aucun bouton désactivé, rien d'autre que l'avis) ; rien n'est affiché hors d'un dossier synchronisé.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { DirectoryCheck } from '../../src/core/contracts/api/backup';
import { SyncedFolderNotice } from '../../src/renderer/features/backup/SyncedFolderNotice';
import { motsInterdits } from '../e2e/helpers/w4-3-mots';

const view = (check: DirectoryCheck | null) => renderToStaticMarkup(createElement(SyncedFolderNotice, { check, onUse: () => undefined }));
const DROPBOX: DirectoryCheck = { synced: { service: 'Dropbox', root: '/home/marc/Dropbox' }, alternative: '/home/marc/Project OS/Mon espace' };

describe('avis du dossier synchronisé', () => {
  it('dossier synchronisé : nomme le service, dit le risque, propose le dossier du PC par un bouton', () => {
    const html = view(DROPBOX);
    expect(html).toContain('synchronisé par Dropbox');
    expect(html).toContain('role="status"');
    expect(html).toMatch(/<button[^>]*>Utiliser \/home\/marc\/Project OS\/Mon espace<\/button>/);
    expect(html).not.toContain('disabled');
  });

  it('sans proposition possible : l’avis reste, sans bouton', () => {
    const html = view({ ...DROPBOX, alternative: null });
    expect(html).toContain('synchronisé par Dropbox');
    expect(html).not.toContain('<button');
  });

  it('hors d’un dossier synchronisé, ou réponse inconnue : rien n’est affiché', () => {
    expect(view({ synced: null, alternative: null })).toBe('');
    expect(view(null)).toBe('');
  });

  it('mots simples : aucun mot technique interdit', () => {
    const text = view(DROPBOX).replace(/<[^>]+>/g, ' ');
    expect(motsInterdits(text)).toEqual([]);
  });
});
