/** V2-4 (D-6 d'AUD-5) : l'écran Sauvegarde ne nomme pas le format de chiffrement (lecture du source, comme `m1-mots-ecrans`). */
import { describe, expect, it } from 'vitest';
import page from '../../src/renderer/features/backup/BackupPage.tsx?raw';

describe('V2-4 : écran Sauvegarde, textes sans nom de format', () => {
  it('« chiffrée » et « chiffré » seuls ; jamais POSENC', () => {
    expect(page).not.toContain('POSENC');
    expect(page).toContain("' · chiffrée'");
    expect(page).toContain("result.encrypted ? 'Export chiffré : ");
    expect(page).toContain("'fichier lisible, non chiffré'");
    expect(page).not.toContain('« project-os/export »');
  });
});
