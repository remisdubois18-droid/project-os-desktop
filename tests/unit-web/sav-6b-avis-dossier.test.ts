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
import { deepFolderWarning } from '../../src/core/domain/deep-folder';
import { DeepFolderNotice } from '../../src/renderer/shell/DeepFolderNotice';
import { motsInterdits } from '../e2e/helpers/w4-3-mots';

const view = (check: DirectoryCheck | null) => renderToStaticMarkup(createElement(SyncedFolderNotice, { check, onUse: () => undefined }));
const DROPBOX: DirectoryCheck = { synced: { service: 'Dropbox', root: '/home/marc/Dropbox' }, alternative: '/home/marc/Project OS/Mon espace', deepFolder: null };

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
    expect(view({ synced: null, alternative: null, deepFolder: null })).toBe('');
    expect(view(null)).toBe('');
  });

  it('D-420 (DATA-N14) : dossier profond sous Windows : avertissement seul, ou avec celui du dossier synchronisé, jamais un refus', () => {
    const deepFolder = deepFolderWarning(`C:\\${'Dossier très long\\'.repeat(6)}Espace`, 'win32');
    expect(deepFolder).toMatch(/^Le chemin de ce dossier est long \(\d+ signes\)/);
    const alone = view({ synced: null, alternative: null, deepFolder });
    expect(alone).toContain('data-testid="deep-folder-notice"');
    expect(alone).toContain('pourraient ne pas s’ouvrir dans Word');
    expect(alone).not.toContain('<button');
    const both = view({ ...DROPBOX, deepFolder });
    expect(both).toContain('deep-folder-notice');
    expect(both).toContain('synchronisé par Dropbox');
    expect(motsInterdits(alone.replace(/<[^>]+>/g, ' '))).toEqual([]);
  });

  it('D-420 : seuil de 90 signes, Windows seulement', () => {
    expect(deepFolderWarning(`C:\\${'a'.repeat(87)}`, 'win32')).toBeNull();
    expect(deepFolderWarning(`C:\\${'a'.repeat(88)}`, 'win32')).toContain('(91 signes)');
    expect(deepFolderWarning(`/home/${'a'.repeat(200)}`, 'linux')).toBeNull();
  });

  it('D-420 : bandeau de l’espace ouvert (dossier profond) : sous Windows seulement, rien hors fenêtre', () => {
    const deep = `C:\\Users\\${'x'.repeat(40)}\\OneDrive - Commune\\Documents\\Projets en cours\\Mon espace`;
    const banner = () => renderToStaticMarkup(createElement(DeepFolderNotice, { directory: deep }));
    expect(banner()).toBe('');
    const g = globalThis as { window?: unknown };
    try {
      g.window = { projectOs: { platform: 'win32' } };
      expect(banner()).toContain('data-deep-folder="true"');
      expect(banner()).toContain('plus de 260 signes');
      expect(renderToStaticMarkup(createElement(DeepFolderNotice, { directory: 'C:\\ProjectOS' }))).toBe('');
      // D-455 : pastille flottante repliée (hors du flux de la page), plus de bandeau en tête d'écran.
      expect(banner()).toContain('class="deep-folder-chip"');
      expect(banner()).toContain('<summary>');
      expect(banner()).not.toContain('banner-warning');
      // « Ne plus afficher » retenu pour ce dossier sur ce poste.
      const stored = new Map<string, string>([[`pos.deep-folder-hidden:${deep}`, '1']]);
      g.window = { projectOs: { platform: 'win32' }, localStorage: { getItem: (k: string) => stored.get(k) ?? null, setItem: () => undefined } };
      expect(banner()).toBe('');
      g.window = { projectOs: { platform: 'linux' } };
      expect(banner()).toBe('');
    } finally {
      delete g.window;
    }
  });
  it('mots simples : aucun mot technique interdit', () => {
    const text = view(DROPBOX).replace(/<[^>]+>/g, ' ');
    expect(motsInterdits(text)).toEqual([]);
  });
});
