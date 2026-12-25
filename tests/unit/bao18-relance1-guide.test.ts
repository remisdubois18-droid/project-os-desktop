/**
 * BAO-18, relance 1 — le guide (section ajoutée par BAO-18) dit ce que l'action suivante ne reprend pas. D-564 : il dit d'où l'on peut terminer une action,
 * ce qui ne crée rien tout seul, et ce que chaque « Annuler » permet ensuite.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('BAO-18 relance 1 : guide', () => {
  it('le guide le dit aussi, et nomme ce qui ne crée rien tout seul', () => {
    const guide = readFileSync(join(__dirname, '../../docs/guide/19-kanban.md'), 'utf8').replace(/\r\n/g, '\n');
    const start = guide.indexOf('### Quand vous terminez une action à statuts');
    const section = guide.slice(start, guide.indexOf('\n### ', start + 1)).replace(/\s+/g, ' ');
    expect(start).toBeGreaterThan(0);
    for (const w of ['Elle ne reprend pas', 'l’étape courante du projet', 'Les pièces jointes', 'Les dépendances', 'Les commentaires']) expect(section).toContain(w);
    // FINITIONS-D280 F3 (BAO-18-D4) : l'élément parent est repris, et le guide dit le cas du parent supprimé.
    expect(section).toMatch(/\| L’action suivante reprend \| Elle ne reprend pas \|.*\| L’élément parent \| [^|]+ \|/);
    expect(section).toContain('créée sans parent');
    expect(section).toContain('Une action terminée pendant une réunion, par une proposition acceptée ou par un import ne crée rien.');
  });
});
