/** D-1310 : le relâchement d'Alt est retenu quand Alt a servi avec une autre touche ou la souris, jamais quand il est pressé seul. */
import { describe, expect, it } from 'vitest';
import { keepAltFromMenu } from '../../src/renderer/shell/alt-menu';

function banc() {
  const target = new EventTarget();
  const stop = keepAltFromMenu(target as unknown as Window);
  /** Joue un évènement ; rend vrai s'il a été retenu. */
  const jouer = (type: string, more: Record<string, unknown>): boolean => {
    const e = Object.assign(new Event(type, { cancelable: true }), { key: '', altKey: false, repeat: false, ...more });
    target.dispatchEvent(e);
    return e.defaultPrevented;
  };
  return { jouer, stop };
}
const ALT = { key: 'Alt', altKey: true };
const ALT_UP = { key: 'Alt', altKey: false };

describe('Alt et le menu de la fenêtre', () => {
  it('Alt + une touche : le relâchement est retenu, une seule fois', () => {
    const { jouer } = banc();
    expect(jouer('keydown', ALT)).toBe(false);
    expect(jouer('keydown', { key: 'ArrowRight', altKey: true })).toBe(false);
    expect(jouer('keyup', { key: 'ArrowRight', altKey: true })).toBe(false);
    expect(jouer('keyup', ALT_UP)).toBe(true);
    jouer('keydown', ALT);
    expect(jouer('keyup', ALT_UP)).toBe(false);
  });
  it('Alt tenu (touche répétée) après une flèche : toujours retenu', () => {
    const { jouer } = banc();
    jouer('keydown', ALT);
    jouer('keydown', { key: 'ArrowUp', altKey: true });
    jouer('keydown', { ...ALT, repeat: true });
    expect(jouer('keyup', ALT_UP)).toBe(true);
  });
  it('Alt + clic et Alt + molette : retenu aussi', () => {
    for (const type of ['pointerdown', 'wheel']) {
      const { jouer } = banc();
      jouer('keydown', ALT);
      jouer(type, { altKey: true });
      expect(jouer('keyup', ALT_UP), type).toBe(true);
    }
  });
  it('une touche sans Alt, ou l’arrêt de la garde, ne retient rien', () => {
    const { jouer, stop } = banc();
    jouer('keydown', ALT);
    jouer('keydown', { key: 'a' });
    expect(jouer('keyup', ALT_UP)).toBe(false);
    stop();
    jouer('keydown', ALT);
    jouer('keydown', { key: 'ArrowUp', altKey: true });
    expect(jouer('keyup', ALT_UP)).toBe(false);
  });
});
