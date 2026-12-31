/**
 * D-373 (recette Windows du 16/12/2026) — taille, position et état agrandi de la fenêtre principale gardés d'un lancement à
 * l'autre (`src/main/window-state.ts`). Rien n'est lancé sous Electron ici : la fenêtre est simulée ; le comportement réel
 * (Windows, plusieurs écrans) reste à la recette sur le poste.
 */
import { EventEmitter } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { WINDOW_BACKGROUND } from '../../src/core/ui/window-background';
import { DEFAULT_SIZE, initialBounds, loadWindowState, parseWindowState, saveWindowState, trackWindowState, WINDOW_STATE_FILE, type Rect } from '../../src/main/window-state';

const dir = mkdtempSync(join(tmpdir(), 'd373-fenetre-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const ecran: Rect = { x: 0, y: 0, width: 1920, height: 1040 };
const second: Rect = { x: 1920, y: 0, width: 1280, height: 984 };

describe('fenêtre principale : état gardé (D-373)', () => {
  it('lecture tolérante : contenu illisible, incomplet ou trop petit = taille par défaut', () => {
    expect(parseWindowState('pas du JSON')).toBeNull();
    expect(parseWindowState('{"bounds":{"x":0,"y":0,"width":1300}}')).toBeNull();
    expect(parseWindowState('{"bounds":{"x":0,"y":0,"width":200,"height":100}}')).toBeNull();
    expect(parseWindowState('{"bounds":{"x":0.5,"y":0,"width":1300,"height":900}}')).toBeNull();
    expect(parseWindowState('{"bounds":{"x":-8,"y":-8,"width":1300,"height":900},"maximized":true}')).toEqual({ bounds: { x: -8, y: -8, width: 1300, height: 900 }, maximized: true });
    expect(loadWindowState(join(dir, 'absent'))).toBeNull();
    expect(initialBounds(null, [ecran])).toEqual(DEFAULT_SIZE);
  });

  it('écriture puis relecture, sans fichier provisoire laissé', () => {
    const state = { bounds: { x: 100, y: 50, width: 1500, height: 950 }, maximized: true };
    expect(saveWindowState(dir, state)).toBe(true);
    expect(loadWindowState(dir)).toEqual(state);
    expect(() => readFileSync(join(dir, `${WINDOW_STATE_FILE}.tmp`))).toThrow();
  });

  it('fond du dernier thème (D-649) : gardé, jamais une couleur inconnue ; mêmes valeurs que les feuilles de style', () => {
    const bounds = { x: 0, y: 0, width: 1300, height: 900 };
    const dark = { bounds, maximized: false, background: WINDOW_BACKGROUND.dark };
    expect(saveWindowState(dir, dark)).toBe(true);
    expect(loadWindowState(dir)).toEqual(dark);
    expect(parseWindowState(JSON.stringify({ bounds, background: 'red' }))).toEqual({ bounds, maximized: false });
    // Electron annonce la couleur en majuscules.
    expect(parseWindowState(JSON.stringify({ bounds, background: '#F3F2F0' }))?.background).toBe(WINDOW_BACKGROUND.light);
    const css = readFileSync(join(process.cwd(), 'src/renderer/jetons.css'), 'utf8');
    for (const color of Object.values(WINDOW_BACKGROUND)) expect(css).toMatch(new RegExp(`--bg:\\s*${color}`));
  });

  it('position gardée sur un écran branché ; écran débranché : taille seule ; taille bornée à l’écran le plus grand', () => {
    const surSecond = { bounds: { x: 2000, y: 40, width: 1200, height: 900 }, maximized: false };
    expect(initialBounds(surSecond, [ecran, second])).toEqual({ x: 2000, y: 40, width: 1200, height: 900 });
    expect(initialBounds(surSecond, [ecran])).toEqual({ width: 1200, height: 900 });
    expect(initialBounds({ bounds: { x: 0, y: 0, width: 5000, height: 3000 }, maximized: false }, [ecran])).toEqual({ x: 0, y: 0, width: 1920, height: 1040 });
    // Barre de titre au-dessus de l'écran : position abandonnée.
    expect(initialBounds({ bounds: { x: 100, y: -2000, width: 1200, height: 900 }, maximized: false }, [ecran])).toEqual({ width: 1200, height: 900 });
  });

  it('suivi : taille normale et état agrandi écrits (regroupés), réduite = dernière taille connue gardée', () => {
    vi.useFakeTimers();
    try {
      const sub = mkdtempSync(join(dir, 'suivi-'));
      const w = Object.assign(new EventEmitter(), {
        destroyed: false,
        max: false,
        min: false,
        normal: { x: 10, y: 20, width: 1300, height: 860 } as Rect,
        visible: true,
        isDestroyed() { return this.destroyed; },
        isVisible() { return this.visible; },
        isMaximized() { return this.max; },
        isMinimized() { return this.min; },
        isFullScreen() { return false; },
        getNormalBounds() { return this.normal; },
      });
      const now = trackWindowState(w, sub, 500);
      // Cachée et jamais montrée (lancement à l'ouverture de session puis fin de session) : rien n'est écrit.
      w.visible = false;
      w.max = false;
      now();
      expect(loadWindowState(sub)).toBeNull();
      w.visible = true;
      w.emit('resize');
      expect(loadWindowState(sub)).toBeNull();
      vi.advanceTimersByTime(500);
      expect(loadWindowState(sub)).toEqual({ bounds: { x: 10, y: 20, width: 1300, height: 860 }, maximized: false });
      w.max = true;
      w.emit('maximize');
      expect(loadWindowState(sub)?.maximized).toBe(true);
      w.min = true;
      w.normal = { x: -32000, y: -32000, width: 160, height: 28 };
      w.emit('close');
      expect(loadWindowState(sub)).toEqual({ bounds: { x: 10, y: 20, width: 1300, height: 860 }, maximized: true });
      w.destroyed = true;
      expect(() => now()).not.toThrow();
      writeFileSync(join(sub, WINDOW_STATE_FILE), '{');
      expect(loadWindowState(sub)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('rangée à côté d’une seconde fenêtre (D-1393) : la place d’avant est gardée, puis la sienne', () => {
    const sub = mkdtempSync(join(dir, 'a-cote-'));
    const avant = { bounds: { x: 40, y: 30, width: 1400, height: 900 }, maximized: true };
    let rangee = true;
    const w = Object.assign(new EventEmitter(), { isDestroyed: () => false, isVisible: () => true, isMaximized: () => false, isMinimized: () => false, isFullScreen: () => false, getNormalBounds: () => ({ x: 0, y: 0, width: 960, height: 1040 }) });
    const now = trackWindowState(w, sub, 500, undefined, () => (rangee ? avant : null));
    now();
    expect(loadWindowState(sub)).toEqual(avant);
    rangee = false;
    now();
    expect(loadWindowState(sub)).toEqual({ bounds: { x: 0, y: 0, width: 960, height: 1040 }, maximized: false });
  });
});
