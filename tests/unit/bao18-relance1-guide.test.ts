/**
 * BAO-18, relance 1 — le guide (section ajoutée par BAO-18) dit ce que l'action suivante ne reprend pas. D-564 : il dit d'où l'on peut terminer une action,
 * ce qui ne crée rien tout seul, et ce que chaque « Annuler » permet ensuite.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('BAO-18 relance 1 : guide', () => {
  it('le guide le dit aussi, avec les écrans qui font avancer et les deux « Annuler »', () => {
    const guide = readFileSync(join(__dirname, '../../docs/guide/04-projets-vues.md'), 'utf8');
    const start = guide.indexOf('### L\'échéance qui se répète sur une action à statuts');
    const section = guide.slice(start, guide.indexOf('### Cartes qui se répètent', start));
    expect(start).toBeGreaterThan(0);
    for (const w of ['ne reprend pas', 'étape courante du projet', 'pièces jointes', 'dépendances', 'commentaires']) expect(section).toContain(w);
    // FINITIONS-D280 F3 (BAO-18-D4) : l'élément parent est repris, et le guide dit le cas du parent supprimé.
    expect(section).toContain('Une sous-tâche garde son élément parent');
    expect(section).toContain('créée sans parent');
    expect(section).not.toContain('une sous-tâche redevient une action sans parent');
    for (const w of ['une liste, le tableau Kanban ou « Mon travail »', 'par une réunion, un import ou un automatisme', '« Annuler » dans une liste ou au Kanban', '« Annuler » dans la fiche', 'peut avancer de nouveau']) expect(section).toContain(w);
    expect(section).not.toContain('la même échéance n\'avance plus');
  });
});
