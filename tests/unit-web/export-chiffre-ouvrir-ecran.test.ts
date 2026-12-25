/**
 * « Ouvrir un export chiffré » : la carte et la fenêtre, et les endroits d'où l'on y va (écran Sauvegarde, Journal, accueil sans Espace de
 * travail). Rendu statique ; `call` ne répond jamais. Le parcours réel est dans `tests/integration/export-chiffre-ouvrir.test.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { EncryptedExportRead } from '../../src/core/contracts/api/backup';
import backupPageSource from '../../src/renderer/features/backup/BackupPage.tsx?raw';
import journalSource from '../../src/renderer/features/history/JournalPage.tsx?raw';

const calls: string[] = [];
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<typeof import('../../src/renderer/api/client')>()),
  call: (m: string) => (calls.push(m), new Promise(() => undefined)),
}));

const open = await import('../../src/renderer/features/backup/EncryptedExportOpen');
const { welcomeActions } = await import('../../src/renderer/features/registry');

const read = (over: Partial<EncryptedExportRead> = {}): EncryptedExportRead => ({ path: 'C:\\Bureau\\journal.posexport', content: 'journal', size: 12_300, output: null, ...over });

describe('« Ouvrir un export chiffré »', () => {
  it('une carte de l’écran Sauvegarde, un bouton du Journal, une action de l’accueil', () => {
    expect(backupPageSource).toContain('<EncryptedExportOpenCard busy={running} />');
    // Le Journal y conduit : « Autres gestes » s'ouvre et la carte porte le repère.
    expect(journalSource).toContain("nav?.navigate({ kind: 'section', key: 'backup', anchor: ENCRYPTED_EXPORT_ANCHOR })");
    expect(backupPageSource).toContain('anchor === ENCRYPTED_EXPORT_ANCHOR}');
    const html = renderToStaticMarkup(createElement(open.EncryptedExportOpenCard, { busy: false }));
    expect(html).toContain('Ouvrir un export chiffré…');
    expect(html).toContain('data-anchor="backup-export-open"');
    const welcome = welcomeActions().find((a) => a.key === 'backup-export-open');
    expect(renderToStaticMarkup(createElement('div', null, welcome!.render()))).toContain('Ouvrir un export chiffré…');
    expect(calls).toEqual([]);
  });

  it('les deux écrans d’export disent où rouvrir le fichier, et le Journal ne propose plus un nom de tableur', () => {
    expect(backupPageSource).toContain('Seul Project OS le rouvre : « Ouvrir un export chiffré »');
    expect(journalSource).toContain('Un tableur ne lit pas ce fichier tel quel');
    expect(journalSource).toContain("defaultPath: 'journal.posexport'");
    expect(journalSource).not.toContain("defaultPath: 'journal.csv'");
  });

  it('fenêtre au départ : rien à enregistrer en clair avant d’avoir lu le fichier', () => {
    const html = renderToStaticMarkup(createElement(open.EncryptedExportOpenDialog, { onClose: () => undefined }));
    expect(html).toContain('Aucun fichier choisi');
    expect(html).toContain('Mot de passe de l’export');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Ouvrir<\/button>/);
    expect(html).not.toContain('Enregistrer en clair');
  });

  it('fichier lu : contenu, taille et avertissement des exports en clair', () => {
    const html = renderToStaticMarkup(createElement(open.ClearCopyWarning, { seen: read() }));
    expect(html).toContain('Ce fichier contient le Journal (');
    expect(html).toContain('un tableur');
    expect(html).toContain('lisible par quiconque l’obtient');
    expect(open.exportOpenSummary(read({ content: 'data' }))).toContain('les données de l’Espace de travail');
    expect(open.exportOpenSummary(read({ content: 'person' }))).toContain('tout ce qui concerne une personne');
  });

  it('nom proposé pour la copie : son extension, jamais celle d’un fichier chiffré ni le nom du fichier lu', () => {
    expect(open.exportCopySaveRequest('C:\\Bureau\\journal.posexport', 'journal').defaultPath).toBe('journal (en clair).csv');
    expect(open.exportCopySaveRequest('/bureau/journal.csv', 'journal').defaultPath).toBe('journal (en clair).csv');
    expect(open.exportCopySaveRequest('/bureau/espace.posexport', 'data').defaultPath).toBe('espace (en clair).json');
    expect(open.exportCopySaveRequest('/bureau/demande.posexport', 'person').defaultPath).toBe('demande (en clair).html');
  });
});
