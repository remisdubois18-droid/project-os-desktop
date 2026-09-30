/** Débit des messages du processus isolé par fenêtre glissante (X4-4, revue indépendante de X4). */
import { describe, expect, it } from 'vitest';
import { SlidingWindowRate } from '../../src/main/extension-host/rate';

describe('débit par fenêtre glissante (X4-4)', () => {
  it('60 messages en 20 ms à cheval sur une frontière de seconde : 50 admis, 10 refusés', () => {
    const rate = new SlidingWindowRate(50, 1000);
    const admitted = Array.from({ length: 60 }, (_, i) => rate.hit(990 + i / 3)).filter(Boolean).length;
    expect(admitted).toBe(50);
  });

  it('au plus 50 messages sur toute période d’une seconde, quelle que soit sa position ; de nouveau admis ensuite', () => {
    const rate = new SlidingWindowRate(50, 1000);
    for (let i = 0; i < 50; i++) expect(rate.hit(500 + i)).toBe(true);
    // Une fenêtre fixe (remise à zéro à 1000) les aurait admis.
    expect(rate.hit(1001)).toBe(false);
    expect(rate.hit(1499)).toBe(false);
    // Le premier message sort de la fenêtre à 1500 : un seul nouveau message admis.
    expect(rate.hit(1500)).toBe(true);
    expect(rate.hit(1500)).toBe(false);
    expect(rate.hit(2600)).toBe(true);
  });
});
