/**
 * Copie d'un secret dans le presse-papiers par le processus principal (demande P-8 du chantier P) : seul le dernier
 * secret copié est effacé, et seulement s'il est encore dans le presse-papiers ; jamais un texte copié ensuite par la
 * personne. Aucun secret gardé : seule son empreinte.
 */
import { describe, expect, it } from 'vitest';
import { SECRET_CLEAR_AFTER_SECONDS, SecretClipboard, type ClipboardLike, type TimerLike } from '../../src/main/secret-clipboard';

function fakeClipboard(): ClipboardLike & { text: string; clears: number } {
  return {
    text: '',
    clears: 0,
    readText() {
      return this.text;
    },
    writeText(t: string) {
      this.text = t;
    },
    clear() {
      this.text = '';
      this.clears++;
    },
  };
}

function fakeTimers(): TimerLike & { fire(): void; pending: number } {
  let next: (() => void) | null = null;
  return {
    pending: 0,
    setTimeout(fn) {
      next = fn;
      this.pending = 1;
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

describe('secret copié dans le presse-papiers (P-8)', () => {
  it('copie, puis efface au bout du délai si le secret est encore là', async () => {
    const clip = fakeClipboard();
    const timers = fakeTimers();
    const sc = new SecretClipboard(clip, timers);
    await expect(sc.copy('jeton-secret')).resolves.toEqual({ clearAfterSeconds: SECRET_CLEAR_AFTER_SECONDS });
    expect(clip.text).toBe('jeton-secret');
    expect(timers.pending).toBe(1);
    timers.fire();
    await Promise.resolve();
    await Promise.resolve();
    expect(clip.text).toBe('');
    expect(clip.clears).toBe(1);
  });

  it('n’efface jamais un texte copié ensuite par la personne', async () => {
    const clip = fakeClipboard();
    const timers = fakeTimers();
    const sc = new SecretClipboard(clip, timers);
    await sc.copy('jeton-secret');
    clip.writeText('adresse copiée par la personne');
    timers.fire();
    await Promise.resolve();
    await Promise.resolve();
    expect(clip.text).toBe('adresse copiée par la personne');
    await expect(sc.clearIfOwned()).resolves.toBe(false);
    expect(clip.clears).toBe(0);
  });

  it('efface à la demande (ou à la fermeture) une seule fois, et annule l’effacement programmé', async () => {
    const clip = fakeClipboard();
    const timers = fakeTimers();
    const sc = new SecretClipboard(clip, timers);
    await sc.copy('jeton-secret');
    expect(sc.holdsSecret).toBe(true);
    await expect(sc.clearIfOwned()).resolves.toBe(true);
    expect(timers.pending).toBe(0);
    expect(sc.holdsSecret).toBe(false);
    await expect(sc.clearIfOwned()).resolves.toBe(false);
    expect(clip.clears).toBe(1);
  });

  it('ne garde que le dernier secret copié et ne conserve aucun secret en clair', async () => {
    const clip = fakeClipboard();
    const sc = new SecretClipboard(clip, fakeTimers());
    await sc.copy('premier');
    await sc.copy('second');
    // Seule l'empreinte est gardée (champ privé lu pour le test) : jamais le texte du secret.
    const owned = (sc as unknown as { owned: string | null }).owned;
    expect(owned).toMatch(/^[0-9a-f]{64}$/);
    expect(owned).not.toContain('second');
    clip.writeText('premier');
    await expect(sc.clearIfOwned()).resolves.toBe(false);
    expect(clip.text).toBe('premier');
  });
});
