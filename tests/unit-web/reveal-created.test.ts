import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { revealCreated } from '../../src/renderer/components/reveal-created';

/** Élément créé : défile une fois la fenêtre de création vraiment fermée (focus rendu), même sur un poste lent. */
describe('revealCreated', () => {
  let frames: (() => void)[] = [];
  let time = 0;
  const frame = (ms = 16): void => {
    time += ms;
    for (const f of frames.splice(0)) f();
  };
  const el = { scrollIntoView: vi.fn(), classList: { add: vi.fn(), remove: vi.fn() } };
  const rootWith = (found: () => boolean): ParentNode => ({ querySelector: () => (found() ? el : null) }) as unknown as ParentNode;

  beforeEach(() => {
    frames = [];
    time = 0;
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', (f: () => void) => frames.push(f));
    vi.stubGlobal('CSS', { escape: (s: string) => s });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('attend que la fenêtre ait rendu le focus, même au-delà d’une seconde et demie', () => {
    let open = true;
    revealCreated('A-1', rootWith(() => true), () => time, () => open);
    frame();
    frame(3000);
    expect(el.scrollIntoView).not.toHaveBeenCalled();
    open = false;
    frame();
    expect(el.scrollIntoView).toHaveBeenCalledTimes(1);
    expect(el.classList.add).toHaveBeenCalledWith('just-created');
    expect(frames).toHaveLength(0);
  });

  it('cherche encore l’élément après une fermeture tardive, puis abandonne', () => {
    let open = true;
    let found = false;
    revealCreated('A-1', rootWith(() => found), () => time, () => open);
    frame(4000);
    open = false;
    frame();
    frame(1000);
    found = true;
    frame();
    expect(el.scrollIntoView).toHaveBeenCalledTimes(1);

    found = false;
    revealCreated('A-2', rootWith(() => found), () => time, () => false);
    frame();
    frame(1500);
    expect(frames).toHaveLength(0);
    expect(el.scrollIntoView).toHaveBeenCalledTimes(1);
  });
});
