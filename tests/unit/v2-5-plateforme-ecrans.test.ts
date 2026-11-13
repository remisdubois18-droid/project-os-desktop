/** V2-5 : textes à l’écran de « Membres et rôles » (vocabulaire : « exception justifiée », jamais « dérogation »). */
import { describe, expect, it } from 'vitest';
import { LIMIT_NOTICE } from '../../src/backend/modules/access/service';

describe('V2-5 : « Membres et rôles »', () => {
  it('la limite écrite dit « exception justifiée du poste », sans le mot « dérogation »', () => {
    expect(LIMIT_NOTICE).toContain('un compte sans code ne se prend qu’avec une invitation (sauf exception justifiée du poste, tracée).');
    expect(LIMIT_NOTICE).not.toMatch(/dérogation/i);
  });
});
