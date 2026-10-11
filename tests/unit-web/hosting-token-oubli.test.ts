/**
 * SEC-01 / CH-83, constat SEC-C-6 : le jeton d'amorçage « affiché une seule fois » (création ou renouvellement du
 * point) était retenu dans l'état React tant que la page vivait — lisible par les DevTools ou une inspection React.
 * Désormais la carte du jeton arme une minuterie d'oubli bornée (`HOSTING_TOKEN_DISPLAY_MS`) : passé ce délai,
 * `onDone` vide l'état parent (et donc l'écran) ; « J'ai noté le jeton » conserve le congé manuel, plus court.
 * Vérifié ici sans DOM : la minuterie injectée (`scheduleTokenForget`, même motif que `TimerLike` de
 * `secret-clipboard`) et le rendu statique de la carte. Le câblage React est prouvé de bout en bout par
 * `tests/e2e/hosting.spec.ts` (renouvellement puis avance de l'horloge simulée → carte effacée).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BootstrapToken, HOSTING_TOKEN_DISPLAY_MS, scheduleTokenForget } from '../../src/renderer/features/hosting/HostingPage';

// Harnais SSR : `window` sans pont (aucun appel `bridge()` ne part quand même — rendu statique seulement).
(globalThis as unknown as { window: object }).window = {};

/** Minuteries factices (motif `TimerLike`) : capture le délai demandé et déclenche à la demande. */
function fakeTimers() {
  const pending = new Map<number, () => void>();
  let next = 0;
  let delay = -1;
  return {
    get delay() {
      return delay;
    },
    get pending() {
      return pending.size;
    },
    setTimeout(fn: () => void, ms?: number) {
      const h = ++next;
      delay = ms ?? -1;
      pending.set(h, fn);
      return h;
    },
    clearTimeout(h: number) {
      pending.delete(h);
    },
    fire() {
      for (const fn of [...pending.values()]) fn();
      pending.clear();
    },
  };
}

describe('SEC-C-6 — jeton « une fois » oublié de l’écran (HostingPage)', () => {
  it('le délai d’oubli est borné (une minute)', () => {
    expect(HOSTING_TOKEN_DISPLAY_MS).toBe(60_000);
  });

  it('la minuterie d’oubli est armée pour le délai borné puis rappelle onForget une seule fois', () => {
    const timers = fakeTimers();
    let forgotten = 0;
    scheduleTokenForget(() => forgotten++, timers);
    expect(timers.delay).toBe(HOSTING_TOKEN_DISPLAY_MS);
    expect(timers.pending).toBe(1);
    timers.fire();
    expect(forgotten).toBe(1);
  });

  it('l’annulation (jeton noté ou carte démontée) empêche le rappel', () => {
    const timers = fakeTimers();
    let forgotten = 0;
    const cancel = scheduleTokenForget(() => forgotten++, timers);
    cancel();
    expect(timers.pending).toBe(0);
    timers.fire();
    expect(forgotten).toBe(0);
  });

  it('la carte rendue annonce le jeton et son effacement borné', () => {
    const html = renderToStaticMarkup(createElement(BootstrapToken, { token: 'jeton-affiche-une-fois-XYZ', onDone: () => undefined }));
    expect(html).toContain('jeton-affiche-une-fois-XYZ');
    expect(html).toContain('une seule fois');
    expect(html).toContain('J’ai noté le jeton');
    // L'échéance d'effacement est dite à l'écran, tirée de la constante (pas une valeur recopiée).
    expect(html).toContain(`${Math.round(HOSTING_TOKEN_DISPLAY_MS / 1000)}`);
    expect(html).toMatch(/[Ee]ffac/);
  });
});
