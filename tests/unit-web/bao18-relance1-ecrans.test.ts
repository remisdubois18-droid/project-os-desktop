/**
 * BAO-18, relance 1 — textes : l'aide et le guide disent ce que l'action suivante ne reprend pas (étape, pièces jointes, dépendances,
 * commentaires). Le guide est lu par `tests/unit/bao18-relance1-guide.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import * as M from '../../src/renderer/features/projects/status-repeat/status-repeat-messages';

describe('BAO-18 relance 1 : écrans et textes', () => {

  it('l’aide dit ce que l’action suivante ne reprend pas', () => {
    for (const w of ['ne reprend pas', 'étape', 'pièces jointes', 'dépendances', 'commentaires']) expect(M.STATUS_HELP).toContain(w);
    // FINITIONS-D280 F3 (BAO-18-D4) : l'élément parent est repris ; il n'est plus dans la liste de ce qui ne l'est pas.
    expect(M.STATUS_HELP).toContain('garde son élément parent');
    expect(M.STATUS_HELP).not.toMatch(/ne reprend pas l’élément parent/);
  });

  it('le message dit quand le parent n’a pas pu être repris (FINITIONS-D280 F3)', () => {
    expect(M.statusCreated('A-5', '2026-04-10', 0)).not.toContain(M.STATUS_PARENT_DROPPED);
    expect(M.statusCreated('A-5', '2026-04-10', 0, true)).toBe(`Action suivante créée : A-5, échéance le 10/04/2026, au statut de départ. ${M.STATUS_PARENT_DROPPED} L’action terminée reste telle quelle.`);
  });

});
