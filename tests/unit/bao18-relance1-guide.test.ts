/**
 * BAO-18, relance 1 — le guide (section ajoutée par BAO-18) dit ce que l'action suivante ne reprend pas et qu'un statut terminé « ailleurs que dans la
 * fiche » ne crée rien tout de suite.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('BAO-18 relance 1 : guide', () => {
  it('le guide le dit aussi, et nomme « ailleurs que dans la fiche »', () => {
    const guide = readFileSync(join(__dirname, '../../docs/guide/04-projets-vues.md'), 'utf8');
    const start = guide.indexOf('### L\'échéance qui se répète sur une action à statuts');
    const section = guide.slice(start, guide.indexOf('### Cartes qui se répètent', start));
    expect(start).toBeGreaterThan(0);
    for (const w of ['ne reprend pas', 'étape courante du projet', 'pièces jointes', 'dépendances', 'commentaires']) expect(section).toContain(w);
    // FINITIONS-D280 F3 (BAO-18-D4) : l'élément parent est repris, et le guide dit le cas du parent supprimé.
    expect(section).toContain('Une sous-tâche garde son élément parent');
    expect(section).toContain('créée sans parent');
    expect(section).not.toContain('une sous-tâche redevient une action sans parent');
    expect(section).toContain('ailleurs que dans la fiche (tableau de réunion, proposition acceptée');
  });
});
