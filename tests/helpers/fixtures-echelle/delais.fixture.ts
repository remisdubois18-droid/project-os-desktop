/**
 * Essais de la vérification du profil lent (`tests/helpers/profil-essais.test.ts`), lancés dans un Vitest séparé par
 * `tests/helpers/fixtures-echelle/vitest.config.mts` : jamais ramassés par la suite (ils ne se nomment pas `*.test.ts`).
 * Chaque essai « lent » attend 300 ms sous un délai écrit de 100 ms : il n'aboutit que si le profil majore les délais
 * écrits dans les essais (échelle 10 dans la vérification : 1 s de plafond, 700 ms de marge). Les autres vérifient que
 * la majoration ne change rien d'autre (données, invariants, décompte des assertions).
 */
import { beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest';

const attendre = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe('délais écrits dans les essais', () => {
  it('troisième argument', async () => {
    await attendre(300);
  }, 100);

  it('options { timeout }', { timeout: 100 }, async () => {
    await attendre(300);
  });

  it.each([1, 2])('it.each %i', async () => {
    await attendre(300);
  }, 100);

  it.skipIf(false)('it.skipIf', async () => {
    await attendre(300);
  }, 100);

  describe('bloc avec délai', { timeout: 100 }, () => {
    it('délai hérité du bloc', async () => {
      await attendre(300);
    });
  });

  describe('crochet avec délai', () => {
    beforeAll(async () => {
      await attendre(300);
    }, 100);
    it('exécuté après le crochet', () => {
      expect(true).toBe(true);
    });
  });

  it('expect.poll', async () => {
    let n = 0;
    setTimeout(() => (n = 1), 300);
    await expect.poll(() => n, { timeout: 100, interval: 10 }).toBe(1);
  });

  it('vi.waitFor', async () => {
    let n = 0;
    setTimeout(() => (n = 1), 300);
    await vi.waitFor(
      () => {
        if (n !== 1) throw new Error('pas encore');
      },
      { timeout: 100, interval: 10 },
    );
  });

  it('onTestFinished importé', () => {
    onTestFinished(async () => {
      await attendre(300);
    }, 100);
  });
});

describe('API reçues dans le contexte de l’essai', () => {
  it('expect.poll du contexte', async ({ expect: attente }) => {
    let n = 0;
    setTimeout(() => (n = 1), 300);
    await attente.poll(() => n, { timeout: 100, interval: 10 }).toBe(1);
  });

  it('onTestFinished du contexte', ({ onTestFinished: aLaFin }) => {
    aLaFin(async () => {
      await attendre(300);
    }, 100);
  });
});

describe('ce que la majoration ne touche pas', () => {
  const rappel = () => 7;
  it.each`
    valeur | fonction
    ${2}   | ${rappel}
  `('gabarit littéral : données intactes ($valeur)', ({ valeur, fonction }: { valeur: number; fonction: () => number }) => {
    expect(valeur).toBe(2);
    expect(fonction()).toBe(7);
  });

  it('it.fn et describe.fn restent lisibles (invariant des Proxy)', () => {
    expect(typeof Reflect.get(it, 'fn')).toBe('function');
    expect(typeof Reflect.get(describe, 'fn')).toBe('function');
  });
});

describe('une vraie défaillance reste une défaillance', () => {
  it('assertion fausse : échec par l’assertion, jamais masqué par le délai', () => {
    expect(1 + 1).toBe(3);
  }, 100);

  it('expect.assertions sur l’expect importé : toujours contrôlé', () => {
    expect.assertions(2);
    expect(1).toBe(1);
  });
});
