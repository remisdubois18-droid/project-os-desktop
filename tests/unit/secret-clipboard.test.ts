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
  it('un texte ordinaire (`shell.copyText`, D-582) n’est jamais effacé, même copié juste après un secret', async () => {
    const clip = fakeClipboard();
    const timers = fakeTimers();
    const sc = new SecretClipboard(clip, timers);
    await sc.copy('jeton-secret');
    await sc.copyPlain('Réponse de l’assistant');
    timers.fire();
    await Promise.resolve();
    await Promise.resolve();
    expect(clip.text).toBe('Réponse de l’assistant');
    expect(clip.clears).toBe(0);
  });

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

// Suites de la revue `revues/2026-10-01-verification-P8.md` (MC17-P8-1 à P8-4).
import { deferQuitForSecret } from '../../src/main/secret-clipboard';
import { createShellHandlers } from '../../src/main/shell-handlers';
import { shellParams } from '../../src/core/contracts/api/shell';

/** Presse-papiers asynchrone (Electron 44) avec sélection primaire (Linux X11), que la copie écrit aussi. */
function asyncClipboardWithSelection() {
  const selection = { text: '', clears: 0, async readText() { return this.text; }, async writeText(t: string) { this.text = t; }, clear() { this.text = ''; this.clears++; } };
  const main = {
    text: '',
    clears: 0,
    selection,
    async readText() {
      return this.text;
    },
    async writeText(t: string) {
      this.text = t;
      selection.text = t;
    },
    clear() {
      this.text = '';
      this.clears++;
    },
  };
  return main;
}

describe('secret copié : sélection primaire, fermeture, gestionnaires (MC17-P8)', () => {
  it('vide aussi la sélection primaire si elle contient encore le secret (MC17-P8-1)', async () => {
    const clip = asyncClipboardWithSelection();
    const sc = new SecretClipboard(clip, fakeTimers());
    await sc.copy('jeton-secret');
    expect(clip.selection.text).toBe('jeton-secret');
    await expect(sc.clearIfOwned()).resolves.toBe(true);
    expect([clip.text, clip.selection.text]).toEqual(['', '']);
  });

  it('ne vide jamais une sélection ou un presse-papiers que la personne a changés', async () => {
    const clip = asyncClipboardWithSelection();
    const sc = new SecretClipboard(clip, fakeTimers());
    await sc.copy('jeton-secret');
    clip.selection.text = 'texte sélectionné par la personne';
    await expect(sc.clearIfOwned()).resolves.toBe(true);
    expect(clip.text).toBe('');
    expect(clip.selection.text).toBe('texte sélectionné par la personne');
    await sc.copy('jeton-secret');
    clip.text = 'adresse copiée';
    await expect(sc.clearIfOwned()).resolves.toBe(true);
    expect(clip.text).toBe('adresse copiée');
    expect(clip.selection.text).toBe('');
  });

  it('fermeture : effacement attendu puis nouvelle demande de quitter au tour suivant, une seule fois (MC17-P8-2)', async () => {
    const clip = asyncClipboardWithSelection();
    const timers = fakeTimers();
    const sc = new SecretClipboard(clip, fakeTimers());
    expect(deferQuitForSecret(sc, () => undefined, 2000, timers, (fn) => fn())).toBe(false);
    await sc.copy('jeton-secret');
    const turns: (() => void)[] = [];
    let quits = 0;
    expect(deferQuitForSecret(sc, () => quits++, 2000, timers, (fn) => turns.push(fn))).toBe(true);
    expect(quits).toBe(0);
    await new Promise((r) => setTimeout(r, 0));
    expect(clip.text).toBe('');
    expect(turns).toHaveLength(1);
    turns.shift()!();
    expect(quits).toBe(1);
    timers.fire();
    expect(turns).toHaveLength(0);
    // Secret effacé : la fermeture suivante n'est plus différée.
    expect(deferQuitForSecret(sc, () => quits++, 2000, timers, (fn) => fn())).toBe(false);
  });

  it('fermeture : une lecture qui ne se termine jamais ou qui échoue ne fait jamais perdre l’arrêt', async () => {
    const stuck = new SecretClipboard({ readText: () => new Promise<string>(() => undefined), writeText: async () => undefined, clear: () => undefined }, fakeTimers());
    await stuck.copy('jeton-secret');
    const timers = fakeTimers();
    let quits = 0;
    expect(deferQuitForSecret(stuck, () => quits++, 2000, timers, (fn) => fn())).toBe(true);
    await new Promise((r) => setTimeout(r, 0));
    expect(quits).toBe(0);
    timers.fire();
    expect(quits).toBe(1);
    const failing = new SecretClipboard({ readText: async () => { throw new Error('presse-papiers indisponible'); }, writeText: async () => undefined, clear: () => undefined }, fakeTimers());
    await failing.copy('jeton-secret');
    let quits2 = 0;
    expect(deferQuitForSecret(failing, () => quits2++, 2000, fakeTimers(), (fn) => fn())).toBe(true);
    await new Promise((r) => setTimeout(r, 0));
    expect(quits2).toBe(1);
  });

  it('lecture du presse-papiers en échec : la sélection est quand même examinée et vidée, l’erreur rendue (MC18-COORD-2)', async () => {
    const clip = asyncClipboardWithSelection();
    clip.readText = async () => {
      throw new Error('presse-papiers indisponible');
    };
    const sc = new SecretClipboard(clip, fakeTimers());
    await sc.copy('jeton-secret');
    await expect(sc.clearIfOwned()).rejects.toThrow('presse-papiers indisponible');
    expect(clip.selection.text).toBe('');
    expect(clip.selection.clears).toBe(1);
    expect(sc.holdsSecret).toBe(false);
  });

  it('les deux presse-papiers en échec : la première erreur est rendue (MC18-COORD-8)', async () => {
    const clip = asyncClipboardWithSelection();
    clip.readText = async () => {
      throw new Error('presse-papiers indisponible');
    };
    clip.selection.readText = async () => {
      throw new Error('sélection indisponible');
    };
    const sc = new SecretClipboard(clip, fakeTimers());
    await sc.copy('jeton-secret');
    await expect(sc.clearIfOwned()).rejects.toThrow('presse-papiers indisponible');
    expect(sc.holdsSecret).toBe(false);
  });

  it('seconde copie en échec : le premier secret reste suivi et sera effacé (MC19-P-5)', async () => {
    const clip = fakeClipboard();
    const timers = fakeTimers();
    const sc = new SecretClipboard(clip, timers);
    await sc.copy('premier-jeton');
    const write = clip.writeText;
    clip.writeText = () => {
      throw new Error('écriture refusée');
    };
    await expect(sc.copy('second-jeton')).rejects.toThrow('écriture refusée');
    clip.writeText = write;
    expect(sc.holdsSecret).toBe(true);
    expect(timers.pending).toBe(1);
    timers.fire();
    await new Promise((r) => setTimeout(r, 0));
    expect(clip.text).toBe('');
  });

  it('seconde copie : la minuterie de la première est annulée, une seule reste (MC18-COORD-3)', async () => {
    const pending = new Map<number, () => void>();
    let next = 0;
    const timers: TimerLike = {
      setTimeout: (fn) => {
        pending.set(++next, fn);
        return next;
      },
      clearTimeout: (h) => void pending.delete(h as number),
    };
    const clip = fakeClipboard();
    const sc = new SecretClipboard(clip, timers);
    await sc.copy('premier-jeton');
    await sc.copy('second-jeton');
    expect([...pending.keys()]).toEqual([2]);
    clip.text = 'texte de la personne';
    // La minuterie restante n'efface pas un texte copié ensuite par la personne.
    pending.get(2)!();
    await new Promise((r) => setTimeout(r, 0));
    expect(clip.text).toBe('texte de la personne');
  });

  it('gestionnaires et contrat : paramètre `secret` (MC17-P8-4), réponses `clearAfterSeconds` et `cleared`', async () => {
    expect(shellParams['shell.copySecret'].safeParse({ secret: 'jeton' }).success).toBe(true);
    expect(shellParams['shell.copySecret'].safeParse({ text: 'jeton' }).success).toBe(false);
    expect(shellParams['shell.copySecret'].safeParse({ secret: '' }).success).toBe(false);
    const clip = asyncClipboardWithSelection();
    const handlers = createShellHandlers(() => null, () => null, new SecretClipboard(clip, fakeTimers()));
    await expect(Promise.resolve(handlers['shell.copySecret']!({ secret: 'jeton-secret' } as never))).resolves.toEqual({ clearAfterSeconds: SECRET_CLEAR_AFTER_SECONDS });
    expect(clip.text).toBe('jeton-secret');
    await expect(Promise.resolve(handlers['shell.clearCopiedSecret']!(undefined as never))).resolves.toEqual({ cleared: true });
    await expect(Promise.resolve(handlers['shell.clearCopiedSecret']!(undefined as never))).resolves.toEqual({ cleared: false });
  });
});
