/** D-1393 : la fenêtre principale prend une moitié de l'écran, puis retrouve sa place et son état agrandi ; la place gardée d'un lancement à l'autre reste la vraie. */
import { EventEmitter } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { createScreenShare } from '../../src/main/screen-share';
import { loadWindowState, MIN_SIZE, trackWindowState, type Rect } from '../../src/main/window-state';

const dir = mkdtempSync(join(tmpdir(), 'd1393-ecran-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const ECRAN: Rect = { x: 0, y: 0, width: 1280, height: 760 };
const PLACE: Rect = { x: 40, y: 30, width: 1200, height: 700 };
const MOITIE: Rect = { x: 0, y: 0, width: 640, height: 760 };

/** Fenêtre factice : `bounds` est la place non agrandie, comme le dit Electron. */
class Fenetre extends EventEmitter {
  bounds = PLACE;
  max = false;
  min = false;
  visible = true;
  plein = false;
  mini: [number, number] = [MIN_SIZE.width, MIN_SIZE.height];
  /** Appels qui feraient revenir à l'écran une fenêtre réduite ou cachée. */
  derangee = 0;
  isDestroyed = () => false;
  isVisible = () => this.visible;
  isMaximized = () => this.max;
  isMinimized = () => this.min;
  isFullScreen = () => this.plein;
  getBounds = () => (this.max ? ECRAN : this.bounds);
  getNormalBounds = () => this.bounds;
  setBounds = (b: Rect) => void (this.bounds = b);
  setMinimumSize = (l: number, h: number) => void (this.mini = [l, h]);
  maximize = () => {
    if (this.min || !this.visible) this.derangee++;
    this.max = true;
    this.emit('maximize');
  };
  unmaximize = () => {
    this.max = false;
    this.emit('unmaximize');
  };
}
const partage = (depart: Partial<Fenetre> = {}, ecran = ECRAN) => {
  const f = Object.assign(new Fenetre(), depart);
  return { f, p: createScreenShare(() => f, () => ecran) };
};

describe('écran partagé', () => {
  it('une moitié chacune ; à la fermeture de la seconde, place, état agrandi et taille minimale d’avant', () => {
    const { f, p } = partage({ max: true });
    expect(p.share()).toEqual({ x: 640, y: 0, width: 640, height: 760 });
    expect([f.bounds, f.max]).toEqual([MOITIE, false]);
    expect(f.mini[0]).toBeLessThanOrEqual(MOITIE.width);
    expect(p.kept()).toEqual({ bounds: PLACE, maximized: true });
    p.giveBack();
    expect([f.bounds, f.max, f.mini]).toEqual([PLACE, true, [MIN_SIZE.width, MIN_SIZE.height]]);
    expect(p.kept()).toBeNull();
  });

  it('trop étroit, ou plein écran : rien ne bouge', () => {
    for (const { f, p } of [partage({}, { ...ECRAN, width: 1279 }), partage({ plein: true })]) {
      expect(p.share()).toBeNull();
      p.giveBack();
      expect([f.bounds, p.kept()]).toEqual([PLACE, null]);
    }
  });

  it('déplacée par la personne : elle reste où elle est, et la place gardée est la dernière qui vaut', () => {
    const { f, p } = partage();
    p.share();
    const ailleurs = { x: 300, y: 200, width: 700, height: 500 };
    f.bounds = ailleurs;
    expect(p.kept()).toEqual({ bounds: PLACE, maximized: false });
    p.giveBack();
    expect(f.bounds).toEqual(ailleurs);
  });

  it.each([
    ['réduite', { min: true }, { min: false }, 'restore'],
    ['cachée', { visible: false }, { visible: true }, 'show'],
  ] as const)('%s à ce moment : elle ne revient pas toute seule ; quand la personne la rouvre, elle retrouve place et état agrandi', (_, loin, revenue, evenement) => {
    const { f, p } = partage({ max: true });
    p.share();
    Object.assign(f, loin);
    p.giveBack();
    expect([f.derangee, f.max]).toEqual([0, false]);
    // Application fermée avant le retour : la vraie place est celle à garder.
    expect(p.kept()).toEqual({ bounds: PLACE, maximized: true });
    Object.assign(f, revenue);
    f.emit(evenement);
    expect([f.bounds, f.max, f.derangee, p.kept()]).toEqual([PLACE, true, 0, null]);
    expect(f.listenerCount('show') + f.listenerCount('restore')).toBe(0);
  });

  it('agrandie pendant le partage : elle reste agrandie, et sa place d’avant l’attend', () => {
    const { f, p } = partage();
    p.share();
    f.maximize();
    expect(p.kept()).toEqual({ bounds: PLACE, maximized: true });
    p.giveBack();
    expect(f.max).toBe(true);
    f.unmaximize();
    expect([f.bounds, p.kept(), f.listenerCount('unmaximize')]).toEqual([PLACE, null, 0]);
  });

  it('partagé de nouveau avant d’avoir rendu la place : c’est toujours la place de départ qui revient', () => {
    const { f, p } = partage({ max: true });
    p.share();
    f.min = true;
    p.giveBack();
    f.min = false;
    p.share();
    p.giveBack();
    expect([f.bounds, f.max]).toEqual([PLACE, true]);
  });
});

describe('place gardée d’un lancement à l’autre', () => {
  it('pendant le partage, le fichier garde la place d’avant', () => {
    const sub = mkdtempSync(join(dir, 'partage-'));
    const { f, p } = partage({ max: true });
    const noter = trackWindowState(f, sub, 0, undefined, () => p.kept());
    p.share();
    noter();
    expect(loadWindowState(sub)).toEqual({ bounds: PLACE, maximized: true });
  });

  it('jamais une taille sous le minimum : la dernière connue reste ; sans elle, rien n’est écrit', () => {
    const sub = mkdtempSync(join(dir, 'minimum-'));
    const { f } = partage({ bounds: MOITIE });
    const noter = trackWindowState(f, sub, 0);
    noter();
    expect(loadWindowState(sub)).toBeNull();
    f.bounds = PLACE;
    noter();
    f.bounds = { ...PLACE, height: MIN_SIZE.height - 1 };
    f.max = true;
    noter();
    expect(loadWindowState(sub)).toEqual({ bounds: PLACE, maximized: true });
  });
});
