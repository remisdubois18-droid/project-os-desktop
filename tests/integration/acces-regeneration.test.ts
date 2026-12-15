/**
 * uc08-REGEN (UC-08) — la sentinelle `UNRESOLVED_REFERENCE` du service des documents ne peut être aucun identifiant valide.
 * (Les essais de génération par des comptes à lecture partielle ont été retirés avec le mode équipe, D-313.)
 */
import { describe, expect, it } from 'vitest';
import { UNRESOLVED_REFERENCE } from '../../src/backend/modules/documents/service-support';
import { idSchema } from '../../src/core/contracts/api/common';

describe('uc08-REGEN — sentinelle du raccourci', () => {
  it('la sentinelle du raccourci ne peut être aucun identifiant valide (plus de 64 caractères, refusée par idSchema)', () => {
    expect(UNRESOLVED_REFERENCE.length).toBeGreaterThan(64);
    expect(idSchema.safeParse(UNRESOLVED_REFERENCE).success).toBe(false);
  });
});
