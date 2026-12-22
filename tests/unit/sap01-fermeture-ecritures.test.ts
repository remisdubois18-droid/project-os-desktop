/**
 * Constat SAP-01, course relevée sur GitHub le 22/12/2026 : la fermeture réelle de la fenêtre attend que l'écran ait écrit ses
 * écritures en attente, au plus 3 s (`src/main/close-flush.ts`), et l'écran ne répond qu'une fois ces écritures terminées
 * (`src/renderer/components/before-close.ts`, copies de secours de `features/meetings/common.ts`). Doubles d'essai.
 */
import { describe, expect, it } from 'vitest';
import { CLOSE_FLUSH_TIMEOUT_MS, CloseFlush } from '../../src/main/close-flush';
import type { TimerLike } from '../../src/main/secret-clipboard';
import { registerBeforeClose, runBeforeClose } from '../../src/renderer/components/before-close';

function fakeTimers(): TimerLike & { fire(): void; pending: number; ms: number } {
  let next: (() => void) | null = null;
  return {
    pending: 0,
    ms: 0,
    setTimeout(fn, ms) {
      next = fn;
      this.pending = 1;
      this.ms = ms;
      return 1;
    },
    clearTimeout() {
      next = null;
      this.pending = 0;
    },
    fire() {
      const fn = next;
      next = null;
      this.pending = 0;
      fn?.();
    },
  };
}

describe('fermeture retenue le temps des écritures de l’écran (processus principal)', () => {
  it('une seule demande ; la fermeture repart à la réponse ; la suivante passe sans attendre', () => {
    const timers = fakeTimers();
    let requests = 0;
    let closes = 0;
    const flush = new CloseFlush(() => requests++, timers);
    expect(flush.intercept(() => closes++)).toBe(true);
    expect(flush.intercept(() => closes++)).toBe(true); // seconde fermeture pendant l'attente : toujours retenue, pas de nouvelle demande
    expect(requests).toBe(1);
    expect(timers.ms).toBe(CLOSE_FLUSH_TIMEOUT_MS);
    flush.answered();
    expect(closes).toBe(1);
    expect(timers.pending).toBe(0);
    expect(flush.intercept(() => closes++)).toBe(false);
  });

  it('écran qui ne répond pas : la fenêtre se ferme au bout du délai, jamais prise en otage', () => {
    const timers = fakeTimers();
    let closes = 0;
    const flush = new CloseFlush(() => undefined, timers);
    expect(flush.intercept(() => closes++)).toBe(true);
    timers.fire();
    expect(closes).toBe(1);
    flush.answered(); // réponse tardive : sans effet
    expect(closes).toBe(1);
  });

  it('demande impossible (fenêtre détruite) : rien n’est retenu, la fermeture en cours continue ; fenêtre recréée : on redemande', () => {
    const timers = fakeTimers();
    let closes = 0;
    const flush = new CloseFlush(() => {
      throw new Error('fenêtre détruite');
    }, timers);
    expect(flush.intercept(() => closes++)).toBe(false);
    expect(closes).toBe(0);
    expect(timers.pending).toBe(0);
    flush.reset();
    let requests = 0;
    const again = new CloseFlush(() => requests++, timers);
    again.intercept(() => undefined);
    again.answered();
    again.reset();
    expect(again.intercept(() => undefined)).toBe(true);
    expect(requests).toBe(2);
  });
});

describe('écran : la réponse attend la fin des écritures inscrites', () => {
  it('une écriture lente est terminée avant la réponse ; une écriture en échec n’empêche pas de répondre', async () => {
    const done: string[] = [];
    const release1 = registerBeforeClose(async () => {
      await new Promise((r) => setTimeout(r, 30));
      done.push('lente');
    });
    const release2 = registerBeforeClose(() => {
      throw new Error('écriture refusée');
    });
    await runBeforeClose();
    expect(done).toEqual(['lente']);
    release1();
    release2();
    await runBeforeClose();
    expect(done).toEqual(['lente']);
  });
});
