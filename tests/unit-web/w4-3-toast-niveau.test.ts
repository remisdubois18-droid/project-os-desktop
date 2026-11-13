/** W4-3 : les notifications passent sous les fenêtres (la feuille de style, lue telle quelle) mais restent au-dessus de la page et du menu étroit. */
import { describe, expect, it } from 'vitest';

const nodeFs = 'node:fs';
const styles: string = ((await import(nodeFs)) as { readFileSync(u: URL, e: string): string }).readFileSync(new URL('../../src/renderer/styles.css', import.meta.url), 'utf8');
const zIndex = (selector: string): number => {
  const esc = selector.replace(/[.]/g, '\\.');
  const m = new RegExp(`(?:^|\\})\\s*${esc}\\s*\\{([^}]*)\\}`, 'm').exec(styles);
  const z = /z-index:\s*(\d+)/.exec(m?.[1] ?? '');
  if (!z) throw new Error(`z-index introuvable pour ${selector}`);
  return Number(z[1]);
};

describe('niveau des notifications', () => {
  it('sous les fenêtres', () => expect(zIndex('.toasts')).toBeLessThan(zIndex('.modal-backdrop')));
  it('au-dessus du menu étroit (45)', () => expect(zIndex('.toasts')).toBeGreaterThan(45));
  it('la pile est bornée à 40 % de la hauteur', () => expect(/\.toasts\s*\{[^}]*max-height:\s*min\(40vh/.test(styles)).toBe(true));
});
