/**
 * Écran de restauration (UC-03, P4G, point D2 de P4E) : une sauvegarde dont les documents sont dans le « Dossier des
 * documents » partagé ne se restaure pas « comme copie ». L'écran présélectionne « À l'identique », dit pourquoi avant
 * la validation et empêche de lancer la copie ; sans le champ `sharedDocuments` (ou à 0), rien ne change.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { BackupInspection } from '../../src/core/contracts/api/backup';
import { RestoreModeSection, copyRefusedForSharedDocuments, defaultRestoreAsCopy } from '../../src/renderer/features/backup/RestoreBackupDialog';

const info = (over: Partial<BackupInspection> = {}): BackupInspection => ({ valid: true, migrationsToApply: [], checks: [], ...over }) as BackupInspection;

const view = (i: BackupInspection, asCopy: boolean) =>
  renderToStaticMarkup(createElement(RestoreModeSection, { info: i, asCopy, name: 'WS (copie)', onMode: () => undefined, onName: () => undefined }));

describe('mode de restauration proposé', () => {
  it('documents dans le dossier partagé : « À l’identique » présélectionné, copie refusée', () => {
    expect(defaultRestoreAsCopy(info({ sharedDocuments: 3 }))).toBe(false);
    expect(copyRefusedForSharedDocuments(info({ sharedDocuments: 3 }))).toBe(true);
  });

  it('sans le champ ou à 0 : « Comme copie » présélectionné, rien n’est refusé', () => {
    for (const i of [info(), info({ sharedDocuments: 0 })]) {
      expect(defaultRestoreAsCopy(i)).toBe(true);
      expect(copyRefusedForSharedDocuments(i)).toBe(false);
    }
  });
});

describe('avertissement affiché avant la validation', () => {
  it('dit que la copie est impossible, nomme le dossier partagé et le nombre de documents', () => {
    const html = view(info({ sharedDocuments: 3 }), false);
    expect(html).toContain('Restaurez sans créer de copie');
    expect(html).toContain('Dossier des documents');
    expect(html).toContain('3 documents');
  });

  it('la copie ne peut pas être choisie (bouton radio désactivé)', () => {
    const html = view(info({ sharedDocuments: 1 }), false);
    expect(html.match(/<input[^>]*type="radio"[^>]*>/g)![0]).toContain('disabled');
    expect(html.match(/<input[^>]*type="radio"[^>]*>/g)![1]).not.toContain('disabled');
  });

  it('comportement inchangé sans le champ : aucune phrase d’avertissement, copie choisissable, nom de la copie', () => {
    const html = view(info(), true);
    expect(html).not.toContain('Restaurez sans créer de copie');
    expect(html.match(/<input[^>]*type="radio"[^>]*>/g)!.every((r) => !r.includes('disabled'))).toBe(true);
    expect(html).toContain('Nom de la copie');
  });
});
