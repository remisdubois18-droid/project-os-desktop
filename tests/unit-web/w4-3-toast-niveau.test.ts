/**
 * Niveau des notifications (feuille de style lue telle quelle). W4-3 les avait passées sous les fenêtres ; la revue de g48
 * (fenetres-1) a montré qu’une notification émise pendant qu’une fenêtre est ouverte devenait illisible. Règle d’intégration
 * (D-224) : au-dessus des fenêtres et de l’ouverture d’espace, et elles laissent passer le clic tant qu’une fenêtre est ouverte
 * (le but de W4-3 : ne jamais empêcher d’atteindre un bouton de la fenêtre) ; au-dessus du menu étroit ; pile bornée.
 */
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
  it('au-dessus des fenêtres et de l’ouverture d’espace', () => {
    expect(zIndex('.toasts')).toBeGreaterThan(zIndex('.modal-backdrop'));
    expect(zIndex('.toasts')).toBeGreaterThan(zIndex('.opening-overlay'));
  });
  it('elles laissent passer le clic tant qu’une fenêtre est ouverte, sauf leur croix et « Tout fermer »', () => {
    expect(/body:has\(\.modal-backdrop, \.opening-overlay\) \.toasts > \* \{ pointer-events: none; \}/.test(styles)).toBe(true);
    expect(/body:has\(\.modal-backdrop, \.opening-overlay\) \.toasts \.toast-close, body:has\(\.modal-backdrop, \.opening-overlay\) \.toasts \.toasts-clear \{ pointer-events: auto; \}/.test(styles)).toBe(true);
  });
  it('au-dessus du menu étroit (45)', () => expect(zIndex('.toasts')).toBeGreaterThan(45));
  it('la pile est bornée à 40 % de la hauteur', () => expect(/\.toasts\s*\{[^}]*max-height:\s*min\(40vh/.test(styles)).toBe(true));
});
